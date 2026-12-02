import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ajesQuery,ajesText} from '../apps/web/lib/catalog/ajes-query';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {readAjesChassisDirectory} from '../apps/web/lib/catalog/ajes-chassis-directory';
import {checkedAjesChassisCodes,validAjesChassisCode} from '../apps/web/lib/catalog/ajes-chassis-protocol';

// Historical review material as saved in cf1a2c03a1b36a46e7784aed801223fd161279fb.
// These bytes are not a current supplier directory. The old manifest's part
// hashes do not describe the retained files, so bind actual bytes separately
// and report that discrepancy instead of silently trusting the old hashes.
const SOURCE_COMMIT='cf1a2c03a1b36a46e7784aed801223fd161279fb';
const REVIEW_DATE='2026-10-25';
const root=new URL('../docs/encyclopedia/japan-chassis-drive-2026-10-25/',import.meta.url);
const manifestHash='4ded1a0416c47e74529111c5bf481e49e63c0041102c34232c1ff165cc0ad336';
const partHashes=[
 'aecbb06a090cfe0950b10583168308d0a7ff702fe0318367fa20137229b9c452',
 'b9589faac0faf1da19d504dab32647d8ecc0d2e4f6d5484e4a8c6fb861799244',
 '95c3e9e0f6e163c62f9eb252356fe41491e43f79578918d79c7bd04b4da3ad9f',
 'b3d7a508cc7da64bc11dfcea630cece350c8fc0e823adae25fc4252b30139678',
 '344e7cf9354c89ee6b32765101512260d3a50e5515f8a591fcd075c4e9b9c700',
 '0a5d847564884eee4d0356c412d2ecca3d82dd0e57c5399bd169b80db8f10239',
];
type Row={make:string;model:string;chassisCode:string;originalChassisCode:string;sourceRows:number;status:'confirmed'|'ambiguous'|'unresolved'};
const digest=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
function loadCorpus(){
 const bytes=readFileSync(new URL('manifest.json',root));assert.equal(digest(bytes),manifestHash);
 const manifest=JSON.parse(bytes.toString());
 assert.equal(manifest.version,1);assert.equal(manifest.checkedAt,REVIEW_DATE);assert.equal(manifest.parts.length,6);
 const rows:Row[]=[];let oldHashesMatched=0;
 for(const [index,part] of manifest.parts.entries()){
  assert.equal(part.path,`part-${String(index).padStart(4,'0')}.json`);
  const data=readFileSync(new URL(part.path,root));assert.equal(digest(data),partHashes[index]);
  if(digest(data)===part.sha256)oldHashesMatched++;
  const values=JSON.parse(data.toString());assert.equal(values.length,part.rows);rows.push(...values);
 }
 return {manifest,rows,oldHashesMatched};
}
const corpus=loadCorpus();
const modelKey=(row:Row)=>JSON.stringify([row.make,row.model]);
const compare=(a:string,b:string)=>a.localeCompare(b,'en',{numeric:true});

test('historical chassis corpus binds all retained files without claiming its old internal hashes or live completeness',t=>{
 const {manifest,rows,oldHashesMatched}=corpus;
 assert.equal(rows.length,378);assert.equal(manifest.groups,rows.length);assert.equal(oldHashesMatched,0);
 assert.equal(new Set(rows.map(row=>row.make)).size,44);
 assert.equal(new Set(rows.map(modelKey)).size,146);
 const statuses={confirmed:0,ambiguous:0,unresolved:0};
 for(const row of rows){
  assert.equal(typeof row.make,'string');assert.equal(typeof row.model,'string');
  assert.equal(typeof row.originalChassisCode,'string');assert.equal(typeof row.chassisCode,'string');
  assert.ok(Number.isSafeInteger(row.sourceRows)&&row.sourceRows>=0);
  assert.ok(Object.hasOwn(statuses,row.status));statuses[row.status]++;
 }
 assert.deepEqual(statuses,{confirmed:303,ambiguous:49,unresolved:26});
 assert.deepEqual({confirmed:manifest.confirmed,ambiguous:manifest.ambiguous,unresolved:manifest.unresolved},statuses);
 assert.equal(rows.filter(row=>row.sourceRows===0).length,26);
 assert.ok(rows.filter(row=>row.sourceRows===0).every(row=>row.status==='unresolved'));
 t.diagnostic(JSON.stringify({sourceCommit:SOURCE_COMMIT,declaredReviewDate:REVIEW_DATE,actualPartHashes:partHashes,
  oldManifestHashesMatched:oldHashesMatched,partCount:6,storedModelSpellings:146,savedSpellings:378,statuses,
  currentInventoryVerified:false,liveSupplierRequests:0}));
});

