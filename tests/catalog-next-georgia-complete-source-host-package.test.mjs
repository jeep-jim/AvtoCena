import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {sealGeorgiaHostPackage,hashGeorgiaHostFile} from '../scripts/catalog-next/georgia-complete-source-host-package.mjs';
import {georgiaHostHash as hash,GEORGIA_HOST_NODE_VERSION} from '../scripts/catalog-next/georgia-complete-source-host-contract.mjs';
import {hostNativeFixture} from './helpers/georgia-host-source-fixture.mjs';

test('host package seals immutable actual Git blobs, full static replay closure and the exact pinned native Node binary',async t=>{
 const f=await hostNativeFixture(t),sealed=await sealGeorgiaHostPackage({...f,profile:'complete-source'});
 assert.deepEqual(sealed.binding.identity,f.identity);assert.deepEqual(sealed.binding.invocation,f.invocation);
 assert.equal(sealed.binding.nodeVersion,GEORGIA_HOST_NODE_VERSION);assert.equal(sealed.packageSha256,hash(JSON.stringify(sealed.binding)+'\n'));
 assert.ok(sealed.sourceFiles.some(file=>file.path==='scripts/catalog-next/georgia-source-replay.mjs'));
 assert.ok(sealed.sourceFiles.some(file=>file.path==='scripts/catalog-next/georgia-complete-source-host.py'));
 assert.equal(sealed.binding.sourceManifestSha256,hash(JSON.stringify(sealed.sourceFiles)+'\n'));
 for(const [index,filename]of sealed.paths.entries()){
  assert.deepEqual(await hashGeorgiaHostFile(filename,192*1024*1024),{bytes:sealed.binding.files[index].bytes,sha256:sealed.binding.files[index].sha256});
  if(index)assert.equal((await fs.stat(filename)).mode&0o777,0o400);
 }
 const bundle=await fs.readFile(sealed.paths[1],'utf8');assert.match(bundle,/georgia_host_source_/);
 assert.doesNotMatch(bundle,/from ["'](?:esbuild|tsx|@|\.\.)/);assert.equal(hash(sealed.supervisor),sealed.supervisorSha256);
 assert.doesNotMatch(JSON.stringify(sealed.binding),/nonce|secret|accessKey|privateKey|\/tmp\//);
});

test('dirty tracked source is rejected by actual native verification before compilation',async t=>{
 const f=await hostNativeFixture(t);await fs.appendFile(path.join(f.root,'scripts/catalog-next/georgia-complete-source-host-worker.mjs'),'\n// unexpected tracked mutation\n');
 await assert.rejects(sealGeorgiaHostPackage({...f,profile:'complete-source'}),/readonly_invocation_git_unverified/);
 assert.deepEqual(await fs.readdir(f.directory),[]);
});

test('package uses only compiled caller profiles and rejects a symlinked runtime file',async t=>{
 const f=await hostNativeFixture(t);await assert.rejects(sealGeorgiaHostPackage({...f,profile:'arbitrary'}),/package_profile/);
 const target=path.join(f.directory,'link');await fs.symlink(process.execPath,target);
 await assert.rejects(hashGeorgiaHostFile(target,192*1024*1024),/file_shape/);
});
