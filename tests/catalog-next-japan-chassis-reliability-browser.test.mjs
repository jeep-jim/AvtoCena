import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {readSelectionSocialPreviewFixtures} from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {writeChassisReliabilityAggregateFixture} from './helpers/japan-chassis-reliability-aggregate-fixture.mjs';
import {checkedJapanChassisReliabilityFixture,JAPAN_CHASSIS_RELIABILITY_CASES}
  from '../scripts/catalog-next/japan-chassis-reliability-browser.mjs';
import {selectionEntryPlan} from './helpers/selection-entry-fixture.mjs';
import {japanChassisReliabilityPlan,japanChassisReliabilityBrowserReport}
  from './helpers/japan-chassis-reliability-fixture.mjs';

test('new chassis fixture requires actual card component, both layouts and all six behavior groups',()=>{
  const plan=japanChassisReliabilityPlan(),report=japanChassisReliabilityBrowserReport();
  assert.equal(checkedJapanChassisReliabilityFixture(report,plan),report);
  assert.equal(Object.keys(JAPAN_CHASSIS_RELIABILITY_CASES).length,6);
  assert.equal(report.cases.length,12);assert.equal(report.screenshots.length,4);
  assert(report.cases.filter(row=>row.id.startsWith('delayed-directory-')).every(row=>row.checks.pendingReopenReusesRequest===true));
  assert.throws(()=>checkedJapanChassisReliabilityFixture(japanChassisReliabilityBrowserReport(selectionEntryPlan()),selectionEntryPlan()),/scope/);
});

test('every explicit card/freshness/scope/retry/deadline boolean must be present and true',()=>{
  const report=japanChassisReliabilityBrowserReport(),plan=japanChassisReliabilityPlan();
  for(const [index,row]of report.cases.entries())for(const key of Object.keys(row.checks))for(const value of [false,undefined,'true']){
    const bad=japanChassisReliabilityBrowserReport();
    if(value===undefined)delete bad.cases[index].checks[key];else bad.cases[index].checks[key]=value;
    assert.throws(()=>checkedJapanChassisReliabilityFixture(bad,plan),undefined,row.id+':'+key);
  }
});

test('fixture source, matrix, transport and clean execution cannot be replaced by a success flag',()=>{
  const plan=japanChassisReliabilityPlan();
  for(const change of [r=>r.source.runtimeSha='a'.repeat(40),r=>r.source.runtimeTreeSha='b'.repeat(40),
    r=>r.workingTreeClean=false,r=>r.passed=false,r=>r.kind='selection-filter-usability-browser-v1',
    r=>r.cases.pop(),r=>r.cases[1]=structuredClone(r.cases[0]),r=>r.cases[0].width=1440,
    r=>r.cases[0].checks.extra=true,r=>r.routerTransport='live',r=>r.chassisTransport='production',
    r=>r.cardTransport='synthetic-label-only',r=>r.liveSupplierTested=true,
    r=>r.pageErrors.push('error'),r=>r.externalRequests.push('external'),r=>r.startedAt='invalid',
    r=>r.finishedAt='2026-12-02T11:59:00.000Z',r=>r.extra=true]){
    const bad=japanChassisReliabilityBrowserReport();change(bad);assert.throws(()=>checkedJapanChassisReliabilityFixture(bad,plan));
  }
});

test('bounded intercepted chassis request matrix keeps market/model/width/mode explicit',()=>{
  const plan=japanChassisReliabilityPlan();
  for(const change of [r=>r.chassisRequests=[],r=>r.chassisRequests=Array(33).fill(r.chassisRequests[0]),
    r=>r.chassisRequests[0].market='china',r=>r.chassisRequests[0].make='Toyota',r=>r.chassisRequests[0].model='',
    r=>r.chassisRequests[0].mode='unobserved',r=>r.chassisRequests[0].extra=true,
    r=>r.chassisRequests=r.chassisRequests.filter(row=>row.width===390),
    r=>r.chassisRequests=r.chassisRequests.filter(row=>row.model==='FIT'),
    r=>r.chassisRequests=r.chassisRequests.filter(row=>row.mode!=='retry')]){
    const bad=japanChassisReliabilityBrowserReport();change(bad);assert.throws(()=>checkedJapanChassisReliabilityFixture(bad,plan));
  }
});

test('only the four expected PNG identities with bounded bytes and exact dimensions may be sealed',()=>{
  const plan=japanChassisReliabilityPlan();
  for(const change of [r=>r.screenshots.pop(),r=>r.screenshots[1]=structuredClone(r.screenshots[0]),
    r=>r.screenshots[0].path='../outside.png',r=>r.screenshots[0].height=900,r=>r.screenshots[0].width=1200,
    r=>r.screenshots[0].bytes=0,r=>r.screenshots[0].bytes=32*1024**2+1,r=>r.screenshots[0].sha256='',r=>r.screenshots[0].extra=true]){
    const bad=japanChassisReliabilityBrowserReport();change(bad);assert.throws(()=>checkedJapanChassisReliabilityFixture(bad,plan));
  }
});

test('real aggregate reader seals all eleven on-disk reports and rejects changed or incorrectly sized new PNG bytes',async t=>{
  const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'chassis-aggregate-reader-'));
  t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
  const plan=japanChassisReliabilityPlan(),fixture=await writeChassisReliabilityAggregateFixture(runtimeRoot,plan);
  const read=()=>readSelectionSocialPreviewFixtures({runtimeRoot,plan});
  const proof=await read();
  assert.equal(Object.keys(proof.reports).length,11);
  assert.equal(Object.values(proof.reports).reduce((sum,row)=>sum+row.screenshotCount,0),77);
  assert.equal(proof.reports.chassisReliability.caseCount,12);assert.equal(proof.reports.chassisReliability.screenshotCount,4);
  const original=await fs.readFile(fixture.pngPath),changed=Buffer.from(original);changed[changed.length-1]^=1;
  await fs.writeFile(fixture.pngPath,changed);
  await assert.rejects(read,/screenshot_bytes/);
  await fs.writeFile(fixture.pngPath,original);
  fixture.report.screenshots[0].bytes++;
  await fs.writeFile(fixture.reportPath,JSON.stringify(fixture.report));
  await assert.rejects(read,/screenshot_length/);
  fixture.report.screenshots[0].bytes--;
  await fs.writeFile(fixture.reportPath,JSON.stringify(fixture.report));
  assert.deepEqual(await read(),proof);
});
