import test from 'node:test';
import assert from 'node:assert/strict';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketRefreshDecision} from '../scripts/catalog-next/parser-market-cadence.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';

const TIME='2026-12-31T23:30:00.000Z';
function fixture(market,objects=new Map()) {
  const model=parserMarketStateModel(market),events=[],hooks={beforeRead:null,beforeWrite:null,afterWrite:null};
  let sequence=0,clock=TIME;
  const storage={market,async read(key){assert.ok(key.startsWith(model.root));events.push({op:'read',key});
    await hooks.beforeRead?.(key);const row=objects.get(key);
    return row?{found:true,etag:row.etag,data:Buffer.from(row.data)}:{found:false,etag:null,data:null};},
  async write(key,bytes,condition){assert.ok(key.startsWith(model.root));events.push({op:'write',key});
    await hooks.beforeWrite?.(key);const previous=objects.get(key);
    assert.ok(condition.ifNoneMatch==='*'&&!previous||condition.ifMatch&&condition.ifMatch===previous?.etag);
    objects.set(key,{etag:'"'+market+(++sequence)+'"',data:Buffer.from(bytes)});await hooks.afterWrite?.(key);}};
  const state=model.createState({storage,now:()=>clock});
  const reference=(run=101,extra={})=>({generationId:`gen_${market}_${run}_1`,manifestSha256:String(run%10).repeat(64),
    sourceObservedAt:TIME,pricingAsOf:TIME,sourceRoot:`${model.root}runs/${run}/1/source/`,...extra});
  return {model,state,storage,objects,events,hooks,reference,
    mutations:()=>events.filter(row=>row.op==='write'),
    advance:ms=>{clock=new Date(Date.parse(clock)+ms).toISOString();},
    async lease(run=101){return state.acquireLease({previous:await state.read('lease'),
      owner:{runId:String(run),attempt:'1',revision:'a'.repeat(40)},nonce:String(run%10).repeat(32),
      expiresAt:new Date(Date.parse(clock)+10*60000).toISOString()});},
    async publish(lease,candidate){const intent=await state.reserve({lease,previousAccepted:await state.read('accepted'),
      candidate,nonce:candidate.manifestSha256.slice(0,32)});
      return state.commit({lease,intent,verification:{verified:true,...candidate}});}};
}

