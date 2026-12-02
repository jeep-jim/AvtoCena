import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {JAPAN_MINI_RELATED_COUNT_CALCULATION} from '../scripts/catalog-next/japan-mini-related-count-live.mjs';
import {JAPAN_CHASSIS_RELIABILITY_LIVE_KIND,JAPAN_CHASSIS_RELIABILITY_LIVE_SCOPE,japanChassisReliabilityLiveReleaseBinding,
 checkedJapanChassisReliabilityDirectory,japanChassisReliabilityLiveAcceptancePassed,runJapanChassisReliabilityLive} from '../scripts/catalog-next/japan-chassis-reliability-live.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const release='a'.repeat(40),nonce='b'.repeat(32),generation='c'.repeat(64),oracleHash='d'.repeat(64);
const at='2026-12-02T07:00:00.000Z',sourceAt='2026-12-02T06:55:00.000Z';
const payload=()=>({version:1,codes:['GD1','GK5','GS6'],observedAt:sourceAt,stale:false,complete:true});
const health=()=>({ok:true,releaseSha:release,calculationVersion:JAPAN_MINI_RELATED_COUNT_CALCULATION});
const projection=(body=payload(),phase='first',capturedAt=at)=>{
 const raw=JSON.stringify(body);return checkedJapanChassisReliabilityDirectory(body,{phase,status:200,bodySha256:hash(raw),responseBytes:Buffer.byteLength(raw),capturedAt});
};
const copy=value=>JSON.parse(JSON.stringify(value));
function acceptedReport(){return {version:1,kind:JAPAN_CHASSIS_RELIABILITY_LIVE_KIND,codeScope:'catalog-japan-stability-v1',runtimeSha:release,
 nonceSha256:hash(nonce),oracleSha256:oracleHash,generationManifestSha256:generation,startedAt:at,finishedAt:at,passed:true,
 readOnly:true,responseSubstitution:false,productionMutations:0,directSupplierApiRequests:0,publicRequests:4,redirectResponses:0,
 checks:{scope:JAPAN_CHASSIS_RELIABILITY_LIVE_SCOPE,health:['before','after'].map(phase=>({phase,status:200,releaseSha:release,
 calculationVersion:JAPAN_MINI_RELATED_COUNT_CALCULATION,capturedAt:at,bodySha256:hash(JSON.stringify(health()))})),
 directory:[projection(payload(),'first'),projection(payload(),'warm')],warmMatches:true}};}
async function fixture(t){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'japan-chassis-reliability-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const oraclePath=path.join(directory,'oracle.json'),outputFile=path.join(directory,'result.json');
 const oracle={version:1,runtimeSha:release,expectedGeneration:'gen_china_42_1',generationManifestSha256:generation};
 await fs.writeFile(oraclePath,JSON.stringify(oracle));return {directory,oracle,oraclePath,outputFile,releaseSha:release,nonce};
}
const response=(body,status=200,headers={})=>new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers:{'content-type':'application/json',...headers}});

test('actual directory evidence hashes source codes without reinterpreting or publishing them',()=>{
 const body=payload(),row=projection(body);
 assert.equal(row.codesCount,3);assert.equal(row.codesSha256,hash(JSON.stringify(body.codes)));assert.equal(row.observedAt,sourceAt);
 assert.doesNotMatch(JSON.stringify(row),/GD1|GK5|GS6|avtocena|https:/);
 for(const invalid of [null,{},Object.assign(Object.create({inherited:true}),body)])assert.throws(()=>projection(invalid));
 const getter=payload();Object.defineProperty(getter,'codes',{enumerable:true,get(){throw Error('private getter');}});
 assert.throws(()=>checkedJapanChassisReliabilityDirectory(getter,{phase:'first',status:200,bodySha256:'e'.repeat(64),responseBytes:100,capturedAt:at}),/directory_payload/);
});

