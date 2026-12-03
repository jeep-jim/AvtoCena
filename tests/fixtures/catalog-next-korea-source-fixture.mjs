// Every row is synthetic. No supplier payload, URL, credentials or private data.
import assert from 'node:assert/strict';
import {KOREA_SOURCE_SCOPE,createKoreaSourceIdentity,koreaSourceRoot,koreaSourceKey,
  koreaSourceBytes,readKoreaSourceJson} from '../../scripts/catalog-next/korea-contract.mjs';

export const SYNTHETIC_PRODUCER='1234567890abcdef1234567890abcdef12345678';
export const START='2026-12-03T06:00:00.000Z';
export const DEADLINE='2026-12-03T06:10:00.000Z';
export const PRIVATE_CANARY='SYNTHETIC_PRIVATE_SOURCE_CANARY';
export const IDENTITY=createKoreaSourceIdentity({runId:'47000000001',attempt:'1',producerSha:SYNTHETIC_PRODUCER,
  scope:{...KOREA_SOURCE_SCOPE}});

const syntheticRow=(id,year,extra={})=>({inner_id:id,data:{id,year,price:12345000,currency:'KRW',
  lease:0,rent:0,power:{enginePs:150,systemPs:null,certified30MinuteKw:null},weightKg:null,
  supplierObservedAt:'2026-12-01T02:03:04.000Z',...extra}});
export const SYNTHETIC_PAGES=Object.freeze({
  1:{result:[
    syntheticRow('000001',2013,{history:null,inspection:null,diagnosis:null}),
    syntheticRow('000002',2014,{history:{accidents:0,claims:[]},inspection:{checklist:[]}}),
    syntheticRow('000003',2019,{history:{claims:[{amount:1234567,kind:'collision',note:PRIVATE_CANARY}]},
      inspection:{body:{repainted:true}},diagnosis:{status:'recorded',sourceValue:0}}),
  ],meta:{page:1,next_page:2,sourceLabel:'synthetic-fixture'}},
  2:{result:[
    syntheticRow('000004',2021),
    syntheticRow('000005',null,{lease:1,rent:null,price:null}),
    syntheticRow('000006',2099,{weightKg:0,power:{enginePs:null,peakKw:150,certified30MinuteKw:null}}),
  ],meta:{page:2,next_page:null,sourceLabel:'synthetic-fixture'}},
});

export const PROTECTED_KEYS=Object.freeze([
  'catalog/market-rebuild/v1/korea/accepted.json',
  'catalog/market-rebuild/v1/korea/intent.json',
  'catalog/market-rebuild/v1/korea/lease.json',
  'catalog/manifest.json',
  'catalog/market-rebuild/v1/china/accepted.json',
  'catalog/market-rebuild/v1/japan/accepted.json',
]);

export function koreaFixture({identity=IDENTITY,pages=SYNTHETIC_PAGES}={}) {
  const root=koreaSourceRoot(identity),objects=new Map(),events=[],requests=[];
  for (const key of PROTECTED_KEYS) objects.set(key,Buffer.from('protected-sentinel:'+key));
  const protectedBefore=new Map(PROTECTED_KEYS.map(key=>[key,Buffer.from(objects.get(key))]));
  const hooks={beforeRead:null,readResult:null,listResult:null,beforeCreate:null,afterCreate:null,request:null,controls:null};
  let instant=START,enabled=true;
  function scopeKey(key) {
    assert.equal(typeof key,'string');assert.ok(key.startsWith(root),'foreign storage capability');
    assert.match(key.slice(root.length),/^(?:start|complete)\.json$|^(?:pages|page-receipts)\/[1-9]\d*\.json$/);
  }
  const storage={
    async list(prefix) {
      assert.equal(prefix,root);events.push({op:'list',key:prefix});
      const result=[...objects.keys()].filter(key=>key.startsWith(root)).sort();
      return hooks.listResult?await hooks.listResult(result):result;
    },
    async read(key) {
      scopeKey(key);events.push({op:'read',key});if(hooks.beforeRead) await hooks.beforeRead(key);
      const value=objects.has(key)?Buffer.from(objects.get(key)):null;
      return hooks.readResult?await hooks.readResult(key,value):value;
    },
    async create(key,bytes,options) {
      scopeKey(key);assert.deepEqual(options,{ifNoneMatch:'*'});assert.ok(bytes instanceof Uint8Array);
      events.push({op:'create',key});
      if(hooks.beforeCreate) await hooks.beforeCreate(key,bytes);
      if(objects.has(key)) throw Error('synthetic_precondition_failed');
      objects.set(key,Buffer.from(bytes));
      if(hooks.afterCreate) await hooks.afterCreate(key,bytes);
    },
  };
  const fixture={identity,root,objects,events,requests,hooks,storage,
    now:()=>instant,
    setTime:value=>{instant=value;},
    advance:ms=>{instant=new Date(Date.parse(instant)+ms).toISOString();},
    disable:()=>{enabled=false;},enable:()=>{enabled=true;},
    async assertEnabled() {events.push({op:'controls'});return hooks.controls?await hooks.controls():enabled;},
    async request(descriptor) {
      assert.ok(Object.isFrozen(descriptor)&&Object.isFrozen(descriptor.params));
      assert.deepEqual(Object.keys(descriptor).sort(),['deadlineAt','endpoint','params','platform','scopeSha256'].sort());
      assert.deepEqual(Object.keys(descriptor.params).sort(),['page','year_from','for_sale'].sort());
      assert.equal(descriptor.platform,'encar');assert.equal(descriptor.endpoint,'offers');
      assert.equal(descriptor.params.year_from,2014);assert.equal(descriptor.params.for_sale,1);
      assert.equal(descriptor.scopeSha256,identity.scopeSha256);
      requests.push(structuredClone(descriptor));events.push({op:'request',page:descriptor.params.page});
      if(hooks.request) return await hooks.request(descriptor);
      assert.ok(Object.hasOwn(pages,descriptor.params.page),'fixture has no requested page');
      return structuredClone(pages[descriptor.params.page]);
    },
    options(extra={}) {return {identity,storage,request:fixture.request,assertEnabled:fixture.assertEnabled,
      now:fixture.now,deadlineAt:DEADLINE,...extra};},
    verifyOptions(extra={}) {return {identity,storage,now:fixture.now,...extra};},
    key:(kind,page)=>koreaSourceKey(identity,kind,page),
    saved:(kind,page)=>readKoreaSourceJson(objects.get(koreaSourceKey(identity,kind,page))),
    change(kind,page,mutate) {
      const key=koreaSourceKey(identity,kind,page),value=readKoreaSourceJson(objects.get(key));
      mutate(value);objects.set(key,koreaSourceBytes(value));
    },
    assertProtected() {for(const [key,bytes] of protectedBefore) assert.deepEqual(objects.get(key),bytes,key);},
    writes:()=>events.filter(event=>event.op==='create'),
    requestedPages:()=>requests.map(value=>value.params.page),
  };
  return fixture;
}
