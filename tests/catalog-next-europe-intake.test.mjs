import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {EUROPE_SOURCE_SCOPE,EUROPE_SOURCE_SCOPE_SHA256,createEuropeSourceIdentity,
  europeSourceBytes,readEuropeSourceJson,europeSourceDigest,europeSourceKey,
  validateEuropeSourceIdentity,validateEuropeSourceScope} from '../scripts/catalog-next/europe-contract.mjs';
import {collectEuropeSource,verifyEuropeSavedSource} from '../scripts/catalog-next/europe-intake.mjs';
import {IDENTITY,START,DEADLINE,SYNTHETIC_PAGES,PRIVATE_CANARY,europeFixture,
  PROTECTED_KEYS} from './fixtures/catalog-next-europe-source-fixture.mjs';

const nativeFetch=globalThis.fetch;let accidentalNetwork=0;
globalThis.fetch=()=>{accidentalNetwork++;throw Error('offline_network_forbidden');};
test.after(()=>{globalThis.fetch=nativeFetch;assert.equal(accidentalNetwork,0);});
const clone=value=>structuredClone(value);
const noComplete=f=>assert.equal(f.objects.has(f.key('complete')),false);
const rejected=async(action,code)=>{
  await assert.rejects(action,error=>{
    assert.equal(error.message,code);assert.equal(error.message.includes(PRIVATE_CANARY),false);return true;
  });
};
async function pauseAfterFirst() {
  const f=europeFixture();
  f.hooks.afterCreate=key=>{if(key===f.key('receipt',1))f.setTime(DEADLINE);};
  const paused=await collectEuropeSource(f.options());
  f.hooks.afterCreate=null;
  return {f,paused};
}

test('v2 explicitly binds EUROPE / mobile.de with no year or inventory cutoff',()=>{
  assert.deepEqual(validateEuropeSourceScope({...EUROPE_SOURCE_SCOPE}),{
    platform:'mobilede',endpoint:'offers'});
  assert.equal(EUROPE_SOURCE_SCOPE_SHA256,'2a138a1b8919ca5651d7d95f6e765dea158acf5319a2fd6ee4c3508980daa2b8');
  assert.equal(createHash('sha256').update('{"platform":"mobilede","endpoint":"offers"}').digest('hex'),IDENTITY.scopeSha256);
  assert.deepEqual(createEuropeSourceIdentity({producerSha:IDENTITY.producerSha,attempt:'1',runId:IDENTITY.runId,
    scope:{endpoint:'offers',platform:'mobilede'}}),IDENTITY);
  assert.ok(Object.isFrozen(IDENTITY)&&Object.isFrozen(IDENTITY.scope));
});

test('different/legacy/missing/extra scope and invalid owner pins fail before storage or requests',async t=>{
  const changes={
    legacyVersion:v=>{v.version=1;},legacy2022:v=>{v.scope.year_from=2022;},
    wrongMarket:v=>{v.market='china';},wrongProvider:v=>{v.provider='aj_system';},
    wrongPlatform:v=>{v.scope.platform='che168';},wrongEndpoint:v=>{v.scope.endpoint='changes';},
    notForSale:v=>{v.scope.for_sale=0;},missingScope:v=>{delete v.scope;},
    missingEndpoint:v=>{delete v.scope.endpoint;},unknownScope:v=>{v.scope.limit=100;},
    forgedDigest:v=>{v.scopeSha256='0'.repeat(64);},missingProducer:v=>{delete v.producerSha;},
    zeroProducer:v=>{v.producerSha='0'.repeat(40);},shortProducer:v=>{v.producerSha='abc';},
    noncanonicalRun:v=>{v.runId='047000000001';},pathRun:v=>{v.runId='../other';},
    unsafeRun:v=>{v.runId='9007199254740992';},zeroAttempt:v=>{v.attempt='0';},
    numberAttempt:v=>{v.attempt=1;},unknownField:v=>{v.endpoint='offers';},
  };
  for (const [name,mutate] of Object.entries(changes)) await t.test(name,async()=>{
    const f=europeFixture(),identity=clone(IDENTITY);mutate(identity);
    await assert.rejects(()=>collectEuropeSource(f.options({identity})),/^Error: europe_source_/);
    assert.deepEqual(f.events,[]);assert.deepEqual(f.requests,[]);f.assertProtected();
  });
});