test('directory projection rejects empty, invented, stale, malformed and incomplete evidence',()=>{
 const changes=[p=>{p.codes=[];},p=>{p.codes=['GK5'];},p=>{p.codes=['JF1','JF1'];},p=>{p.codes=[''];},p=>{p.codes=[' JF1'];},p=>{p.codes=['x'.repeat(81)];},
  p=>{p.codes=['JF1\nJF2'];},p=>{p.codes=['JF1\' OR 1=1'];},p=>{p.codes=[1];},p=>{p.codes=Array(5001).fill('JF1');},
  p=>{p.codes=new Array(2);},p=>{p.codes.extra='private';},p=>{p.version=2;},p=>{p.complete=false;},p=>{p.stale=true;},
  p=>{p.observedAt='2026-02-30T00:00:00.000Z';},p=>{p.observedAt='0000-12-02T07:00:00.000Z';},
  p=>{p.observedAt='2026-12-02T07:00:00.001Z';},p=>{p.observedAt='2026-12-02T06:30:00.000Z';},p=>{p.rawSql='private';}];
 for(const change of changes){const body=payload();change(body);assert.throws(()=>projection(body));}
 for(const patch of [{phase:'cold'},{status:503},{bodySha256:''},{responseBytes:0},{responseBytes:262145},{capturedAt:'December 2 2026'}])
  assert.throws(()=>checkedJapanChassisReliabilityDirectory(payload(),{phase:'first',status:200,bodySha256:'e'.repeat(64),responseBytes:100,capturedAt:at,...patch}));
});

test('pure admission binds all identities, health, order, freshness and exact first/warm evidence',()=>{
 const report=acceptedReport(),binding={runtimeSha:release,nonceSha256:hash(nonce),oracleSha256:oracleHash,generationManifestSha256:generation,startedAt:at,finishedAt:at};
 assert.equal(japanChassisReliabilityLiveAcceptancePassed(report),true);assert.equal(japanChassisReliabilityLiveAcceptancePassed(report,binding),true);
 const changes=[r=>{r.kind='another';},r=>{r.codeScope='other';},r=>{r.runtimeSha='';},r=>{r.nonceSha256=nonce;},r=>{r.oracleSha256='';},
  r=>{r.generationManifestSha256='';},r=>{r.passed=false;},r=>{r.readOnly=false;},r=>{r.responseSubstitution=true;},
  r=>{r.productionMutations=1;},r=>{r.directSupplierApiRequests=1;},r=>{r.publicRequests=5;},r=>{r.publicRequests=3;},r=>{r.redirectResponses=1;},
  r=>{r.checks.warmMatches=false;},r=>{r.checks.scope='all-models';},r=>{r.checks.health[0].releaseSha='f'.repeat(40);},
  r=>{r.checks.health[1].calculationVersion='e'.repeat(64);},r=>{r.checks.health.reverse();},r=>{r.checks.health[0].status=301;},
  r=>{r.checks.health[1].bodySha256='';},r=>{r.checks.directory.pop();},r=>{r.checks.directory.reverse();},
  r=>{r.checks.directory[1].codesCount++;},r=>{r.checks.directory[1].codesSha256='e'.repeat(64);},r=>{r.checks.directory[1].observedAt='2026-12-02T06:56:00.000Z';},
  r=>{r.checks.directory[1].responseBytes=262145;},r=>{r.checks.directory[0].codesCount=5001;},r=>{r.checks.directory[0].codesCount=0;},
  r=>{r.checks.directory[0].stale=true;},r=>{r.checks.directory[0].complete=false;},r=>{r.checks.directory[0].rawCodes=['JF1'];},
  r=>{r.checks.directory[0].requiredCodePresent=false;},r=>{delete r.checks.directory[0].requiredCodePresent;},
  r=>{r.startedAt='2026-12-02T07:00:00.001Z';},r=>{r.finishedAt='2026-12-02T07:02:05.001Z';},
  r=>{r.checks.health[0].capturedAt='2026-12-02T06:59:59.000Z';},r=>{r.checks.directory[1].capturedAt='2026-12-02T07:00:00.001Z';},
  r=>{r.nonce=nonce;},r=>{r.error={code:'ignored'};}];
 for(const change of changes){const candidate=copy(report);change(candidate);assert.equal(japanChassisReliabilityLiveAcceptancePassed(candidate),false,change.toString());}
 for(const key of ['runtimeSha','nonceSha256','oracleSha256','generationManifestSha256'])assert.equal(japanChassisReliabilityLiveAcceptancePassed(report,{...binding,[key]:'f'.repeat(key==='runtimeSha'?40:64)}),false);
 assert.equal(japanChassisReliabilityLiveAcceptancePassed(report,{}),false);
 assert.equal(japanChassisReliabilityLiveAcceptancePassed(report,{...binding,sourceUrl:'private'}),false);
 const expired=acceptedReport();for(const row of expired.checks.directory)row.observedAt='2026-12-02T06:30:00.000Z';
 assert.equal(japanChassisReliabilityLiveAcceptancePassed(expired),false);
});

