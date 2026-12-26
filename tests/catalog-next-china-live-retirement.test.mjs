import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('China host publishing drains the previous reader and leaves retirement to the native follower',async () => {
  const source = await readFile(new URL('../scripts/catalog-next/china-live.py', import.meta.url),'utf8');
  const drain = source.indexOf('\ntime.sleep(60)\n');
  assert.ok(drain > 0);
  assert.match(source.slice(0,drain), /if switched:[\s\S]*apply\(old\)[\s\S]*docker\('rm','-f',cid\)/);
  const afterPublication = source.slice(drain);
  assert.match(afterPublication, /docker\('stop','-t','30',app\['Id'\]\)/);
  assert.match(afterPublication, /PRICING_MIGRATION_RETAINED/);
  assert.doesNotMatch(afterPublication, /docker\('rm'|shutil\.rmtree|\.unlink\(|\.rmdir\(/);
  assert.match(afterPublication, /LOCAL_RETIREMENT_DEFERRED/);
});
