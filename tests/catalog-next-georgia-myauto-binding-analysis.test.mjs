import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {analyzeMyAutoListingBindings,myAutoPublicApiLiteral} from '../scripts/catalog-next/georgia-myauto-binding-analysis.mjs';

const analyze=value=>analyzeMyAutoListingBindings({bytes:Buffer.from(value)}),serial=value=>JSON.stringify(value);
test('exact public API literal templates retain real paths without language substitution or query values',()=>{
  assert.deepEqual(myAutoPublicApiLiteral('https://api2.myauto.ge/{lang}/products?yearFrom=2015&page=1'),{
    origin:'https://api2.myauto.ge',pathTemplate:'/{lang}/products',queryNames:['page','yearFrom'],literalOnly:true,languageSubstituted:false,queryValuesWithheld:true,fragmentWithheld:false});
  assert.equal(myAutoPublicApiLiteral('https://api2.myauto.ge').pathTemplate,'/');
  assert.equal(myAutoPublicApiLiteral('https://api.myauto.ge/api/v1/search-filter').pathTemplate,'/api/v1/search-filter');
  for(const value of ['https://evil.invalid/products','https://api2.myauto.ge/auth/products','https://api2.myauto.ge/ka/getFullPhoneNumber',
    'https://api2.myauto.ge/ka/products?secret=PRIVATE','https://a:secret@api2.myauto.ge/products']){
    const result=myAutoPublicApiLiteral(value);if(value.includes('?secret='))assert.doesNotMatch(serial(result),/PRIVATE/);else assert.equal(result,null);
  }
});
test('public helper export/import binding follows two caller hops and preserves GET/query mapping expressions',()=>{
  const code=`(self.webpackChunk=self.webpackChunk||[]).push([[99],{
    101:(module,exports,require)=>{require.d(exports,{P:()=>products});const products=(lang,query)=>client.get("https://api2.myauto.ge/"+lang+"/products",{params:query});},
    102:(module,exports,require)=>{require.d(exports,{S:()=>search});const api=require(101);const search=filters=>(0,api.P)("en",{yearFrom:filters.yearFrom,vehicleType:filters.vehicleType,bargainType:filters.bargainType,page:filters.page,currId:filters.currId});},
    103:(module,exports,require)=>{const requests=require(102);function render(state){return requests.S(state.search);}}
  }]);`;
  const value=analyze(code);assert.equal(value.evaluatedScripts,0);assert.equal(value.providerRequests,0);assert.equal(value.responseSchemaVerified,false);
  assert.equal(value.numericFunctionModules,3);assert.ok(value.publicApiLiterals.some(row=>row.origin==='https://api2.myauto.ge'));
  assert.ok(value.moduleBindings.some(row=>row.moduleId==='101'&&row.exports.some(e=>e.exportName==='P'&&e.localBinding==='products')));
  assert.ok(value.importedReferences.some(row=>row.targetModuleId==='101'&&row.callerModuleId==='102'));
  assert.ok(value.importedReferences.some(row=>row.targetModuleId==='102'&&row.callerModuleId==='103'));
  const record=value.requestMappings.find(row=>row.keys.includes('yearFrom'));assert.ok(record);assert.match(serial(record),/filters/);assert.match(serial(record),/yearFrom/);
  assert.match(serial(value.bindingContexts),/"name":"get"/);assert.doesNotMatch(serial(value),/apiRequestAuthorized":true/);
});
test('request and response maps preserve field names without returning private scalar values or executing source code',()=>{
  const code=`globalThis.__NEVER_EXECUTED=true;
    const request={year_from:filters.yearFrom,vehicleType:filters.vehicleType,page:filters.page,privateValue:"PRIVATE_SECRET",id:1234567890};
    const decode=response=>({items:response.data.items,meta:{currentPage:response.meta.current_page,lastPage:response.meta.last_page,perPage:response.meta.per_page,total:response.meta.total}});
    const row={issueYear:source.prod_year,price:source.price,photos:source.photos,currencyId:source.currency_id};
    const currencies=[{id:1,code:"USD"},{id:3,code:"GEL"}];
    const endpoint="https://api.myauto.ge/api/v1/cars?lang=en&secret=PRIVATE_TOKEN";
    const auth="https://api2.myauto.ge/auth/token?access=PRIVATE_AUTH";`;
  const value=analyze(code);assert.equal(globalThis.__NEVER_EXECUTED,undefined);
  assert.doesNotMatch(serial(value),/PRIVATE_SECRET|PRIVATE_TOKEN|PRIVATE_AUTH|1234567890|auth\/token/);
  assert.ok(value.responseMappings.some(row=>row.keys.includes('currentPage')&&serial(row).includes('current_page')));
  assert.ok(value.currencyEvidence.some(row=>serial(row).includes('GEL')));assert.equal(value.sourceSha256,createHash('sha256').update(code).digest('hex'));
  assert.equal(value.apiRequestAuthorized,false);
});
test('identically named imports in unrelated numeric modules do not create a false URL binding',()=>{
  const value=analyze(`const modules={1:(m,e,r)=>{r.d(e,{P:()=>url});const url="https://api2.myauto.ge/ka/products";},
    2:(m,e,r)=>{const api=r(99);const query={yearFrom:filters.yearFrom,page:filters.page,vehicleType:filters.vehicleType,currId:filters.currId};api.P(query);},
    3:(m,e,r)=>{const api=r(1);api.P();}};`);
  assert.ok(value.importedReferences.some(row=>row.callerModuleId==='3'));
  assert.ok(!value.importedReferences.some(row=>row.callerModuleId==='2'));
});
test('parameters and block-local variables cannot impersonate a same-named imported listing helper',()=>{
  const value=analyze(`const modules={1:(m,e,r)=>{r.d(e,{P:()=>url});const url="https://api2.myauto.ge/ka/products";},
    2:(m,e,r)=>{const api=r(1);function shadow(api){return api.P("PRIVATE");}function nested(){const api=other;return api.P();}function actual(){return api.P();}}};`);
  assert.equal(value.importedReferences.length,1);assert.equal(value.importedReferences[0].context.localBinding,'actual');
});
test('computed or unobserved endpoints remain unresolved and invalid syntax never becomes a usable request',()=>{
  const value=analyze('const endpoint=unknownOrigin+unknownPath; function load(query){return client.get(endpoint,{params:query})}');
  assert.equal(value.publicApiLiterals.length,0);assert.equal(value.apiRequestAuthorized,false);assert.equal(value.responseSchemaVerified,false);
  assert.throws(()=>analyze('function broken('),/parse/);assert.throws(()=>analyzeMyAutoListingBindings({bytes:Buffer.from([0xff])}),/utf8/);
});
test('large public syntax reports stay bounded and explicitly count omitted diagnostic records',()=>{
  const code=Array.from({length:500},(_,index)=>`const listing${index}=(lang,query)=>client.get("https://api2.myauto.ge/{lang}/products?field${index}=PRIVATE_${index}",{params:query});`).join('\n');
  const value=analyze(code);assert.ok(Buffer.byteLength(serial(value))<=384*1024);assert.equal(value.apiLiteralCount,500);
  assert.ok(value.omitted.publicApiLiterals>0||value.omitted.bindingContexts>0);assert.doesNotMatch(serial(value),/PRIVATE_/);
});
test('long endpoint contexts cannot consume the reserved year, response, currency and module binding sections',()=>{
  const endpoints=Array.from({length:500},(_,index)=>`const listing${index}=(lang,query)=>client.get("https://api2.myauto.ge/{lang}/products?field${index}=PRIVATE_${index}",{params:query});`).join('\n');
  const irrelevant=Array.from({length:60},(_,index)=>'field'+index+':filters.field'+index).join(',');
  const value=analyze(endpoints+`const filtersMap={${irrelevant},yearFrom:filters.yearFrom,page:filters.page,currId:filters.currId,vehicleType:filters.vehicleType};
    const pagination={currentPage:response.meta.current_page,lastPage:response.meta.last_page,perPage:response.meta.per_page,total:response.meta.total};
    const currencies=[{id:1,code:"USD"},{id:3,code:"GEL"}];`);
  const request=value.requestMappings.find(row=>row.keys.includes('yearFrom'));assert.ok(request);assert.match(serial(request.expression),/yearFrom/);
  assert.ok(request.expression.properties.find(row=>row.name==='yearFrom').sourcePropertyIndex>=60);
  assert.ok(value.responseMappings.some(row=>row.keys.includes('currentPage')));assert.ok(value.currencyEvidence.length>0);
  assert.ok(Buffer.byteLength(serial(value))<=384*1024);
});
