import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import path from 'node:path';
import {ajesSourceCacheSql} from '../apps/web/lib/catalog/ajes-query';

import {resolveAjesQueryModels} from '../apps/web/lib/catalog/ajes-model-resolution';

test('chassis choices stay within the selected family while general discovery still matches fragments',async()=>{
 const rows=async()=>({models:['FIT','FIT SHUTTLE','FITNESS','N BOX'].map(model=>({model}))});
 const input={make:'HONDA',model:'FIT'};
 const discover=async()=>resolveAjesQueryModels(input,rows);
 const before=await discover();
 assert.ok(before.query.model?.split('|').includes('FITNESS'));
 const picked=await resolveAjesQueryModels(input,rows,undefined,'chassis');
 assert.equal(picked.query.model,'FIT');
 assert.equal((picked.query as any).modelFamilies,'FIT');
 assert.deepEqual(await discover(),before);
});

const require=createRequire(import.meta.url);
const fixtureIp='203.0.113.21';
const fixturePassword='route-only-fixture-password';
type Kind='makes'|'models'|'chassis'|'count';
type Mode='fresh'|'quarantined'|'refused'|'malformed'|'models-refused'|'models-unavailable'|'empty-zero'|'empty-positive';
type Saved=Map<string,any>;
const clone=(value:any)=>JSON.parse(JSON.stringify(value));
const request=(make='Honda',model='FIT',extras:Record<string,string>={})=>new Request('https://catalog.fixture.invalid/api/catalog/source-chassis?'+
 new URLSearchParams({market:'japan',make,model,...extras}));
const classify=(sql:string):Kind=>{
 if(sql.startsWith('select kuzov, count(*) from stats where '))return 'chassis';
 if(sql.startsWith('select count(*) from stats where '))return 'count';
 if(sql.startsWith('select marka_name, model_name, count(*) from stats where '))return 'models';
 if(sql.startsWith('select marka_name, count(*) from stats where '))return 'makes';
 throw Error('unexpected_fixture_projection');
};

let bundle:Promise<string>|undefined;
function compiledRoute(){
 return bundle??= (async()=>{
  const runtime=path.resolve('apps/web/lib/catalog/ajes-client.ts');
  const stubs:Record<string,string>={
   'server-only':'',
   'next/server':'export const NextResponse={json:(value,init)=>Response.json(value,init)};',
   'next/headers':"const state=globalThis.__chassisComposedRoute;export const headers=async()=>{state.headerReads++;return new Headers({'x-real-ip':state.ip});};export const cookies=()=>{throw Error('anonymous_chassis_route_must_not_read_cookies');};",
   './collection-controls':"const state=globalThis.__chassisComposedRoute;export class CollectionDisabledError extends Error{};export const assertCollectionEnabled=async id=>{if(id!=='ajes_japan_feed')throw Error('unexpected_fixture_collection');state.collectionReads++;};",
   './ajes-runtime':`import {createAjesClient} from ${JSON.stringify(runtime)};const state=globalThis.__chassisComposedRoute;export const ajesClient=createAjesClient(state.dependencies);`,
  };
  const built=await build({entryPoints:['apps/web/app/api/catalog/source-chassis/route.ts'],bundle:true,platform:'node',format:'cjs',
   packages:'external',write:false,metafile:true,tsconfig:'apps/web/tsconfig.json',plugins:[{name:'chassis-external-adapters-only',setup(b){
    b.onResolve({filter:/.*/},args=>args.path in stubs?{path:args.path,namespace:'fixture'}
     // The standalone React 18 package has no cache export. Use the actual
     // React shipped with installed Next, without replacing cache/resolvers.
     :args.path==='react'?{path:require.resolve('next/dist/compiled/react'),external:true}:undefined);
    b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],resolveDir:process.cwd()}));
   }}]});
  // The catalogue/resolvers/parser are the real bundled modules. In particular,
  // do not replace readAjesChassis as the smaller route contract test does.
  for(const file of ['app/api/catalog/source-chassis/route.ts','lib/catalog/ajes-catalog.ts','lib/catalog/ajes-public.ts',
   'lib/catalog/ajes-make-resolution.ts','lib/catalog/ajes-model-resolution.ts','lib/catalog/ajes-client.ts',
   'lib/catalog/ajes-chassis-directory.ts','lib/catalog/ajes-chassis-protocol.ts','lib/catalog/ajes-chassis-parser.ts']){
   assert.ok(Object.keys(built.metafile!.inputs).some(input=>input.endsWith('apps/web/'+file)),file);
  }
  return built.outputFiles[0].text;
 })();
}