for(const market of ['green','georgia']) {
  test(`${market}: its configured interval crosses month/year boundaries without repricing resetting source time`,()=>{
    const f=fixture(market),accepted={market,current:f.reference(101,{pricingAsOf:'2027-01-02T23:29:00.000Z'})};
    const dueAt=market==='green'?'2027-01-03T23:30:00.000Z':'2027-01-02T23:30:00.000Z';
    assert.deepEqual(parserMarketRefreshDecision({market,accepted,now:'2027-01-01T23:30:00.000Z'}),
      {due:false,reason:'not_due',dueAt});
    assert.equal(parserMarketRefreshDecision({market,accepted,now:'2027-01-02T23:30:00.000Z'}).due,market==='georgia');
    assert.equal(parserMarketRefreshDecision({market,accepted,now:new Date(Date.parse(dueAt)-1).toISOString()}).due,false);
    assert.equal(parserMarketRefreshDecision({market,accepted,now:dueAt}).due,true);
    assert.equal(parserMarketRefreshDecision({market,accepted,intent:{status:'prepared'},now:'2027-01-03T00:00:00.000Z'}).reason,'reconcile_intent');
    assert.throws(()=>parserMarketRefreshDecision({market,accepted,now:'2026-12-30T00:00:00.000Z'}),/observation/);
    assert.throws(()=>parserMarketRefreshDecision({market,accepted:{...accepted,market:'uae'},now:TIME}),/market/);
  });
  test(`${market}: lost acknowledgements require exact readback and never repeat state writes`,async()=>{
    const f=fixture(market);f.hooks.afterWrite=()=>{throw Error('synthetic lost acknowledgement');};
    const lease=await f.lease(),result=await f.publish(lease,f.reference());
    assert.equal(result.completed,true);assert.equal(result.accepted.value.current.generationId,`gen_${market}_101_1`);
    assert.deepEqual(f.mutations().map(row=>row.key),[f.model.keys.lease,f.model.keys.intent,f.model.keys.accepted,f.model.keys.intent]);
    assert.equal((await f.state.read('intent')).value.status,'committed');
  });
  test(`${market}: failed CAS and missing readback leave the prior accepted state and prepared intent`,async()=>{
    const f=fixture(market),lease=await f.lease(),candidate=f.reference();
    const intent=await f.state.reserve({lease,previousAccepted:await f.state.read('accepted'),candidate,nonce:'b'.repeat(32)});
    f.hooks.beforeWrite=key=>{if(key===f.model.keys.accepted)throw Error('synthetic non-arrival');};
    await assert.rejects(f.state.commit({lease,intent,verification:{verified:true,...candidate}}),/write_not_committed/);
    assert.equal((await f.state.read('accepted')).found,false);
    assert.equal((await f.state.read('intent')).value.status,'prepared');
    assert.equal(f.mutations().filter(row=>row.key===f.model.keys.accepted).length,1);
  });
  test(`${market}: expired/replaced lease cannot publish and unresolved intent is recovered from the verified mirror`,async()=>{
    const f=fixture(market),first=await f.lease(),candidate=f.reference();
    const intent=await f.state.reserve({lease:first,previousAccepted:await f.state.read('accepted'),candidate,nonce:'b'.repeat(32)});
    await assert.rejects(f.lease(102),/lease_busy/);f.advance(11*60000);const lease=await f.lease(102);
    await assert.rejects(f.state.commit({lease:first,intent,verification:{verified:true,...candidate}}),/lease_lost/);
    await assert.rejects(f.state.reserve({lease,previousAccepted:await f.state.read('accepted'),candidate:f.reference(103),nonce:'c'.repeat(32)}),/unresolved_intent/);
    let verified=0;
    const pending=await f.state.reconcile({lease,intent,readPublished:async()=>null,verifyPublished:async()=>{verified++;}});
    assert.equal(pending.status,'activation_pending');assert.equal(verified,0);
    const result=await f.state.reconcile({lease,intent,readPublished:async()=>({current:candidate}),
      verifyPublished:async()=>{verified++;return {verified:true,...candidate};}});
    assert.equal(result.completed,true);assert.equal(verified,1);assert.deepEqual(result.accepted.value.current,candidate);
  });
  test(`${market}: acceptance followed by lease expiry remains recoverable without a second accepted write`,async()=>{
    const f=fixture(market),first=await f.lease(),candidate=f.reference();
    const intent=await f.state.reserve({lease:first,previousAccepted:await f.state.read('accepted'),candidate,nonce:'b'.repeat(32)});
    f.hooks.afterWrite=key=>{if(key===f.model.keys.accepted)f.advance(11*60000);};
    await assert.rejects(f.state.commit({lease:first,intent,verification:{verified:true,...candidate}}),/lease_expired/);
    f.hooks.afterWrite=null;const lease=await f.lease(102),before=Buffer.from(f.objects.get(f.model.keys.accepted).data);
    await assert.rejects(f.state.reconcile({lease,intent,readPublished:async()=>({current:candidate}),verifyPublished:async()=>({verified:false})}),/publication_unverified/);
    const result=await f.state.reconcile({lease,intent,readPublished:async()=>({current:candidate}),verifyPublished:async()=>({verified:true,...candidate})});
    assert.equal(result.completed,true);assert.deepEqual(f.objects.get(f.model.keys.accepted).data,before);
    assert.equal(f.mutations().filter(row=>row.key===f.model.keys.accepted).length,1);
  });
  test(`${market}: rollback selects only the retained verified generation`,async()=>{
    const f=fixture(market),lease=await f.lease();await f.publish(lease,f.reference(101));await f.publish(lease,f.reference(102));
    const intent=await f.state.rollback({lease,previousAccepted:await f.state.read('accepted'),nonce:'e'.repeat(32)});
    const result=await f.state.commit({lease,intent,verification:{verified:true,...f.reference(101)}});
    assert.deepEqual(result.accepted.value.current,f.reference(101));assert.deepEqual(result.accepted.value.rollback,f.reference(102));
    await assert.rejects(f.state.reserve({lease,previousAccepted:result.accepted,candidate:f.reference(103),nonce:'f'.repeat(32),transition:'rollback'}),/rollback_reference/);
  });
  test(`${market}: other-market references and legacy namespaces cannot enter state or storage keys`,()=>{
    const f=fixture(market),scope=parserMarketScope(market),other=market==='green'?'georgia':'green';
    for(const altered of [{generationId:`gen_${other}_101_1`},{sourceRoot:`catalog/market-rebuild/v1/${other}/runs/101/1/source/`},
      {owner:{runId:'102',attempt:'1',revision:'a'.repeat(40)}}])assert.throws(()=>f.model.validateReference(f.reference(101,altered)));
    for(const key of ['catalog/manifest.json',`catalog/market-rebuild/v1/${other}/accepted.json`,scope.root+'runs/1/1/source/../../accepted.json',
      scope.root+'runs/1/1/source/raw/'+(market==='green'?'myauto-list':'green-stock')+'/1.bin'])assert.throws(()=>scope.key(key));
    assert.throws(()=>scope.immutable(scope.root+'accepted.json'));
    assert.throws(()=>scope.prefix('catalog/market-rebuild/v1/'));
    assert.equal(scope.key(scope.root+'runs/1/1/source/raw/'+(market==='green'?'green-stock':'myauto-list')+'/1.bin').startsWith(scope.root),true);
  });
}

test('two simultaneous parser market leases and publications leave every neighbouring accepted byte unchanged',async()=>{
  const objects=new Map(),foreign=['china','korea','uae','japan'].map(market=>`catalog/market-rebuild/v1/${market}/accepted.json`);
  for(const key of foreign)objects.set(key,{etag:'"protected"',data:Buffer.from('synthetic accepted '+key)});
  const before=new Map(foreign.map(key=>[key,Buffer.from(objects.get(key).data)]));
  const green=fixture('green',objects),georgia=fixture('georgia',objects);
  await Promise.all([green,georgia].map(async f=>f.publish(await f.lease(),f.reference())));
  assert.equal((await green.state.read('accepted')).value.market,'green');assert.equal((await georgia.state.read('accepted')).value.market,'georgia');
  for(const [key,bytes]of before)assert.deepEqual(objects.get(key).data,bytes);
  assert.throws(()=>parserMarketStateModel('uae'));assert.throws(()=>parserMarketScope('../green'));
});
