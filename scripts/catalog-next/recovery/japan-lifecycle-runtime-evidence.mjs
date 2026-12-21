import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';

const execute=promisify(execFile),here=path.dirname(fileURLToPath(import.meta.url));
export const KNOWLEDGE_RETAINED_RUNTIME='6721b3804bb3d0d5d5668678f90fc0f8b518bab3';
export const KNOWLEDGE_TEST_FILES=Object.freeze([
 'tests/japan-catalog-streaming-shell.test.ts',
 "tests/japan-count-list-recovery.test.ts",
 "tests/japan-count-mounted-recovery.test.ts",
 'tests/japan-awd-durable.test.ts',
 'tests/ajes-count-progressive.test.ts','tests/ajes-japan-only.test.ts','tests/japan-source-power.test.ts',
 'tests/ajes-catalog-failure-diagnostic.test.ts','tests/japan-drive-visible-pricing.test.ts',
 'tests/japan-awd-renewal.test.ts',
 'tests/ajes-count-unavailable.test.ts','tests/japan-count-lifecycle.test.ts',
 'tests/ajes-catalog-progressive.test.ts','tests/japan-awd-filtered.test.ts','tests/japan-sanctions-visible-pricing.test.ts',
 'tests/uae-local-reader.test.ts',
 'tests/japan-awd-dictionary-transport.test.ts','tests/japan-awd-observation.test.ts',
 'tests/japan-awd-tail.test.ts',
 'tests/catalog-next-pricing-worker.test.mjs','tests/catalog-saved-preview-ui.test.ts',
 'tests/catalog-saved-previews.test.ts','tests/management-hybrid-knowledge.test.ts',
 'tests/management-knowledge.test.ts','tests/management-prepared-context.test.ts',
 'tests/management-prepared-route.test.ts','tests/management-preview-record-reuse.test.ts',
 'tests/management-preview-route.test.ts','tests/management-revision-sync.test.ts',
 'tests/management-save-route.test.ts','tests/management-saved-revision.test.ts',
 'tests/prepared-saved-calculation.test.ts',
 "tests/japan-drive-local-count.test.ts",
 "tests/japan-drive-shared-chassis.test.ts",
 "tests/encyclopedia-shared-chassis-startup.test.ts",
 "tests/ajes-source-count.test.ts",
 "tests/ajes-catalog-count-continuation.test.ts",
 "tests/japan-chassis-route-integration.test.ts",
]);
const INPUTS=[...KNOWLEDGE_TEST_FILES,'tests/helpers/offline-fetch.mjs','package.json','package-lock.json',
 'apps/web/package.json','apps/web/tsconfig.json'].sort();
