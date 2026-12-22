import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {EXPECTED,checkedGeorgiaAcceptedReference,inspectGeorgiaAcceptedReference,MARKER,OPERATION,WORKFLOW}
  from '../scripts/catalog-next/inspect-georgia-accepted-reference.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';

const reference={...structuredClone(EXPECTED),sourceRoot:'catalog/market-rebuild/v1/georgia/runs/50880100637/1/source/',
  sourceReceiptSha256:'d'.repeat(64),receiptSha256:'a'.repeat(64)};
const invocation={version:1,event:'push',sourceSha:'b'.repeat(40),approvedSourceSha:'c'.repeat(40),markerPath:MARKER};
test('the read-only profile pins the accepted generation while reading its unknown immutable storage digests from state',()=>{
  assert.equal(OPERATION,'inspect-georgia-accepted-reference-v1');
  assert.match(WORKFLOW,/inspect-georgia-accepted-reference\.yml/);
  assert.deepEqual(checkedGeorgiaAcceptedReference(reference),reference);
  for(const change of [v=>{v.generationId='gen_georgia_1_1';},v=>{v.manifestSha256='e'.repeat(64);},
    v=>{v.sourceRoot='catalog/market-rebuild/v1/china/runs/1/1/source/';},v=>{v.sourceReceiptSha256='bad';},
    v=>{v.owner.runId='1';},v=>{delete v.receiptSha256;}]){
    const value=structuredClone(reference);change(value);assert.throws(()=>checkedGeorgiaAcceptedReference(value));
  }
});
test('inspection performs one accepted-state read and exposes no write, source or host capability',async()=>{
  let reads=0,privacy=0,verifies=0;const model=parserMarketStateModel('georgia'),accepted={version:1,kind:'georgia-accepted-v1',market:'georgia',
    revision:7,publicationNonce:'1'.repeat(32),current:reference,rollback:null,acceptedAt:'2026-12-20T11:07:34.317Z'};
  const report=await inspectGeorgiaAcceptedReference({environment:{},root:'/repo',
    verify:()=>{verifies++;return invocation;},createStorage:()=>({assertPrivateBucket:async()=>{privacy++;return {verified:true};},
      read:async key=>{reads++;assert.match(key,/accepted/);return {found:true,etag:'"accepted"',data:model.bytes(accepted)};}})});
  assert.equal(reads,1);assert.equal(privacy,1);assert.equal(verifies,2);assert.deepEqual(report.reference,reference);
  assert.equal(report.storageWrites,0);assert.equal(report.sourceRequests,0);assert.equal(report.hostSessions,0);assert.equal(report.published,false);
});
test('workflow is push-only and grants read-only repository permission',async()=>{
  const yaml=await fs.readFile(new URL('../.github/workflows/inspect-georgia-accepted-reference.yml',import.meta.url),'utf8');
  assert.match(yaml,/paths: \[\.github\/market-runs\/georgia-accepted-reference-readonly\.json\]/);
  assert.match(yaml,/permissions:\n  contents: read/);assert.doesNotMatch(yaml,/workflow_dispatch|contents: write|pull-requests: write/);
});
