import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {koreaGenerationFixture,koreaSyntheticRow,koreaSyntheticPrepared} from './fixtures/catalog-next-korea-generation-fixture.mjs';
import {openKoreaQueryIndex} from '../scripts/catalog-next/korea-query-index.mjs';
import {reportOfferId} from '../scripts/catalog-prepare-paid-encar-reports.mjs';
import {openKoreaSavedSource} from '../scripts/catalog-next/korea-intake.mjs';

async function directory(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'korea-generation-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));return path.join(root,'generation');}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

test('actual source to SQLite includes 2015, preserves IDs/all report blocks, and retains valid missing price/photos',async t=>{
  const f=await koreaGenerationFixture({outputDirectory:await directory(t)}),result=await f.build();
  assert.equal(result.manifest.minimumYear,2015);assert.equal(result.manifest.rows,2);assert.equal(result.reconciliation.sourceRows,3);
  assert.deepEqual(result.reconciliation.exclusions,{year_before_2015:1});assert.equal(result.reconciliation.unpricedRows,1);
  assert.equal(result.reconciliation.allInputRowsAccountedFor,true);assert.equal(result.reconciliation.sourceApiCalls,0);
  assert.equal(result.manifestSha256,digest(await fs.readFile(result.manifestPath)));assert.equal(result.manifest.source.identity.scope.year_from,2015);
  for(const file of Object.values(result.manifest.files))assert.equal(digest(await fs.readFile(path.join(f.args.outputDirectory,file.name))),file.sha256);
  const details=new DatabaseSync(result.paths.details,{readOnly:true});t.after(()=>details.close());
  const rows=details.prepare('SELECT * FROM offers ORDER BY id').all();assert.equal(rows.length,2);
  const zero=rows.find(row=>row.id===reportOfferId('1002')),unknown=rows.find(row=>row.id===reportOfferId('1003'));
  assert.ok(zero&&unknown);const full=JSON.parse(zero.full_json),unpriced=JSON.parse(unknown.projection_json);
  assert.equal(full.sourceOfferId,'1002');assert.equal(full.operational.provider,'auto_api_encar');
  assert.equal(full.operational.paidEncarReportSnapshot.observedAt,f.source.complete.completedAt);
  assert.equal(full.operational.paidEncarReportSnapshot.run,f.source.identity.runId);
  assert.equal(full.operational.paidEncarReportSnapshot.attempt,f.source.identity.attempt);
  assert.equal(Object.hasOwn(full.operational.paidEncarReportSnapshot,'runId'),false);
  assert.ok(full.operational.sourceSpecifications.groups.some(group=>group.items.some(item=>item.value==='SYNTHETIC-ENGINE')));
  assert.equal(unpriced.totalRub,null);assert.equal(unpriced.cardImageUrl,null);assert.equal(unpriced.year,2020);
  const reports=new DatabaseSync(result.paths.reports,{readOnly:true});t.after(()=>reports.close());
  const complete=JSON.parse(reports.prepare("SELECT json FROM reports WHERE kind='complete' AND prefix=''").get().json);
  assert.equal(complete.rowCount,2);assert.equal(complete.sourceRunId,f.source.identity.runId);assert.equal(complete.observedAt,f.source.complete.completedAt);
  const bucket=(id,kind)=>JSON.parse(reports.prepare('SELECT json FROM reports WHERE kind=? AND prefix=?').get(kind,id.slice(0,complete.bucketPrefixLength)).json).rows.find(row=>row.offerId===id);
  assert.deepEqual(bucket(zero.id,'history').history,{accidents:0,claims:[]});
  assert.deepEqual(bucket(unknown.id,'history').history,{claims:[{amount:1234567,type:'own_damage'}],totalLoss:false});
  assert.deepEqual(bucket(zero.id,'inspection').diagnosis,{panels:{hood:'original'}});assert.equal(bucket(unknown.id,'inspection').diagnosis,null);
  const query=await openKoreaQueryIndex({filename:result.paths.query,manifest:result.queryIndex});t.after(()=>query.close());
  assert.equal((await query.query({yearFrom:2015,page:1,pageSize:10})).total,2);
  assert.equal((await query.query({hasPrice:'yes',page:1,pageSize:10})).total,1);
  assert.equal((await query.query({cityKey:'synthetic_city',budgetFrom:1005000,budgetTo:1015000,page:1,pageSize:10})).total,1);
  f.fixture.assertProtected();
});

test('editorial exclusions and identical source duplicates have explicit dispositions rather than disappearing rows',async t=>{
  const one=koreaSyntheticRow('1002'),two=koreaSyntheticRow('1003');
  const f=await koreaGenerationFixture({outputDirectory:await directory(t),rows:[one,structuredClone(one),two],prepareOffer:(row,ctx)=>row.sourceOfferId==='1003'?{excluded:'editorial_hidden'}:koreaSyntheticPrepared(row,ctx)});
  const result=await f.build();assert.equal(result.reconciliation.admittedRows,1);assert.equal(result.reconciliation.identicalDuplicateRows,1);
  assert.equal(result.reconciliation.exclusions.editorial_hidden,1);assert.equal(result.reconciliation.allInputRowsAccountedFor,true);
  const dispositions=(await fs.readFile(result.paths.dispositions,'utf8')).trim().split('\n').map(JSON.parse);
  assert.deepEqual(dispositions.map(row=>row.decision).sort(),['admitted','excluded','identical_duplicate']);
});

test('conflicting source duplicates fail preparation without a published manifest or overwritten generation',async t=>{
  const f=await koreaGenerationFixture({outputDirectory:await directory(t),rows:[koreaSyntheticRow('1002'),koreaSyntheticRow('1002',{price:15000000})]});
  await assert.rejects(()=>f.build(),/conflicting_source_duplicate/);await assert.rejects(()=>fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),/ENOENT/);
  const before=await fs.readFile(path.join(f.args.outputDirectory,'DISPOSITIONS.ndjson'));await assert.rejects(()=>f.build(),/EEXIST/);
  assert.deepEqual(await fs.readFile(path.join(f.args.outputDirectory,'DISPOSITIONS.ndjson')),before);
});

