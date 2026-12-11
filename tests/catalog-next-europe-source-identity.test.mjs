import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {europeGenerationFixture,europeSyntheticRow,europeSyntheticPrepared} from './fixtures/catalog-next-europe-generation-fixture.mjs';
import {buildEuropeGeneration} from '../scripts/catalog-next/europe-generation.mjs';
import {openEuropeQueryIndex} from '../scripts/catalog-next/europe-query-index.mjs';
import {optionalManagementRuntimeFiles} from '../scripts/catalog-next/runtime-management-context.mjs';

test('future Europe title identity is applied between saved-source normalization and knowledge/pricing, including query indexes',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-source-identity-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const raw=europeSyntheticRow('60564485047520',{mark:'Other',model:'Other',title:'Other Fiat 500X 1.3 MJet Telecamera',
    year:2023,displacement_orig:'1248',horse_power:'95',km_age:99000,price_eur:14999});
  const before=structuredClone(raw);let resolved=0,prepared=0;
  const f=await europeGenerationFixture({outputDirectory:path.join(root,'generation'),rows:[raw]});
  const result=await buildEuropeGeneration({...f.args,
    resolveSourceIdentity:row=>{
      resolved++;assert.equal(row.sourceTitle,raw.data.title);assert.equal(row.sourcePrice,14999);
      assert.equal(row.engineCc,1248);assert.equal(row.powerHp,95);assert.equal(row.make,'Other');assert.equal(row.model,'Other');
      return {make:'Fiat',model:'500 X'};
    },
    prepareOffer:(row,context)=>{
      prepared++;assert.equal(row.make,'Fiat');assert.equal(row.model,'500 X');
      assert.equal(row.sourceTitle,raw.data.title);assert.equal(row.sourcePrice,14999);assert.equal(row.sourceCurrency,'EUR');
      assert.equal(row.engineCc,1248);assert.equal(row.powerHp,95);assert.equal(row.mileageKm,99000);
      return europeSyntheticPrepared(row,context);
    }});
  const query=await openEuropeQueryIndex({filename:result.paths.query,manifest:result.queryIndex});t.after(()=>query.close());
  assert.equal(query.query({makeKeys:['fiat'],modelTerms:[JSON.stringify(['fiat','500 x'])]}).total,1);
  assert.equal(query.query({makeKeys:['other']}).total,0);assert.deepEqual([resolved,prepared],[1,1]);assert.deepEqual(raw,before);
  assert.equal(result.reconciliation.sourceApiCalls,0);f.fixture.assertProtected();
});

test('legacy Europe runtime without the capability keeps exact source identity and cannot accept extra recovered fields',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-legacy-identity-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const row=europeSyntheticRow('60564485047520',{mark:'Other',model:'Other',title:'Other Fiat 500X'});
  const f=await europeGenerationFixture({outputDirectory:path.join(root,'old'),rows:[row]});
  const result=await buildEuropeGeneration(f.args);
  const query=await openEuropeQueryIndex({filename:result.paths.query,manifest:result.queryIndex});t.after(()=>query.close());
  assert.equal(query.query({makeKeys:['other']}).total,1);
  await assert.rejects(buildEuropeGeneration({...f.args,outputDirectory:path.join(root,'invalid'),
    resolveSourceIdentity:()=>({make:'Fiat',model:'500 X',powerHp:150})}),/resolved_identity/);
  await assert.rejects(fs.stat(path.join(root,'invalid','GENERATION.json')),{code:'ENOENT'});
});

test('the new pure identity dependency joins exact runtime input pins only when it exists',async()=>{
  const names=['apps/web/lib/catalog/management-calculation.ts','apps/web/lib/catalog/management-calculation-view.ts','apps/web/lib/catalog/source-title-identity.ts'];
  const queried=[];const git=async args=>{queried.push(args);return '100644 blob '+'a'.repeat(40)+'\t'+args.at(-1)+'\0';};
  assert.deepEqual(await optionalManagementRuntimeFiles(git,'b'.repeat(40)),names);
  assert(queried.every(args=>args[0]==='ls-tree'&&args[2]==='b'.repeat(40)));
  assert.deepEqual(await optionalManagementRuntimeFiles(async()=>'', 'b'.repeat(40)),[]);
});