test('mandatory dependencies and canonical deadline are validated before I/O',async t=>{
  for (const [field,value] of [['storage',null],['request',undefined],['assertEnabled',undefined],
    ['now',undefined],['deadlineAt',undefined],['deadlineAt','2026-12-03T06:10:00Z']]) {
    await t.test(field+':'+String(value),async()=>{
      const f=europeFixture();await assert.rejects(()=>collectEuropeSource(f.options({[field]:value})),/^Error: europe_source_/);
      assert.deepEqual(f.events,[]);
    });
  }
});

test('two real synthetic pages yield complete-last, exact chain and mandatory readback',async()=>{
  const f=europeFixture(),result=await collectEuropeSource(f.options());
  assert.equal(result.status,'verified_complete');assert.equal(result.pages,2);assert.equal(result.count,6);
  assert.equal(result.nextPage,null);assert.equal(result.sourceComplete,true);
  assert.equal(result.startedAt,START);assert.equal(result.observedAt,START);
  assert.equal(result.publicationAuthority,false);assert.equal(result.absenceBasedDeletions,false);
  assert.deepEqual(f.requestedPages(),[1,2]);
  assert.deepEqual(f.writes().map(row=>row.key),[
    f.key('start'),f.key('page',1),f.key('receipt',1),f.key('page',2),f.key('receipt',2),f.key('complete')]);
  for (let index=0;index<f.events.length;index++) if(f.events[index].op==='create') {
    assert.deepEqual(f.events[index+1],{op:'read',key:f.events[index].key},'write acknowledgement alone is not proof');
  }
  const startHash=europeSourceDigest(f.objects.get(f.key('start')));
  const first=f.saved('receipt',1),second=f.saved('receipt',2),complete=f.saved('complete');
  assert.equal(first.previousReceiptSha256,null);assert.equal(first.startSha256,startHash);
  assert.equal(second.previousReceiptSha256,europeSourceDigest(f.objects.get(f.key('receipt',1))));
  assert.equal(second.totalCount,6);assert.equal(complete.lastReceiptSha256,europeSourceDigest(f.objects.get(f.key('receipt',2))));
  assert.equal(complete.terminalPage,2);assert.equal(complete.terminalNext,null);
  for (const page of [1,2]) {
    assert.deepEqual(f.objects.get(f.key('page',page)),europeSourceBytes(SYNTHETIC_PAGES[page]));
    const receipt=f.saved('receipt',page),raw=f.objects.get(f.key('page',page));
    assert.equal(receipt.pageBytes,raw.length);assert.equal(receipt.pageSha256,europeSourceDigest(raw));
    assert.deepEqual(Object.keys(receipt.scope).sort(),['endpoint','platform']);
  }
  const readsAfterComplete=f.events.slice(f.events.findIndex(row=>row.op==='create'&&row.key===f.key('complete'))+1);
  assert.ok([1,2].every(page=>readsAfterComplete.some(row=>row.op==='read'&&row.key===f.key('page',page))));
  f.assertProtected();assert.equal(JSON.stringify(result).includes(PRIVATE_CANARY),false);
});

test('wrong/missing/skipping/backward pagination and a total-empty source never produce complete',async t=>{
  const samples=[
    ['wrong page',{result:[{}],meta:{page:2,next_page:null}},'page_protocol'],
    ['string page',{result:[{}],meta:{page:'1',next_page:null}},'page_protocol'],
    ['missing next',{result:[{}],meta:{page:1}},'page_protocol'],
    ['forward gap',{result:[{}],meta:{page:1,next_page:3}},'page_sequence'],
    ['same page',{result:[{}],meta:{page:1,next_page:1}},'page_protocol'],
    ['backward page',{result:[{}],meta:{page:1,next_page:0}},'page_protocol'],
    ['empty intermediate',{result:[],meta:{page:1,next_page:2}},'page_protocol'],
    ['total empty',{result:[],meta:{page:1,next_page:null}},'empty_snapshot'],
    ['result not array',{result:null,meta:{page:1,next_page:null}},'page_protocol'],
  ];
  for (const [name,page,code] of samples) await t.test(name,async()=>{
    const f=europeFixture({pages:{1:page}});
    await rejected(()=>collectEuropeSource(f.options()),'europe_source_'+code);
    assert.deepEqual(f.requestedPages(),[1]);assert.deepEqual(f.writes().map(row=>row.key),[f.key('start')]);
    noComplete(f);f.assertProtected();
  });
});