test('generation seals refuse source or pricing context changes after streaming begins',async t=>{
  for(const changed of ['source','context'])await t.test(changed,async t=>{
    const f=await koreaGenerationFixture({outputDirectory:await directory(t)});
    await assert.rejects(()=>f.build({prepareOffer:(row,ctx)=>{
      if(changed==='source')f.fixture.change('complete',undefined,value=>{value.completedAt='2026-12-03T06:01:00.000Z';});
      else f.args.context.receipt.calculationVersion='f'.repeat(64);
      return koreaSyntheticPrepared(row,ctx);
    }}),changed==='source'?/complete_changed/:/inputs_changed/);
    await assert.rejects(()=>fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),/ENOENT/);f.fixture.assertProtected();
  });
});

test('bounded preparation processes more than one batch without an inventory cap or loss of report coverage',async t=>{
  const rows=Array.from({length:70},(_,index)=>koreaSyntheticRow(String(2000+index),{history:{claims:[],accidents:0}})),sizes=[];
  const f=await koreaGenerationFixture({outputDirectory:await directory(t),rows,prepareOffers:(inputs,ctx)=>{sizes.push(inputs.length);return inputs.map(row=>koreaSyntheticPrepared(row,ctx));}});
  const result=await f.build();assert.deepEqual(sizes,[64,6]);assert.equal(result.manifest.rows,70);assert.equal(result.reconciliation.reportRows,70);
  assert.equal(result.reconciliation.historyPresent,70);assert.equal(result.reconciliation.cityPriceRows,140);
});

test('incomplete city coverage is refused before a manifest can authorize local serving',async t=>{
  const f=await koreaGenerationFixture({outputDirectory:await directory(t),prepareOffer:(row,ctx)=>{
    const result=koreaSyntheticPrepared(row,ctx);delete result.cityPatches.synthetic_city;return result;
  }});await assert.rejects(()=>f.build(),/prepared_identity/);await assert.rejects(()=>fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),/ENOENT/);
});

test('opening saved source rejects a page changed after complete; no supplier request repairs ambiguous bytes',async()=>{
  const f=await koreaGenerationFixture({outputDirectory:'/unused-korea-generation-test'}),before=f.fixture.requests.length;
  f.fixture.change('page',1,value=>{value.result[1].data.history={accidents:999};});
  await assert.rejects(()=>openKoreaSavedSource(f.fixture.verifyOptions()),/^Error: korea_source_/);assert.equal(f.fixture.requests.length,before);f.fixture.assertProtected();
});
