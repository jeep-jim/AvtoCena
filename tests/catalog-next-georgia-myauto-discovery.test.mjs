import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSavedMyAutoSearchDocument,myAutoPublicUrlShape,readSavedMyAutoSearchDiscovery,MYAUTO_SAVED_SEARCH_DOCUMENT} from '../scripts/catalog-next/georgia-myauto-discovery.mjs';
import {discoveryFixture,SYNTHETIC_MY_AUTO} from './helpers/georgia-myauto-discovery-fixture.mjs';

const inspect=html=>analyzeSavedMyAutoSearchDocument({bytes:Buffer.from(html)});
test('saved forms separate available 2015, explicitly selected years and current successful-input values',()=>{
 const report=inspect(SYNTHETIC_MY_AUTO),forms=report.forms;assert.equal(forms.count,2);assert.equal(forms.forms[0].method,'GET');
 assert.equal(forms.forms[0].action.path,'/en/search');assert.deepEqual(forms.forms[0].action.numericFilters,{year_from:[2015]});
 const controls=forms.forms[0].controls,from=controls.find(row=>row.name==='year_from'),to=controls.find(row=>row.name==='year_to');
 assert.deepEqual(from.availableNumbers,[2015,2020]);assert.deepEqual(from.explicitlySelectedNumbers,[2020]);assert.equal(from.available2015,true);assert.equal(from.current2015,false);
 assert.deepEqual(to.explicitlySelectedNumbers,[]);assert.deepEqual(to.currentNumbers,[]);assert.equal(to.selectionBasis,'no_explicit_selection');
 const radios=controls.filter(row=>row.name==='year_min');assert.equal(radios.length,2);assert.deepEqual(radios.map(row=>row.current2015),[false,true]);
 assert.equal(forms.forms[1].action.status,'private_or_auth_path');assert.equal(controls.find(row=>row.name==='search').submitMethod,'inherit_form_method');
 assert.equal(report.sourceCompleteness,false);assert.equal(report.publicationAuthority,false);
});
test('TS AST exposes request and assignment shapes without evaluating scripts or exposing prices, IDs, tokens or personal values',()=>{
 const original=Object.getOwnPropertyDescriptors(Object.prototype),before=globalThis.discoveryExecuted;
 const report=inspect(SYNTHETIC_MY_AUTO),scripts=report.scripts,body=JSON.stringify(report);
 assert.equal(globalThis.discoveryExecuted,before);assert.deepEqual(Object.getOwnPropertyDescriptors(Object.prototype),original);
 assert.equal(scripts.externalScripts[0].path,'/assets/js/search.8cc76d9a.js');assert.equal(scripts.externalScripts[1].status,'external_or_unsupported');
 assert.equal(scripts.assignments.find(row=>row.target==='inventory').shape.type,'object');
 assert(scripts.requestShapes.some(row=>row.path==='/en/ajax/search'&&row.method==='POST'&&row.dataShape.type==='object'));
 assert(scripts.requestShapes.some(row=>row.path==='/api/v1/products'&&row.kind==='fetch'&&row.method==='POST'));
 assert(scripts.requestShapes.some(row=>row.path==='/api/v1/products'&&row.kind==='fetch'&&row.method==='dynamic'));
 assert(scripts.requestShapes.some(row=>row.pathShape==='/en/pr/:number/:segment'&&!row.path));
 assert.doesNotMatch(body,/PRIVATE_|PERSONAL_|78349126|92763|outside\.invalid|<form|phantom|Location/);
 assert.equal(scripts.evaluatedScripts,0);assert.equal(report.providerRequests,0);assert.equal(report.storageWrites,0);assert.equal(report.sshSessions,0);
});
test('prototype keys, duplicate attributes, comments and nested script markup cannot alter parsing state',()=>{
 const before=Object.getOwnPropertyDescriptors(Object.prototype),objectBefore=Object.getOwnPropertyDescriptors(Object);
 const result=inspect(`<html><!-- <form><input name="year_from" value="2015"></form> --><form action="/en/search">
 <input name="__proto__" value="PRIVATE"><input name="constructor" value="PRIVATE"><input name="toString" value="PRIVATE">
 <input name="year_from" name="year_to" value="2015"><select name="year_from"><option value="2015" selected>2015</option></select>
 <script>var html='<form><input name="year_from" value="2015"></form>';</script></form></html>`);
 assert.equal(result.forms.count,1);assert.equal(result.forms.forms[0].controls.length,4);
 assert.equal(result.forms.forms[0].controls.at(-1).current2015,true);
 assert.deepEqual(Object.getOwnPropertyDescriptors(Object.prototype),before);assert.deepEqual(Object.getOwnPropertyDescriptors(Object),objectBefore);
});
test('same-site URL shapes redact dynamic routes and all private query values, reject credentials and auth paths',()=>{
 for(const value of ['https://evilmyauto.ge/en/search','https://myauto.ge.evil.invalid/en/search','http://myauto.ge/en/main','https://user:password@myauto.ge/en/search','https://myauto.ge:444/en/main','//outside.invalid/en/main'])assert.notEqual(myAutoPublicUrlShape(value).status,'same_myauto_public');
 for(const path of ['/en/authentication','/en/user/12345','/en/payment','/en/sign_in','/en/sign-up','/en/inbox'])assert.equal(myAutoPublicUrlShape(path).status,'private_or_auth_path');
 assert.equal(myAutoPublicUrlShape(':expression/search').status,'invalid_or_dynamic');
 const shape=myAutoPublicUrlShape('/en/search?price=92763&listing_id=78349126&token=PRIVATE&year_from=2015');assert.deepEqual(shape.numericFilters,{year_from:[2015]});
 assert.doesNotMatch(JSON.stringify(shape),/92763|78349126|PRIVATE/);
});
test('invalid encoding, unsupported document URLs and bounded malformed inputs fail without a guessed parser result',()=>{
 assert.throws(()=>analyzeSavedMyAutoSearchDocument({bytes:Buffer.from([255,254])}),/utf8/);
 assert.throws(()=>analyzeSavedMyAutoSearchDocument({bytes:Buffer.from('<html>'),url:'https://outside.invalid'}),/document_url/);
 assert.throws(()=>analyzeSavedMyAutoSearchDocument({bytes:Buffer.alloc(4*1024*1024+1)}),/body/);
 assert.throws(()=>inspect('not html'),/html/);
});
test('readback verifies the complete six-object collection before structurally inspecting seq2, with zero writer capability',async()=>{
 const f=discoveryFixture();let authority=0;
 const result=await readSavedMyAutoSearchDiscovery({...f,assertAuthority:async()=>{authority++;}});
 assert.equal(result.sourceBinding.verifiedObjects,6);assert.equal(result.sourceBinding.rawSha256,f.reference.rawSha256);
 assert.equal(result.sourceBinding.sourceObservedAt,MYAUTO_SAVED_SEARCH_DOCUMENT.observedAt);
 assert.equal(result.analysis.forms.count,2);assert.equal(f.calls.filter(value=>value!=='private').length,6);assert(authority>=20);
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|PERSONAL_|78349126|92763/);
});
test('changed raw, collection, invocation and either response receipt are rejected instead of parsed',async()=>{
 for(const tail of ['collection.json','invocation.json','response-receipts/myauto-list/1.json','raw/myauto-list/1.bin','response-receipts/myauto-list/2.json','raw/myauto-list/2.bin']){
  const f=discoveryFixture();f.objects.set(f.root+tail,Buffer.from('PRIVATE_CORRUPTION'));
  await assert.rejects(readSavedMyAutoSearchDiscovery(f),/georgia_myauto_discovery_(?:collection_sha|object_pin)/);
 }
});
test('even hash-consistent cross-namespace pins, rebound identities, incomplete collections and invented redirect scopes fail',async()=>{
 for(const mutate of [
  (kind,row)=>{if(kind==='receipt2')row.raw.key='catalog/market-rebuild/v1/green/runs/1/1/source/raw/green-stock/1.bin';},
  (kind,row)=>{if(kind==='receipt1')row.response.locations=['https://myauto.ge/en/login'];},
  (kind,row)=>{if(kind==='receipt2')row.response.httpStatus=403;},
  (kind,row)=>{if(kind==='receipt2')row.receivedAt='2026-12-05T16:34:51.016Z';},
  (kind,row)=>{if(kind==='collection')row.sourceReceipts.pop();},
  (kind,row)=>{if(kind==='invocation')row.scope.myautoMaximumRequests=3;},
  (kind,row)=>{if(kind==='receipt2')row.invocationSha256='a'.repeat(64);},
 ]){const f=discoveryFixture({mutate});await assert.rejects(readSavedMyAutoSearchDiscovery(f),/georgia_myauto_discovery_/);}
});
test('a private-bucket or current-owner failure stops the remaining immutable reads',async()=>{
 for(const stage of ['privacy','owner']){
  const f=discoveryFixture();let count=0;
  if(stage==='privacy')f.storage.assertPrivateBucket=async()=>{if(++count===3)throw Error('private_gate');};
  const assertAuthority=stage==='owner'?async()=>{if(++count===8)throw Error('owner_gate');}:async()=>{};
  await assert.rejects(readSavedMyAutoSearchDiscovery({...f,assertAuthority}),new RegExp(stage==='privacy'?'private_gate':'owner_gate'));
  assert(f.calls.filter(value=>value!=='private').length<6);
 }
});
