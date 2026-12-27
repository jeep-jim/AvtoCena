import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createNativeFreshnessReader,NATIVE_MARKETS} from './native-freshness-readonly.mjs';
import {NATIVE_HEALTH_WORKFLOWS,assessNativeFreshness,assessAleadoFreshness,nativeFreshnessReport,nativeFreshnessSummary} from './native-freshness.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const HEALTH_REPORT='catalog-next-native-freshness-report.json';
export const HEALTH_SCHEDULE='13 * * * *';
export const HEALTH_MARKER='.github/market-runs/catalog-next-native-freshness.json';
export const HEALTH_OPERATION='observe-native-market-freshness-v1';
const REPOSITORY='jeep-jim/AvtoCena',API='https://api.github.com/repos/'+REPOSITORY;
const need=(value,code)=>{if(!value)throw Error('native_freshness_'+code);};
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const natural=value=>Number.isSafeInteger(value)&&value>0;

export function verifyNativeFreshnessInvocation({environment=process.env,event,headSha}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_REPOSITORY===REPOSITORY
    &&environment.GITHUB_REPOSITORY_ID==='1289722938'&&environment.GITHUB_REF==='refs/heads/main'
    &&environment.GITHUB_WORKFLOW_REF===REPOSITORY+'/.github/workflows/catalog-next-native-freshness.yml@refs/heads/main'
    &&environment.GITHUB_JOB==='observe'&&revision(headSha)&&headSha===environment.GITHUB_SHA
    &&/^[1-9][0-9]{0,19}$/.test(environment.GITHUB_RUN_ID??''),'invocation');
  if(environment.GITHUB_EVENT_NAME==='schedule')need(event?.schedule===HEALTH_SCHEDULE,'schedule');
  else if(environment.GITHUB_EVENT_NAME==='push')need(event?.after===headSha&&event.ref==='refs/heads/main'
    &&event.deleted===false&&event.forced===false&&event.repository?.id===1289722938
    &&event.repository.full_name===REPOSITORY,'push_event');
  else if(environment.GITHUB_EVENT_NAME==='workflow_run'){
    const run=event?.workflow_run;
    need(run?.status==='completed'&&run.head_branch==='main'&&run.head_repository?.id===1289722938
      &&run.head_repository.full_name===REPOSITORY&&Object.values(NATIVE_HEALTH_WORKFLOWS)
        .some(profile=>run.path==='.github/workflows/'+profile.file&&run.name===profile.name),'completed_run');
  }else need(environment.GITHUB_EVENT_NAME==='workflow_dispatch','event');
  return {controllerSha:headSha,runId:environment.GITHUB_RUN_ID};
}

/** Fixed GitHub GET endpoints, one page each; never dispatch, rerun or cancel. */
export async function readNativeWorkflowHealth(market,{token,fetcher=fetch}={}){
  const profile=NATIVE_HEALTH_WORKFLOWS[market];need(profile&&typeof token==='string'&&token.length>0,'github_configuration');
  const endpoint=API+'/actions/workflows/'+profile.file;
  async function json(suffix){
    const url=endpoint+suffix,signal=AbortSignal.timeout(12000);
    const response=await fetcher(url,{method:'GET',redirect:'error',credentials:'omit',signal,
      headers:{accept:'application/vnd.github+json',authorization:'Bearer '+token,'x-github-api-version':'2022-11-28'}});
    need(response instanceof Response&&response.status===200&&!response.redirected&&(!response.url||response.url===url),'github_response');
    const reader=response.body?.getReader(),parts=[];let bytes=0;
    try{if(reader)for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;
      need(bytes<=2*1024**2&&!signal.aborted,'github_response_size');parts.push(Buffer.from(part.value));}
      need(!signal.aborted,'github_deadline');return JSON.parse(Buffer.concat(parts,bytes));
    }finally{await reader?.cancel().catch(()=>{});reader?.releaseLock();}
  }
  const [definition,recent,scheduled]=await Promise.all([json(''),json('/runs?per_page=10'),json('/runs?event=schedule&per_page=1')]);
  need(definition.path==='.github/workflows/'+profile.file
    &&['active','disabled_manually','disabled_inactivity','disabled_fork','deleted'].includes(definition.state),'github_workflow');
  function runs(value,limit){
    need(Array.isArray(value?.workflow_runs)&&value.workflow_runs.length<=limit,'github_runs');
    return value.workflow_runs.filter(run=>run.head_branch==='main'&&run.head_repository?.id===1289722938).map(run=>{
      need(natural(run.id)&&run.path===definition.path&&revision(run.head_sha)&&natural(run.run_attempt)
        &&['queued','in_progress','completed','waiting','pending','requested'].includes(run.status)
        &&[null,'success','failure','neutral','cancelled','skipped','timed_out','action_required','stale','startup_failure'].includes(run.conclusion)
        &&['push','schedule','workflow_run','workflow_dispatch'].includes(run.event)
        &&Number.isFinite(Date.parse(run.created_at))&&Number.isFinite(Date.parse(run.run_started_at??run.created_at)),'github_run');
      return {id:String(run.id),status:run.status,conclusion:run.conclusion,event:run.event,headSha:run.head_sha,
        createdAt:run.created_at,startedAt:run.run_started_at??run.created_at};
    });
  }
  const latest=runs(recent,10),last=runs(scheduled,1)[0];need(!last||last.event==='schedule','github_schedule');
  return {path:definition.path,state:definition.state,lastScheduledAt:last?.createdAt??null,
    latestRun:latest[0]??null,activeRuns:latest.filter(row=>row.status!=='completed')};
}

