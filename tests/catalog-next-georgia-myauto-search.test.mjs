import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import fs from 'node:fs/promises';
import {readFileSync,statSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {MYAUTO_SEARCH_OBSERVATION_SOURCE as SOURCE,collectMyAutoSearchObservation,openMyAutoSearchObservation} from '../scripts/catalog-next/georgia-myauto-search-observation.mjs';
import {analyzeMyAutoSearchPageStructure} from '../scripts/catalog-next/georgia-myauto-search-structure.mjs';
import {MyAutoSearchObservationSshSession,createMyAutoSearchObservationRequest,openMyAutoSearchObservationSsh} from '../scripts/catalog-next/georgia-myauto-search-ssh.mjs';

export const MYAUTO_SEARCH_HTML=`<!doctype html><html><body>
<form action="/en/s" method="get"><select name="year_from"><option value="">Any</option><option selected value="2015">2015</option><option value="2020">2020</option></select></form>
<div class="cars-list"><div class="car-item"><a href="/en/pr/71352619/for-sale-toyota-camry">PRIVATE_TITLE</a>
<span class="year">2015</span><span class="price">$ 16,921</span><span class="engine">2.5 L Petrol</span><img src="https://static.tnet.ge/PRIVATE_PHOTO.jpg"><i __proto__="PRIVATE_PROTO"></i></div>
<div class="car-item"><a href="/en/pr/71352620/for-sale-honda-fit">PRIVATE_OTHER</a><span class="year">2014</span><span class="price">Unknown</span></div></div>
<nav class="pagination"><span aria-current="page" class="active">1</span><a rel="next" href="/en/s?year_from=2015&amp;page=2">Next</a><a class="last" href="/en/s?year_from=2015&amp;page=319">319</a></nav>
<script>globalThis.myAutoScriptRan=true;const fake='<a href="/en/pr/91352619/private">PRIVATE_SCRIPT</a>';</script></body></html>`;
const hash=v=>createHash('sha256').update(v).digest('hex'),identity={runId:'947',attempt:'1',revision:'a'.repeat(40)};
export function myAutoSearchStorage(){
 const root=parserSourceRoot('georgia',identity),objects=new Map(),events=[];let tick=Date.parse('2026-12-05T18:00:00.000Z');
 return {identity,root,objects,events,now:()=>new Date(tick++).toISOString(),assertAuthority:async()=>true,
  storage:{root,assertPrivateBucket:async()=>{events.push('private');},read:async key=>{events.push('read:'+key);return objects.get(key)??null;},
   create:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);events.push('create:'+key);objects.set(key,Buffer.from(bytes));}}};
}
const response=(body=MYAUTO_SEARCH_HTML,status=200,locations=[])=>({status,url:SOURCE.url,redirected:false,headers:new Headers({'content-type':'text/html'}),
 locationValues:locations,arrayBuffer:async()=>Buffer.from(body)});
