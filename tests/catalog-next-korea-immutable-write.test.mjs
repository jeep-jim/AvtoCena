import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createAndVerifyKoreaImmutable,safeKoreaStorageDiagnostic,safeKoreaImmutableDiagnostic} from '../scripts/catalog-next/korea-immutable-write.mjs';
import {createPrivateKoreaGenerationStorage} from '../scripts/catalog-next/korea-private-storage.mjs';
import {savePrivateKoreaGeneration,restorePrivateKoreaGeneration} from '../scripts/catalog-next/korea-private-generation.mjs';

const ROOT='catalog/market-rebuild/v1/korea/',KEY=ROOT+'runs/123/1/source/pages/1.json';
const BODY=Buffer.from('exact private immutable bytes'),CANARY='private-url-body-credential';
const error=(method,outcome)=>Object.assign(Error(CANARY),{storageDiagnostic:{method,area:'source',attempts:1,...outcome},cause:Error(CANARY)});
function fixture(){
  const objects=new Map(),events=[],hooks={create:null,read:null,authority:null,pause:null};let now=100000;
  const storage={
    async create(key,bytes,condition,options){
      events.push({op:'create',key,condition,options});assert.deepEqual(condition,{ifNoneMatch:'*'});
      const handled=await hooks.create?.(key,bytes,condition,options);if(handled)return;
      if(objects.has(key))throw error('PUT',{httpStatus:412});objects.set(key,Buffer.from(bytes));
    },
    async read(key,options){events.push({op:'read',key,options});
      const handled=await hooks.read?.(key,options);if(handled!==undefined)return handled;
      return objects.has(key)?Buffer.from(objects.get(key)):null;},
  };
  const options={storage,key:KEY,bytes:BODY,clock:()=>now,pause:async ms=>{
    events.push({op:'pause',ms});now+=ms;await hooks.pause?.();},
    assertAuthority:async()=>{events.push({op:'authority'});await hooks.authority?.();return true;}};
  return {objects,events,hooks,storage,options,advance:ms=>{now+=ms;},now:()=>now,
    run:extra=>createAndVerifyKoreaImmutable({...options,...extra}),writes:()=>events.filter(row=>row.op==='create')};
}

test('retryable create refusal is recreated only after fresh absence and authority, with exact unchanged bytes',async()=>{
  for(const status of [408,425,429,500,502,503,504]){
    const f=fixture();let calls=0;
    f.hooks.create=()=>{if(++calls===1)throw error('PUT',{httpStatus:status});};
    const result=await f.run();assert.equal(result.verified,true);assert.deepEqual(result.data,BODY);
    assert.equal(result.writeAttempts,2);assert.equal(result.readbacks,3);assert.equal(f.writes().length,2);
    assert.deepEqual(f.events.map(row=>row.op),['authority','create','read','pause','read','authority','create','read','authority']);
    assert.ok(f.events.filter(row=>row.options).every(row=>row.options.deadlineAt===280000));
  }
});

test('lost acknowledgement and delayed visibility settle exact bytes without replaying the mutation',async()=>{
  const lost=fixture();lost.hooks.create=(key,bytes)=>{lost.objects.set(key,Buffer.from(bytes));throw error('PUT',{transportCode:'ECONNRESET'});};
  const first=await lost.run();assert.equal(first.writeAttempts,1);assert.equal(first.readbacks,1);assert.deepEqual(first.data,BODY);
  const delayed=fixture();let reads=0;delayed.hooks.read=()=>{if(++reads===1)return null;};
  const second=await delayed.run();assert.equal(second.writeAttempts,1);assert.equal(second.readbacks,2);
  assert.deepEqual(second.data,BODY);assert.equal(delayed.writes().length,1);
});

test('permanent or unclassified failures never recreate an absent object; exact existing bytes still settle a conflict response',async()=>{
  for(const outcome of [{httpStatus:400},{httpStatus:401},{httpStatus:403},{httpStatus:404},{httpStatus:409},{httpStatus:412},
    {transportCode:'UNCLASSIFIED'},null]){
    const f=fixture();f.hooks.create=()=>{throw outcome?error('PUT',outcome):Error(CANARY);};
    await assert.rejects(()=>f.run(),failure=>{
      assert.equal(failure.message,'korea_immutable_create_unconfirmed');assert.equal(failure.immutableDiagnostic.writeAttempts,1);
      assert.equal(failure.immutableDiagnostic.readback,'absent');assert.equal(failure.cause,undefined);
      assert.equal(JSON.stringify(failure).includes(CANARY),false);return true;
    });
    assert.equal(f.writes().length,1);assert.equal(f.events.filter(row=>row.op==='pause').length,0);
  }
  const existing=fixture();existing.objects.set(KEY,BODY);const result=await existing.run();
  assert.equal(result.verified,true);assert.equal(result.writeAttempts,1);assert.equal(result.readbacks,1);
});

