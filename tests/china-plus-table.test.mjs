import assert from 'node:assert/strict';
import {previewQuote,plusTable} from '../apps/web/lib/catalog/vtb-plus-table.ts';
import {chinaInvoice} from '../apps/web/lib/catalog/china-invoice.ts';
const grid=`Сумма Базовый С ВТБ Плюс
от 1 ¥ 12,502 ₽ 12,502 ₽
от 100 ¥ 12,497 ₽ 12,487 ₽
от 500 000 ¥ 12,487 ₽ 12,477 ₽
от 5 000 000 ¥ 12,477 ₽ 12,467 ₽`;
const now=Date.now();
const data=[now,...plusTable(grid).map(x=>x.rubPerCny)].join('_');
const quote=previewQuote(data,now);
for(const [n,r] of [[1,12.502],[99,12.502],[100,12.487],[499999,12.487],[500000,12.477],[4999999,12.477],[5000000,12.467]])
  assert.equal(chinaInvoice(n,quote,now).effectiveRate,r);
assert.throws(()=>previewQuote(data,now+300000));
assert.throws(()=>plusTable(grid+' extra'));
assert.throws(()=>plusTable(grid.replace('Плюс','')));
assert.throws(()=>plusTable(grid.replace('500 000','400 000')));
