import {test} from 'node:test';
import assert from 'node:assert/strict';
import {affected,suites} from '../scripts/check-web-domains.mjs';
test('presentation CSS does not request a market cycle',()=>assert.deepEqual(affected(['apps/web/components/home/title.css']),['interface']));
test('dealer access exercises shared CRM and pricing',()=>assert.deepEqual(affected(['apps/web/app/(public)/dealer-cabinet/page.tsx']),['interface','crm','dealers','catalog','pricing']));
test('shared and financial changes check all readers',()=>{
 for(const p of ['apps/web/lib/encyclopedia/index.ts','apps/web/lib/dealers/market-settings.ts','packages/engine/price.ts','apps/web/lib/auth/session.ts'])assert.deepEqual(affected([p]),Object.keys(suites));
});
test('catalog reads live prices and specifications',()=>assert.deepEqual(affected(['apps/web/app/(public)/cars/page.tsx']),['interface','dealers','catalog','pricing','encyclopedia']));
test('market marker never selects an application domain',()=>assert.deepEqual(affected(['.github/market-runs/catalog-next-china-daily.json']),[]));
