import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeMyAutoApiResponse} from '../scripts/catalog-next/georgia-myauto-api-schema.mjs';

const inspect=value=>analyzeMyAutoApiResponse({bytes:Buffer.from(JSON.stringify(value)),response:{httpStatus:200,contentType:'application/json',redirected:false}});
test('observed row schema and pagination candidates expose counts and field names without IDs, prices, descriptions or image URLs',()=>{
 const value=inspect({data:{items:[{id:943210501,issueYear:2015,price:12345.67,currencyId:3,photos:['https://private.invalid/PRIVATE_PHOTO'],description:'PRIVATE_TEXT'},
  {id:'943210502',issueYear:'2014',price:null,currencyId:1,photos:[]},{id:'943210502',issueYear:null,price:0,sourceCurrency:'GEL'}],meta:{current_page:1,last_page:10,per_page:3,total:30}}});
 assert.equal(value.status,'json_structure_observed');const array=value.arrays.find(row=>row.path==='$.data.items');assert.equal(array.length,3);
 const id=array.fieldStats.find(row=>row.name==='id');assert.equal(id.numericIdentifierCandidates.unique,2);assert.equal(id.numericIdentifierCandidates.duplicates,1);
 const year=array.fieldStats.find(row=>row.name==='issueYear').yearCandidates;assert.deepEqual([year.known,year.before2015,year.from2015],[2,1,1]);
 const price=array.fieldStats.find(row=>row.name==='price').priceCandidates;assert.equal(price.positiveFinite,1);assert.equal(price.fractional,1);assert.equal(price.currencyBindingVerified,false);
 assert.deepEqual(array.fieldStats.find(row=>row.name==='currencyId').currencyCandidates.numericCodes,[{code:3,count:1},{code:1,count:1}]);
 assert.equal(value.paginationCandidates.find(row=>row.path==='$.data.meta.last_page').value,10);
 assert.doesNotMatch(JSON.stringify(value),/943210501|943210502|12345\.67|PRIVATE_PHOTO|PRIVATE_TEXT|private\.invalid/);
 assert.equal(value.sourceCompleteness,false);assert.equal(value.responseSchemaVerified,false);
});
test('prices and arbitrary per-row totals cannot masquerade as upstream pagination',()=>{
 const value=inspect({data:{items:[{id:'123456789',price:98765.43,total:98765.43,meta:{total:900000}}],meta:{total:1,currentPage:1,lastPage:1,perPage:1}}});
 assert.deepEqual(value.paginationCandidates.map(row=>row.path),['$.data.meta.total','$.data.meta.currentPage','$.data.meta.lastPage','$.data.meta.perPage']);
 assert.doesNotMatch(JSON.stringify(value),/98765\.43|900000/);
});
test('unrecognized bodies and HTTP statuses stay retained diagnostics, with no challenge or empty-market inference',()=>{
 for(const [status,body,expected]of [[200,'<html><script src="captcha.js"></script><div id="app"></div></html>','html_document_observed'],
  [200,'not json','non_json_body_retained'],[200,Buffer.from([255]),'non_utf8_body_retained'],[403,'denied','http_response_not_successful'],[301,'moved','redirect_not_followed']]){
   const value=analyzeMyAutoApiResponse({bytes:Buffer.from(body),response:{httpStatus:status,contentType:'text/html'}});assert.equal(value.status,expected);
   assert.equal(value.sourceCompleteness,false);assert.equal(value.responseSchemaVerified,false);assert.equal(value.arrays.length,0);
 }
});
test('prototype-shaped source fields remain inert and unknown currency codes acquire no inferred meaning',()=>{
 const payload=JSON.parse('{"items":[{"__proto__":{"polluted":true},"constructor":"PRIVATE","currency_id":3,"price":10}],"meta":{"total":1}}');
 const value=inspect(payload);assert.equal({}.polluted,undefined);assert.equal(value.arrays[0].fieldStats.find(row=>row.name==='currency_id').currencyCandidates.numericCodeMeaningVerified,false);
 assert.doesNotMatch(JSON.stringify(value),/PRIVATE/);
});
test('a JSON error object is schema evidence only and an empty items array never grants completeness',()=>{
 const empty=inspect({data:{items:[],meta:{total:0,currentPage:1,lastPage:1}}}),failure=inspect({success:false,error:'PRIVATE_REASON'});
 assert.equal(empty.arrays[0].length,0);assert.equal(empty.sourceCompleteness,false);assert.equal(failure.status,'json_structure_observed');
 assert.doesNotMatch(JSON.stringify(failure),/PRIVATE_REASON/);assert.equal(failure.publicationAuthority,false);
});