test('release binding hashes only a valid nonce and preserves the known generation authority',()=>{
 const oracle={version:1,runtimeSha:release,expectedGeneration:'gen_china_42_1',generationManifestSha256:generation};
 assert.deepEqual(japanChassisReliabilityLiveReleaseBinding(oracle,release,nonce),{runtimeSha:release,nonceSha256:hash(nonce),generationManifestSha256:generation});
 for(const args of [[{...oracle,runtimeSha:'e'.repeat(40)},release,nonce],[{...oracle,expectedGeneration:'other'},release,nonce],
  [{...oracle,generationManifestSha256:'bad'},release,nonce],[oracle,release,'invalid-private'],[oracle,'private',nonce]])
  assert.throws(()=>japanChassisReliabilityLiveReleaseBinding(...args));
});

test('observer issues exactly four anonymous public GETs and never exposes body values or source URLs',async t=>{
 const setup=await fixture(t),calls=[],codes={...payload(),observedAt:new Date(Date.now()-1000).toISOString()};
 const fetcher=async(url,options)=>{calls.push({url,options});return response(url.endsWith('/api/health')?{...health(),privateInternal:'not-exported'}:codes);};
 const report=await runJapanChassisReliabilityLive({...setup,fetcher});assert.equal(japanChassisReliabilityLiveAcceptancePassed(report),true);
 assert.deepEqual(calls.map(call=>call.url),['https://avtocena.com/api/health',
  'https://avtocena.com/api/catalog/source-chassis?market=japan&make=Honda&model=FIT',
  'https://avtocena.com/api/catalog/source-chassis?market=japan&make=Honda&model=FIT','https://avtocena.com/api/health']);
 for(const {options}of calls){assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.deepEqual(options.headers,{Accept:'application/json'});assert.ok(options.signal instanceof AbortSignal);}
 assert.equal(report.oracleSha256,hash(await fs.readFile(setup.oraclePath)));assert.equal(report.nonceSha256,hash(nonce));
 assert.equal(report.checks.directory[0].codesSha256,report.checks.directory[1].codesSha256);
 const raw=await fs.readFile(setup.outputFile,'utf8');assert.deepEqual(JSON.parse(raw),report);
 assert.doesNotMatch(raw,/not-exported|DBA-JF1|JF2|JF3|https:|source-chassis/);assert.equal(raw.includes(nonce),false);
 assert.equal((await fs.stat(setup.outputFile)).mode&0o777,0o600);
 await assert.rejects(()=>runJapanChassisReliabilityLive({...setup,fetcher}),error=>error.code==='EEXIST');assert.equal(calls.length,4,'existing evidence prevents even the initial health read');
});

test('invalid preconditions record a bounded failure before any public request and redact invalid values',async t=>{
 const setup=await fixture(t);let calls=0;const fetcher=async()=>{calls++;throw Error('unreachable');};
 const report=await runJapanChassisReliabilityLive({...setup,releaseSha:'private-release-value',nonce:'private-nonce-value',fetcher});
 assert.equal(report.passed,false);assert.equal(report.publicRequests,0);assert.equal(calls,0);assert.equal(report.runtimeSha,null);
 assert.deepEqual(report.error,{stage:'preconditions',code:'arguments',timeout:false});
 assert.doesNotMatch(await fs.readFile(setup.outputFile,'utf8'),/private-/);
 const other=path.join(setup.directory,'wrong-oracle.json');await fs.writeFile(other,JSON.stringify({...setup.oracle,runtimeSha:'e'.repeat(40)}));
 const wrong=await runJapanChassisReliabilityLive({...setup,oraclePath:other,outputFile:path.join(setup.directory,'wrong.json'),fetcher});
 assert.equal(wrong.error.code,'oracle_binding');assert.equal(calls,0);
});

test('redirect and status failures are not followed or retried and cannot supply successful evidence',async t=>{
 for(const status of [301,302,307,308,403,503]){
  const setup=await fixture(t);let calls=0;
  const report=await runJapanChassisReliabilityLive({...setup,fetcher:async()=>{calls++;return response({},status,{location:'https://private.invalid/secret'});}});
  assert.equal(calls,1);assert.equal(report.publicRequests,1);assert.equal(report.passed,false);assert.equal(japanChassisReliabilityLiveAcceptancePassed(report),false);
  assert.equal(report.redirectResponses,status<400?1:0);assert.doesNotMatch(JSON.stringify(report),/private.invalid|secret/);
 }
});

