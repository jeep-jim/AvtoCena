import assert from 'node:assert/strict';
import {createEuropeState,EUROPE_STATE_ROOT,EUROPE_STATE_KEYS,europeStateBytes,europeStateDigest} from '../../scripts/catalog-next/europe-state.mjs';

export const EUROPE_TEST_TIME='2026-12-31T23:30:00.000Z';
export const europeTestReference=(run=101,extra={})=>({generationId:`gen_europe_${run}_1`,manifestSha256:String(run%10).repeat(64),
  sourceObservedAt:EUROPE_TEST_TIME,pricingAsOf:EUROPE_TEST_TIME,sourceRoot:`${EUROPE_STATE_ROOT}runs/${run}/1/source/`,...extra});

/** Real compare-and-set semantics and explicitly injected acknowledgement loss. */
export function europeStateFixture(){
  const objects=new Map(),events=[],hooks={beforeWrite:null,afterWrite:null,beforeRead:null};let sequence=0,clock=EUROPE_TEST_TIME;
  const foreign=new Map(['catalog/manifest.json',...['china','japan','korea','uae','georgia','green'].map(market=>'catalog/market-rebuild/v1/'+market+'/accepted.json')]
    .map(key=>[key,Buffer.from('synthetic-protected:'+key)]));
  for(const [key,value]of foreign)objects.set(key,{etag:'"foreign"',data:value});
  const scope=key=>assert.ok(key.startsWith(EUROPE_STATE_ROOT),'no other market capability');
  const storage={
    async read(key){scope(key);events.push({op:'read',key});await hooks.beforeRead?.(key);const row=objects.get(key);
      return row?{found:true,etag:row.etag,data:Buffer.from(row.data)}:{found:false,etag:null,data:null};},
    async write(key,bytes,condition){scope(key);assert.ok(bytes instanceof Uint8Array);events.push({op:'write',key,condition});
      await hooks.beforeWrite?.(key,bytes,condition);const row=objects.get(key);
      assert.ok(condition?.ifNoneMatch==='*'&&!row||condition?.ifMatch&&condition.ifMatch===row?.etag,'conditional write conflict');
      objects.set(key,{etag:'"'+(++sequence)+'"',data:Buffer.from(bytes)});await hooks.afterWrite?.(key,bytes);},
  };
  const state=createEuropeState({storage,now:()=>clock});
  const fixture={storage,state,objects,events,hooks,now:()=>clock,setTime:value=>{clock=value;},
    advance:ms=>{clock=new Date(Date.parse(clock)+ms).toISOString();},
    put(name,value){objects.set(EUROPE_STATE_KEYS[name]??name,{etag:'"'+(++sequence)+'"',data:europeStateBytes(value)});},
    bytes(name){return objects.get(EUROPE_STATE_KEYS[name]??name)?.data;},
    mutations:()=>events.filter(row=>row.op==='write'),
    assertForeign(){for(const [key,value]of foreign)assert.deepEqual(objects.get(key).data,value);},
    async lease(run=101,nonce=String(run%10).repeat(32)){
      return state.acquireLease({previous:await state.read('lease'),owner:{runId:String(run),attempt:'1',revision:'a'.repeat(40)},
        nonce,expiresAt:new Date(Date.parse(clock)+10*60000).toISOString()});},
    async publish(lease,reference,nonce=String(reference.generationId.match(/_(\d+)_1$/)[1]%10).repeat(32)){
      const intent=await state.reserve({lease,previousAccepted:await state.read('accepted'),candidate:reference,nonce});
      return state.commit({lease,intent,verification:{verified:true,generationId:reference.generationId,manifestSha256:reference.manifestSha256}});
    },
  };
  return fixture;
}
