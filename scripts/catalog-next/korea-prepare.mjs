import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {createKoreaSourceIdentity,KOREA_SOURCE_SCOPE,koreaSourceRoot} from './korea-contract.mjs';
import {collectKoreaSource} from './korea-intake.mjs';
import {createKoreaPaidSourceAdapter,assertKoreaCollectionEnabled} from './korea-source-adapter.mjs';
import {createKoreaSourceDiskMirror} from './korea-source-disk.mjs';
import {materializeKoreaRuntimeContext,createKoreaRuntimeReader} from './korea-runtime-context.mjs';
import {createPrivateKoreaGenerationStorage} from './korea-private-storage.mjs';
import {savePrivateKoreaGeneration} from './korea-private-generation.mjs';
import {isKoreaLocalProfile,verifyKoreaLocalReviewedSource,verifyKoreaLocalPricingProjection} from './korea-local-code-scope.mjs';

const execute = promisify(execFile), hash = bytes => createHash('sha256').update(bytes).digest('hex');
const need = (v,c) => { if (!v) throw Error('korea_prepare_' + c); };
const safe = error => /^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message ?? '') ? error.message : 'korea_prepare_failed';
const systemPath = path.dirname(process.execPath) + ':/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';

export async function readKoreaPlans(root) {
  const [plan,codePlan] = await Promise.all(['korea-serving-plan.json','china-code-serving-plan.json']
    .map(name => fs.readFile(path.join(root,'.github/operations/catalog-next',name),'utf8').then(JSON.parse)));
  need(plan?.version === 1 && plan.market === 'korea' && plan.minimumYear === 2015 && plan.intervalHours === 48
    && isKoreaLocalProfile(codePlan) && plan.runtimeSha === codePlan.runtimeSha && plan.runtimeTree === codePlan.runtimeTree
    && plan.retainedRuntime === codePlan.retainedRuntime
    && JSON.stringify(plan.encyclopedia) === JSON.stringify(codePlan.encyclopedia),'plan_binding');
  return {plan,codePlan};
}

export async function checkoutKoreaRuntime({root,runnerTemp,install = true}) {
  const {plan,codePlan} = await readKoreaPlans(root);
  const directory = path.join(runnerTemp,'korea-runtime-' + plan.runtimeSha);
  await fs.mkdir(directory,{mode:0o700});
  const git = async args => (await execute('/usr/bin/git',args,{cwd:directory,env:{PATH:systemPath,GIT_TERMINAL_PROMPT:'0'},
    maxBuffer:32*1024**2,timeout:180000})).stdout;
  await git(['init','--quiet']);
  await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
    '--depth=2','https://github.com/jeep-jim/AvtoCena.git',plan.runtimeSha]);
  await git(['checkout','--quiet','--detach',plan.runtimeSha]);
  need(String(await git(['rev-parse','HEAD^{tree}'])).trim() === plan.runtimeTree,'runtime_tree');
  await verifyKoreaLocalReviewedSource({git,plan:codePlan});
  await verifyKoreaLocalPricingProjection({git,plan:codePlan});
  if (install) await execute('npm',['ci','--no-audit','--no-fund'],{cwd:directory,env:{PATH:systemPath},maxBuffer:2*1024**2,timeout:300000});
  return {directory,plan,codePlan};
}

export async function sealKoreaFile(filename) {
  const before = await fs.lstat(filename); need(before.isFile() && !before.isSymbolicLink() && before.nlink === 1,'file_type');
  const sum = createHash('sha256'); let bytes = 0;
  for await (const part of createReadStream(filename)) { bytes += part.length; sum.update(part); }
  const after = await fs.lstat(filename);
  need(before.dev === after.dev && before.ino === after.ino && before.size === bytes && after.size === bytes
    && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs,'file_changed');
  return {name:path.basename(filename),bytes,sha256:sum.digest('hex')};
}

/** One complete, offline-priced source generation. No live pointer changes or
 * deletion are available until every source page, report and city is ready. */