test('conflicting bytes and a failed readback stop before another create and retain the actual safe read/write diagnoses',async()=>{
  const conflicting=fixture();conflicting.objects.set(KEY,Buffer.from('different'));
  await assert.rejects(()=>conflicting.run(),failure=>{
    assert.equal(failure.message,'korea_immutable_conflict');assert.equal(failure.immutableDiagnostic.readback,'conflict');return true;
  });assert.equal(conflicting.writes().length,1);
  const failed=fixture();failed.hooks.create=()=>{throw error('PUT',{httpStatus:503});};
  failed.hooks.read=()=>{throw error('GET',{transportCode:'UND_ERR_HEADERS_TIMEOUT'});};
  await assert.rejects(()=>failed.run(),failure=>{
    assert.equal(failure.message,'korea_immutable_readback_failed');
    assert.deepEqual(failure.storageDiagnostic,{method:'GET',area:'source',attempts:1,transportCode:'UND_ERR_HEADERS_TIMEOUT'});
    assert.deepEqual(failure.immutableDiagnostic,{phase:'readback',writeAttempts:1,readbacks:1,writeAcknowledged:false,readback:'failed',writeHttpStatus:503});
    assert.equal(JSON.stringify(failure).includes(CANARY),false);return true;
  });assert.equal(failed.writes().length,1);
});

test('three conditional creates are the hard limit even when every write acknowledgement reports success but readback is absent',async()=>{
  const f=fixture();f.hooks.create=()=>true;
  await assert.rejects(()=>f.run(),failure=>{
    assert.equal(failure.message,'korea_immutable_create_unconfirmed');
    assert.deepEqual(failure.immutableDiagnostic,{phase:'create',writeAttempts:3,readbacks:5,writeAcknowledged:true,readback:'absent'});return true;
  });
  assert.equal(f.writes().length,3);assert.equal(f.events.filter(row=>row.op==='pause').length,2);
});

test('a lost lease or owner stop after the absence proof prevents the next write',async()=>{
  const f=fixture();let authority=0;f.hooks.create=()=>{throw error('PUT',{httpStatus:503});};
  f.hooks.authority=()=>{if(++authority===2)throw Error('korea_state_lease_lost');};
  await assert.rejects(()=>f.run(),failure=>{
    assert.equal(failure.message,'korea_immutable_authority_failed');assert.equal(failure.immutableDiagnostic.phase,'authority');return true;
  });assert.equal(f.writes().length,1);assert.equal(f.events.filter(row=>row.op==='read').length,2);
});

test('the caller deadline is forwarded and checked before every further read or conditional create',async()=>{
  const unopened=fixture();await assert.rejects(()=>unopened.run({deadlineAt:unopened.now()}),/korea_immutable_deadline/);
  assert.equal(unopened.events.length,0);
  const f=fixture(),deadline=f.now()+1000;f.hooks.create=()=>{throw error('PUT',{httpStatus:503});};
  f.hooks.read=()=>{f.advance(1000);return null;};
  await assert.rejects(()=>f.run({deadlineAt:deadline}),failure=>{
    assert.equal(failure.message,'korea_immutable_deadline');assert.equal(failure.immutableDiagnostic.writeAttempts,1);return true;
  });
  assert.equal(f.writes().length,1);assert.equal(f.events.filter(row=>row.op==='read').length,1);
  assert.ok(f.events.filter(row=>row.options).every(row=>row.options.deadlineAt===deadline));
});

test('mutable state, foreign market and malformed capability cannot enter the recreation helper',async()=>{
  for(const key of [ROOT+'lease.json',ROOT+'accepted.json',ROOT+'intent.json','catalog/market-rebuild/v1/china/runs/123/1/source/pages/1.json']){
    const f=fixture();await assert.rejects(()=>f.run({key}),/^Error: korea_storage_/);assert.equal(f.events.length,0);
  }
  const f=fixture();await assert.rejects(()=>f.run({assertAuthority:undefined}),/capabilities/);assert.equal(f.events.length,0);
});

