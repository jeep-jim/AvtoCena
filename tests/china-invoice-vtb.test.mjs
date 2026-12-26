import assert from 'node:assert/strict';
import {chinaInvoice} from '../apps/web/lib/catalog/china-invoice.ts';
import {calculateAvtocenaFromBusinessConfig as calc} from '../packages/engine/src/calculation/calculateAvtocena.ts';
const quote = JSON.stringify({product:'VTB_PLUS_ONLINE_RUB_TO_CNY', observedAt:'2026-12-26T07:21:00Z', expiresAt:'2026-12-26T07:22:00Z',
  tiers:[1,100,500000,5000000].map((fromCny,i)=>({fromCny,rubPerCny:[12.502,12.487,12.477,12.467][i]}))});
const now=Date.parse('2026-12-26T07:21:00Z');
for(const [n,r] of [[1,12.502],[99,12.502],[100,12.487],[499999,12.487],[500000,12.477],[4999999,12.477],[5000000,12.467]])
  assert.equal(chinaInvoice(n,quote,now).effectiveRate,r);
assert.throws(()=>chinaInvoice(100,quote,now+60000));
assert.throws(()=>chinaInvoice(100,quote.replace('PLUS','BASE'),now));
const input={marketId:'china',sourcePriceRub:chinaInvoice(52800,quote,now).sourcePriceRub,marketConfig:{exchangeRateReservePercent:2.2,bankTransferPercent:3}};
const result=calc(input);
assert.equal(result.totalRub,672500);
assert.deepEqual(result.breakdown.map(x=>x.id),['car','bank-transfer']);
assert.equal(result.breakdown[1].title,'Комиссия банка 2%');
assert.equal(calc({...input,marketId:'korea',sourcePriceRub:100000}).totalRub,105200);
