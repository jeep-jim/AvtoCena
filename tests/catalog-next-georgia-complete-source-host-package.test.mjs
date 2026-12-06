import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {sealGeorgiaHostPackage,hashGeorgiaHostFile} from '../scripts/catalog-next/georgia-complete-source-host-package.mjs';
import {georgiaHostHash as hash,GEORGIA_HOST_NODE_VERSION} from '../scripts/catalog-next/georgia-complete-source-host-contract.mjs';
import {hostNativeFixture,hostCaptureFixture} from './helpers/georgia-host-source-fixture.mjs';
import {AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {AUTOPAPA_QUEUE_FULL_RETRY_POLICY} from '../scripts/catalog-next/georgia-provider-capture.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {GEORGIA_HOST_LEASE_KEY} from '../scripts/catalog-next/georgia-complete-source-host-lease.mjs';

test('host package seals immutable actual Git blobs, full static replay closure and the exact pinned native Node binary',async t=>{
 const f=await hostNativeFixture(t),sealed=await sealGeorgiaHostPackage({...f,profile:'complete-source'});
 assert.deepEqual(sealed.binding.identity,f.identity);assert.deepEqual(sealed.binding.invocation,f.invocation);
 assert.equal(sealed.binding.nodeVersion,GEORGIA_HOST_NODE_VERSION);assert.equal(sealed.packageSha256,hash(JSON.stringify(sealed.binding)+'\n'));
 assert.ok(sealed.sourceFiles.some(file=>file.path==='scripts/catalog-next/georgia-source-replay.mjs'));
 assert.ok(sealed.sourceFiles.some(file=>file.path==='scripts/catalog-next/georgia-source-immutable-write.mjs'));
 assert.ok(sealed.sourceFiles.some(file=>file.path==='scripts/catalog-next/georgia-complete-source-host.py'));
 assert.equal(sealed.binding.sourceManifestSha256,hash(JSON.stringify(sealed.sourceFiles)+'\n'));
 for(const [index,filename]of sealed.paths.entries()){
  assert.deepEqual(await hashGeorgiaHostFile(filename,192*1024*1024),{bytes:sealed.binding.files[index].bytes,sha256:sealed.binding.files[index].sha256});
  if(index)assert.equal((await fs.stat(filename)).mode&0o777,0o400);
 }
 const bundle=await fs.readFile(sealed.paths[1],'utf8');assert.match(bundle,/georgia_host_source_/);
 assert.doesNotMatch(bundle,/from ["'](?:esbuild|tsx|@|\.\.)/);assert.equal(hash(sealed.supervisor),sealed.supervisorSha256);
 assert.doesNotMatch(JSON.stringify(sealed.binding),/nonce|secret|accessKey|privateKey|\/tmp\//);
 const runtime=await import(pathToFileURL(sealed.paths[1]).href),capture=hostCaptureFixture({pages:1});
 const report=await runtime.runGeorgiaHostCapture({...capture.args,binding:sealed.binding,packageSha256:sealed.packageSha256});
 assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.sourceCount,2);
 assert.deepEqual(report.identity,f.identity);assert.equal(report.capture.inventory.objectCount,10);
 assert.equal(report.capture.source.providers[0].paginationProof.scopeSha256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256);
 assert.deepEqual(report.capture.source.providers[0].paginationProof.retryPolicy,AUTOPAPA_QUEUE_FULL_RETRY_POLICY);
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
test('actual scheduled cycle invocation seals its own compiled caller and canonical lease reader without source workflow impersonation',async t=>{
 const f=await hostNativeFixture(t,{profile:'cycle'}),sealed=await sealGeorgiaHostPackage({...f,profile:'cycle'});
 assert.equal(sealed.binding.job,'cycle');assert.equal(sealed.binding.invocation.event,'schedule');assert.equal(sealed.binding.invocation.action,'cycle');
 assert.equal(sealed.binding.invocation.sourceSha,sealed.binding.invocation.approvedSourceSha);assert.equal(sealed.binding.invocation.markerPath,undefined);
 assert.ok(sealed.sourceFiles.some(file=>file.path==='scripts/catalog-next/georgia-cycle-entry.mjs'));
 assert.ok(sealed.sourceFiles.some(file=>file.path==='.github/workflows/catalog-next-georgia-cycle.yml'));
 assert.ok(sealed.sourceFiles.some(file=>file.path==='scripts/catalog-next/georgia-complete-source-host-lease.mjs'));
 assert.ok(sealed.sourceFiles.some(file=>file.path==='scripts/catalog-next/parser-market-state.mjs'));
 assert.equal(sealed.binding.cycleLease,undefined);assert.equal(sealed.binding.nonce,undefined);
 const runtime=await import(pathToFileURL(sealed.paths[1]).href),capture=hostCaptureFixture({pages:1});
 const held={version:1,kind:'georgia-lease-v1',market:'georgia',epoch:7,status:'held',owner:structuredClone(f.identity),
  nonce:'fa'.repeat(16),expiresAt:new Date(capture.time()+600000).toISOString()};
 capture.objects.set(GEORGIA_HOST_LEASE_KEY,parserMarketStateModel('georgia').bytes(held));
 const report=await runtime.runGeorgiaHostCapture({...capture.args,binding:sealed.binding,packageSha256:sealed.packageSha256,
  cycleLease:{owner:held.owner,epoch:held.epoch,nonce:held.nonce},nativeAuthority:async()=>({checkedAt:capture.args.now()})});
 assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.marketCoverageComplete,true);
 assert.equal(report.capture.source.providers[0].paginationProof.scopeSha256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256);
 assert.deepEqual(report.capture.source.providers[0].paginationProof.retryPolicy,AUTOPAPA_QUEUE_FULL_RETRY_POLICY);
});