test('diagnostic sanitizers reject extra data, coercion objects and accessors',()=>{
  const lease={method:'GET',area:'lease',attempts:6,transportCode:'TIMEOUT'};
  assert.deepEqual(safeKoreaStorageDiagnostic(lease),lease);
  for(const row of [{...lease,attempts:7},{...lease,area:'controls'},{...lease,area:'source'},{...lease,method:'PUT'}])
    assert.equal(safeKoreaStorageDiagnostic(row),null);
  assert.equal(safeKoreaStorageDiagnostic({method:'PUT',area:'source',attempts:1,httpStatus:503,url:CANARY}),null);
  assert.equal(safeKoreaStorageDiagnostic({method:'PUT',area:'source',attempts:1,transportCode:{toString:()=> 'TIMEOUT'}}),null);
  let accessed=0;const diagnostic={method:'PUT',area:'source',attempts:1};
  Object.defineProperty(diagnostic,'httpStatus',{enumerable:true,get(){accessed++;return 503;}});
  assert.equal(safeKoreaStorageDiagnostic(diagnostic),null);assert.equal(accessed,0);
  assert.equal(safeKoreaImmutableDiagnostic({phase:'create',writeAttempts:3,readbacks:5,writeAcknowledged:false,readback:'absent',body:CANARY}),null);
  const safe={phase:'readback',writeAttempts:1,readbacks:1,writeAcknowledged:false,readback:'failed',readErrorCode:'korea_storage_missing_changed'};
  assert.deepEqual(safeKoreaImmutableDiagnostic(safe),safe);
  assert.equal(safeKoreaImmutableDiagnostic({...safe,readErrorCode:CANARY}),null);
  assert.equal(safeKoreaImmutableDiagnostic({...safe,readErrorCode:{toString:()=> 'korea_storage_read'}}),null);
});

test('the real private-generation adapter saves and restores exact files across a transient create refusal and a lost complete acknowledgement',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'korea-immutable-generation-'));
  const objects=new Map(),writes=[],owner={runId:'123',attempt:'1',revision:'a'.repeat(40)};let failedPart=false,lostComplete=false;
  const storage=createPrivateKoreaGenerationStorage({owner,storage:{
    assertPrivateBucket:async()=>({verified:true}),
    async write(key,bytes,condition,options){
      writes.push(key);assert.deepEqual(condition,{ifNoneMatch:'*'});assert.ok(Number.isFinite(options.deadlineAt));
      if(!failedPart&&key.includes('/files/')){failedPart=true;throw error('PUT',{httpStatus:503});}
      if(objects.has(key))throw error('PUT',{httpStatus:412});objects.set(key,Buffer.from(bytes));
      if(key.endsWith('/complete.json')&&!lostComplete){lostComplete=true;throw error('PUT',{transportCode:'ECONNRESET'});}
    },
    async read(key){return objects.has(key)?{found:true,data:Buffer.from(objects.get(key))}:{found:false,data:null};},
  }});
  try{
    const names=['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json','RECONCILIATION.json',
      'RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite','reports.sqlite'];
    const files={},contents={};for(const name of names){files[name]=path.join(directory,name);contents[name]=Buffer.from(name.repeat(200));await fs.writeFile(files[name],contents[name]);}
    const sha=bytes=>createHash('sha256').update(bytes).digest('hex');let authority=0;
    const saved=await savePrivateKoreaGeneration({storage,owner,files,binding:{market:'korea',generationId:'gen_korea_123_1',runtimeSha:'b'.repeat(40),
      sourceDescriptorSha256:sha(contents['SOURCE.json']),generationManifestSha256:sha(contents['GENERATION.json'])},assertAuthority:async()=>{authority++;}});
    assert.equal(writes.filter(key=>key===writes[0]).length,2);assert.equal(writes.filter(key=>key.endsWith('/complete.json')).length,1);
    assert.ok(writes.at(-1).endsWith('/complete.json'));assert.ok(authority>=names.length*2);
    const restored=await restorePrivateKoreaGeneration({storage,owner,expectedReceiptSha256:saved.receiptSha256,
      outputDirectory:path.join(directory,'restored'),names});
    for(const name of names)assert.deepEqual(await fs.readFile(restored.paths[name]),contents[name]);
  }finally{await fs.rm(directory,{recursive:true,force:true});}
});
