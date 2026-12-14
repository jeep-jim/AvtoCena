import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Test-only reconstruction of the completed observer's immutable dependencies.
// The production reader and its source/hash pins are never rebound to main.
export const REVIEWED_QUEUE_READER_SOURCE='78c3604cd90bf4120a1e3abc3fc99a67448c396e';
export async function materializeReviewedQueueReader(root) {
  const options={cwd:root,timeout:20000,maxBuffer:64*1024*1024,stdio:['ignore','pipe','pipe'],
    env:{PATH:'/usr/bin:/bin',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
      GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'}};
  const git=args=>execFileSync('/usr/bin/git',['--no-optional-locks','--no-replace-objects',...args],options);
  assert.equal(git(['rev-parse','--verify',REVIEWED_QUEUE_READER_SOURCE+'^{commit}']).toString().trim(),
    REVIEWED_QUEUE_READER_SOURCE);
  const paths=['scripts','apps/web/lib','packages','.github/operations/catalog-next','package.json'];
  const entries=git(['ls-tree','-r','-z',REVIEWED_QUEUE_READER_SOURCE,'--',...paths]).toString().split('\0').filter(Boolean);
  assert(entries.length>0&&entries.every(entry=>/^100(?:644|755) blob [a-f0-9]{40}\t/.test(entry)),
    'the historical fixture contains only regular tracked source files');
  const archive=git(['archive','--format=tar',REVIEWED_QUEUE_READER_SOURCE,'--',...paths]);
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'reviewed-queue-reader-'));
  try {
    execFileSync('/usr/bin/tar',['-xf','-','-C',directory],{input:archive,timeout:20000,
      maxBuffer:1024*1024,stdio:['pipe','pipe','pipe']});
    await fs.symlink(await fs.realpath(path.join(root,'node_modules')),path.join(directory,'node_modules'),'dir');
    return {directory,async cleanup(){await fs.rm(directory,{recursive:true,force:true});}};
  } catch(error) {
    await fs.rm(directory,{recursive:true,force:true});
    throw error;
  }
}
