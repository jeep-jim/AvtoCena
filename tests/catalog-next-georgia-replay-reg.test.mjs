import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import {preservingFixture,preservingOpenArgs} from './helpers/georgia-preserving-source-fixture.mjs';
import {assembleGeorgiaProviderPreservingSource,enumerateGeorgiaProviderPreservingObjects} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {readGeorgiaCycleSavedSourcePlan,selectGeorgiaCycleSavedSource,replayGeorgiaCycleSavedSource} from '../scripts/catalog-next/georgia-cycle-saved-source.mjs';
import {bindReplayedGeorgiaGallery,galleryHostCaptureBinding} from '../scripts/catalog-next/georgia-gallery-host-capture-ssh.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const previous={generationId:'gen_georgia_100_1',manifestSha256:hash('previous'),receiptSha256:hash('receipt'),
 sourceObservedAt:'2026-11-20T10:00:00.000Z',pricingAsOf:'2026-11-20T11:00:00.000Z',
 sourceRoot:'catalog/market-rebuild/v1/georgia/runs/100/1/source/',runtimeSha:'e'.repeat(40),
 sourceReceiptSha256:hash('prior'),owner:{runId:'100',attempt:'1',revision:'f'.repeat(40)}};
const owner={runId:'103',attempt:'1',revision:'c'.repeat(40)};
const target=id=>({sourceOfferId:id,offerId:hash('autopapa_georgia_open:'+id).slice(0,24),
 sourceUrl:'https://autopapa.ge/en/usd/toyota/rav4/'+id});
const now='2026-12-08T05:59:59.999Z',expiry='2026-12-08T06:00:00.000Z';
async function fixture(){
 const identity={runId:'102',attempt:'1',revision:'b'.repeat(40)};
 const f=await preservingFixture({owner:identity,autoOwner:identity});
 const saved=await assembleGeorgiaProviderPreservingSource(f.args);
 const inv=await enumerateGeorgiaProviderPreservingObjects(preservingOpenArgs(f,saved));
 const sourceReference={version:2,kind:'georgia-provider-preserving-reference-v2',identity,
  collectionSha256:inv.collectionSha256,sourceObservedAt:inv.sourceObservedAt,sourceCount:inv.sourceCount,providerReferences:inv.providerReferences};
 const plan={version:1,kind:'georgia-cycle-saved-source-plan-v1',market:'georgia',previous,sourceReference,sourceDescriptorSha256:inv.sourceDescriptorSha256};
 const storage={market:'georgia',assertPrivateBucket:f.storage.assertPrivateBucket,read:async key=>{
  const data=f.provider.objects.get(key)??f.storage.objects.get(key);return {found:Boolean(data),data};
 }};
 const replay=()=>replayGeorgiaCycleSavedSource({plan,storage,assertAuthority:async()=>true});
 return {f,replay,plan,bind:(source,change={})=>bindReplayedGeorgiaGallery({owner,mode:'saved-source-replay-v1',previous,
  source,targets:[target('70001')],plan,now,...change})};
}
test('sealed replay preserves original observation, keeps MyAuto out of REG and never grants authority to JSON',async()=>{
 const {f,replay,plan,bind}=await fixture();
 assert.equal(selectGeorgiaCycleSavedSource(plan,previous,now),plan);
 assert.equal(selectGeorgiaCycleSavedSource(plan,previous,expiry),null);
 const {sourceReference:source,report}=await replay();
 assert.equal(report.sourceCount,2);assert.equal(report.providerRequests,0);assert.equal(report.sourceWrites,0);
 assert(!JSON.stringify(report).includes('70001'));
 await assert.rejects(bind(structuredClone(source)),/gallery_binding/);
 const parent=await bind(source);assert.equal(parent.sourceRunId,'102');assert.equal(parent.runId,'103');
 assert.equal(parent.census,1);assert.equal(parent.sourceDescriptorSha256,plan.sourceDescriptorSha256);
 await assert.rejects(bind(source),/gallery_binding/);
 const binding=galleryHostCaptureBinding([target('70001')],0,parent);
 const py=spawnSync('python3',['-c',`import json,runpy,sys
b=json.load(sys.stdin)
m=runpy.run_path('scripts/catalog-next/georgia-gallery-host-capture-host.py',init_globals={'LIVE_PARENT_SHA256':sys.argv[1]})
m['checked_binding'](b)
b['parent']['sourceDescriptorSha256']='a'*64
try: m['checked_binding'](b)
except m['ObservationError']: pass
else: raise AssertionError('modified replay')`,hash(JSON.stringify(parent))],{input:JSON.stringify(binding),encoding:'utf8'});
 assert.equal(py.status,0,py.stderr);assert.equal(f.requests(),1);
});
test('wrong predecessor, mixed provider, stale source and post-replay plan changes fail closed',async()=>{
 const {replay,bind,plan}=await fixture();
 for(const change of [{now:expiry},{previous:{...previous,receiptSha256:hash('other')}},
  {targets:[target('123456')]},{targets:[target('70001'),target('123456')]},
  {plan:{...plan,sourceDescriptorSha256:hash('other')}},{owner:plan.sourceReference.identity}]){
  await assert.rejects(bind((await replay()).sourceReference,change),/gallery_binding|fresh_census|replay_source|saved_source_predecessor/);
 }
});
test('an altered saved page stops replay before any gallery transport can open',async()=>{
 const {f,replay}=await fixture();
 const key=[...f.provider.objects.keys()].find(k=>k.includes('/raw/'));assert.ok(key);
 f.provider.objects.get(key)[0]^=1;
 await assert.rejects(replay(),/replay_failed/);
 assert.equal(f.requests(),1);
});

test('reviewed replay uses only the complete #45 census and the original 48-hour window',async()=>{
 const plan=await readGeorgiaCycleSavedSourcePlan(process.cwd());
 const src=plan.sourceReference;
 assert.deepEqual(src.identity,{"runId":"50406916203","attempt":"1","revision":"9310d057f623bd12db2f6a171424ef32a384fffc"});
 assert.equal(src.sourceCount,14558);
 assert.equal(src.sourceObservedAt,'2026-12-19T16:41:11.210Z');
 assert.equal(src.collectionSha256,'c331441d461b53339a61646b619fcc7bbf0a0506003183c6feb8bc19c97ad928');
 assert.equal(plan.sourceDescriptorSha256,'199b99366f82f6fd249571d0ee8c542c1b78a59e7084f80717612d75bdf39a6b');
 assert.equal(src.providerReferences.length,1);
 assert.equal(src.providerReferences[0].collectionSha256,'c3f49186c71d0a0d9a5ac0978aaae8d72e0891a3554a788916010e4d729f33d6');
 assert.equal(plan.previous.generationId,'gen_georgia_48038561152_1');
 assert.equal(plan.previous.manifestSha256,'c5aa0c8249240956aa98834e4269f8e98819af5538cac8ad8eef03e3890583c6');
 const before='2026-12-21T16:41:11.209Z';
 assert.equal(selectGeorgiaCycleSavedSource(plan,plan.previous,before),plan);
 assert.equal(selectGeorgiaCycleSavedSource(plan,plan.previous,'2026-12-21T16:41:11.210Z'),null);
 assert.equal(selectGeorgiaCycleSavedSource(plan,{...plan.previous,sourceObservedAt:src.sourceObservedAt},before),null);
 assert.throws(()=>selectGeorgiaCycleSavedSource(plan,{...plan.previous,manifestSha256:hash('replaced')},before),/predecessor/);
});
