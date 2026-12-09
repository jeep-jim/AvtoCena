import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {projectEuropeDailyRelease} from './helpers/europe-daily-release-projection.mjs';
import {projectGeorgiaDailyRelease} from './helpers/georgia-daily-release-projection.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const accepted='66e7cdf62ba307658a389b9983a9531ea2d71155b2e873f30b63dd70ab881bc9';

test('exact Georgia installer additions project back to the retained installer without repinning historical gates',async()=>{
 const source=await fs.readFile(new URL('../scripts/catalog-next/daily-release.mjs',import.meta.url),'utf8');
 const retained=projectGeorgiaDailyRelease(source);assert.equal(hash(retained),accepted);
 assert.equal(hash(projectGeorgiaDailyRelease(retained)),accepted);
 assert.throws(()=>projectGeorgiaDailyRelease(projectEuropeDailyRelease(source).replace('const observedTiming = georgia ||','const observedTiming = true ||')),
  /Georgia installer delta must match/);
 // An unrelated installer mutation stays visible to the unchanged historical hash.
 const changed=projectGeorgiaDailyRelease(source+'\n// unexpected installer change\n');
 assert.notEqual(hash(changed),accepted);
});