test('all 146 historical model scopes and 378 original spellings retain the card normalization and SQL allowlist',t=>{
 const modelScopes=new Map(corpus.rows.map(row=>[modelKey(row),row]));
 const distinctQueries=new Set<string>();
 let acceptedModelQueries=0,acceptedSpellings=0,unsafeSpellings=0,normalizationDifferences=0;
 for(const row of modelScopes.values()){
  const query=ajesQuery({make:row.make,model:row.model,aggregate:'chassis'});
  assert.equal(query.kind,'chassis');assert.equal(query.pageSize,500);
  assert.ok(query.sql.includes(`marka_name='${row.make.trim().toUpperCase()}'`));
  assert.ok(query.sql.includes(`model_name='${row.model.trim().toUpperCase()}'`));
  assert.match(query.sql,/^select kuzov, count\(\*\) from stats where /);distinctQueries.add(query.sql);acceptedModelQueries++;
 }
 for(const row of corpus.rows){
  const code=row.originalChassisCode.trim(),cardCode=ajesText(row.originalChassisCode);
  if(cardCode!==code)normalizationDifferences++;
  // A reviewed chassis spelling is not a substitute for the actual source
  // spelling; four retained rows have different values in those two fields.
  assert.equal(cardCode,code);
  if(!validAjesChassisCode(code)){unsafeSpellings++;continue;}
  assert.ok(code.length>0);
  const listing=ajesQuery({make:row.make,model:row.model,chassis:code});
  assert.ok(listing.sql.includes(`kuzov='${code.toUpperCase()}'`));acceptedSpellings++;
 }
 assert.equal(acceptedModelQueries,146);assert.equal(acceptedSpellings,378);
 assert.equal(unsafeSpellings,0);assert.equal(normalizationDifferences,0);
 assert.equal(corpus.rows.filter(row=>row.originalChassisCode!==row.chassisCode).length,4);
 t.diagnostic(JSON.stringify({declaredReviewDate:REVIEW_DATE,storedModelQueries:acceptedModelQueries,distinctCompiledQueries:distinctQueries.size,originalSpellings:acceptedSpellings,
  unsafeSpellings,cardNormalizationDifferences:normalizationDifferences,currentInventoryVerified:false,liveSupplierRequests:0}));
});

test('all 352 historically observed groups traverse the real client and directory while unresolved zero-count references stay separate',async t=>{
 const before=digest(JSON.stringify(corpus.rows)),models=new Map<string,Row[]>();
 // sourceRows is the saved historical observation count, not a fresh COUNT.
 // Never invent a positive weight for the 26 unresolved reference-only rows.
 for(const row of corpus.rows.filter(row=>row.sourceRows>0)){
  const key=modelKey(row),group=models.get(key)||[];group.push(row);models.set(key,group);
 }
 assert.equal(models.size,142);
 const distinctQueries=new Set([...models.values()].map(rows=>ajesQuery({make:rows[0].make,model:rows[0].model,aggregate:'chassis'}).sql));
 assert.equal(distinctQueries.size,134);
 let transportCalls=0,reserves=0,parsedGroups=0,ambiguousGroups=0;
 for(const rows of models.values()){
  const input={make:rows[0].make,model:rows[0].model};
  // Case aliases can compile to one SQL scope. Keep their historical fixtures
  // independent instead of overwriting one or inventing a summed source COUNT.
  const expectedSql=ajesQuery({...input,aggregate:'chassis'}).sql;
  const client=createAjesClient({password:()=> 'historical-fixture',assertEnabled:async()=>{},
   endpoint:()=> 'https://historical-chassis.fixture.invalid/',reserve:async(table,kind)=>{
    assert.equal(table,'stats');assert.equal(kind,'chassis');reserves++;
   },fetcher:async url=>{
    transportCalls++;const request=new URL(String(url));assert.equal(request.searchParams.get('ip'),'203.0.113.21');
    assert.equal(request.searchParams.get('sql'),expectedSql);
    return Response.json(rows.map(row=>({KUZOV:row.originalChassisCode,'COUNT(*)':row.sourceRows})));
   }});
  const page=await client.read({...input,aggregate:'chassis'},'203.0.113.21');
  assert.equal(page.received,rows.length);assert.equal(page.chassis.length,rows.length);assert.equal(page.rejected,0);
  assert.equal(checkedAjesChassisCodes(page.chassis,page.received),true);
  assert.deepEqual(page.chassis.map((row:any)=>({code:row.code,total:row.total})),rows.map(row=>({code:row.originalChassisCode.trim(),total:row.sourceRows})));
  const result=await readAjesChassisDirectory(client,input,'203.0.113.21');
  assert.deepEqual(result.codes,[...new Set(rows.map(row=>row.originalChassisCode.trim()))].sort(compare));
  assert.equal(new Set(result.codes).size,result.codes.length);
  parsedGroups+=rows.length;ambiguousGroups+=rows.filter(row=>row.status==='ambiguous').length;
 }
 assert.equal(parsedGroups,352);assert.equal(ambiguousGroups,49);
 assert.equal(transportCalls,142);assert.equal(reserves,142);
 assert.equal(digest(JSON.stringify(corpus.rows)),before);
 t.diagnostic(JSON.stringify({declaredReviewDate:REVIEW_DATE,storedModelScopes:models.size,distinctCompiledQueries:distinctQueries.size,historicalGroups:parsedGroups,
  ambiguousGroupsPreserved:ambiguousGroups,unresolvedZeroCountRowsNotTransported:26,mockedSourceCalls:transportCalls,
  currentInventoryVerified:false,liveSupplierRequests:0}));
});
