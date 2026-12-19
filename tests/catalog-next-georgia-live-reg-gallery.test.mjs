import {AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {georgiaGallerySourceGuard,createGalleryHostCaptureRequest,GEORGIA_GALLERY_HOST_CAPTURE_WORKERS} from '../scripts/catalog-next/georgia-gallery-host-capture-ssh.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {GeorgiaGalleryHostCaptureSession,bindFreshGeorgiaGallery,galleryHostCaptureBinding} from '../scripts/catalog-next/georgia-gallery-host-capture-ssh.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const owner={runId:'123456',attempt:'1',revision:'a'.repeat(40)};
const previous={generationId:'gen_georgia_123450_1',manifestSha256:hash('manifest'),receiptSha256:hash('receipt'),
 sourceObservedAt:'2026-12-14T10:00:00.000Z'};
const ids=['900410','951653'];
const targets=ids.map((sourceOfferId,i)=>({sourceOfferId,offerId:hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24),
 sourceUrl:'https://autopapa.ge/en/usd/'+(i?'mazda/cx-5/':'chevrolet/trailblazer/')+sourceOfferId}));
const source={kind:'georgia-provider-preserving-reference-v2',identity:owner,collectionSha256:hash('agg'),sourceCount:3,
 providerReferences:[{identity:owner,sourceId:'autopapa_georgia_open',collectionSha256:hash('fresh')}],
 sourceObservedAt:'2026-12-19T10:00:00.000Z'};
