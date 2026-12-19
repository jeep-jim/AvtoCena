import test from 'node:test';
import assert from 'node:assert/strict';
import {orderGeorgiaGalleryRefresh} from '../scripts/catalog-next/georgia-retained-gallery.mjs';
import {createGeorgiaPresentationRequest} from '../scripts/catalog-next/georgia-presentation-request.mjs';
import {readGeorgiaCycleSavedSourcePlan,selectGeorgiaCycleSavedSource} from '../scripts/catalog-next/georgia-cycle-saved-source.mjs';

test('changed covers precede new offers and verified unchanged candidates without losing rows',()=>{
 const row=(id,image=id)=>({id,sourceId:'autopapa_georgia_open',sourceOfferId:id,
  cardImageUrl:'https://autopapa.ge/system/car/photos/000/001/002/'+image+'.jpg'});
 const other={...row(7),sourceId:'myauto_georgia_list'};
 const before=[row(1),row(2),row(3),row(4)];
 const input=[row(1),row(5),other,row(2,22),row(6),row(3),{...row(4),sourceOfferId:44}];
 const original=structuredClone(input);
 const result=orderGeorgiaGalleryRefresh(before,input);
 assert.deepEqual(result.map(r=>r.id),[2,5,6,4,1,7,3]);
 assert.deepEqual(input,original);
 for(const item of input)assert.equal(result.filter(r=>r===item).length,1);
});

test('reviewed checkpoint expires at 48 hours even after failed attempts',async()=>{
 const plan=await readGeorgiaCycleSavedSourcePlan(process.cwd());
 assert.ok(plan);
 const at=offset=>new Date(Date.parse(plan.sourceReference.sourceObservedAt)+offset).toISOString();
 const ttl=48*3600000;
 assert.equal(selectGeorgiaCycleSavedSource(plan,plan.previous,at(ttl-1)),plan);
 assert.equal(selectGeorgiaCycleSavedSource(plan,plan.previous,at(ttl)),null);
 assert.equal(selectGeorgiaCycleSavedSource(plan,{...plan.previous,sourceObservedAt:at(0)},at(1)),null);
 assert.throws(()=>selectGeorgiaCycleSavedSource(plan,plan.previous,at(-1)),/clock/);
 assert.throws(()=>selectGeorgiaCycleSavedSource(plan,{...plan.previous,manifestSha256:'a'.repeat(64)},at(1)),/predecessor/);
});

test('gallery report counts responses without retries, identifiers or bodies',async()=>{
 const report={galleryRequests:0,historicalFxRequests:0},error=Error('private');
 const statuses=[200,401,403,429,404,410,502,null];
 let calls=0;
 const request=createGeorgiaPresentationRequest({report,sourceCount:8,unchanged:async()=>{},assertAuthority:async()=>{},
  request:async()=>{const status=statuses[calls++];if(!status)throw error;return {status};}});
 for(let i=0;i<8;i++){
  const pending=request('https://autopapa.ge/en/usd/chevrolet/trailblazer/'+(900410+i),
   {method:'GET',credentials:'omit',redirect:'error'});
  if(i===7)await assert.rejects(pending,e=>e===error);
  else assert.equal((await pending).status,statuses[i]);
 }
 assert.equal(calls,8);
 assert.deepEqual(report,{galleryRequests:8,historicalFxRequests:0,
  galleryHttp:{ok:1,unauthorized:1,forbidden:1,rateLimited:1,gone:2,other:1,transport:1}});
});

test('JS and REG accept the same pinned census and reject a changed digest offline',async()=>{
 const {spawnSync}=await import('node:child_process');
 const {createHash}=await import('node:crypto');
 const {galleryHostCaptureBinding}=await import('../scripts/catalog-next/georgia-gallery-host-capture-ssh.mjs');
 const parent={"generationId":"gen_georgia_48038561152_1","manifestSha256":"c5aa0c8249240956aa98834e4269f8e98819af5538cac8ad8eef03e3890583c6","collectionSha256":"3a810530b43a340604397d9c4280d9eeffb255727a6c45cbae8f8e145f97735a"};
 const targets=Array.from({length:14558},(_,i)=>{
  const sourceOfferId=String(900410+i);
  return {sourceOfferId,offerId:createHash('sha256').update('autopapa_georgia_open:'+sourceOfferId).digest('hex').slice(0,24),
   sourceUrl:'https://autopapa.ge/en/usd/chevrolet/trailblazer/'+sourceOfferId};
 });
 assert.throws(()=>galleryHostCaptureBinding(targets.slice(1),0,parent),/parent/);
 assert.throws(()=>galleryHostCaptureBinding(targets,0,{...parent,collectionSha256:'0'.repeat(64)}),/parent/);
 const binding=galleryHostCaptureBinding(targets,0,parent);
 const result=spawnSync('python3',['-c',`import json,runpy,sys
m=runpy.run_path('scripts/catalog-next/georgia-gallery-host-capture-host.py')
b=json.load(sys.stdin)
m['checked_binding'](b)
b['parent']['collectionSha256']='0'*64
try: m['checked_binding'](b)
except m['ObservationError']: pass
else: raise AssertionError('unbound parent')
`],{input:JSON.stringify(binding),encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
});
