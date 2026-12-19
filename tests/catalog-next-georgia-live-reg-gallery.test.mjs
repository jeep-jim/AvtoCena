import {AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {georgiaGallerySourceGuard,createGalleryHostCaptureRequest,GEORGIA_GALLERY_HOST_CAPTURE_WORKERS} from '../scripts/catalog-next/georgia-gallery-host-capture-ssh.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {bindFreshGeorgiaGallery,galleryHostCaptureBinding} from '../scripts/catalog-next/georgia-gallery-host-capture-ssh.mjs';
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
