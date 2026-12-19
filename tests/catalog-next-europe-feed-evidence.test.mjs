import test from 'node:test';
import assert from 'node:assert/strict';
import {europeFeedEvidence} from '../scripts/catalog-next/europe-feed-evidence.mjs';
test('paid feed G-family mentions, power boundary and observed prices are distinct from admitted projections',()=>{
 const evidence=europeFeedEvidence();
 const raw=Object.freeze({mark:'Mercedes-Benz',year:'2022',horse_power:'160',price_eur:'45000',model:'G-Klasse',title:'Mercedes G 450 d private'});
 evidence.saved(raw);
 evidence.saved({...raw,year:2021,model:'G63',title:'G 63 AMG',horse_power:585,price_eur:155000});
 evidence.saved({...raw,title:'G 500',horse_power:388,price_eur:0});
 evidence.saved({...raw,model:'GLC',title:'AMG 63, G 630, G 5000',horse_power:null});
 evidence.saved({...raw,mark:'Other',title:'G-Class G 63',model:'G 63',horse_power:161});
 evidence.admitted(raw,{powerHp:160,drive:'awd',engineCc:2999,sourcePrice:45000},
  {make:'Mercedes-Benz',year:2022,model:'G-Class',powerHp:160,engineCc:2999,sourcePrice:45000});
 const {stages,differences}=evidence.summary(),s=stages.saved;
 assert.deepEqual([s.all.rows,s.all.gFamily,s.all.g63,s.all.g450d,s.all.g500],[5,3,1,1,1]);
 assert.deepEqual([s.since2022.g63,s.since2022.above160,s.since2022.through160,s.since2022.unknownHp],[0,2,1,1]);
 assert.deepEqual([s.all.minEur,s.all.maxEur,s.since2022.maxEur,s.all.unknownEur],[45000,155000,45000,1]);
 assert.equal(stages.admittedByOriginal.all.g450d,1);assert.equal(stages.projection.all.g450d,0);
 assert.equal(differences.driveChangedOrLost,1);assert.equal(differences.hpChangedOrLost,0);
 assert.equal(JSON.stringify(stages).includes('private'),false);
});

test('supplier mentions, actual searchable models and power losses are counted at separate stages without leaking text',()=>{
 const e=europeFeedEvidence(),raw={mark:'Mercedes-Benz',year:'2025',horse_power:367,price_eur:99999,model:'G 450',sub_title:'G 450 d private'};
 const offer=Object.freeze({make:raw.mark,model:raw.model,powerHp:367,year:2025,sourcePrice:99999,drive:'awd',engineCc:2989});
 e.saved(raw);
 e.admitted(raw,offer,{...offer,powerHp:null},offer);
 e.admitted(raw,offer,{...offer,powerHp:361},{...offer,powerHp:361,savedCalculationPreview:{managementLearned:true}});
 e.admitted(raw,offer,{...offer,powerHp:null},{...offer,powerHp:null,operational:{powerSanity:{rejected:true}}});
 const {differences,locations,modelOnly}=e.summary();
 assert.equal(differences.hpChangedOrLost,3);
 assert.deepEqual(locations.powerHp,{missingOnCard:1,changedOnCard:1,missingInPreview:1,changedInPreview:0,
  cardPreviewMismatch:1,managementScenario:1,safetyRejected:1});
 assert.equal(modelOnly.saved.g450,1);assert.equal(modelOnly.saved.g450d,0);
 assert.equal(modelOnly.preview.g450,3);assert.equal(modelOnly.preview.g450d,0);
 assert(!JSON.stringify(e.summary()).includes('private'));
});