const options=()=>({method:'GET',headers:SOURCE.headers,redirect:'manual',credentials:'omit',cache:'no-store'});
const frame=(value,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(value)+'\n'),body]);
export async function myAutoSearchSession({body=MYAUTO_SEARCH_HTML,status=200,locations=[],onCommand=()=>{}}={}){
 const child=new EventEmitter(),commands=[];child.stdout=new PassThrough();child.stderr=new PassThrough();
 child.stdin=new Writable({write(chunk,encoding,done){done();queueMicrotask(()=>{const command=JSON.parse(chunk);commands.push(command);onCommand(command);
  if(command.method==='close'){child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedSources:commands.some(row=>row.method==='observe')?[SOURCE.sourceId]:[]}}));return;}
  const raw=Buffer.from(body),metadata={sourceId:SOURCE.sourceId,httpStatus:status,contentType:'text/html',locations,bodyBytes:raw.length,bodySha256:hash(raw)};
  const bytes=frame({id:command.id,ok:true,result:metadata},raw);for(let i=0;i<bytes.length;i+=7)child.stdout.write(bytes.subarray(i,i+7));});},
 final(done){done();queueMicrotask(()=>child.emit('close',0));}});child.kill=()=>queueMicrotask(()=>child.emit('close',1));
 const session=new MyAutoSearchObservationSshSession(child);child.stdout.write(frame({version:1,kind:'georgia-myauto-search-host-ready-v1'}));await session.ready;
 return {session,commands,child};
}
test('search structure reports canonical count, selected 2015 and usable DOM/pager descriptors without private rows or script execution',()=>{
 const result=analyzeMyAutoSearchPageStructure({bytes:Buffer.from(MYAUTO_SEARCH_HTML),url:SOURCE.url});
 assert.equal(result.canonicalIds,2);assert.equal(result.canonicalAnchors,2);assert.deepEqual(result.boundaryShapes,[{tag:'div',classes:['car-item'],count:2}]);
 assert.equal(result.yearControls[0].available2015,true);assert.deepEqual(result.yearControls[0].currentNumbers,[2015]);
 assert.equal(result.fieldShapes.find(row=>row.classes.includes('year')).fourDigitYearText,2);
 const next=result.navigation.find(row=>row.rel.includes('next'));assert.equal(next.target.numericParameters.page[0],2);assert.equal(next.target.exactTargetScope,true);
 assert.equal(result.sourceCompleteness,false);assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|71352619|16921|91352619/);
 assert.equal(globalThis.myAutoScriptRan,undefined);assert.equal(Object.prototype.PRIVATE_PROTO,undefined);
});
test('unknown active year and foreign/private navigation remain evidence only and never become a complete inventory',()=>{
 const html=MYAUTO_SEARCH_HTML.replace('selected value="2015"','value="2015"').replace('year_from=2015&amp;page=2','year_from=2020&amp;page=2');
 const result=analyzeMyAutoSearchPageStructure({bytes:Buffer.from(html),url:SOURCE.url});assert.deepEqual(result.yearControls[0].currentNumbers,[]);
 assert.equal(result.navigation.find(row=>row.rel.includes('next')).target.exactTargetScope,false);
 assert.equal(result.sourceCompleteness,false);
});
test('one exact observed form GET is retained and read back before analysis; reopening reconciles the saved report',async()=>{
 const f=myAutoSearchStorage();let requests=0;const request=async(url,opts)=>{requests++;assert.equal(url,SOURCE.url);assert.equal(opts.redirect,'manual');
  assert.equal(opts.credentials,'omit');assert.deepEqual([...new Headers(opts.headers)],[...new Headers(SOURCE.headers)]);return response();};
 const saved=await collectMyAutoSearchObservation({...f,request});assert.equal(requests,1);assert.equal(f.objects.size,4);assert.equal(saved.observations[0].canonicalIdCount,2);
 const rawKey=f.root+'raw/myauto-list/1.bin',receiptKey=f.root+'response-receipts/myauto-list/1.json';
 assert.ok(f.events.indexOf('read:'+rawKey)>f.events.indexOf('create:'+rawKey));assert.ok(f.events.indexOf('create:'+receiptKey)>f.events.indexOf('read:'+rawKey));
 assert.deepEqual(await openMyAutoSearchObservation({...f,expectedCollection:saved.collection}),saved);assert.doesNotMatch(JSON.stringify(saved),/PRIVATE_|71352619/);
 assert.deepEqual(f.objects.get(rawKey),Buffer.from(MYAUTO_SEARCH_HTML));
});
test('first redirects, refusals, unavailable responses and empty/invalid markup remain retained diagnostic observations, with no follow or empty-market claim',async()=>{
 for(const [status,body,locations,expected]of [[301,'PRIVATE_REDIRECT',['https://myauto.ge/en/s/?year_from=2015'],'redirect_not_followed'],
  [403,'PRIVATE_DENIED',[],'access_refused'],[503,'PRIVATE_503',[],'http_error'],[200,'',[],'search_structure_unrecognized'],[200,Buffer.from([255]),[],'invalid_utf8']]){
  const f=myAutoSearchStorage();let count=0;const saved=await collectMyAutoSearchObservation({...f,request:async()=>{count++;return response(body,status,locations);}});
  assert.equal(count,1);assert.equal(saved.observations[0].status,expected);assert.equal(saved.sourceCompleteness,false);
  assert.deepEqual(f.objects.get(f.root+'raw/myauto-list/1.bin'),Buffer.from(body));assert.doesNotMatch(JSON.stringify(saved),/PRIVATE_/);
  if(status===301)assert.deepEqual(saved.observations[0].redirect,{locationCount:1,canonicalTarget:'https://myauto.ge/en/s/?year_from=2015',followed:false});
 }
});
test('wrong immutable body, raw mutation and repeated invocation stop without another source request or successful replay',async()=>{
 const f=myAutoSearchStorage();let count=0;const request=async()=>{count++;return response();};
 const saved=await collectMyAutoSearchObservation({...f,request});await assert.rejects(collectMyAutoSearchObservation({...f,request}),/invocation_exists/);assert.equal(count,1);
 f.objects.set(f.root+'raw/myauto-list/1.bin',Buffer.from('changed'));
 await assert.rejects(openMyAutoSearchObservation({...f,expectedCollection:saved.collection}),/raw_changed/);
 const g=myAutoSearchStorage(),create=g.storage.create;g.storage.create=async(key,bytes,condition)=>{await create(key,bytes,condition);if(key.endsWith('.bin'))g.objects.set(key,Buffer.from('changed'));};
 await assert.rejects(collectMyAutoSearchObservation({...g,request}),/immutable_readback/);assert.equal(g.objects.has(g.root+'collection.json'),false);
});
test('owner and private bucket gates precede the only request, and lost write acknowledgement settles by exact readback',async()=>{
 for(const mode of ['owner','private']){const f=myAutoSearchStorage();let n=0;
  if(mode==='owner')f.assertAuthority=async()=>false;else f.storage.assertPrivateBucket=async()=>{throw Error('PRIVATE_ACL');};
  await assert.rejects(collectMyAutoSearchObservation({...f,request:async()=>{n++;return response();}}),/source|authority|private/);assert.equal(n,0);}
 const f=myAutoSearchStorage(),create=f.storage.create;f.storage.create=async(...args)=>{await create(...args);throw Error('lost ack');};
 const saved=await collectMyAutoSearchObservation({...f,request:async()=>response()});assert.equal(saved.observations[0].httpStatus,200);assert.equal(f.objects.size,4);
});
test('fixed host SSH framing binds exact binary body and private Location metadata, with one source attempt only',async()=>{
 const f=await myAutoSearchSession({body:Buffer.from([255,0,10]),status:301,locations:['https://myauto.ge/en/s/?year_from=2015']});
 const request=createMyAutoSearchObservationRequest(f.session),r=await request(SOURCE.url,options());assert.deepEqual(Buffer.from(await r.arrayBuffer()),Buffer.from([255,0,10]));
 assert.equal(r.redirected,false);assert.deepEqual(r.locationValues,['https://myauto.ge/en/s/?year_from=2015']);
 await assert.rejects(request(SOURCE.url,options()),/already_attempted/);await assert.rejects(f.session.call('observe','autopapa_georgia_open'),/method/);
 await f.session.close();assert.deepEqual(f.commands.map(row=>row.method),['observe','close']);
});
test('search SSH adapter cannot submit another year, another path, another host, credentials or a following redirect',async()=>{
 const f=await myAutoSearchSession(),request=createMyAutoSearchObservationRequest(f.session);
 for(const [url,opts]of [[SOURCE.url.replace('2015','2020'),options()],[SOURCE.url.replace('/en/s','/en/main'),options()],
  ['https://evil.invalid',options()],[SOURCE.url,{...options(),headers:{...SOURCE.headers,cookie:'PRIVATE'}}],
  [SOURCE.url,{...options(),redirect:'follow'}],[SOURCE.url,{...options(),credentials:'include'}]])await assert.rejects(request(url,opts),/scope|headers/);
 assert.equal(f.commands.length,0);await f.session.close();
});
test('accepted host pin, exact Python bytes, isolated process environment and ephemeral key compose in the actual SSH launcher',async()=>{
 const root=process.cwd(),directory=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-search-ssh-test-'));let key,program;const commands=[];
 try{const session=await openMyAutoSearchObservationSsh({root,directory,privateKey:'PRIVATE_TEST_KEY',spawnImpl:(binary,args,options)=>{
  assert.equal(binary,'/usr/bin/ssh');assert.deepEqual(options.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});assert.ok(args.includes('root@151.248.113.177'));
  for(const option of ['StrictHostKeyChecking=yes','IdentitiesOnly=yes','ForwardAgent=no','ClearAllForwardings=yes','UpdateHostKeys=no'])assert.ok(args.includes(option));
  key=args[args.indexOf('-i')+1];assert.equal(statSync(key).mode&0o777,0o600);assert.equal(readFileSync(key,'utf8'),'PRIVATE_TEST_KEY\n');
  assert.doesNotMatch(JSON.stringify(args),/PRIVATE_TEST_KEY/);const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();let first=true;
  child.stdin=new Writable({write(chunk,encoding,done){done();queueMicrotask(()=>{
   if(first){first=false;program=Buffer.from(chunk);assert.deepEqual(program,readFileSync(path.join(root,'scripts/catalog-next/georgia-myauto-search-host.py')));
    assert.ok(args.at(-1).includes(hash(program)));child.stdout.write(frame({version:1,kind:'georgia-myauto-search-host-ready-v1'}));return;}
   const command=JSON.parse(chunk);commands.push(command);child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedSources:[]}}));
  });},final(done){done();queueMicrotask(()=>child.emit('close',0));}});child.kill=()=>queueMicrotask(()=>child.emit('close',1));return child;
 }});await assert.rejects(fs.stat(key),{code:'ENOENT'});await session.close();assert.ok(program.length>0);assert.deepEqual(commands.map(row=>row.method),['close']);
 }finally{await fs.rm(directory,{recursive:true,force:true});}
});