const PRODUCERS=['japan-lifecycle-runtime-evidence.mjs','knowledge-test-reporter.mjs'];
const REQUIRED_CASES=[
 'Japan page streams the same-filter exact count before the bounded LIST settles',
 "a mounted exact selection renews before expiry when the serving process restarts after its first LIST attempt",
 "serving-instance recovery never repeats a consumed instance and bounds the history for one original observation",
 "a consumed headerless attempt binds its first known instance without replaying the ordinary LIST",
 "missing or malformed instance hints preserve the legacy cadence and cannot create another LIST",
 "an instance header on a denied mismatched or refused COUNT never authorizes recovery or fast polling",
 "instance hints do not expand Green FWD unfiltered or unsupported selections into automatic LIST recovery",
 "clean COUNT exposes one opaque serving-instance hint while restoring the original proof and source-free policy",
 "derived renewal reads share their own request without joining an ordinary supplier-backed COUNT",
 "each exact non-AWD power and sanctions selection rearms after a cold COUNT restore and survives its original expiry",
 "derived-only renewal COUNT preserves the canonical selection and cannot reach the non-AWD scalar fallback",
 "mounted non-AWD power and sanctions selections recover a cold server after original expiry without replacing loaded cards",
 "cold COUNT restores original proof without work; ordinary first triple LIST rearms it and renewal survives expiry",
 "missing triple proof starts one real coordinator task, returns cards without a Promise, and COUNT remains local",
 "a normal eight-read ten-card triple page rearms without treating scan exhaustion as a source failure",
 "the new LIST option preserves continuation and non-AWD behavior and cannot be set by a public query flag",
 "refusal, incomplete or superseded LIST evidence never initiates the recovery aggregate",
 "a failed grouped recovery retains the native cooldown and never invents a new exact count",
 "mounted restart recovery uses one ordinary full-query LIST and accepts the minute-34 COUNT without replacing 48 cards",
 "initial unknown starts no LIST and a previously exact mounted selection recovers beyond minute 90",
 "a renewed source ready at minute 22 is adopted by COUNT at minute 25 before the original proof expires",
 "invalid, denied, refused or failed COUNT responses never authorize an ordinary LIST",
 "two subscribers and StrictMode share a consumed recovery attempt, including unsubscribe abort and remount",
 "query switches discard late COUNT authorization and unmount aborts the current LIST without accepting its data",
 "a LIST denial, refusal, synchronous failure or timeout consumes its only attempt and exact zero remains eligible",
 "recovery token storage fails closed at six selections and does not evict a consumed live-proof token",
 "Green AWD keeps its original COUNT timing and never enters auction LIST recovery",
 "a cold restored exact summary rearms only its verified first page and never a tail or mismatched LIST",
 "the native coordinator restores plain AWD from only persisted filtered bins and rearms that same proof without a national pass",
 "a new national instance restores the exact completed count and original source date without AJ or a write",
 "cold filtered aggregates retain all seven AWD, power and sanctions projections without a source read",
 "restored observations expire exactly at the original thirty-minute boundary",
 "runtime, policy, chassis and exact query mismatches cannot restore a count",
 "corrupt and semantically invalid durable JSON is rejected even if a checksum is recomputed",
 "failed durable writes leave a real live count usable but cannot claim restart recovery",
 "a late storage response cannot rehydrate after its authority changed",
 "an older save and a losing CAS race cannot overwrite a newer completed observation",
 "a fresh scalar mismatch still vetoes a restored national observation",
 "an ordinary visit rearms restored national renewal at the original deadline, while COUNT-only restore is inert",
 "restored filtered renewal keeps the real visitor and stops on refusal without extending source freshness",
 "the actual countOnly reader restores national and all single/combined exact filters after a cold process",
 "AWD cache misses remain source-free while non-AWD misses retain the existing scalar upper-bound path",
 "existing exact-zero proofs retain their dates through AWD recovery and the ordinary non-AWD scalar path",
 "a late cached alias cannot replace a different alias whose real pass completed during the storage read",
 "literal process exit and a second Node process restore all seven exact projections from durable JSON with zero AJ",
 "national renewal continues across three source lifetimes without a visit and keeps original cursor proof until expiry",
 "all seven filter combinations share their base bins through repeated expiry windows and never multiply by city or power",
 "two failed renewals stop, do not extend a source date, and an ordinary later visit may recover",
 "epoch changes cancel an in-flight renewal and its late completion cannot rearm or publish",
 "filtered cache eviction cancels obsolete timers and the retained dispatcher stays serial",
 "visitor refusal removes only that retained automatic job and does not deny a different visitor",
 "a superseded alias refusal and an old getter cannot cancel the admitted alias renewal",
 "unavailable retained capacity has a finite defer budget, cancellation defeats a queued callback, and reads never arm work",
 "the actual summary renewal uses fresh authority outside ambient editorial state and stops before supplier work on revision change",
 "a mounted pending stream renews received exact evidence across three freshness windows without LIST reads",
 "a mounted count recovers after a failed pre-expiry read even while its original serverPending prop remains true",
 "failed or unchanged renewal dates keep one bounded recovery timer and never keep expired drive evidence exact",
 "a mounted exact AWD count recovers a server result ready at minute 34 without reloading",
 "a ticket-owned initial unknown count starts no reads and later recovers a fresh result beyond minute 90",
 "non-AWD exact counts retain their three-read limit instead of starting sustained supplier-backed reads",
 "ready cards do not wait for optional brand/model directories; exact selected controls survive",
 "query switches and unmount detach an in-flight renewal without publishing its result into the new selection",
 "a mounted initial COUNT failure remains a single recovery attempt until exact evidence exists",
 "explicit COUNT refresh bypasses only the client cache and shares its in-flight query-bound request",

 'count-only recovers a ready exact grouped result for power, sanctions and drive combinations through a public query binding',
 'a public query binding never accepts a wrong selection, contradictory proof, missing total or incomplete exact projection',
 'a drive count-only request sends all conditions but rejects the unrelated source aggregate',
 'a late response from an obsolete filter cannot publish into the new filter, and identical subscribers share a read',
 'AWD + 160 hp + hidden sanctions streams an independent exact total after a scan-limited page without reverse cursors',
 'countOnly reads a completed AWD selection without exposing its proof or starting a new grouped query',
 'the actual dictionary SQL and signed corrections match card admission, power uncertainty and sanctions together',
 'AWD, 160 hp and sanctions price one visible batch per click with a bound cursor and no repeated prefix',
 'prepared UAE seller baselines fill the overview and related rails without attesting learned quotes',
 'national count is closed over the native client, with no listing or persistent source write',
 'coalesces a burst, never labels the first 24 as the countrywide total, expires from first receipt',
 'real 24/48 LIST and direct last, previous, next cover every admitted row once',
 'a changed LIST with extra admitted rows cannot be clamped to a stale last page',
 'countOnly publishes only the broad AWD count without a scalar or applying it to other filters',
 'SSR streams a late drive count and bound last link without repeating the LIST or losing the delivery city',
 "reviewed type codes fill all seven markets without moving the price or changing the source offer",
 "a lone saved observation cannot turn an ambiguous type into a drivetrain via the ordinary pricing bridge",
 "countOnly does not resurrect a rejected AWD zero while a nonempty raw site page is current",
 "a full terminal LIST and a later saved scalar yield local AWD page links without probing the next batch",
 "a later saved scalar can close a full last batch only with complete distinct LIST coverage",
 "cold startup restores one pinned private revision and warm startup stays local",
 "chassis choices stay within the selected family while general discovery still matches fragments",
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
const need=(value,code)=>{if(!value)throw Error('japan_national_evidence_'+code);};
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
 need(report?.version===1&&report.kind==='japan-national-drive-fixture-report-v1'&&report.passed===true,'report');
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
 const report={version:1,kind:'japan-national-drive-fixture-report-v1',...before,testFiles:KNOWLEDGE_TEST_FILES,
  summary,cases,typecheckExitCode:0,offlineFetchGuard:true,worktreeVerifiedBeforeAndAfter:true,passed:true};
 checkedKnowledgeReport(report,{...before,reviewedManifest});
 const bytes=Buffer.from(JSON.stringify(report)+'\n'),witness={version:1,kind:'japan-national-drive-fixtures-v1',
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
   const binding=await import('./japan-lifecycle-binding.mjs'),plan=JSON.parse(await fs.readFile(args.plan));
   need(binding.JAPAN_NATIONAL_MODE==='japan-national-drive'&&plan.runtimeSha===binding.JAPAN_NATIONAL_RUNTIME,'plan');
   runtimeSha=plan.runtimeSha;reviewedManifest=binding.JAPAN_NATIONAL_REVIEWED_FILES;
   expectedWitness=binding.JAPAN_NATIONAL_KNOWLEDGE_WITNESS;need(expectedWitness,'witness_unbound');
  }else reviewedManifest=JSON.parse(await fs.readFile(args['reviewed-manifest']));
  const witness=await produceKnowledgeEvidence({runtimeRoot:path.resolve(args['runtime-root']),runtimeSha,
   reviewedManifest,outputPath:path.resolve(args.output),expectedWitness});
  console.log(JSON.stringify(witness));
 }catch(error){console.error(/^japan_national_evidence_[a-z_]+$/.test(error?.message??'')?error.message:'japan_national_evidence_failed');process.exitCode=1;}
}