async function fixture(mode:Mode='fresh',saved:Saved=new Map()){
 // Hypothetical raw aggregate shapes, not captured FIT production responses.
 // Only transport/framework/storage adapters are injected into the real route.
 const state={ip:fixtureIp,mode,headerReads:0,collectionReads:0,credentialReads:0,enabledReads:0,
  calls:[] as Array<{kind:Kind;sql:string;ip:string}>,reservations:[] as string[],saved,dependencies:{} as any};
 state.dependencies={password:()=>{state.credentialReads++;return fixturePassword;},assertEnabled:async(table:string)=>{
  assert.equal(table,'stats');state.enabledReads++;
 },endpoint:()=> 'https://source.fixture.invalid/api/',reserve:async(table:string,kind:string)=>{
  assert.equal(table,'stats');assert.ok(['makes','models','chassis','count'].includes(kind));state.reservations.push(kind);
 },readQuery:async(sql:string)=>saved.has(sql)?clone(saved.get(sql)):null,saveQuery:async(sql:string,value:any)=>{saved.set(sql,clone(value));},
 fetcher:async(url:URL|string)=>{
  const query=new URL(String(url)),sql=query.searchParams.get('sql')!,kind=classify(sql),ip=query.searchParams.get('ip')!;
  assert.equal(query.origin,'https://source.fixture.invalid');assert.equal(query.searchParams.get('code'),fixturePassword);
  assert.equal(ip,fixtureIp);assert.doesNotMatch(sql,/select \*/);assert.ok(state.calls.length<8,'bounded aggregate fixture');
  state.calls.push({kind,sql,ip});
  if(kind==='makes')return Response.json([{MARKA_NAME:'HONDA',TAG1:'14'},{MARKA_NAME:'TOYOTA',TAG1:'2'}]);
  if(kind==='models'){
   assert.ok(sql.includes("marka_name='HONDA'"));
   if(mode==='models-refused')return new Response('bot');
   if(mode==='models-unavailable')return new Response('temporarily unavailable',{status:503});
   return Response.json([{MARKA_NAME:'HONDA',MODEL_NAME:'FIT',TAG2:'5'},{MARKA_NAME:'HONDA',MODEL_NAME:'FIT SHUTTLE',TAG2:'2'},
    {MARKA_NAME:'HONDA',MODEL_NAME:'FITNESS',TAG2:'1'},{MARKA_NAME:'HONDA',MODEL_NAME:'N BOX',TAG2:'6'}]);
  }
  // Earlier admission exclusions legitimately mention other brands. Check the
  // requested selection clause, without weakening or rewriting those guards.
  const scope=sql.slice(sql.lastIndexOf(" and marka_name='HONDA'"));
  assert.ok(scope.startsWith(" and marka_name='HONDA'"));assert.ok(scope.includes("'FIT'"));assert.doesNotMatch(scope,/'FITNESS'|'N BOX'|'TOYOTA'/);
  if(kind==='count')return Response.json([{TAG0:mode==='empty-zero'?'0':'2'}]);
  if(mode==='refused')return new Response('bot');
  if(mode==='malformed')return Response.json([{KUZOV:'GS6',TAG1:'2'},{KUZOV:{unexpected:'synthetic-private-shape'},TAG1:'1'}]);
  if(mode==='quarantined')return Response.json([{KUZOV:'GS6',TAG1:'2'},{KUZOV:123,TAG1:'1'},
   {KUZOV:true,TAG1:'3'},{KUZOV:'synthetic#private',TAG1:'4'},{KUZOV:' GS6 ',TAG1:'5'}]);
  if(mode==='empty-zero'||mode==='empty-positive')return Response.json([]);
  return Response.json([{KUZOV:null,TAG1:'1'},{KUZOV:'',TAG1:'2'},{KUZOV:'GS6',TAG1:'3'},{KUZOV:' GS6 ',TAG1:'4'}]);
 }};
 const source=await compiledRoute();(globalThis as any).__chassisComposedRoute=state;
 const module={exports:{} as {GET:(request:Request)=>Promise<Response>}};
 try{new Function('require','module','exports',source)(require,module,module.exports);}
 finally{delete (globalThis as any).__chassisComposedRoute;}
 return {...state,state,GET:module.exports.GET};
}