test('an explicit empty terminal page is valid after nonempty pages; it does not erase rows',async()=>{
  const pages=clone(SYNTHETIC_PAGES);pages[2].result=[];
  const f=europeFixture({pages}),result=await collectEuropeSource(f.options());
  assert.equal(result.count,3);assert.equal(result.pages,2);assert.equal(result.sourceComplete,true);
  assert.equal(f.saved('receipt',2).count,0);assert.equal(f.saved('receipt',2).next,null);f.assertProtected();
});

test('budget pause and resume preserve original observation and request only the next page',async()=>{
  const {f,paused}=await pauseAfterFirst();
  assert.equal(paused.status,'paused_budget');assert.equal(paused.pages,1);assert.equal(paused.count,3);
  assert.equal(paused.nextPage,2);assert.equal(paused.sourceComplete,false);noComplete(f);
  assert.deepEqual(f.requestedPages(),[1]);
  await rejected(()=>verifyEuropeSavedSource(f.verifyOptions()),'europe_source_complete_missing');
  f.setTime('2026-12-03T06:10:01.000Z');
  const resumed=await collectEuropeSource(f.options({deadlineAt:'2026-12-03T06:20:00.000Z'}));
  assert.equal(resumed.status,'verified_complete');assert.deepEqual(f.requestedPages(),[1,2]);
  assert.equal(resumed.observedAt,START);assert.equal(resumed.startedAt,START);
  assert.equal(f.saved('receipt',2).observedAt,START);
  assert.equal(f.saved('receipt',2).previousReceiptSha256,paused.lastReceiptSha256);f.assertProtected();
});

test('no request starts at the deadline and an in-flight terminal pair may pause before completion',async()=>{
  const unopened=europeFixture();unopened.setTime(DEADLINE);
  const paused=await collectEuropeSource(unopened.options());
  assert.equal(paused.status,'paused_budget');assert.equal(paused.startedAt,null);assert.equal(paused.nextPage,1);
  assert.deepEqual(unopened.writes(),[]);assert.deepEqual(unopened.requests,[]);
  const f=europeFixture({pages:{1:{...clone(SYNTHETIC_PAGES[1]),meta:{page:1,next_page:null}}}});
  f.hooks.request=descriptor=>{
    f.setTime(DEADLINE);assert.equal(descriptor.deadlineAt,DEADLINE);
    return {...clone(SYNTHETIC_PAGES[1]),meta:{page:1,next_page:null}};
  };
  const pending=await collectEuropeSource(f.options());
  assert.equal(pending.status,'paused_budget');assert.equal(pending.nextPage,null);assert.equal(pending.sourceComplete,false);
  assert.equal(pending.count,3);noComplete(f);assert.equal(f.saved('receipt',1).recordedAt,DEADLINE);
  const done=await collectEuropeSource(f.options({deadlineAt:'2026-12-03T06:20:00.000Z'}));
  assert.equal(done.status,'verified_complete');assert.deepEqual(f.requestedPages(),[1]);assert.equal(done.observedAt,START);
});

test('without explicit terminal proof, a paused chain is never reusable as complete',async()=>{
  const pages=clone(SYNTHETIC_PAGES);pages[2].meta.next_page=3;
  const f=europeFixture({pages});
  f.hooks.afterCreate=key=>{if(key===f.key('receipt',2))f.setTime(DEADLINE);};
  const result=await collectEuropeSource(f.options());
  assert.equal(result.status,'paused_budget');assert.equal(result.nextPage,3);assert.equal(result.count,6);
  await rejected(()=>verifyEuropeSavedSource(f.verifyOptions()),'europe_source_complete_missing');
  assert.deepEqual(f.requestedPages(),[1,2]);noComplete(f);f.assertProtected();
});