const sourceFailure=(patch={})=>({error:'directory_unavailable',reason:'invalid_response',privateBody:'private-do-not-publish',sourceReceipt:{
 version:1,requestId:'12345678-1234-1234-1234-123456789abc',queryHash:'e'.repeat(64),table:'stats',kind:'chassis',page:1,pageSize:500,
 startedAt:'2026-12-02T13:18:36.258Z',finishedAt:'2026-12-02T13:18:36.583Z',stage:'supplier',supplierAttempted:true,
 outcome:'unavailable',reason:'invalid_response',chassisFailure:{version:1,code:'count_type',rawRows:34,processedRows:17},
 rawSql:'select private secret',clientIp:'192.0.2.17',...patch}});

test('actual non-200 directory response retains safe status and exact finite parser evidence without retry',async t=>{
 const setup=await fixture(t),body=sourceFailure();let calls=0;
 const report=await runJapanChassisReliabilityLive({...setup,fetcher:async()=>{calls++;return calls===1?response(health()):response(body,503);}});
 assert.equal(calls,2);assert.equal(report.publicRequests,2);assert.equal(report.passed,false);
 assert.equal(report.error.stage,'directory_first');assert.equal(report.error.code,'response_status');assert.equal(report.error.timeout,false);
 const evidence=report.error.response;assert.equal(evidence.siteStatus,503);assert.equal(evidence.bodyState,'complete');assert.equal(evidence.bodyComplete,true);
 assert.equal(evidence.inspectedBytes,Buffer.byteLength(JSON.stringify(body)));assert.equal(evidence.bodySha256,hash(JSON.stringify(body)));
 assert.equal(evidence.reason,'invalid_response');assert.equal(evidence.sourceReceipt.queryHash,'e'.repeat(64));
 assert.deepEqual(evidence.sourceReceipt.chassisFailure,{version:1,code:'count_type',rawRows:34,processedRows:17});
 assert.equal(evidence.sourceReceipt.kind,'chassis');assert.equal(evidence.sourceReceipt.pageSize,500);
 assert.doesNotMatch(JSON.stringify(report),/private|secret|192\.0\.2|12345678-1234|rawSql|clientIp|source-chassis/);
 assert.equal(japanChassisReliabilityLiveAcceptancePassed(report),false);
 const fabricated=acceptedReport();fabricated.error=report.error;assert.equal(japanChassisReliabilityLiveAcceptancePassed(fabricated),false);
 await assert.rejects(()=>runJapanChassisReliabilityLive({...setup,fetcher:async()=>{calls++;throw Error('must not call');}}),e=>e.code==='EEXIST');
 assert.equal(calls,2);
});

test('failed response projects dependency receipts honestly and rejects fabricated optional parser metadata',async t=>{
 const changes=[
  {kind:'models',pageSize:500}, {supplierAttempted:false,stage:'queue'}, {stage:'cooldown'},
  {chassisFailure:{version:1,code:'private enum',rawRows:34,processedRows:0}},
  {chassisFailure:{version:1,code:'count_type',rawRows:34,processedRows:34}},
  {chassisFailure:{version:1,code:'count_type',rawRows:501,processedRows:0}},
  {chassisFailure:{version:1,code:'group_repeated',rawRows:34,processedRows:0}},
  {chassisFailure:{version:1,code:'count_type',rawRows:34,processedRows:1,rawValue:'private'}},
 ];
 for(const patch of changes){
  const setup=await fixture(t);let calls=0;const body=sourceFailure(patch);
  const report=await runJapanChassisReliabilityLive({...setup,fetcher:async()=>++calls===1?response(health()):response(body,503)});
  assert.equal(calls,2);assert.equal(report.error.code,'response_status');assert.equal(report.error.response.siteStatus,503);
  assert.equal(report.error.response.sourceReceipt.kind,patch.kind||'chassis');
  assert.equal(report.error.response.sourceReceipt.chassisFailure,undefined);assert.doesNotMatch(JSON.stringify(report),/private|rawValue/);
 }
 for(const patch of [{queryHash:'private query'}, {requestId:'private request'}, {pageSize:499}, {outcome:'fresh'}, {reason:'private reason'},
  {finishedAt:'2026-12-02T13:18:35.000Z'}, {page:true}, {table:'main'}]){
  const setup=await fixture(t);let calls=0;
  const report=await runJapanChassisReliabilityLive({...setup,fetcher:async()=>++calls===1?response(health()):response(sourceFailure(patch),503)});
  assert.equal(report.error.response.sourceReceipt,undefined);assert.equal(report.error.response.reason,'invalid_response');
  assert.doesNotMatch(JSON.stringify(report),/private query|private reason|private request/);
 }
});

