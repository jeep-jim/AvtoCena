import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {japanDriveResponsePhaseTimings,readJapanDriveLiveJson,japanDriveApiUrl} from '../scripts/catalog-next/japan-drive-live.mjs';
import {japanDriveLiveAcceptancePassed} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {driveLive,binding,plan} from './helpers/japan-drive-page-fill-europe-fixture.mjs';

const names=['catalog-total','query-resolution','count','supplier-read','editorial-read','enrichment-sum','pricing'];
const empty=status=>({status,phases:{}});
const response=raw=>({headers:new Headers({'server-timing':raw})});

test('only the seven emitted phase names and numeric durations survive Fetch and Playwright headers',()=>{
 const phases=Object.fromEntries(names.map((name,i)=>[name,i?i*12.5:0]));
 const raw=names.map(name=>`${name};dur=${phases[name].toFixed(1)}`).join(', ')+', private-unknown;dur=999';
 for(const value of [response(raw),{headers:()=>({'server-timing':raw})}])
  assert.deepEqual(japanDriveResponsePhaseTimings(value),{status:'recorded',phases});
 assert.deepEqual(japanDriveResponsePhaseTimings(response('pricing;dur=4.5')),{status:'recorded',phases:{pricing:4.5}});
 assert.deepEqual(japanDriveResponsePhaseTimings(response('private-unknown;dur=999')),empty('absent'));
 assert.equal(JSON.stringify(japanDriveResponsePhaseTimings(response(raw))).includes('private-unknown'),false);
});

test('missing headers and older limited header mocks remain honestly absent without accessing a body',()=>{
 const unavailable={get headers(){throw Error('PRIVATE_HEADER_DETAIL');}};
 const values=[null,{},unavailable,{headers:{}},{headers:()=>({})},{headers:{get:()=>undefined}},
  {headers:{get:()=>{throw Error('PRIVATE_HEADER_DETAIL');}}},{headers:{get:()=>'application/json'}},response('')];
 for(const value of values)assert.deepEqual(japanDriveResponsePhaseTimings(value),empty('absent'));
 let bodyReads=0;
 assert.deepEqual(japanDriveResponsePhaseTimings({headers:new Headers(),get body(){bodyReads++;throw Error('body must not be read');}}),empty('absent'));
 assert.equal(bodyReads,0);
});

test('known malformed, duplicate or oversized metrics are invalid and never export raw descriptions',()=>{
 const marker='PRIVATE_HEADER_DESCRIPTION';
 const invalid=['pricing;dur=-1','pricing;dur=NaN','pricing;dur=Infinity','pricing;dur=1e3','pricing',
  'pricing;dur=1, pricing;dur=2','pricing;dur=9007199254740992',`pricing;dur=1;desc="${marker}"`,
  `unknown;desc="ignored, pricing;dur=99"`,'x'.repeat(8193),Array.from({length:33},()=> 'unknown;dur=0').join(',')];
 for(const raw of invalid){
  const actual=japanDriveResponsePhaseTimings({headers:{get:()=>raw}});
  assert.deepEqual(actual,empty('invalid'));assert.equal(JSON.stringify(actual).includes(marker),false);
 }
 assert.deepEqual(japanDriveResponsePhaseTimings({headers:{get:()=>42}}),empty('invalid'));
});

test('the same existing AWD request supplies optional timing without retries or acceptance changes',async()=>{
 let calls=0;const samples=[],body={ok:true};
 const fetcher=headers=>async(_url,options)=>{
  calls++;assert.equal(options.method,'GET');assert.equal(options.body,undefined);assert.equal(options.headers,undefined);
  return {status:200,headers,body:(async function*(){yield Buffer.from(JSON.stringify(body));})()};
 };
 const request=(headers,extra={})=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),{
  deadline:Date.now()+90000,requestOrdinal:2,fetcher:fetcher(headers),observePhaseTiming:value=>samples.push(value),...extra});
 const recorded=new Headers({'content-type':'application/json','server-timing':'supplier-read;dur=12.3, pricing;dur=2.0'});
 assert.deepEqual(await request(recorded),body);
 const oldMock={get:name=>{if(name==='content-type')return 'application/json';throw Error('unsupported mock header');}};
 assert.deepEqual(await request(oldMock),body);
 assert.deepEqual(samples,[{status:'recorded',phases:{'supplier-read':12.3,pricing:2}},empty('absent')]);
 assert.deepEqual(await request(recorded,{observePhaseTiming:()=>{throw Error('observation cannot reject functional result');}}),body);
 const original=Error('japan_drive_live_classification');
 await assert.rejects(request(recorded,{check:()=>{throw original;}}),error=>error===original);
 assert.equal(samples.length,2);assert.equal(calls,4);
});

test('existing JS and Python whole-report validators accept optional timing and retain functional count guards',()=>{
 const original=driveLive(),observed=structuredClone(original);
 observed.phaseTimings={unit:'ms',samples:[{label:'initial_awd_api',...empty('absent')},
  {label:'append_awd_api',...japanDriveResponsePhaseTimings(response('catalog-total;dur=9.5, enrichment-sum;dur=25.0, pricing;dur=2.0'))}]};
 const bad=structuredClone(observed);bad.queries[0].total=24;
 const reports=[original,observed,bad],expected=[true,true,false];
 assert.deepEqual(reports.map(value=>japanDriveLiveAcceptancePassed(value,binding)),expected);
 assert.deepEqual(observed.interactionTimings,original.interactionTimings);
 const code=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);print(json.dumps([bool(m.japan_drive_live_passed(x,v['plan'],v['oracle'])) for x in v['reports']]))`;
 const result=spawnSync('python3',['-I','-B','-c',code,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',timeout:20000,input:JSON.stringify({plan:{...plan,...binding},oracle:binding.oracleSha256,reports}),maxBuffer:16384});
 assert.equal(result.status,0,result.stderr||result.stdout);assert.deepEqual(JSON.parse(result.stdout),expected);
});
