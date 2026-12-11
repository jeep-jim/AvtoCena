import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';

const execute=promisify(execFile),here=path.dirname(fileURLToPath(import.meta.url));
export const KNOWLEDGE_RETAINED_RUNTIME='acb8861739661b24cd4134d060091f9f2ee80191';
export const KNOWLEDGE_TEST_FILES=Object.freeze([
 'tests/catalog-next-pricing-worker.test.mjs','tests/catalog-saved-preview-ui.test.ts',
 'tests/catalog-saved-previews.test.ts','tests/management-hybrid-knowledge.test.ts',
 'tests/management-knowledge.test.ts','tests/management-prepared-context.test.ts',
 'tests/management-prepared-route.test.ts','tests/management-preview-record-reuse.test.ts',
 'tests/management-preview-route.test.ts','tests/management-revision-sync.test.ts',
 'tests/management-save-route.test.ts','tests/management-saved-revision.test.ts',
 'tests/prepared-saved-calculation.test.ts',
 "tests/ajes-management-recovery.test.ts",
 "tests/catalog-identity-labels.test.ts",
 "tests/europe-identity-reprojection.test.ts",
 "tests/europe-source-title-identity.test.ts",
 "tests/source-title-identity.test.ts",
 "tests/europe-local-reader.test.ts",
]);
const INPUTS=[...KNOWLEDGE_TEST_FILES,'tests/helpers/offline-fetch.mjs','package.json','package-lock.json',
 'apps/web/package.json','apps/web/tsconfig.json'].sort();
const PRODUCERS=['catalog-identity-runtime-evidence.mjs','knowledge-test-reporter.mjs'];
const REQUIRED_CASES=[
 "identity placeholders are neutral before and after specification translation; equipment Other keeps its meaning",
 "actual specifications component renders unknown identity and equipment headings with distinct labels",
 "offline identity repair reindexes current Europe Fiat/model filters and preserves every accepted price and source date",
 "identity reprojection rejects a wrong immutable parent without creating a candidate",
 "identity reprojection rejects a manifest replaced between its first hash check and later file pin",
 "native Europe pages, year/power filters, facets and search metadata use one saved generation",
 "saved city cards and detail keep their own calculation version and never fetch FX or reprice",
 "unknown years and unpriced unphotographed EUROPE offers survive public serialization without invented money",
 "atomic accepted switch pins an active request and its cards while new requests read the successor",
 "configured Europe rejects missing publication, invalid years and changed immutable files",
 "Europe recommendations reuse saved city rows, retain successful neighbors and leave their dates and amounts intact",
 "Europe startup rejection stays local and mixed directories preserve confirmed neighbors without obsolete Europe names",
 "an unavailable Europe generation cannot hide confirmed China, Japan or other saved foreign details",
 "healthy EUROPE mixed counts preserve the unavailable Korea warning without counting legacy EUROPE or Korea rows",
 "supplier-selected Europe keeps old/high-power/no-photo rows and every detail image",
 "completed replacement removes absent Europe detail without trying legacy storage or a supplier",
 "paid mobilede source replaces legacy parser switches and stale clients cannot re-enable them",
 "current prepared Europe list and detail recover saved title identity with zero mutable or network reads",
 "observed Europe Other card recovers Fiat 500 X only from its saved title and exact directory",
 "verified market spelling merges the two Fiat 500X headlines and handles a repeated Fiat before Doblo",
 "title identity recovery preserves filled fields and rejects source contradictions",
 "only an anchored unambiguous complete model name can fill placeholders",
 "Prius and Prius+ stay distinct and conflicting aliases never depend on directory order",
 "unknown identity labels stay neutral without dropping a vehicle or inventing a brand",
 "incomplete AJ lots learn hybrid power at their own prices without a supplier read or a change in drive membership",
 'all six accepted market contexts calculate compatible recipients without external reads and preserve 116 hp conflicts',
 'four verified import paths apply staff knowledge before freezing and keep conflicting modifications seller-only',
 'actual Apply route teaches an untouched sibling, detail and later generation without donor prices or source/FX fetches',
 'prepared learned recipient loses its old quote after global deletion or canonical null retraction',
 'retracted learned previews cannot restore frozen totals, city prices or power on catalog cards',
 'placeholder identities cannot inherit or correct unrelated card power across matching mechanics',
 'placeholder encyclopedia views preserve own variants and exclude unrelated staff contributions',
 'placeholder own saved drafts and editorial fields survive unrelated canonical knowledge',
 'placeholder canonical corrections remain bound to their exact target offer',
 'placeholder linked encyclopedia variant follows only its originating card',
 'known Toyota identities retain compatible cross-card knowledge without a directory whitelist',
 'placeholder direct management save keeps its original key and immutable history',
];
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('catalog_identity_evidence_'+code);};
const isSha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const sorted=(a,b)=>a<b?-1:a>b?1:0;