test('failed body inspection stays bounded and cannot replace an observed HTTP error with a parser or timeout error',async t=>{
 const modes=['non-json','invalid-json','declared-size','stream-size','read-limit','read-error','length-mismatch','stalled'];
 for(const mode of modes){
  const setup=await fixture(t);let calls=0,cancelled=false;
  const fetcher=async()=>{
   if(++calls===1)return response(health());
   if(mode==='non-json')return response('private markup',502,{'content-type':'text/html'});
   if(mode==='invalid-json')return response('private malformed payload',503);
   if(mode==='declared-size')return response('private oversized',503,{'content-length':'8193'});
   if(mode==='length-mismatch')return response('{}',503,{'content-length':'3'});
   return new Response(new ReadableStream({
    start(controller){
     if(mode==='stream-size')controller.enqueue(new Uint8Array(8193));
     if(mode==='read-limit')for(let i=0;i<33;i++)controller.enqueue(new Uint8Array(0));
     if(mode==='read-error')controller.error(Error('private read error'));
    },cancel(){cancelled=true;return mode==='stalled'?new Promise(()=>{}):undefined;},
   }),{status:503,headers:{'content-type':'application/json'}});
  };
  const report=await runJapanChassisReliabilityLive({...setup,fetcher});
  assert.equal(calls,2,mode);assert.equal(report.error.code,'response_status',mode);assert.equal(report.error.timeout,false,mode);
  assert.equal(report.error.response.siteStatus,mode==='non-json'?502:503,mode);assert.equal(report.passed,false,mode);
  assert.ok(report.error.response.inspectedBytes<=8192,mode);assert.equal(report.error.response.reason,undefined,mode);
  const expected={'non-json':'not_json','invalid-json':'invalid_json','declared-size':'declared_size_rejected','stream-size':'byte_limit',
   'read-limit':'read_limit','read-error':'read_error','length-mismatch':'length_mismatch','stalled':'time_limit'}[mode];
  assert.equal(report.error.response.bodyState,expected,mode);assert.doesNotMatch(JSON.stringify(report),/private|markup|oversized/);
  if(['stream-size','read-limit','stalled'].includes(mode))assert.equal(cancelled,true,mode);
  if(mode!=='invalid-json')assert.equal(report.error.response.bodySha256,undefined,mode);
 }
});

test('health changes, stale names, partial directories and changed warm answers fail closed within the read budget',async t=>{
 const modes=['health-before','health-after','stale','partial','warm-codes','warm-time'];
 for(const mode of modes){
  const setup=await fixture(t);let calls=0;const codes={...payload(),observedAt:new Date(Date.now()-1000).toISOString()};
  const report=await runJapanChassisReliabilityLive({...setup,fetcher:async url=>{
   calls++;
   if(url.endsWith('/api/health'))return response({...health(),...(mode==='health-before'&&calls===1||mode==='health-after'&&calls===4?{releaseSha:'e'.repeat(40)}:{})});
   return response({...codes,...(mode==='stale'?{stale:true}:mode==='partial'?{complete:false}:calls===3&&mode==='warm-codes'?{codes:['JF1']}:calls===3&&mode==='warm-time'?{observedAt:new Date(Date.now()-2000).toISOString()}:{})});
  }});
  assert.equal(report.passed,false,mode);assert.equal(japanChassisReliabilityLiveAcceptancePassed(report),false);assert.ok(calls<=4);
  assert.equal(calls,mode==='health-before'?1:mode==='health-after'?4:['stale','partial'].includes(mode)?2:3);
 }
});