test('completed reuse is request-free but rereads both the earliest and terminal raw pages',async()=>{
  const f=europeFixture(),first=await collectEuropeSource(f.options());
  f.events.length=0;f.requests.length=0;
  f.hooks.request=()=>{throw Error('completed_reuse_must_not_request');};
  f.setTime('2026-12-05T06:00:00.000Z');
  const reused=await collectEuropeSource(f.options());
  assert.equal(reused.completeSha256,first.completeSha256);assert.equal(reused.observedAt,START);
  assert.equal(reused.publicationAuthority,false);assert.equal(reused.absenceBasedDeletions,false);
  assert.deepEqual(f.requests,[]);assert.deepEqual(f.writes(),[]);
  for (const page of [1,2]) assert.ok(f.events.some(row=>row.op==='read'&&row.key===f.key('page',page)));
  f.change('page',1,payload=>{payload.result[0].inner_id='tampered';});
  await rejected(()=>collectEuropeSource(f.options()),'europe_source_saved_page_binding');
  assert.deepEqual(f.requests,[]);assert.deepEqual(f.writes(),[]);
});

test('oldest-page corruption is rejected before a resumed HTTP request',async()=>{
  const {f}=await pauseAfterFirst();f.change('page',1,payload=>{payload.result[0].data.price=1;});
  const before=f.writes().length;
  await rejected(()=>collectEuropeSource(f.options({deadlineAt:'2026-12-03T06:20:00.000Z'})),'europe_source_saved_page_binding');
  assert.deepEqual(f.requestedPages(),[1]);assert.equal(f.writes().length,before);noComplete(f);f.assertProtected();
});

test('saved identity, scope, chain, counts, timestamps and terminal markers cannot be altered',async t=>{
  const changes=[
    ['legacy start','start',undefined,v=>{v.version=1;}],
    ['missing scope','start',undefined,v=>{delete v.scope;}],
    ['legacy2022 page','receipt',1,v=>{v.scope.year_from=2022;}],
    ['other producer','receipt',1,v=>{v.producerSha='a'.repeat(40);} ],
    ['other run','receipt',1,v=>{v.runId='47000000002';}],
    ['other attempt','receipt',1,v=>{v.attempt='2';}],
    ['scope digest','receipt',1,v=>{v.scopeSha256='a'.repeat(64);}],
    ['start digest','receipt',1,v=>{v.startSha256='a'.repeat(64);}],
    ['wrong observedAt','receipt',1,v=>{v.observedAt='2026-12-02T06:00:00.000Z';}],
    ['first has previous','receipt',1,v=>{v.previousReceiptSha256='a'.repeat(64);}],
    ['chain break','receipt',2,v=>{v.previousReceiptSha256='a'.repeat(64);}],
    ['row count','receipt',1,v=>{v.count=2;}],
    ['cumulative count','receipt',2,v=>{v.totalCount=7;}],
    ['future recordedAt','receipt',1,v=>{v.recordedAt='2026-12-04T06:00:00.000Z';}],
    ['backdated recordedAt','receipt',1,v=>{v.recordedAt='2026-12-02T06:00:00.000Z';}],
    ['page byte count','receipt',1,v=>{v.pageBytes++;}],
    ['complete count','complete',undefined,v=>{v.count=7;}],
    ['complete pages','complete',undefined,v=>{v.pages=3;v.terminalPage=3;}],
    ['complete nonterminal','complete',undefined,v=>{v.terminalNext=3;}],
    ['complete wrong chain','complete',undefined,v=>{v.lastReceiptSha256='a'.repeat(64);}],
    ['future completedAt','complete',undefined,v=>{v.completedAt='2026-12-04T06:00:00.000Z';}],
  ];
  for (const [name,kind,page,mutate] of changes) await t.test(name,async()=>{
    const f=europeFixture();await collectEuropeSource(f.options());f.change(kind,page,mutate);
    f.events.length=0;f.requests.length=0;
    await assert.rejects(()=>collectEuropeSource(f.options()),/^Error: europe_source_/);
    assert.deepEqual(f.requests,[]);assert.deepEqual(f.writes(),[]);f.assertProtected();
  });
});