export async function prepareKoreaGeneration({root,runtimeRoot,runnerTemp,plan,owner,storage,environment = process.env,
  assertAuthority,onProgress = () => {},deadlineAt}) {
  need(typeof assertAuthority === 'function' && plan.market === 'korea' && plan.minimumYear === 2015,'arguments');
  const identity = createKoreaSourceIdentity({runId:owner.runId,attempt:owner.attempt,producerSha:owner.revision,scope:KOREA_SOURCE_SCOPE});
  const directory = path.join(runnerTemp,'korea-work-' + owner.runId + '-' + owner.attempt);
  await fs.mkdir(directory,{mode:0o700});
  const policy = JSON.parse(await fs.readFile(path.join(root,'data/catalog/refresh-policy-v1.json')));
  let controlFailure;
  const assertEnabled = async () => {
    let stage = 'lease',controls;
    try {
      await assertAuthority();
      stage = 'controls_read'; controls = await storage.readControls();
      stage = 'owner_switch'; return assertKoreaCollectionEnabled(controls,policy);
    } catch (error) {
      controlFailure = {phase:'source_controls',stage,errorCode:safe(error)};
      const diagnostic = error?.storageDiagnostic;
      if (diagnostic && ['GET','HEAD','PUT','POST'].includes(diagnostic.method)
        && ['controls','lease','source','storage'].includes(diagnostic.area)
        && Number.isInteger(diagnostic.attempts) && diagnostic.attempts >= 0 && diagnostic.attempts <= 3) {
        controlFailure.storageDiagnostic = {method:diagnostic.method,area:diagnostic.area,attempts:diagnostic.attempts};
        if (Number.isInteger(diagnostic.httpStatus) && diagnostic.httpStatus >= 100 && diagnostic.httpStatus <= 599)
          controlFailure.storageDiagnostic.httpStatus = diagnostic.httpStatus;
        if (typeof diagnostic.transportCode === 'string' && /^(?:ECONNRESET|ETIMEDOUT|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT|UND_ERR_SOCKET|TIMEOUT|REQUEST_TIMEOUT|DEADLINE|UNCLASSIFIED)$/.test(diagnostic.transportCode))
          controlFailure.storageDiagnostic.transportCode = diagnostic.transportCode;
      }
      if (stage === 'owner_switch') controlFailure.switches = {marketEnabled:controls?.markets?.korea?.enabled === true,
        sourceEnabled:controls?.sources?.encar_feed?.enabled === true,policyPaused:policy.pausedMarkets?.korea === true};
      onProgress(controlFailure); error.koreaPreparation = controlFailure; throw error;
    }
  };
  await assertEnabled();
  const mirror = await createKoreaSourceDiskMirror({identity,directory:path.join(directory,'source'),storage:storage.source});
  const request = createKoreaPaidSourceAdapter({apiKey:environment.AUTO_API_ENCAR_KEY,fetchImpl:fetch,
    assertEnabled,deadlineAt,requestDelayMs:200});
  let pages = 0,providerRows = 0;
  onProgress({phase:'korea_source_started',minimumYear:2015});
  let summary;
  try { summary = await collectKoreaSource({identity,storage:mirror.storage,assertEnabled,deadlineAt,
    now:() => new Date().toISOString(),request:async descriptor => {
      const value = await request(descriptor); pages++;
      if (Array.isArray(value?.result)) providerRows += value.result.length;
      if (pages === 1 || pages % 10 === 0) onProgress({phase:'korea_source_pages',pages,providerRows});
      return value;
    }}); } catch (error) {
    error.koreaPreparation = {...(controlFailure ?? {phase:'source_capture'}),providerPages:pages,providerRows}; throw error;
  }
  need(summary.sourceComplete === true,'source_incomplete');
  const local = await mirror.seal(summary);
  onProgress({phase:'korea_source_complete',pages:summary.pages,rows:summary.count});
  await assertEnabled();
  const context = await materializeKoreaRuntimeContext({runtimeRoot,runtimeSha:plan.runtimeSha,
    encyclopedia:plan.encyclopedia,outputDirectory:path.join(directory,'context'),
    readObject:createKoreaRuntimeReader({credentials:{accessKeyId:environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
      secretAccessKey:environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY}})});
  const generationId = `gen_korea_${owner.runId}_${owner.attempt}`,outputDirectory = path.join(directory,'generation');
  const config = {version:1,runtimeRoot,runtimeSha:plan.runtimeSha,contextDirectory:context.paths.directory,
    contextReceiptSha256:context.receiptSha256,sourceInput:local.filename,sourceInputSha256:local.sha256,
    generationId,outputDirectory};
  const input = Buffer.from(JSON.stringify(config)),filename = path.join(directory,'PRICING_INPUT.json');
  await fs.writeFile(filename,input,{flag:'wx',mode:0o600});
  const status = await new Promise((resolve,reject) => {
    const child = spawn(process.execPath,[path.join(root,'scripts/run-node-with-resources.mjs'),'--import',
      pathToFileURL(path.join(root,'node_modules/tsx/dist/loader.mjs')).href,path.join(root,'scripts/catalog-next/korea-pricing-entry.mjs'),filename],
    {cwd:context.paths.directory,env:{PATH:systemPath,NODE_ENV:'production',JSON_STORAGE_DRIVER:'local',TZ:'Asia/Krasnoyarsk',
      KOREA_PRICING_INPUT_SHA256:hash(input),AVTOCENA_CALCULATION_VERSION:context.receipt.calculationVersion},stdio:['ignore','inherit','pipe']});
    child.stderr.on('data',() => {});
    child.once('error',() => reject(Error('korea_prepare_worker_start')));
    child.once('close',resolve);
  });
  const result = JSON.parse(await fs.readFile(path.join(outputDirectory,'PRICING_RESULT.json')));
  need(status === 0 && result.completed === true && result.runtimeSha === plan.runtimeSha && result.generationId === generationId,
    /^[a-z][a-z0-9_:-]{2,160}$/.test(result.errorCode ?? '') ? result.errorCode : 'pricing_failed');
  await assertEnabled();
  const manifestRaw = await fs.readFile(path.join(outputDirectory,'GENERATION.json')),manifest = JSON.parse(manifestRaw);
  need(hash(manifestRaw) === result.manifestSha256 && manifest.minimumYear === 2015
    && manifest.rows > 0 && manifest.prepared === true,'manifest');
  const files = Object.fromEntries([...Object.values(manifest.files).map(row => row.name),'query.sqlite','GENERATION.json']
    .map(name => [name,path.join(outputDirectory,name)]));
  for (const [name,contextPath] of [['korea-market.json','markets/markets.json'],['exchange-rates.json','fees/exchange-rates.json'],
    ['editorial.json','catalog-editorial/current.json'],['encyclopedia.json','knowledge/encyclopedia/calculation-v1.json']])
    files[name] = path.join(context.paths.data,contextPath);
  const sourceDescriptor = await sealKoreaFile(files['SOURCE.json']);
  const saved = await savePrivateKoreaGeneration({storage:createPrivateKoreaGenerationStorage({owner,storage}),owner,files,
    binding:{market:'korea',generationId,runtimeSha:plan.runtimeSha,sourceDescriptorSha256:sourceDescriptor.sha256,
      generationManifestSha256:result.manifestSha256},assertAuthority,onProgress});
  const reference = {generationId,manifestSha256:result.manifestSha256,sourceObservedAt:manifest.sourceObservedAt,
    pricingAsOf:manifest.pricingAsOf,sourceRoot:koreaSourceRoot(identity),sourceReceiptSha256:summary.completeSha256,
    receiptSha256:saved.receiptSha256,runtimeSha:plan.runtimeSha,owner};
  return {reference,manifest,paths:files,receipt:saved.receipt,receiptSha256:saved.receiptSha256,
    sourceRows:summary.count,rows:manifest.rows,directory};
}
