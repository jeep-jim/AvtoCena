import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {japanDriveCountRetryEvidence,japanDriveCountRetryReason,runJapanDriveCountBrowser} from '../scripts/catalog-next/japan-drive-count-browser-retry.mjs';

const timeoutReport=()=>({
 version:1,kind:'japan-drive-count-browser-v1',passed:false,cases:[{},{},{}],screenshots:[],externalRequests:0,unexpectedRequests:0,
 error:'page.waitForFunction: Timeout 5000ms exceeded.\n    at countIs (/tmp/runtime/tests/browser/japan-drive-count.mjs:96:14)\n    at /tmp/runtime/tests/browser/japan-drive-count.mjs:161:10',
});

test('only the observed offline history-count polling timeout permits one retry',()=>{
 assert.equal(japanDriveCountRetryReason(timeoutReport()),'history_count_poll_timeout');
 for(const mutate of [
  value=>{value.error=value.error.replace(':161:10',':166:10');},
  value=>{value.error=value.error.replace('5000ms','10000ms');},
  value=>{value.externalRequests=1;},value=>{value.unexpectedRequests=1;},
  value=>{value.cases.push({});},value=>{value.screenshots.push({});},
  value=>{value.passed=true;},value=>{value.kind='other';},
 ]){const report=timeoutReport();mutate(report);assert.equal(japanDriveCountRetryReason(report),null);}
});

test('retry evidence preserves both exact reports without inventing a result',()=>{
 const firstRaw=JSON.stringify(timeoutReport())+'\n';
 const secondRaw=JSON.stringify({...timeoutReport(),passed:true,cases:Array(11).fill({}),screenshots:[{},{}],error:undefined})+'\n';
 const evidence=japanDriveCountRetryEvidence(firstRaw,secondRaw,'history_count_poll_timeout',0);
 assert.equal(evidence.attempts,2);assert.equal(evidence.first.cases,3);assert.equal(evidence.second.cases,11);
 assert.equal(evidence.first.externalRequests,0);assert.equal(evidence.second.externalRequests,0);
 assert.equal(evidence.second.status,0);assert.equal(evidence.second.passed,true);
 assert.match(evidence.first.sha256,/^[a-f0-9]{64}$/);assert.match(evidence.second.sha256,/^[a-f0-9]{64}$/);
 assert.notEqual(evidence.first.sha256,evidence.second.sha256);
});

test('the runner retries the exact offline failure once and preserves both observations',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'japan-drive-count-retry-'));
 const directory=path.join(root,'artifacts/japan-drive-count');fs.mkdirSync(directory,{recursive:true});
 const reportPath=path.join(directory,'report.json');let calls=0;
 const success={...timeoutReport(),passed:true,cases:Array(11).fill({}),screenshots:[{},{}]};delete success.error;
 const runner=()=>{calls++;fs.writeFileSync(reportPath,JSON.stringify(calls===1?timeoutReport():success)+'\n');return {status:calls===1?1:0};};
 try{
  assert.equal(runJapanDriveCountBrowser({runtimeRoot:root,runner,environment:{}}),0);assert.equal(calls,2);
  assert.equal(JSON.parse(fs.readFileSync(path.join(directory,'report-attempt-1.json'))).cases.length,3);
  const evidence=JSON.parse(fs.readFileSync(path.join(directory,'retry-evidence.json')));
  assert.equal(evidence.attempts,2);assert.equal(evidence.second.passed,true);assert.equal(evidence.second.status,0);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('a different failure is never retried',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'japan-drive-count-no-retry-'));
 const directory=path.join(root,'artifacts/japan-drive-count');fs.mkdirSync(directory,{recursive:true});
 const report={...timeoutReport(),externalRequests:1};let calls=0;
 try{
  assert.equal(runJapanDriveCountBrowser({runtimeRoot:root,environment:{},runner:()=>{calls++;fs.writeFileSync(path.join(directory,'report.json'),JSON.stringify(report)+'\n');return {status:7};}}),7);
  assert.equal(calls,1);assert.equal(fs.existsSync(path.join(directory,'retry-evidence.json')),false);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('review and release use the identical bounded wrapper',()=>{
 for(const file of ['verify-china-photo-code.yml','catalog-next-china-photo-release.yml']){
  const source=fs.readFileSync(new URL(`../.github/workflows/${file}`,import.meta.url),'utf8');
  assert.match(source,/JAPAN_DRIVE_COUNT_RUNTIME_ROOT="\$PWD" node "\$GITHUB_WORKSPACE\/scripts\/catalog-next\/japan-drive-count-browser-retry\.mjs"/);
  assert.doesNotMatch(source,/node --import tsx tests\/browser\/japan-drive-count\.mjs/);
 }
});