test('response bytes are bounded while streaming and malformed/network failures remain sanitized',async t=>{
 for(const mode of ['length','stream','json','type','network','timeout']){
  const setup=await fixture(t);let calls=0,cancelled=false;
  const report=await runJapanChassisReliabilityLive({...setup,fetcher:async()=>{
   calls++;
   if(mode==='network')throw Error('https://private.invalid/source?secret=private');
   if(mode==='timeout')throw new DOMException('private timeout detail','TimeoutError');
   if(mode==='length')return response('{}',200,{'content-length':String(64*1024+1)});
   if(mode==='type')return response(health(),200,{'content-type':'text/html'});
   if(mode==='json')return response('private malformed body');
   return new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array(64*1024+1));},cancel(){cancelled=true;}}),{headers:{'content-type':'application/json'}});
  }});
  assert.equal(report.passed,false);assert.equal(calls,1);assert.equal(report.error.timeout,mode==='timeout');
  assert.doesNotMatch(JSON.stringify(report),/private.invalid|secret=|private timeout|private malformed/);if(mode==='stream')assert.equal(cancelled,true);
 }
});

test('independent Python and JS admission agree on source binding, four-read scope, freshness and boundary mutations',t=>{
 const cases=[];
 const binding={runtimeSha:release,nonceSha256:hash(nonce),oracleSha256:oracleHash,generationManifestSha256:generation};
 const add=(name,change=()=>{},expected=false,changeBinding)=>{
  const row={name,report:acceptedReport(),binding:copy(binding),expected};change(row.report);changeBinding?.(row.binding);cases.push(row);
 };
 add('valid exact identities',()=>{},true);
 add('valid external time window',()=>{},true,b=>Object.assign(b,{startedAt:at,finishedAt:at}));
 add('valid ISO without milliseconds',r=>{
  r.startedAt=r.finishedAt=at.replace('.000Z','Z');
  for(const row of [...r.checks.health,...r.checks.directory])row.capturedAt=at.replace('.000Z','Z');
  for(const row of r.checks.directory)row.observedAt=sourceAt.replace('.000Z','Z');
 },true);
 add('maximum finite observation deadline',r=>{r.finishedAt='2026-12-02T07:02:05.000Z';},true);
 add('source one millisecond inside freshness',r=>{for(const row of r.checks.directory)row.observedAt='2026-12-02T06:30:00.001Z';},true);
 add('directory bounds are inclusive',r=>{for(const row of r.checks.directory){row.responseBytes=256*1024;row.codesCount=5000;}},true);
 const changes=[
  ['unknown root field',r=>{r.rawNonce=nonce;}],['old kind',r=>{r.kind='japan-mini-related-count-live-v1';}],
  ['version bool',r=>{r.version=true;}],['wrong code scope',r=>{r.codeScope='all-markets';}],['bad runtime',r=>{r.runtimeSha='short';}],
  ['raw nonce field value',r=>{r.nonceSha256=nonce;}],['invalid oracle hash',r=>{r.oracleSha256='D'.repeat(64);}],
  ['unknown generation',r=>{r.generationManifestSha256='';}],['false passed',r=>{r.passed=false;}],['readonly numeric',r=>{r.readOnly=1;}],
  ['substituted response',r=>{r.responseSubstitution=true;}],['mutated source',r=>{r.productionMutations=1;}],
  ['boolean zero mutation',r=>{r.productionMutations=false;}],['direct supplier API',r=>{r.directSupplierApiRequests=1;}],
  ['fifth request',r=>{r.publicRequests=5;}],['missing final request',r=>{r.publicRequests=3;}],
  ['redirect followed',r=>{r.redirectResponses=1;}],['boolean redirect count',r=>{r.redirectResponses=false;}],
  ['missing warm confirmation',r=>{r.checks.warmMatches=false;}],['different model scope',r=>{r.checks.scope='japan-all-chassis';}],
  ['missing final health',r=>{r.checks.health.pop();}],['swapped health phases',r=>{r.checks.health.reverse();}],
  ['different runtime after',r=>{r.checks.health[1].releaseSha='e'.repeat(40);}],
  ['different calculation',r=>{r.checks.health[0].calculationVersion='e'.repeat(64);}],
  ['health redirect',r=>{r.checks.health[0].status=302;}],['missing health hash',r=>{r.checks.health[1].bodySha256='';}],
  ['missing second names',r=>{r.checks.directory.pop();}],['duplicated first phase',r=>{r.checks.directory[1].phase='first';}],
  ['cold phase unsupported',r=>{r.checks.directory[0].phase='cold';}],['names unknown fields',r=>{r.checks.directory[0].codes=['JF1'];}],
  ['names request failed',r=>{r.checks.directory[0].status=503;}],['names empty bytes',r=>{r.checks.directory[0].responseBytes=0;}],
  ['names bytes overflow',r=>{r.checks.directory[0].responseBytes=262145;}],['names fractional bytes',r=>{r.checks.directory[0].responseBytes=100.5;}],
  ['names bool count',r=>{r.checks.directory[0].codesCount=true;}],['empty codes',r=>{r.checks.directory[0].codesCount=0;}],
  ['codes overflow',r=>{r.checks.directory[0].codesCount=5001;}],['different warm count',r=>{r.checks.directory[1].codesCount++;}],
  ['different warm codes',r=>{r.checks.directory[1].codesSha256='f'.repeat(64);}],
  ['different warm observation',r=>{r.checks.directory[1].observedAt='2026-12-02T06:55:00.001Z';}],
  ['stale names',r=>{r.checks.directory[0].stale=true;}],['incomplete names',r=>{r.checks.directory[0].complete=false;}],
  ['required GS6 missing',r=>{r.checks.directory[0].requiredCodePresent=false;}],
  ['required GS6 proof absent',r=>{delete r.checks.directory[0].requiredCodePresent;}],
  ['freshness boundary',r=>{for(const row of r.checks.directory)row.observedAt='2026-12-02T06:30:00.000Z';}],
  ['future source',r=>{for(const row of r.checks.directory)row.observedAt='2026-12-02T07:00:00.001Z';}],
  ['invalid leap calendar',r=>{for(const row of r.checks.directory)row.observedAt='2026-02-30T06:55:00.000Z';}],
  ['zero year',r=>{r.startedAt='0000-12-02T07:00:00.000Z';}],['nonISO capture',r=>{r.checks.health[0].capturedAt='December 2 2026';}],
  ['negative observation interval',r=>{r.startedAt='2026-12-02T07:00:00.001Z';}],
  ['deadline overrun',r=>{r.finishedAt='2026-12-02T07:02:05.001Z';}],
  ['before health precedes run',r=>{r.checks.health[0].capturedAt='2026-12-02T06:59:59.999Z';}],
  ['warm after final capture',r=>{r.checks.directory[1].capturedAt='2026-12-02T07:00:00.001Z';}],
  ['failed report sidecar',r=>{r.error={code:'failed'};}],
 ];
 for(const [name,change]of changes)add(name,change);
 for(const key of Object.keys(binding))add('binding '+key,()=>{},false,b=>{b[key]='e'.repeat(key==='runtimeSha'?40:64);});
 add('binding missing nonce',()=>{},false,b=>{delete b.nonceSha256;});
 add('binding unknown fields',()=>{},false,b=>{b.url='https://private.invalid';});
 add('binding window starts late',()=>{},false,b=>{b.startedAt='2026-12-02T07:00:00.001Z';});
 add('binding window ends early',()=>{},false,b=>{b.finishedAt='2026-12-02T06:59:59.999Z';});
 add('binding invalid calendar',()=>{},false,b=>{b.startedAt='2026-02-30T00:00:00.000Z';});
 for(const row of cases)assert.equal(japanChassisReliabilityLiveAcceptancePassed(row.report,row.binding),row.expected,row.name);
 const host=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
 const source=String.raw`import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
def forbidden(*args,**kwargs):raise AssertionError('external I/O forbidden')
h.socket.socket=forbidden;h.subprocess.run=forbidden;h.health=forbidden;h.command=forbidden;h.docker=forbidden
cases=json.load(sys.stdin)
for case in cases:
 actual=h.japan_chassis_reliability_live_acceptance_passed(case['report'],case['binding'])
 assert actual is case['expected'],case['name']
print(json.dumps({'cases':len(cases),'allAgreed':True}))`;
 const child=spawnSync('python3',['-I','-B','-c',source,host],{input:JSON.stringify(cases),encoding:'utf8',timeout:20000});
 assert.equal(child.status,0,child.stderr);assert.deepEqual(JSON.parse(child.stdout),{cases:cases.length,allAgreed:true});
 t.diagnostic(`${cases.length} positive and mutation cases agree between JS and Python`);
});