test('foreign, duplicate, noncanonical, gapped and orphan object sets fail before resume',async t=>{
  const mutations=[
    ['foreign listing',f=>{f.hooks.listResult=rows=>[...rows,PROTECTED_KEYS[0]];}],
    ['duplicate listing',f=>{f.hooks.listResult=rows=>[...rows,rows[0]];}],
    ['noncanonical page',f=>{f.objects.set(f.root+'pages/01.json',Buffer.from('{}\n'));}],
    ['unknown source object',f=>{f.objects.set(f.root+'legacy.json',Buffer.from('{}\n'));}],
    ['orphan page',f=>{f.objects.delete(f.key('receipt',1));}],
    ['orphan receipt',f=>{f.objects.delete(f.key('page',1));}],
    ['gap',f=>{for(const kind of ['page','receipt']){const key=f.key(kind,1);f.objects.set(f.key(kind,3),f.objects.get(key));f.objects.delete(key);}}],
    ['missing start',f=>{f.objects.delete(f.key('start'));}],
    ['listing hides object',f=>{f.hooks.listResult=rows=>rows.filter(key=>key!==f.key('complete'));}],
  ];
  for(const [name,mutate] of mutations) await t.test(name,async()=>{
    const f=europeFixture();await collectEuropeSource(f.options());mutate(f);f.events.length=0;f.requests.length=0;
    await assert.rejects(()=>collectEuropeSource(f.options()),/^Error: europe_source_/);
    assert.deepEqual(f.requests,[]);assert.deepEqual(f.writes(),[]);f.assertProtected();
  });
});

test('missing completion never verifies; a saved terminal pair can finalize without refetching',async()=>{
  const f=europeFixture();await collectEuropeSource(f.options());
  f.objects.delete(f.key('complete'));f.events.length=0;f.requests.length=0;
  await rejected(()=>verifyEuropeSavedSource(f.verifyOptions()),'europe_source_complete_missing');
  f.setTime('2026-12-03T06:01:00.000Z');
  const completed=await collectEuropeSource(f.options());
  assert.equal(completed.status,'verified_complete');assert.equal(completed.observedAt,START);
  assert.deepEqual(f.requests,[]);assert.deepEqual(f.writes().map(row=>row.key),[f.key('complete')]);
});

test('lost create acknowledgements resolve by matching readback without another fetch or write',async()=>{
  const f=europeFixture();f.hooks.afterCreate=()=>{throw Error(PRIVATE_CANARY);};
  const result=await collectEuropeSource(f.options());
  assert.equal(result.sourceComplete,true);assert.deepEqual(f.requestedPages(),[1,2]);assert.equal(f.writes().length,6);
  assert.equal(JSON.stringify(result).includes(PRIVATE_CANARY),false);f.assertProtected();
});

test('a missing create readback preserves the safe original PUT status without raw error or mutation replay',async()=>{
  const f=europeFixture();
  f.hooks.beforeCreate=key=>{if(key===f.key('page',1))throw Object.assign(Error(PRIVATE_CANARY),{
    storageDiagnostic:{method:'PUT',area:'source',httpStatus:503,attempts:1},cause:Error(PRIVATE_CANARY)});};
  await assert.rejects(()=>collectEuropeSource(f.options()),error=>{
    assert.equal(error.message,'europe_source_create_readback_missing');assert.equal(error.cause,undefined);
    assert.deepEqual(error.storageDiagnostic,{method:'PUT',area:'source',httpStatus:503,attempts:1});
    assert.deepEqual(error.immutableDiagnostic,{phase:'create',writeAttempts:1,readbacks:1,writeAcknowledged:false,readback:'absent',writeHttpStatus:503});
    assert.equal(JSON.stringify(error).includes(PRIVATE_CANARY),false);return true;
  });
  assert.equal(f.writes().filter(row=>row.key===f.key('page',1)).length,1);
  assert.deepEqual(f.requestedPages(),[1]);noComplete(f);f.assertProtected();
});

test('missing/conflicting/failed readback cannot be accepted even after an apparent successful write',async t=>{
  for(const variant of ['missing','conflict','read_failure']) await t.test(variant,async()=>{
    const f=europeFixture();
    f.hooks.afterCreate=key=>{
      if(key!==f.key('complete'))return;
      if(variant==='missing') f.objects.delete(key);
      if(variant==='conflict') f.objects.set(key,Buffer.from('{"different":true}\n'));
      if(variant==='read_failure') f.hooks.beforeRead=readKey=>{if(readKey===key)throw Error(PRIVATE_CANARY);};
    };
    await rejected(()=>collectEuropeSource(f.options()),'europe_source_'+({missing:'create_readback_missing',conflict:'create_readback_conflict',read_failure:'read_failed'})[variant]);
    assert.deepEqual(f.requestedPages(),[1,2]);assert.equal(f.writes().length,6);f.assertProtected();
  });
});