async function nativeGit(root,args){
 return (await execute('git',['--no-optional-locks','-C',root,...args],{encoding:'buffer',maxBuffer:64*1024**2,
  env:{...process.env,GIT_TERMINAL_PROMPT:'0'}})).stdout;
}

export async function verifyKnowledgeWorkingTree({runtimeRoot,runtimeSha,reviewedManifest}){
 need(path.isAbsolute(runtimeRoot)&&await fs.realpath(runtimeRoot)===runtimeRoot,'runtime_root');
 need(/^[a-f0-9]{40}$/.test(runtimeSha??''),'runtime_sha');
 const git=args=>nativeGit(runtimeRoot,args),parent=KNOWLEDGE_RETAINED_RUNTIME;
 need(String(await git(['rev-list','--parents','-n','1',runtimeSha])).trim()===runtimeSha+' '+parent,'direct_parent');
 const runtimeTree=String(await git(['rev-parse',runtimeSha+'^{tree}'])).trim();
 need(String(await git(['rev-parse','HEAD^{tree}'])).trim()===runtimeTree,'worktree_tree');
 await git(['diff','--quiet','--no-ext-diff',runtimeSha,'--']);
 const untracked=String(await git(['ls-files','--others','--exclude-standard','-z'])).split('\0').filter(Boolean);
 need(!untracked.some(file=>/^(?:apps|scripts|tests|packages)\//.test(file)||/^(?:package(?:-lock)?\.json|tsconfig\.json)$/.test(file)),'untracked_source');
 const paths=String(await git(['diff','--name-only','-z','--no-renames',parent,runtimeSha])).split('\0').filter(Boolean).sort();
 const rows=[];
 for(const file of paths){
  const row={path:file};
  for(const [prefix,revision] of [['before',parent],['after',runtimeSha]]){
   const entry=String(await git(['ls-tree','-z',revision,'--',':(literal)'+file]));
   row[prefix+'Mode']=entry?entry.slice(0,6):null;
   row[prefix+'Sha256']=entry?sha(await git(['show',revision+':'+file])):null;
  }
  need(row.afterMode==='100644'&&(row.beforeMode===null||row.beforeMode==='100644'),'file_mode');
  rows.push(row);
 }
 need(rows.length>0&&equal(rows,reviewedManifest),'reviewed_manifest');
 const sourceHashes=Object.fromEntries(rows.map(row=>[row.path,row.afterSha256]));
 const testInputHashes={};
 for(const file of [...new Set([...paths,...INPUTS])].sort()){
  const raw=await fs.readFile(path.join(runtimeRoot,file));
  need(sha(raw)===sha(await git(['show',runtimeSha+':'+file])),'source_bytes');
  if(INPUTS.includes(file))testInputHashes[file]=sha(raw);
 }
 const producerHashes={};
 for(const file of PRODUCERS)producerHashes['scripts/catalog-next/'+file]=sha(await fs.readFile(path.join(here,file)));
 return {runtimeSha,runtimeTree,retainedRuntime:parent,reviewedManifestSha256:sha(JSON.stringify(rows)),sourceHashes,testInputHashes,producerHashes};
}

async function child(root,args){
 return new Promise((resolve,reject)=>{
  const output=[],errors=[];let bytes=0,ended=false;
  const processChild=spawn(process.execPath,args,{cwd:root,env:{...process.env,NODE_OPTIONS:''},stdio:['ignore','pipe','pipe']});
  const timer=setTimeout(()=>{processChild.kill('SIGKILL');},20*60*1000);timer.unref();
  const collect=(parts,chunk)=>{bytes+=chunk.length;if(bytes>16*1024**2)processChild.kill('SIGKILL');else parts.push(chunk);};
  processChild.stdout.on('data',chunk=>collect(output,chunk));processChild.stderr.on('data',chunk=>collect(errors,chunk));
  processChild.on('error',error=>{if(!ended){ended=true;clearTimeout(timer);reject(error);}});
  processChild.on('close',(code,signal)=>{if(!ended){ended=true;clearTimeout(timer);resolve({code,signal,
   stdout:Buffer.concat(output).toString('utf8'),stderr:Buffer.concat(errors).toString('utf8')});}});
 });
}

export function checkedKnowledgeReport(report,{runtimeSha,runtimeTree,reviewedManifest,producerHashes}={}){
 need(report?.version===1&&report.kind==='catalog-identity-fixture-report-v1'&&report.passed===true,'report');
 need(report.runtimeSha===runtimeSha&&report.runtimeTree===runtimeTree&&report.retainedRuntime===KNOWLEDGE_RETAINED_RUNTIME
  &&report.reviewedManifestSha256===sha(JSON.stringify(reviewedManifest)),'report_binding');
 need(equal(report.sourceHashes,Object.fromEntries(reviewedManifest.map(row=>[row.path,row.afterSha256]))),'report_sources');
 need(equal(report.testFiles,KNOWLEDGE_TEST_FILES)&&equal(Object.keys(report.testInputHashes??{}),INPUTS)
  &&Object.values(report.testInputHashes).every(isSha),'report_test_inputs');
 need(equal(report.producerHashes,producerHashes)&&Object.values(producerHashes).every(isSha),'report_producer');
 const counts=report.summary;
 need(counts&&Number.isSafeInteger(counts.tests)&&counts.tests>0&&counts.passed===counts.tests
  &&['failed','cancelled','skipped','todo'].every(key=>counts[key]===0),'report_summary');
 need(Array.isArray(report.cases)&&report.cases.length===counts.tests&&report.cases.every(row=>
  row?.status==='passed'&&KNOWLEDGE_TEST_FILES.includes(row.file)&&typeof row.name==='string'&&row.name.length>0
  &&Number.isSafeInteger(row.nesting)&&row.nesting>=0&&row.type==='test'),'report_cases');
 need(KNOWLEDGE_TEST_FILES.every(file=>report.cases.some(row=>row.file===file))
  &&REQUIRED_CASES.every(name=>report.cases.some(row=>row.name===name)),'report_case_coverage');
 need(report.typecheckExitCode===0&&report.offlineFetchGuard===true&&report.worktreeVerifiedBeforeAndAfter===true,'report_execution');
 return report;
}

export async function produceKnowledgeEvidence({runtimeRoot,runtimeSha,reviewedManifest,outputPath,expectedWitness}){
 const before=await verifyKnowledgeWorkingTree({runtimeRoot,runtimeSha,reviewedManifest});
 need(path.isAbsolute(outputPath)&&!outputPath.startsWith(runtimeRoot+path.sep),'output_scope');
 const tests=await child(runtimeRoot,['--import','tsx','--import','./tests/helpers/offline-fetch.mjs',
  '--test','--test-concurrency=1','--test-reporter',path.join(here,'knowledge-test-reporter.mjs'),...KNOWLEDGE_TEST_FILES]);
 need(tests.code===0&&tests.signal===null,'tests_failed');
 const events=tests.stdout.split('\n').filter(Boolean).map(line=>JSON.parse(line));
 const summaries=events.filter(row=>row.type==='test:summary');
 need(summaries.length===1&&summaries[0].success===true,'runner_summary');
 need(events.every(row=>['test:pass','test:summary'].includes(row.type)),'runner_failed_case');
 const cases=events.filter(row=>row.type==='test:pass').map(row=>{
  need(row.skip===false&&row.todo===false&&typeof row.file==='string'&&path.isAbsolute(row.file),'runner_case');
  const file=path.relative(runtimeRoot,row.file).split(path.sep).join('/');
  return {file,name:row.name,nesting:row.nesting,type:row.caseType,status:'passed'};
 }).sort((a,b)=>sorted(a.file,b.file)||sorted(a.name,b.name)||a.nesting-b.nesting);
 const types=await child(runtimeRoot,['node_modules/typescript/bin/tsc','--noEmit','--incremental','false','-p','apps/web/tsconfig.json','--pretty','false']);
 need(types.code===0&&types.signal===null,'typecheck_failed');
 const after=await verifyKnowledgeWorkingTree({runtimeRoot,runtimeSha,reviewedManifest});
 need(equal(before,after),'changed_during_run');
 const summary=Object.fromEntries(['tests','passed','failed','cancelled','skipped','todo'].map(key=>[key,summaries[0].counts[key]]));
 const report={version:1,kind:'catalog-identity-fixture-report-v1',...before,testFiles:KNOWLEDGE_TEST_FILES,
  summary,cases,typecheckExitCode:0,offlineFetchGuard:true,worktreeVerifiedBeforeAndAfter:true,passed:true};
 checkedKnowledgeReport(report,{...before,reviewedManifest});
 const bytes=Buffer.from(JSON.stringify(report)+'\n'),witness={version:1,kind:'catalog-identity-fixtures-v1',
  runtimeSha,runtimeTree:before.runtimeTree,reviewedManifestSha256:before.reviewedManifestSha256,
  reportSha256:sha(bytes),cases:summary.tests,passed:true,sourceHashes:before.sourceHashes,
  testInputHashes:before.testInputHashes,producerHashes:before.producerHashes,testFiles:KNOWLEDGE_TEST_FILES};
 if(expectedWitness)need(equal(witness,expectedWitness),'replay_mismatch');
 await fs.writeFile(outputPath,bytes,{flag:'wx',mode:0o600});
 return witness;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const args=Object.fromEntries(process.argv.slice(2).reduce((items,arg,index,list)=>{
   if(index%2===0){need(arg.startsWith('--')&&typeof list[index+1]==='string','arguments');items.push([arg.slice(2),list[index+1]]);}return items;
  },[]));
  need(Object.keys(args).every(key=>['runtime-root','runtime-sha','reviewed-manifest','output','plan'].includes(key)),'arguments');
  let runtimeSha=args['runtime-sha'],reviewedManifest,expectedWitness;
  if(args.plan){
   need(!runtimeSha&&!args['reviewed-manifest'],'arguments');
   const binding=await import('./catalog-identity-binding.mjs'),plan=JSON.parse(await fs.readFile(args.plan));
   need(binding.CATALOG_IDENTITY_MODE==='identity-and-japan-preview'&&plan.runtimeSha===binding.CATALOG_IDENTITY_RUNTIME,'plan');
   runtimeSha=plan.runtimeSha;reviewedManifest=binding.CATALOG_IDENTITY_REVIEWED_FILES;
   expectedWitness=binding.CATALOG_IDENTITY_KNOWLEDGE_WITNESS;need(expectedWitness,'witness_unbound');
  }else reviewedManifest=JSON.parse(await fs.readFile(args['reviewed-manifest']));
  const witness=await produceKnowledgeEvidence({runtimeRoot:path.resolve(args['runtime-root']),runtimeSha,
   reviewedManifest,outputPath:path.resolve(args.output),expectedWitness});
  console.log(JSON.stringify(witness));
 }catch(error){console.error(/^catalog_identity_evidence_[a-z_]+$/.test(error?.message??'')?error.message:'catalog_identity_evidence_failed');process.exitCode=1;}
}
