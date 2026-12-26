import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readVtbOnline,vtbOnline} from '../apps/web/lib/catalog/china-vtb-online.ts';
import {calculateAvtocenaFromBusinessConfig as calc} from '../packages/engine/src/calculation/calculateAvtocena.ts';
const collected=new Date().toISOString();
const data={collected,banks:[{id:'vtb',kinds:{cash:{rates:{CNY:{sell:13}}},online:{label:'В ВТБ Онлайн, без подписок',at:collected,rates:{CNY:{buy:12,sell:12.497}}}}}]};
test('online sell only, reject missing and stale quotes',()=>{
 assert.equal(readVtbOnline(data).effectiveRate,12.497);
 assert.throws(()=>readVtbOnline({}));
 assert.throws(()=>readVtbOnline(data,Date.now()+86400000));
});
test('one fetch for concurrent prices',async t=>{
 const f=t.mock.method(globalThis,'fetch',async()=>Response.json(data));
 const quotes=await Promise.all([vtbOnline(),vtbOnline()]);
 assert.equal(f.mock.callCount(),1);
 assert.equal(quotes[1].effectiveRate,12.497);
});
test('replace reserve only in China',()=>{
 const input={carPriceRub:Math.round(52800*12.497),marketConfig:{exchangeRateReservePercent:2.2}};
 const cn=calc({...input,marketId:'china'});
 assert.equal(cn.breakdown.find(x=>x.id==='bank-transfer').amountRub,13197);
 assert.equal(cn.totalRub,673039);
 assert.equal(calc({...input,marketId:'korea'}).totalRub,674359);
});