test('crash between page and receipt remains an orphan, never a cursor guess or refetch',async()=>{
  const f=europeFixture();
  f.hooks.beforeCreate=key=>{if(key===f.key('receipt',1))throw Error(PRIVATE_CANARY);};
  await rejected(()=>collectEuropeSource(f.options()),'europe_source_create_readback_missing');
  assert.ok(f.objects.has(f.key('page',1)));assert.equal(f.objects.has(f.key('receipt',1)),false);noComplete(f);
  f.hooks.beforeCreate=null;const before=f.writes().length;
  await rejected(()=>collectEuropeSource(f.options()),'europe_source_orphan_page');
  assert.deepEqual(f.requestedPages(),[1]);assert.equal(f.writes().length,before);f.assertProtected();
});

test('corruption after page write but before completion readback is detected by the final full pass',async()=>{
  const f=europeFixture();
  f.hooks.afterCreate=key=>{if(key===f.key('complete'))f.change('page',1,payload=>{payload.result.pop();});};
  await rejected(()=>collectEuropeSource(f.options()),'europe_source_saved_page_binding');
  assert.deepEqual(f.requestedPages(),[1,2]);f.assertProtected();
});

test('owner controls stop at start, before next request, after response, and before completion',async t=>{
  await t.test('start',async()=>{
    const f=europeFixture();f.disable();await rejected(()=>collectEuropeSource(f.options()),'europe_source_disabled');
    assert.deepEqual(f.writes(),[]);assert.deepEqual(f.requests,[]);assert.deepEqual(f.events,[{op:'controls'}]);
  });
  await t.test('next page',async()=>{
    const f=europeFixture();f.hooks.afterCreate=key=>{if(key===f.key('receipt',1))f.disable();};
    await rejected(()=>collectEuropeSource(f.options()),'europe_source_disabled');
    assert.deepEqual(f.requestedPages(),[1]);noComplete(f);f.assertProtected();
  });
  await t.test('response',async()=>{
    const f=europeFixture();f.hooks.request=()=>{f.disable();return clone(SYNTHETIC_PAGES[1]);};
    await rejected(()=>collectEuropeSource(f.options()),'europe_source_disabled');
    assert.deepEqual(f.requestedPages(),[1]);assert.deepEqual(f.writes().map(row=>row.key),[f.key('start')]);noComplete(f);
  });
  await t.test('completion',async()=>{
    const f=europeFixture();f.hooks.afterCreate=key=>{if(key===f.key('receipt',2))f.disable();};
    await rejected(()=>collectEuropeSource(f.options()),'europe_source_disabled');
    assert.deepEqual(f.requestedPages(),[1,2]);noComplete(f);
    f.enable();const done=await collectEuropeSource(f.options());assert.equal(done.sourceComplete,true);
    assert.deepEqual(f.requestedPages(),[1,2]);f.assertProtected();
  });
});

test('provider/transport/quota/control/storage failures never become budget pause or leak arbitrary messages',async t=>{
  for(const variant of ['provider','quota','transport','controls','list','read']) await t.test(variant,async()=>{
    const f=europeFixture(),failure=()=>{throw Error(PRIVATE_CANARY+':'+variant);};
    if(['provider','quota','transport'].includes(variant))f.hooks.request=failure;
    if(variant==='controls')f.hooks.controls=failure;
    if(variant==='list')f.hooks.listResult=failure;
    if(variant==='read')f.hooks.beforeRead=failure;
    const code=['provider','quota','transport'].includes(variant)?'request_failed':variant+'_failed';
    await rejected(()=>collectEuropeSource(f.options()),'europe_source_'+code);noComplete(f);f.assertProtected();
    assert.ok(f.requests.length<=1);
  });
});

test('the injected clock cannot go backwards and future saved times cannot become fresh observations',async()=>{
  const f=europeFixture();f.hooks.request=()=>{f.setTime('2026-12-02T06:00:00.000Z');return clone(SYNTHETIC_PAGES[1]);};
  await rejected(()=>collectEuropeSource(f.options()),'europe_source_clock_backwards');noComplete(f);
  const good=europeFixture();await collectEuropeSource(good.options());good.setTime('2026-12-02T06:00:00.000Z');
  await rejected(()=>verifyEuropeSavedSource(good.verifyOptions()),'europe_source_saved_future_time');
});

