import test from 'node:test';
import assert from 'node:assert/strict';
import {verify,verifyDomainGraph} from '../scripts/verify-domain-release.mjs';
const base='a'.repeat(40),revision='b'.repeat(40),history=revision+' '+base;
for(const [domain,path] of Object.entries({interface:'components/home/Title.tsx',dealers:'components/dealers/Account.tsx',crm:'app/(crm)/crm/site/page.tsx',catalog:'app/(public)/cars/page.tsx',pricing:'lib/catalog/customs-pricing.ts',encyclopedia:'lib/encyclopedia/calculation-index.ts'}))
 test(domain+' binds exact parent and rejects unrelated publishers',()=>{
   const files=['apps/web/'+path],m={domain,base,revision,files};
   assert.ok(verify(m,domain,history,files).includes(domain));
   assert.throws(()=>verify(m,domain,history+' '+base,files));
   for(const other of ['.github/market-runs/catalog-next-china-daily.json','scripts/catalog-next/release-host.py','apps/web/lib/auth.ts','apps/web/lib/encyclopedia/../../x.ts']){
     const mix=[...files,other];assert.throws(()=>verify({...m,files:mix},domain,history,mix));
   }
 });
test('current domains cannot inherit another domain revision',()=>{
 const encyclopedia={domain:'encyclopedia',base,revision,files:['apps/web/lib/encyclopedia/calculation-index.ts']};
 const dealers={domain:'dealers',base:'c'.repeat(40),revision:base,files:['apps/web/lib/dealers/Account.tsx']};
 assert.throws(()=>verifyDomainGraph({encyclopedia,dealers}));
 assert.ok(verifyDomainGraph({encyclopedia:{...encyclopedia,base:'d'.repeat(40)},dealers}));
});
test('catalog picker belongs to catalog while neighboring knowledge and pricing modules stay outside',()=>{
 const path='apps/web/lib/catalog/model-suggestion-search.ts';
 const plan={base,revision,domain:'catalog',files:[path]};
 assert.ok(verify(plan,'catalog',history,plan.files).includes('catalog'));
 for(const name of ['model-suggestion-loader','model-suggestion-search-other','model-filter','customs-pricing']){
  const files=[path.replace('model-suggestion-search',name)];
  assert.throws(()=>verify({...plan,files},'catalog',history,files));
 }
});
test('model resolution and its UI checks belong to catalog only',()=>{
 const files=['apps/web/lib/catalog/ajes-model-resolution.ts','tests/browser/model-suggestions-fixture.tsx','tests/browser/model-suggestions.mjs','tests/browser/sticky-catalog.mjs'];
 const plan={domain:'catalog',files,base,revision};
 assert.ok(verify(plan,'catalog',history,files).includes('catalog'));
 for(const file of ['apps/web/lib/catalog/ajes-client.ts','apps/web/lib/catalog/ajes-query.ts','tests/browser/other.mjs']){
  const mix=[...files,file];
  assert.throws(()=>verify({...plan,files:mix},'catalog',history,mix));
 }
 assert.throws(()=>verify({...plan,domain:'dealers'},'dealers',history,files));
});
