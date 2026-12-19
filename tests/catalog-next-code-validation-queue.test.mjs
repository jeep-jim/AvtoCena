import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('successive controller merges queue their required checks without replacing a pending verification',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/verify-china-photo-code.yml',import.meta.url),'utf8');
 const blocks=[...workflow.matchAll(/^concurrency:\s*\n((?:  [^\n]+\n)+)/gm)];
 assert.equal(blocks.length,1);
 assert.deepEqual(blocks[0][1].trim().split('\n').map(line=>line.trim()).sort(),[
  'cancel-in-progress: false','group: verify-china-photo-code','queue: max'
 ]);
});