const args={owner,previous,source,ids,targets,now:'2026-12-19T11:00:00.000Z',mode:'reg-host-worker-v1'};
test('only fresh owned AutoPapa rows can bind REG, retained MyAuto stays out',()=>{
 const parent=bindFreshGeorgiaGallery(args);
 assert.equal(parent.census,2);
 for(const change of [{owner:{...owner,runId:'123457'}},{mode:'saved-source-replay-v1'},
  {now:'2026-12-21T10:00:00.000Z'},{ids:['900410','900410']},{targets:targets.slice(1)},
  {source:{...source,providerReferences:[{...source.providerReferences[0],sourceId:'myauto_georgia_list'}]}}])
  assert.throws(()=>bindFreshGeorgiaGallery({...args,...change}),/fresh_/);
 assert.throws(()=>galleryHostCaptureBinding(targets,0,{...parent}),/parent/);
 assert.throws(()=>galleryHostCaptureBinding([...targets].reverse(),0,parent),/parent/);
});
test('separate bootstrap digest is mandatory for a fresh host capture',()=>{
 const binding=galleryHostCaptureBinding(targets,0,bindFreshGeorgiaGallery(args));
 const result=spawnSync('python3',['-c',`import json,runpy,sys
b=json.load(sys.stdin)
def check(pin,allowed):
 m=runpy.run_path('scripts/catalog-next/georgia-gallery-host-capture-host.py',init_globals={'LIVE_PARENT_SHA256':pin})
 try: m['checked_binding'](b)
 except m['ObservationError']: assert not allowed
 else: assert allowed
check(None,False)
check(sys.argv[1],True)
b['parent']['runId']='123457'
check(sys.argv[1],False)`,hash(JSON.stringify(binding.parent))],{input:JSON.stringify(binding),encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
});

test('REG rechecks the original 48h limit after opening, before the next observation',async()=>{
 const parent=bindFreshGeorgiaGallery(args);
 const start=Date.parse(source.sourceObservedAt);
 let time=start+48*3600000-1,calls=0;
 const guard=georgiaGallerySourceGuard(source.sourceObservedAt,()=>new Date(time).toISOString());
 const sessions=Array.from({length:GEORGIA_GALLERY_HOST_CAPTURE_WORKERS},()=>({call(){calls++;throw Error('fixture');}}));
 const request=createGalleryHostCaptureRequest(sessions,targets,{parent,onSourceRequest:guard});
 const options={method:'GET',headers:AUTOPAPA_HEADERS,redirect:'error',credentials:'omit'};
 await assert.rejects(request(targets[0].sourceUrl,options),/fixture/);
 time++;
 await assert.rejects(request(targets[1].sourceUrl,options),/source_expired/);
 assert.equal(calls,1);
 time=start-1;assert.throws(guard,/source_expired/);
 assert.throws(()=>georgiaGallerySourceGuard('invalid',()=>args.now),/source_clock/);
});

test('four REG protocol workers bind the exact current rows and attest closure after a refusal without retry',{timeout:12000},async t=>{
 const parent=bindFreshGeorgiaGallery(args),sessions=[];
 t.after(async()=>{for(const s of sessions)if(!s.closing)s.abort();await Promise.all(sessions.map(s=>s.exited));});
 const offline=`import sys,json,hashlib,runpy
m=runpy.run_path('scripts/catalog-next/georgia-gallery-host-capture-host.py',init_globals={'LIVE_PARENT_SHA256':sys.argv[1]})
raw=sys.stdin.buffer.readline().rstrip(b'\\n')
def fixture(row):
 body=row['sourceOfferId'].encode('ascii')
 return (dict(offerId=row['offerId'],sourceOfferId=row['sourceOfferId'],requestUrl=row['sourceUrl'],
              httpStatus=403 if body==b'900410' else 200,contentType='text/html',
              bodyBytes=len(body),bodySha256=hashlib.sha256(body).hexdigest()),body)
raise SystemExit(m['serve'](sys.stdin.buffer,sys.stdout.buffer,json.loads(raw),hashlib.sha256(raw).hexdigest(),fixture))`;
 for(let i=0;i<GEORGIA_GALLERY_HOST_CAPTURE_WORKERS;i++){
  const binding=galleryHostCaptureBinding(targets,i,parent);
  const child=spawn('python3',['-I','-B','-c',offline,hash(JSON.stringify(parent))],{stdio:['pipe','pipe','pipe']});
  const session=new GeorgiaGalleryHostCaptureSession(child,binding);
  sessions.push(session);await session.write(Buffer.from(JSON.stringify(binding)+'\n'));await session.ready;
 }
 const request=createGalleryHostCaptureRequest(sessions,targets,{parent});
 const options={method:'GET',headers:AUTOPAPA_HEADERS,redirect:'error',credentials:'omit'};
 const replies=await Promise.all(targets.map(row=>request(row.sourceUrl,options)));
 assert.deepEqual(replies.map(row=>row.status),[403,200]);
 assert.deepEqual(await Promise.all(replies.map(async row=>String(await row.arrayBuffer()))),ids);
 await assert.rejects(request(targets[0].sourceUrl,options),/already_attempted/);
 await Promise.all(sessions.map(s=>s.close()));
 assert.deepEqual(await Promise.all(sessions.map(s=>s.exited)),[0,0,0,0]);
 assert.deepEqual(sessions.map(s=>s.attempted.length),[1,1,0,0]);
});

test('partial REG startup joins the failed worker and its ready peers before returning',{timeout:12000},async t=>{
 const {EventEmitter}=await import('node:events');
 const {PassThrough}=await import('node:stream');
 const {mkdtemp,rm,readdir}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {openGeorgiaGalleryHostCaptureSsh}=await import('../scripts/catalog-next/georgia-gallery-host-capture-ssh.mjs');
 const directory=await mkdtemp(join(tmpdir(),'gallery-startup-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const parent=bindFreshGeorgiaGallery(args),closed=[];
 let started=0;
 function spawnImpl(){
  const index=started++,child=Object.assign(new EventEmitter(),{
   stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough(),
   kill(){
    if(this.killed)return false;
    this.killed=true;
    setImmediate(()=>{closed.push(index);this.emit('close',null);});
    return true;
   }
  });
  child.stdin.once('data',()=>{
   const digest=hash(JSON.stringify(galleryHostCaptureBinding(targets,index,parent)));
   child.stdout.write(JSON.stringify({version:1,kind:'georgia-gallery-host-capture-ready-v1',
    bindingSha256:index===2?hash('mismatch'):digest})+'\n');
  });
  return child;
 }
 await assert.rejects(openGeorgiaGalleryHostCaptureSsh({root:process.cwd(),directory,targets,parent,
  privateKey:'test-fixture',spawnImpl}),/georgia_gallery_capture_ssh_ready/);
 assert.equal(started,3);
 assert.deepEqual(closed.sort(),[0,1,2]);
 assert.deepEqual(await readdir(directory),[]);
});

test('a response crossing the expiry boundary cannot reach the gallery journal',async()=>{
 const start=Date.parse(source.sourceObservedAt),parent=bindFreshGeorgiaGallery(args);
 let time=start+48*3600000-1,calls=0;
 const guard=georgiaGallerySourceGuard(source.sourceObservedAt,()=>new Date(time).toISOString());
 const sessions=Array.from({length:4},()=>({call(){
  time++;calls++;
  const row=targets[0],body=Buffer.from('page');
  return {offerId:row.offerId,sourceOfferId:row.sourceOfferId,requestUrl:row.sourceUrl,httpStatus:200,
   contentType:'text/html',bodyBytes:body.length,bodySha256:hash(body),body};
 }}));
 const request=createGalleryHostCaptureRequest(sessions,targets,{parent,onSourceRequest:guard,checkSource:guard});
 await assert.rejects(request(targets[0].sourceUrl,{method:'GET',headers:AUTOPAPA_HEADERS,
  redirect:'error',credentials:'omit'}),/source_expired/);
 assert.equal(calls,1);
});
