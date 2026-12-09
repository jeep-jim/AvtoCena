import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {createGuardedCountFs} from '../scripts/catalog-next/japan-drive-atomic-count-runtime.mjs';
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
async function fixture(fn){
 const root=await fsp.mkdtemp(path.join(os.tmpdir(),'atomic-count-fs-'));
 try{const cwd=path.join(root,'app'),data=path.join(cwd,'data');await fsp.mkdir(path.join(data,'knowledge/encyclopedia'),{recursive:true});
  const models={fixture:[]},raw=Buffer.from(JSON.stringify({version:1,digest:sha(JSON.stringify(models)),models}));
  const file=path.join(data,'knowledge/encyclopedia/calculation-v1.json');await fsp.writeFile(file,raw);
  const binding={rawSha256:sha(raw),bytes:raw.length};const guard=createGuardedCountFs(fs,path,crypto,cwd,binding);
  await fn({root,cwd,data,file,raw,binding,guard});
 }finally{await fsp.rm(root,{recursive:true,force:true});}
}
test('exact mounted file stays in memory and is hash-checked before and after one count',async()=>fixture(async({file,raw,guard})=>{
 assert.equal(guard.fs.readFileSync(file,'utf8'),raw.toString());guard.assertIndexCurrent();guard.assertIndexCurrent();guard.assertClean();
 assert.deepEqual(guard.counters(),{seedConfigReads:0,indexReads:3,indexBytesRead:raw.length*3,blockedFilesystemAttempts:0});
 assert.throws(()=>guard.assertIndexCurrent(),/filesystem_scope/);
}));
test('missing, changed and oversized bound index cannot silently become an empty index',async()=>{
 await fixture(async({file,guard})=>{await fsp.unlink(file);assert.throws(()=>guard.fs.readFileSync(file,'utf8'),/missing_bound_file/);});
 await fixture(async({file,raw,guard})=>{await fsp.writeFile(file,Buffer.from('x'.repeat(raw.length)));assert.throws(()=>guard.fs.readFileSync(file,'utf8'),/index_changed/);});
 await fixture(async({file,raw,guard})=>{await fsp.writeFile(file,Buffer.concat([raw,Buffer.from(' ')]));assert.throws(()=>guard.fs.readFileSync(file,'utf8'),/filesystem_scope/);});
});
test('a revision between compilation and the result fails the pinned hash without rereading another path',async()=>fixture(async({file,raw,guard})=>{
 guard.fs.readFileSync(file,'utf8');guard.assertIndexCurrent();await fsp.writeFile(file,Buffer.from('x'.repeat(raw.length)));
 assert.throws(()=>guard.assertIndexCurrent(),/index_changed/);assert.equal(guard.counters().indexReads,3);
}));
test('symlinked indexes, directory walks and unrelated source files remain forbidden',async()=>{
 await fixture(async({file,root,raw,guard})=>{const outside=path.join(root,'other.json');await fsp.writeFile(outside,raw);
  await fsp.unlink(file);await fsp.symlink(outside,file);assert.throws(()=>guard.fs.readFileSync(file,'utf8'),/filesystem_scope/);});
 await fixture(async({data,guard})=>{assert.throws(()=>guard.fs.readdirSync(data),/filesystem_scope/);
  assert.throws(()=>guard.fs.readFileSync(path.join(data,'catalog/partner-cache/ajes/queries/1.json'),'utf8'),/filesystem_scope/);
  assert.throws(()=>guard.assertClean(),/filesystem_scope/);});
});
test('only the native AJ seed config may use asynchronous fallback reads',async()=>fixture(async({data,guard})=>{
 const file=path.join(data,'integrations/ajes/config.json');await fsp.mkdir(path.dirname(file),{recursive:true});
 await fsp.writeFile(file,'{"fixture":"private-memory-only"}');
 assert.equal(await guard.fs.promises.readFile(file,'utf-8'),'{"fixture":"private-memory-only"}');
 assert.equal(guard.counters().seedConfigReads,1);
 await assert.rejects(()=>guard.fs.promises.readFile(path.join(data,'catalog-editorial/current.json'),'utf-8'),/filesystem_scope/);
}));