export async function observeNativeFreshness({identity,reader,readChina,readAleado,readWorkflow,policy,georgiaMode,clock=Date.now}={}){
  need(identity&&revision(identity.controllerSha)&&typeof identity.runId==='string','identity');
  let controls;try{controls=await reader.controls();}catch{}
  const results=new Array(7),markets=[...NATIVE_MARKETS,'japan'];let next=0;
  // Metadata reads of independent markets cannot block one another's result.
  // Three workers bound concurrency without sharing a writer lease or lane.
  async function worker(){for(;;){const index=next++;if(index>=markets.length)return;const market=markets[index];
    let snapshot,workflow,coverage;
    await Promise.allSettled([
      (async()=>{try{workflow=await readWorkflow(market);}catch{}})(),
      (async()=>{try{
        if(market==='japan')snapshot=await readAleado();
        else if(market==='china')snapshot=await readChina();
        else{snapshot=await reader.state(market);if(market==='georgia'&&snapshot.accepted.value?.current){
          try{coverage=await reader.georgiaCoverage(snapshot.accepted.value.current);}catch{}
        }}
      }catch{}})(),
    ]);
    results[index]=market==='japan'?assessAleadoFreshness({observation:snapshot,controls,policy,workflow,now:clock()})
      :assessNativeFreshness({market,snapshot,controls,policy,georgiaMode,workflow,coverage,now:clock()});
  }}
  await Promise.all([worker(),worker(),worker()]);
  return nativeFreshnessReport(results,{checkedAt:new Date(clock()).toISOString(),...identity,transport:reader.stats()});
}

export async function verifyNativeFreshnessCheckout({root=ROOT,environment=process.env,event}={}){
  event??=JSON.parse(await fs.readFile(environment.GITHUB_EVENT_PATH,'utf8'));
  const git=args=>execFileSync('/usr/bin/git',['--no-optional-locks','-c','core.fsmonitor=false',...args],
    {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:65536});
  const headSha=git(['rev-parse','HEAD']).trim();git(['diff','--quiet','--no-ext-diff','--no-textconv','HEAD','--']);
  const identity=verifyNativeFreshnessInvocation({environment,event,headSha});
  if(environment.GITHUB_EVENT_NAME==='push'){
    // A marker changed alongside code still selects the strict marker path.
    // An old, unchanged marker must not prevent ordinary observer code pushes.
    const header=git(['--no-replace-objects','cat-file','commit',headSha]).split('\n\n',1)[0];
    const parents=header.split('\n').filter(line=>line.startsWith('parent ')).map(line=>line.slice(7));
    need(parents.length>0,'push_parent');
    const markerChanged=parents.some(parent=>git(['diff','--no-ext-diff','--no-textconv','--no-renames','--name-only','-z',
      parent,headSha,'--',HEALTH_MARKER])!=='');
    if(markerChanged)verifyReadonlyInvocation({root,env:environment,markerPath:HEALTH_MARKER,operation:HEALTH_OPERATION});
  }
  return identity;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    need(process.argv.length===3&&['--verify','--observe'].includes(process.argv[2]),'arguments');
    const identity=await verifyNativeFreshnessCheckout();
    if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,...identity,readOnly:true})+'\n');
    else{
      const [policy,georgia]=await Promise.all(['data/catalog/refresh-policy-v1.json','.github/operations/catalog-next/georgia-preparation-plan.json']
        .map(file=>fs.readFile(path.join(ROOT,file),'utf8').then(JSON.parse)));
      need([undefined,'provider-preserving'].includes(georgia.sourceMode),'georgia_source_mode');
      const reader=createNativeFreshnessReader();
      const report=await observeNativeFreshness({identity,reader,policy,georgiaMode:georgia.sourceMode,
        readChina:async()=>JSON.parse(await fs.readFile(path.join(process.env.RUNNER_TEMP,'china-active.json'),'utf8')),
        readAleado:async()=>JSON.parse(await fs.readFile(path.join(process.env.RUNNER_TEMP,'aleado-active.json'),'utf8')),
        readWorkflow:market=>readNativeWorkflowHealth(market,{token:process.env.GH_TOKEN})});
      await fs.writeFile(path.join(ROOT,HEALTH_REPORT),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
      if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,nativeFreshnessSummary(report));
      process.stdout.write(JSON.stringify({kind:report.kind,checkedAt:report.checkedAt,markets:report.markets.filter(m=>m.market!=='japan').map(m=>({market:m.market,generation:m.accepted?.generationId,rows:m.accepted?.rows,webHealthy:m.publication?.webHealthy,observed:m.accepted?.sourceObservedAt,due:m.source?.due,next:m.source?.dueAt,lastScheduled:m.workflow?.lastScheduledAt,reason:m.reason})),failures:report.failures,unknowns:report.unknowns})+'\n');
      process.exitCode=report.exitCode;
    }
  }catch{
    // Configuration/identity failures are monitoring failures, never assertions
    // that an unobserved market is stale. No arbitrary upstream text is logged.
    const report={version:1,kind:'native-market-freshness-unavailable-v1',status:'unknown',reason:'observer_unavailable'};
    await fs.writeFile(path.join(ROOT,HEALTH_REPORT),JSON.stringify(report)+'\n',{flag:'wx',mode:0o600}).catch(()=>{});
    if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'## Native market freshness\nObservation unavailable; no market freshness conclusion was established.\n').catch(()=>{});
    process.stderr.write('native_freshness_observer_unavailable\n');process.exitCode=2;
  }
}