test('composed chassis route resolves FIT, Fit and trimmed selection through actual directories and shared client',async()=>{
 const {GET,state}=await fixture();
 const started=Date.now();let observation='';
 for(const [make,model] of [['Honda','FIT'],['HONDA','Fit'],[' Honda ',' FIT ']]){
  const response=await GET(request(make,model,{city:'FixtureCity',budget:'123',table:'main',yearFrom:'2020'}));
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  const body=await response.json();assert.deepEqual(Object.keys(body).sort(),['codes','complete','observedAt','stale','version']);
  assert.equal(body.version,1);assert.deepEqual(body.codes,['GS6']);assert.equal(body.complete,true);assert.equal(body.stale,false);
  assert.ok(Date.parse(body.observedAt)>=started&&Date.parse(body.observedAt)<=Date.now());
  if(observation)assert.equal(body.observedAt,observation);else observation=body.observedAt;
 }
 assert.deepEqual(state.calls.map(call=>call.kind),['makes','models','chassis']);
 assert.deepEqual(state.reservations,['makes','models','chassis']);
 const chassis=state.calls.find(call=>call.kind==='chassis')!;
 assert.ok(chassis.sql.includes("model_name like 'FIT %'"));assert.match(chassis.sql,/year>=2008/);
 assert.doesNotMatch(chassis.sql,/FixtureCity|budget|year>=2020/);
 await new Promise<void>(resolve=>setImmediate(resolve));
 const saved=state.saved.get(ajesSourceCacheSql(chassis.sql));
 assert.equal(saved.received,4);assert.equal(saved.chassis.length,4);assert.equal(saved.rejected,0);
 assert.equal(saved.observedAt,observation);assert.ok(state.collectionReads>0);assert.ok(state.enabledReads>0);
});

test('composed chassis route rejects other markets, Green and invalid selection before any source or credentials',async()=>{
 const {GET,state}=await fixture();
 for(const value of [request('Honda','FIT',{market:'china'}),request('Honda','FIT',{market:'korea'}),
  request('Honda','FIT',{stock:'green'}),request('Honda',''),request('','FIT'),request('Honda',"FIT' OR 1=1")]){
  const response=await GET(value);assert.equal(response.status,400);assert.equal(response.headers.get('cache-control'),'no-store');
 }
 assert.equal(state.calls.length,0);assert.equal(state.credentialReads,0);assert.equal(state.collectionReads,0);
 assert.equal(state.headerReads,0);assert.equal(state.enabledReads,0);assert.equal(state.saved.size,0);
});

test('composed chassis route preserves sanitized source refusal and malformed-page errors without LIST recovery',async()=>{
 for(const [mode,reason] of [['refused','visitor_restricted'],['malformed','invalid_response']] as const){
  const {GET,state}=await fixture(mode);const response=await GET(request());
  assert.equal(response.status,503);const body=await response.json();assert.equal(body.reason,reason);
  assert.equal(body.sourceReceipt.kind,'chassis');assert.equal(body.sourceReceipt.page,1);assert.equal(body.sourceReceipt.pageSize,500);
  assert.equal(body.sourceReceipt.stage,'supplier');assert.equal(body.sourceReceipt.supplierAttempted,true);assert.equal(body.sourceReceipt.outcome,'unavailable');
  if(mode==='malformed')assert.deepEqual(body.sourceReceipt.chassisFailure,{version:1,code:'code_type',rawRows:2,processedRows:1});
  else assert.equal('chassisFailure' in body.sourceReceipt,false);
  const serialized=JSON.stringify(body);
  for(const privateValue of [fixturePassword,fixtureIp,'source.fixture.invalid','select kuzov','bot'])assert.ok(!serialized.includes(privateValue));
  assert.deepEqual(state.calls.map(call=>call.kind),['makes','models','chassis']);
  await new Promise<void>(resolve=>setImmediate(resolve));
  assert.ok(![...state.saved.values()].some(value=>Array.isArray(value.chassis)));
 }
});