test('raw lexical IDs, unknown fields, years, history/inspection/diagnosis and price evidence are unchanged',async()=>{
  const f=europeFixture();await collectEuropeSource(f.options());
  const before=[...SYNTHETIC_PAGES[1].result,...SYNTHETIC_PAGES[2].result];
  const after=[...f.saved('page',1).result,...f.saved('page',2).result];
  assert.deepEqual(after,before);
  assert.deepEqual(after.map(row=>row.data.year),[2013,2015,2019,2021,null,2099]);
  assert.equal(after[0].inner_id,'000001');assert.equal(after[0].data.id,'000001');
  const stableId=id=>createHash('sha256').update('mobile_de_open:'+id).digest('hex').slice(0,24);
  assert.deepEqual(after.map(row=>stableId(row.inner_id)),before.map(row=>stableId(row.inner_id)));
  assert.notEqual(stableId(after[0].inner_id),stableId(String(Number(after[0].inner_id))));
  assert.equal(after[0].data.history,null);assert.equal(Object.hasOwn(after[3].data,'history'),false);
  assert.equal(after[1].data.history.accidents,0);assert.equal(after[2].data.history.claims[0].amount,1234567);
  assert.equal(after[4].data.lease,1);assert.equal(after[4].data.price,null);
  assert.equal(after[5].data.power.certified30MinuteKw,null);assert.equal(after[5].data.weightKg,0);
  f.assertProtected();
});

test('JSON capture refuses lossy values or accessor/coercion code; saved bytes refuse duplicates and invalid UTF8',()=>{
  const input={safe:'000001'};let called=0;
  for(const value of [NaN,Infinity,-Infinity,-0,9007199254740992,1n,undefined,()=>0,Symbol('x'),new Date(START)])
    assert.throws(()=>europeSourceBytes({...input,value}),/^Error: europe_source_/);
  const getter={};Object.defineProperty(getter,'private',{enumerable:true,get(){called++;return PRIVATE_CANARY;}});
  assert.throws(()=>europeSourceBytes(getter),/europe_source_json_object/);
  assert.throws(()=>europeSourceBytes({toJSON(){called++;return PRIVATE_CANARY;}}),/europe_source_json_value/);
  const sparse=[];sparse[1]='x';assert.throws(()=>europeSourceBytes(sparse),/europe_source_json_array/);
  const cyclic={};cyclic.self=cyclic;assert.throws(()=>europeSourceBytes(cyclic),/europe_source_json_value/);
  assert.equal(called,0);
  assert.throws(()=>readEuropeSourceJson(Buffer.from('{"id":"a","id":"b"}\n')),/europe_source_saved_serialization/);
  assert.throws(()=>readEuropeSourceJson(Buffer.from([0xff])),/europe_source_saved_json/);
  assert.throws(()=>readEuropeSourceJson(Buffer.from('{ "id": "000001" }\n')),/europe_source_saved_serialization/);
  const proto=JSON.parse('{"__proto__":{"x":1},"id":"000001"}');
  assert.deepEqual(readEuropeSourceJson(europeSourceBytes(proto)),proto);
  assert.equal(Object.prototype.x,undefined);
});

test('source module has only injected capabilities and cannot touch reserved pointers/leases or another market',async()=>{
  const f=europeFixture();await collectEuropeSource(f.options());f.assertProtected();
  assert.ok(f.writes().every(row=>row.key.startsWith(f.root)));
  assert.ok(f.events.filter(row=>['read','create'].includes(row.op)).every(row=>row.key.startsWith(f.root)));
  assert.equal(typeof f.storage.delete,'undefined');assert.equal(typeof f.storage.put,'undefined');
  assert.throws(()=>europeSourceKey(IDENTITY,'accepted'),/europe_source_key_kind/);
  assert.throws(()=>europeSourceKey(IDENTITY,'page','../accepted'),/europe_source_key_kind/);
  assert.throws(()=>europeSourceKey(IDENTITY,'complete',1),/europe_source_key_page/);
  const reader={read:f.storage.read,list:f.storage.list};
  const verified=await verifyEuropeSavedSource(f.verifyOptions({storage:reader}));
  assert.equal(verified.sourceComplete,true);assert.equal(accidentalNetwork,0);
  const source=fs.readFileSync(new URL('../scripts/catalog-next/europe-intake.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(source,/process\.(?:env|argv)|globalThis\.fetch|\bfetch\s*\(|import\s*\(.+sdk|catalog-publish|persistCatalogOffers|\.delete\s*\(/);
});
