import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {MARKER,OPERATION,WORKFLOW,verifyJapanPower52Reconstruction} from '../scripts/catalog-next/reconstruct-japan-power52-entry.mjs';

test('power52 reconstruction keeps its fixed readonly invocation and source checkout',()=>{
 assert.equal(MARKER,'.github/market-runs/japan-power52-reconstruction-readonly.json');
 assert.equal(OPERATION,'reconstruct-japan-power52');
 assert.equal(WORKFLOW,'jeep-jim/AvtoCena/.github/workflows/japan-power52-reconstruction-readonly.yml@refs/heads/main');
 for(const environment of [{},{GITHUB_ACTIONS:'true'},{GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch'},
  {GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'other'}]){
  assert.throws(()=>verifyJapanPower52Reconstruction({environment}),/reconstruction_invocation/);
 }
 const workflow=fs.readFileSync(new URL('../.github/workflows/japan-power52-reconstruction-readonly.yml',import.meta.url),'utf8');
 assert(workflow.includes("paths: ['"+MARKER+"']"));
 assert(workflow.includes("github.run_attempt == '1'"));
 assert(workflow.includes('ref: b2c4ef7cf48e76429e2f818f411420574778785c'));
 assert(workflow.includes('timeout-minutes: 5'));
 assert(workflow.includes('contents: read'));
 assert(!/contents: write|workflow_dispatch:|actions\/cache@|SSH_PRIVATE_KEY|AJES_API/.test(workflow));
 assert(workflow.indexOf('Verify bounded reconstruction and redaction offline')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID:'));
 assert(workflow.includes('env -u REGCLOUD_S3_ACCESS_KEY_ID -u REGCLOUD_S3_SECRET_ACCESS_KEY node scripts/catalog-next/reconstruct-japan-power52-entry.mjs --verify'));
 assert(workflow.includes('path: japan-power52-reconstruction-readonly-report.json'));
 const artifactStep=workflow.slice(workflow.indexOf('- name: Preserve only exact-hash sanitized query structure'));
 assert(!artifactStep.includes('.japan-power52-runtime'));
});
