import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as childProcess from 'node:child_process';
import {EventEmitter} from 'node:events';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createKoreaSourceIdentity,KOREA_SOURCE_SCOPE} from '../scripts/catalog-next/korea-contract.mjs';

test('prepare forwards its original overall deadline from source reuse through private generation saving',async t=>{
  // Isolate offline pricing and remote I/O; preparation, manifest validation,
  // source-file sealing and the actual save invocation remain real.
  if(!process.execArgv.includes('--experimental-test-module-mocks')){
    const env={...process.env};delete env.NODE_TEST_CONTEXT;
    const output=childProcess.execFileSync(process.execPath,['--experimental-test-module-mocks','--test','--test-reporter=tap',
      fileURLToPath(import.meta.url)],{env,stdio:['ignore','pipe','pipe'],timeout:30000,maxBuffer:1024**2}).toString();
    for(const line of ['# tests 1','# pass 1','# fail 0','# skipped 0'])assert.ok(output.split('\n').includes(line),line);
    return;
  }
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'korea-prepare-deadline-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'root'),runnerTemp=path.join(directory,'runner'),runtimeRoot=path.join(directory,'runtime');
  const owner={runId:'123',attempt:'1',revision:'a'.repeat(40)},runtimeSha='b'.repeat(40);
  const identity=createKoreaSourceIdentity({runId:owner.runId,attempt:owner.attempt,producerSha:owner.revision,scope:KOREA_SOURCE_SCOPE});
  const outputDirectory=path.join(runnerTemp,'korea-work-123-1','generation'),contextDirectory=path.join(directory,'context');
  const deadlineAt=new Date(Date.now()+5*3600000).toISOString(),sourceReceiptSha256='c'.repeat(64),receiptSha256='d'.repeat(64);
  const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),source=Buffer.from('sealed local source descriptor');
  const manifest={minimumYear:2015,rows:1,prepared:true,sourceObservedAt:'2026-12-04T06:30:04.800Z',
    pricingAsOf:'2026-12-04T10:45:26.986Z',files:{source:{name:'SOURCE.json'}}};
  const manifestRaw=Buffer.from(JSON.stringify(manifest)),manifestSha256=hash(manifestRaw);
  await fs.mkdir(path.join(root,'data/catalog'),{recursive:true});
  await fs.writeFile(path.join(root,'data/catalog/refresh-policy-v1.json'),'{}');
  await fs.mkdir(outputDirectory,{recursive:true,mode:0o700});
  await fs.mkdir(contextDirectory,{mode:0o700});
  await fs.writeFile(path.join(outputDirectory,'SOURCE.json'),source);
  await fs.writeFile(path.join(outputDirectory,'GENERATION.json'),manifestRaw);
  await fs.writeFile(path.join(outputDirectory,'PRICING_RESULT.json'),JSON.stringify({completed:true,runtimeSha,
    generationId:'gen_korea_123_1',manifestSha256}));
  let restores=0,workers=0,saves=0;
  const reuseUrl=new URL('../scripts/catalog-next/korea-source-reuse.mjs',import.meta.url);
  t.mock.module(reuseUrl.href,{namedExports:{...await import(reuseUrl.href),restoreKoreaCompleteSource:async options=>{
    restores++;assert.equal(options.deadlineAt,deadlineAt);
    return {identity,summary:{completeSha256:sourceReceiptSha256,count:1},
      local:{filename:path.join(outputDirectory,'SOURCE.json'),sha256:hash(source)}};
  }}});
  t.mock.module(new URL('../scripts/catalog-next/m1-2027-pricing.mjs',import.meta.url).href,{namedExports:{stageM1:(root,sha)=>{assert.equal(root,runtimeRoot);assert.equal(sha,runtimeSha);return {target:root,proof:{}};},m1Binding:()=>({})}});
  const contextUrl=new URL('../scripts/catalog-next/korea-runtime-context.mjs',import.meta.url);
  t.mock.module(contextUrl.href,{namedExports:{...await import(contextUrl.href),
    createKoreaRuntimeReader:()=>async()=>{throw Error('unexpected_runtime_read');},
    materializeKoreaRuntimeContext:async()=>({paths:{directory:contextDirectory,data:contextDirectory},
      receiptSha256:'e'.repeat(64),receipt:{calculationVersion:'test',files:[]}}),
  }});
  t.mock.module('node:child_process',{namedExports:{...childProcess,spawn:()=>{
    workers++;const child=new EventEmitter();child.stderr=new EventEmitter();queueMicrotask(()=>child.emit('close',0));return child;
  }}});
  const saveUrl=new URL('../scripts/catalog-next/korea-private-generation.mjs',import.meta.url);
  t.mock.module(saveUrl.href,{namedExports:{...await import(saveUrl.href),savePrivateKoreaGeneration:async options=>{
    saves++;assert.equal(options.deadlineAt,deadlineAt);
    assert.equal(options.binding.sourceDescriptorSha256,hash(source));assert.equal(options.binding.generationManifestSha256,manifestSha256);
    assert.equal(Object.hasOwn(options.files,'management-knowledge.json'),false,'legacy context retains explicit snapshot absence');
    return {receiptSha256,receipt:{kind:'synthetic-private-receipt',files:Object.keys(options.files).map(name=>({name}))}};
  }}});
  const {prepareKoreaGeneration}=await import(new URL('../scripts/catalog-next/korea-prepare.mjs?deadline-forward',import.meta.url).href);
  const prepared=await prepareKoreaGeneration({root,runtimeRoot,runnerTemp,owner,deadlineAt,sourceReference:{},
    plan:{market:'korea',minimumYear:2015,runtimeSha},environment:{},assertAuthority:async()=>true,
    storage:{readControls:async()=>({markets:{korea:{enabled:true}},sources:{encar_feed:{enabled:true}}})}});
  assert.equal(prepared.reference.receiptSha256,receiptSha256);assert.equal(prepared.reference.sourceReceiptSha256,sourceReceiptSha256);
  assert.deepEqual([restores,workers,saves],[1,1,1]);
});
