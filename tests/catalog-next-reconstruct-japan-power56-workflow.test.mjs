import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {MARKER,OPERATION,WORKFLOW,verifyJapanPower56Reconstruction} from '../scripts/catalog-next/reconstruct-japan-power56-entry.mjs';

test('power56 reconstruction keeps its fixed readonly invocation and source checkout',()=>{
 assert.equal(MARKER,'.github/market-runs/japan-power56-reconstruction-readonly.json');
 assert.equal(OPERATION,'reconstruct-japan-power56');
 assert.equal(WORKFLOW,'jeep-jim/AvtoCena/.github/workflows/japan-power56-reconstruction-readonly.yml@refs/heads/main');
 for(const environment of [{},{GITHUB_ACTIONS:'true'},{GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch'},
  {GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'other'}]){
  assert.throws(()=>verifyJapanPower56Reconstruction({environment}),/reconstruction_invocation/);
 }
 const workflow=fs.readFileSync(new URL('../.github/workflows/japan-power56-reconstruction-readonly.yml',import.meta.url),'utf8');
 assert(workflow.includes("paths: ['"+MARKER+"']"));
 assert(workflow.includes("github.run_attempt == '1'"));
 assert(workflow.includes('ref: 69c8c5769575c29099de7e38dbee3339fc829290'));
 assert(workflow.includes('timeout-minutes: 5'));
 assert(workflow.includes('contents: read'));
 assert(!/contents: write|workflow_dispatch:|actions\/cache@|SSH_PRIVATE_KEY|AJES_API/.test(workflow));
 assert(workflow.indexOf('Verify bounded reconstruction and redaction offline')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID:'));
 assert(workflow.includes('env -u REGCLOUD_S3_ACCESS_KEY_ID -u REGCLOUD_S3_SECRET_ACCESS_KEY node scripts/catalog-next/reconstruct-japan-power56-entry.mjs --verify'));
 assert(workflow.includes('path: japan-power56-reconstruction-readonly-report.json'));
 const artifactStep=workflow.slice(workflow.indexOf('- name: Preserve only exact-hash sanitized query structure'));
 assert(!artifactStep.includes('.japan-power56-runtime'));
});
