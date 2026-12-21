import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';

const source=path=>readFile(new URL('../apps/web/'+path,import.meta.url),'utf8');
const load=code=>import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(code)).toString('base64'));

test('partner landing and knowledge pages only offer dealership applications in every locale',async()=>{
  const {CONTENT,LANGUAGES}=await load(await source('lib/partners/content.ts'));
  for(const lang of Object.keys(LANGUAGES)){
    const copy=CONTENT[lang];
    assert.ok(copy.dealer && copy.dealerText);
    assert.equal('supplier' in copy || 'supplierText' in copy,false);
    assert.ok(copy.articles.every(article=>article.id!=='supply'));
  }
  assert.doesNotMatch(await source('components/partners/PartnerPages.tsx'),/setRole|pw-role|supplier/i);
});

test('dealer form rejects retired, unknown or mixed roles before writing and keeps both dealer entry points',async()=>{
  const route=await source('app/(public)/api/dealers/apply/route.ts');
  const {POST,writes}=await load(`
    export const writes=[];
    const PARTNER_CONSENT_VERSION='v1',PARTNER_CONSENT_TEXT='consent';
    const isCalculationOriginAllowed=()=>true,readPublicFeatures=async()=>({partnersEnabled:true});
    const appendChunkedDataJson=async(key,row)=>writes.push(row),partnerLanguage=()=> 'ru';
    ${route.replace(/^import .* from '@.*';$/gm,'')}`);
  async function apply(roles,source='partner_landing'){
    const body=new URLSearchParams({companyName:'Test',country:'RU',city:'Test',contactName:'Test',contact:'0000000000',consent:'yes',consentVersion:'v1',source});
    for(const role of roles)body.append('partnerType',role);
    return POST(new Request('https://example.test/api/dealers/apply',{method:'POST',body,headers:{accept:'application/json'}}));
  }
  for(const roles of [['supplier'],['blogger'],['other'],['dealer','supplier']])
    assert.equal((await apply(roles)).status,400);
  assert.equal(writes.length,0);
  assert.equal((await apply(['dealer'])).status,200);
  assert.equal((await apply([],'dealer_directory')).status,200);
  assert.deepEqual(writes.map(x=>[x.partnerType,x.source]),[['dealer','partner_landing'],['dealer','dealer_directory']]);
});