test('composed chassis route retains valid FIT choices beside unselectable scalars and reuses their exact saved page',async()=>{
 const initial=await fixture('quarantined'),response=await initial.GET(request());
 assert.equal(response.status,200);const body=await response.json();
 assert.deepEqual(body.codes,['GS6']);assert.equal(body.complete,true);assert.equal(body.stale,false);
 assert.deepEqual(Object.keys(body).sort(),['codes','complete','observedAt','stale','version']);
 assert.deepEqual(initial.state.calls.map(call=>call.kind),['makes','models','chassis']);
 await new Promise<void>(resolve=>setImmediate(resolve));
 const chassis=initial.state.calls.find(call=>call.kind==='chassis')!;
 const saved=initial.state.saved.get(ajesSourceCacheSql(chassis.sql));
 assert.equal(saved.received,5);assert.equal(saved.chassis.length,5);assert.equal(saved.rejected,0);
 assert.equal(saved.chassis.filter((row:any)=>row.sourceCodeSha256).length,3);
 assert.ok(!JSON.stringify(saved).includes('synthetic#private'));
 const restored=await fixture('refused',new Map([...initial.state.saved].map(([key,value])=>[key,clone(value)])));
 const cached=await restored.GET(request('HONDA','Fit'));
 assert.equal(cached.status,200);assert.deepEqual(await cached.json(),body);
 assert.equal(restored.state.calls.length,0);assert.equal(restored.state.reservations.length,0);
});

test('composed chassis route keeps the independent exact-scope COUNT proof for a truly empty first page',async()=>{
 for(const mode of ['empty-zero','empty-positive'] as const){
  const {GET,state}=await fixture(mode),response=await GET(request());const body=await response.json();
  assert.deepEqual(state.calls.map(call=>call.kind),['makes','models','chassis','count']);
  const chassis=state.calls.find(call=>call.kind==='chassis')!.sql,count=state.calls.find(call=>call.kind==='count')!.sql;
  assert.equal(chassis.split(' where ')[1].split(' group by ')[0],count.split(' where ')[1]);
  if(mode==='empty-zero'){
   assert.equal(response.status,200);assert.deepEqual(body.codes,[]);assert.equal(body.complete,true);assert.equal(body.stale,false);
   await new Promise<void>(resolve=>setImmediate(resolve));
   assert.equal(state.saved.get(ajesSourceCacheSql(chassis)).emptyPageEvidence.countTotal,0);
  }else{
   assert.equal(response.status,503);assert.equal(body.reason,'empty_response');assert.equal(body.sourceReceipt.kind,'chassis');
   assert.equal(body.sourceReceipt.stage,'empty_verification');
  }
 }
});

test('composed chassis route reuses only its exact saved page after refusal and preserves the old observation as stale',async()=>{
 const initial=await fixture();assert.equal((await initial.GET(request())).status,200);
 await new Promise<void>(resolve=>setImmediate(resolve));
 const saved:Saved=new Map([...initial.state.saved].map(([key,value])=>[key,clone(value)]));
 const originalAt=new Date(Date.now()-3_600_000).toISOString();
 for(const value of saved.values())if(Array.isArray(value.chassis))value.observedAt=originalAt;
 const {GET,state}=await fixture('refused',saved),response=await GET(request());
 assert.equal(response.status,200);const body=await response.json();
 assert.deepEqual(body.codes,['GS6']);assert.equal(body.stale,true);assert.equal(body.complete,false);assert.equal(body.observedAt,originalAt);
 assert.deepEqual(state.calls.map(call=>call.kind),['chassis']);assert.deepEqual(state.reservations,['chassis']);
});

test('composed chassis route labels fresh chassis codes incomplete when optional model metadata was unavailable',async()=>{
 const {GET,state}=await fixture('models-unavailable'),response=await GET(request());
 assert.equal(response.status,200);const body=await response.json();
 assert.deepEqual(body.codes,['GS6']);assert.equal(body.stale,true);assert.equal(body.complete,false);
 assert.ok(Number.isFinite(Date.parse(body.observedAt)));
 assert.deepEqual(state.calls.map(call=>call.kind),['makes','models','chassis']);
});

test('composed chassis route preserves visitor-wide refusal cooldown instead of bypassing it through chassis metadata',async()=>{
 const {GET,state}=await fixture('models-refused'),response=await GET(request());
 assert.equal(response.status,503);const body=await response.json();assert.equal(body.reason,'visitor_restricted');
 assert.equal(body.sourceReceipt.kind,'chassis');assert.equal(body.sourceReceipt.supplierAttempted,false);
 assert.equal(body.sourceReceipt.stage,'cooldown');assert.equal(body.sourceReceipt.outcome,'unavailable');
 assert.deepEqual(state.calls.map(call=>call.kind),['makes','models']);
});
