import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {readChinaLivePublicationPair} from '../scripts/catalog-next/china-live-publication-pair.mjs';

const sha=(digit,length=64)=>digit.repeat(length);
function generation(runId,digit,sourceObservedAt,sourceCursor){
  return {generationId:'gen_china_'+runId+'_1',generationManifestSha256:sha(digit),
    receiptSha256:sha(runId==='18'?'c':'d'),sourceDescriptorSha256:sha('e'),
    runtimeSha:sha('f',40),sourceObservedAt,sourceCursor,rows:250_000,
    owner:{runId,attempt:'1',revision:sha('a',40)}};
}
const pair={version:1,kind:'china-live-publication-pair-v1',market:'china',webReleaseSha:sha('a',40),
  webImageId:'sha256:'+sha('d'),observedAt:'2026-12-28T12:01:05.000Z',
  active:generation('18','a','2026-12-28T09:00:00.000Z',102),
  rollback:generation('17','b','2026-12-27T09:00:00.000Z',101),deletionPermitted:false};
const expected={generationId:pair.active.generationId,manifest:pair.active.generationManifestSha256};
const marker=value=>'CHINA_PUBLICATION_PAIR '+JSON.stringify(value);
const reject=(value,plan=expected)=>{
 const observed=readChinaLivePublicationPair(marker(value),plan);
 assert.equal(observed.status,'unavailable');
 assert.equal(observed.deletionPermitted,false);
 assert.equal('active' in observed,false);
};
test('binds both generations to the checked live switch without granting deletion authority',()=>{
  assert.deepEqual(readChinaLivePublicationPair('PUBLISHED\n'+marker(pair)+'\nLOCAL_RETIREMENT_DEFERRED\n',expected),
    {...pair,status:'observed'});
});
test('requires exact producer bindings, an older different rollback and one safe marker',()=>{
  reject(pair,{...expected,manifest:sha('e')});
  reject({...pair,rollback:pair.active});
  reject({...pair,rollback:{...pair.rollback,sourceCursor:103}});
  reject({...pair,rollback:{...pair.rollback,sourceObservedAt:'2026-12-29T09:00:00.000Z'}});
  reject({...pair,rollback:{...pair.rollback,owner:{...pair.rollback.owner,attempt:'2'}}});
  reject({...pair,deletionPermitted:true});
  reject({...pair,webReleaseSha:[pair.webReleaseSha]});
  reject({...pair,rollback:{...pair.rollback,receiptSha256:[pair.rollback.receiptSha256]}});
  reject({...pair,unknown:'not-a-contract-field'});
  assert.equal(readChinaLivePublicationPair(marker(pair)+'\n'+marker(pair),expected).reason,'invalid_binding');
  assert.equal(readChinaLivePublicationPair('ALREADY LIVE',expected).reason,'missing_receipt');
  assert.equal(readChinaLivePublicationPair('CHINA_PUBLICATION_PAIR_UNAVAILABLE predecessor_reference',expected).reason,'predecessor_reference');
});
test('a normal no-op does not emit a new witness, and publish logs propagate host failure',async()=>{
 const host=await readFile(new URL('../scripts/catalog-next/china-live.py',import.meta.url),'utf8');
 const workflow=await readFile(new URL('../.github/workflows/catalog-next-china-daily.yml',import.meta.url),'utf8');
 const locked=host.indexOf('fcntl.flock(change,fcntl.LOCK_EX)');
 const idempotent=host.indexOf("print('ALREADY LIVE'");
 const verify=host.indexOf('verify(None)',host.indexOf('switched=True'));
 const receipt=host.indexOf("print('CHINA_PUBLICATION_PAIR '");
 const drain=host.indexOf('\ntime.sleep(60)\n');
 assert.ok(locked>=0&&locked<idempotent&&idempotent<verify&&verify<receipt&&receipt<drain);
 assert.match(workflow,/set -o pipefail\n\s+bash scripts\/catalog-next\/china-live\.sh publish[^\n]+\| tee/);
 assert.match(workflow,/catalog-next-china-live-pair\.json/);
});
