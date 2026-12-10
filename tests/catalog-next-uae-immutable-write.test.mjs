import test from 'node:test';
import {uaeStateBytes} from '../scripts/catalog-next/uae-state.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createAndVerifyUaeImmutable,safeUaeStorageDiagnostic,safeUaeImmutableDiagnostic} from '../scripts/catalog-next/uae-immutable-write.mjs';
import {createPrivateUaeGenerationStorage} from '../scripts/catalog-next/uae-private-storage.mjs';
import {savePrivateUaeGeneration,restorePrivateUaeGeneration} from '../scripts/catalog-next/uae-private-generation.mjs';

const ROOT='catalog/market-rebuild/v1/uae/',KEY=ROOT+'runs/123/1/source/pages/1.json';
const GENERATION_KEY=ROOT+'runs/123/1/generation/files/query.sqlite/0-'+'a'.repeat(64);
const BODY=Buffer.from('exact private immutable bytes'),CANARY='private-url-body-credential';
const error=(method,outcome)=>Object.assign(Error(CANARY),{storageDiagnostic:{method,area:'source',attempts:1,...outcome},cause:Error(CANARY)});
const readTimeout=(message='uae_storage_transport',diagnostic={})=>Object.assign(Error(message),{
  storageDiagnostic:{method:'GET',area:'storage',attempts:3,transportCode:'TIMEOUT',...diagnostic}});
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
    run:extra=>createAndVerifyUaeImmutable({...options,...extra}),writes:()=>events.filter(row=>row.op==='create')};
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
      assert.equal(failure.message,'uae_immutable_create_unconfirmed');assert.equal(failure.immutableDiagnostic.writeAttempts,1);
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
    assert.equal(failure.message,'uae_immutable_conflict');assert.equal(failure.immutableDiagnostic.readback,'conflict');return true;
  });assert.equal(conflicting.writes().length,1);
  const failed=fixture();failed.hooks.create=()=>{throw error('PUT',{httpStatus:503});};
  failed.hooks.read=()=>{throw error('GET',{transportCode:'UND_ERR_HEADERS_TIMEOUT'});};
  await assert.rejects(()=>failed.run(),failure=>{
    assert.equal(failure.message,'uae_immutable_readback_failed');
    assert.deepEqual(failure.storageDiagnostic,{method:'GET',area:'source',attempts:1,transportCode:'UND_ERR_HEADERS_TIMEOUT'});
    assert.deepEqual(failure.immutableDiagnostic,{phase:'readback',writeAttempts:1,readbacks:1,writeAcknowledged:false,readback:'failed',writeHttpStatus:503});
    assert.equal(JSON.stringify(failure).includes(CANARY),false);return true;
  });assert.equal(failed.writes().length,1);
});

test('one exhausted acknowledged generation GET is retried with fresh authority, identical bytes and the original deadline',async()=>{
  for(const message of ['uae_storage_transport','uae_storage_incomplete']){
    const f=fixture();let reads=0;
    f.hooks.read=()=>{if(++reads===1){f.advance(60000);throw readTimeout(message);}};
    const result=await f.run({key:GENERATION_KEY});
    assert.equal(result.verified,true);assert.deepEqual(result.data,BODY);
    assert.equal(result.writeAttempts,1);assert.equal(result.readbacks,2);assert.equal(f.writes().length,1);
    assert.deepEqual(f.events.map(row=>row.op),['authority','create','read','authority','read','authority']);
    assert.ok(f.events.filter(row=>row.options).every(row=>row.options.deadlineAt===280000));
    assert.ok(f.events.filter(row=>row.key).every(row=>row.key===GENERATION_KEY));
  }
  const f=fixture(),deadline=f.now()+90000;let reads=0;
  f.hooks.read=()=>{if(++reads===1){f.advance(60000);throw readTimeout();}};
  assert.equal((await f.run({key:GENERATION_KEY,deadlineAt:new Date(deadline).toISOString()})).verified,true);
  assert.ok(f.events.filter(row=>row.options).every(row=>row.options.deadlineAt===deadline));
});

test('a failed extra read, missing object, malformed result or changed bytes never leads to another PUT',async()=>{
  for(const [outcome,code,readback] of [
    ['timeout','readback_failed','failed'],['missing','create_unconfirmed','absent'],
    ['shape','readback_shape','failed'],['changed','conflict','conflict'],
  ]){
    const f=fixture();let reads=0;
    f.hooks.read=()=>{
      if(++reads===1||outcome==='timeout')throw readTimeout();
      if(outcome==='missing')return null;
      if(outcome==='shape')return {data:BODY};
      return Buffer.from('conflicting private generation bytes');
    };
    await assert.rejects(()=>f.run({key:GENERATION_KEY}),failure=>{
      assert.equal(failure.message,'uae_immutable_'+code);
      assert.equal(failure.immutableDiagnostic.readbacks,2);assert.equal(failure.immutableDiagnostic.writeAcknowledged,true);
      assert.equal(failure.immutableDiagnostic.readback,readback);
      if(outcome==='timeout')assert.deepEqual(failure.storageDiagnostic,{method:'GET',area:'storage',attempts:3,transportCode:'TIMEOUT'});
      return true;
    });
    assert.equal(reads,2);assert.equal(f.writes().length,1);assert.equal(f.events.filter(row=>row.op==='pause').length,0);
  }
});

test('unacknowledged writes and every read diagnosis outside the exact storage GET timeout stop immediately',async()=>{
  for(const failure of [readTimeout('uae_storage_read'),readTimeout('uae_storage_deadline'),
    readTimeout('uae_storage_object_acl'),readTimeout('uae_storage_transport',{method:'HEAD'}),
    readTimeout('uae_storage_transport',{area:'source'}),readTimeout('uae_storage_transport',{area:'lease'}),
    readTimeout('uae_storage_transport',{attempts:1}),readTimeout('uae_storage_transport',{attempts:2}),
    readTimeout('uae_storage_transport',{transportCode:'ECONNRESET'}),readTimeout('uae_storage_transport',{transportCode:'UNCLASSIFIED'}),
    Object.assign(Error('uae_storage_http'),{storageDiagnostic:{method:'GET',area:'storage',attempts:3,httpStatus:503}}),
    readTimeout('uae_storage_transport',{url:CANARY})]){
    const f=fixture();f.hooks.read=()=>{throw failure;};
    await assert.rejects(()=>f.run({key:GENERATION_KEY}),value=>{
      assert.equal(value.message,'uae_immutable_readback_failed');assert.equal(value.immutableDiagnostic.readbacks,1);
      assert.equal(JSON.stringify(value).includes(CANARY),false);return true;
    });
    assert.equal(f.writes().length,1);assert.equal(f.events.filter(row=>row.op==='authority').length,1);
  }
  const f=fixture();f.hooks.create=(key,bytes)=>{f.objects.set(key,Buffer.from(bytes));throw error('PUT',{transportCode:'TIMEOUT'});};
  f.hooks.read=()=>{throw readTimeout();};
  await assert.rejects(()=>f.run({key:GENERATION_KEY}),value=>{
    assert.equal(value.message,'uae_immutable_readback_failed');assert.equal(value.immutableDiagnostic.writeAcknowledged,false);
    assert.equal(value.immutableDiagnostic.readbacks,1);return true;
  });assert.equal(f.writes().length,1);
});

test('lost authority and expiration of the original budget prohibit the extra generation GET',async()=>{
  for(const mode of ['lease','deadline','authority_deadline']){
    const f=fixture();let authorities=0;
    f.hooks.read=()=>{f.advance(mode==='deadline'?180000:60000);throw readTimeout();};
    f.hooks.authority=()=>{if(++authorities===2){
      if(mode==='lease')throw Error('uae_state_lease_lost');
      if(mode==='authority_deadline')f.advance(120000);
    }};
    await assert.rejects(()=>f.run({key:GENERATION_KEY}),value=>{
      assert.equal(value.message,mode==='lease'?'uae_immutable_authority_failed':'uae_immutable_deadline');
      assert.equal(value.immutableDiagnostic.readbacks,1);return true;
    });
    assert.equal(f.writes().length,1);assert.equal(f.events.filter(row=>row.op==='read').length,1);
  }
});

test('timeout recovery cannot exceed five total readbacks or feed absence into another conditional create',async()=>{
  for(const timeoutAt of [4,5]){
    const f=fixture();let reads=0;f.hooks.create=()=>true;
    f.hooks.read=()=>{if(++reads===timeoutAt)throw readTimeout();return null;};
    await assert.rejects(()=>f.run({key:GENERATION_KEY}),value=>{
      assert.equal(value.message,timeoutAt===4?'uae_immutable_create_unconfirmed':'uae_immutable_readback_failed');
      assert.equal(value.immutableDiagnostic.readbacks,5);return true;
    });
    assert.equal(reads,5);assert.equal(f.writes().length,timeoutAt===4?2:3);
  }
});

test('three conditional creates are the hard limit even when every write acknowledgement reports success but readback is absent',async()=>{
  const f=fixture();f.hooks.create=()=>true;
  await assert.rejects(()=>f.run(),failure=>{
    assert.equal(failure.message,'uae_immutable_create_unconfirmed');
    assert.deepEqual(failure.immutableDiagnostic,{phase:'create',writeAttempts:3,readbacks:5,writeAcknowledged:true,readback:'absent'});return true;
  });
  assert.equal(f.writes().length,3);assert.equal(f.events.filter(row=>row.op==='pause').length,2);
});

test('a lost lease or owner stop after the absence proof prevents the next write',async()=>{
  const f=fixture();let authority=0;f.hooks.create=()=>{throw error('PUT',{httpStatus:503});};
  f.hooks.authority=()=>{if(++authority===2)throw Error('uae_state_lease_lost');};
  await assert.rejects(()=>f.run(),failure=>{
    assert.equal(failure.message,'uae_immutable_authority_failed');assert.equal(failure.immutableDiagnostic.phase,'authority');return true;
  });assert.equal(f.writes().length,1);assert.equal(f.events.filter(row=>row.op==='read').length,2);
});

test('the caller deadline is forwarded and checked before every further read or conditional create',async()=>{
  const unopened=fixture();await assert.rejects(()=>unopened.run({deadlineAt:unopened.now()}),/uae_immutable_deadline/);
  assert.equal(unopened.events.length,0);
  const f=fixture(),deadline=f.now()+1000;f.hooks.create=()=>{throw error('PUT',{httpStatus:503});};
  f.hooks.read=()=>{f.advance(1000);return null;};
  await assert.rejects(()=>f.run({deadlineAt:deadline}),failure=>{
    assert.equal(failure.message,'uae_immutable_deadline');assert.equal(failure.immutableDiagnostic.writeAttempts,1);return true;
  });
  assert.equal(f.writes().length,1);assert.equal(f.events.filter(row=>row.op==='read').length,1);
  assert.ok(f.events.filter(row=>row.options).every(row=>row.options.deadlineAt===deadline));
});

test('mutable state, foreign market and malformed capability cannot enter the recreation helper',async()=>{
  for(const key of [ROOT+'lease.json',ROOT+'accepted.json',ROOT+'intent.json','catalog/market-rebuild/v1/china/runs/123/1/source/pages/1.json']){
    const f=fixture();await assert.rejects(()=>f.run({key}),/^Error: uae_storage_/);assert.equal(f.events.length,0);
  }
  const f=fixture();await assert.rejects(()=>f.run({assertAuthority:undefined}),/capabilities/);assert.equal(f.events.length,0);
});

test('diagnostic sanitizers reject extra data, coercion objects and accessors',()=>{
  const lease={method:'GET',area:'lease',attempts:6,transportCode:'TIMEOUT'};
  assert.deepEqual(safeUaeStorageDiagnostic(lease),lease);
  for(const row of [{...lease,attempts:7},{...lease,area:'controls'},{...lease,area:'source'},{...lease,method:'PUT'}])
    assert.equal(safeUaeStorageDiagnostic(row),null);
  assert.equal(safeUaeStorageDiagnostic({method:'PUT',area:'source',attempts:1,httpStatus:503,url:CANARY}),null);
  assert.equal(safeUaeStorageDiagnostic({method:'PUT',area:'source',attempts:1,transportCode:{toString:()=> 'TIMEOUT'}}),null);
  let accessed=0;const diagnostic={method:'PUT',area:'source',attempts:1};
  Object.defineProperty(diagnostic,'httpStatus',{enumerable:true,get(){accessed++;return 503;}});
  assert.equal(safeUaeStorageDiagnostic(diagnostic),null);assert.equal(accessed,0);
  assert.equal(safeUaeImmutableDiagnostic({phase:'create',writeAttempts:3,readbacks:5,writeAcknowledged:false,readback:'absent',body:CANARY}),null);
  const safe={phase:'readback',writeAttempts:1,readbacks:1,writeAcknowledged:false,readback:'failed',readErrorCode:'uae_storage_missing_changed'};
  assert.deepEqual(safeUaeImmutableDiagnostic(safe),safe);
  assert.equal(safeUaeImmutableDiagnostic({...safe,readErrorCode:CANARY}),null);
  assert.equal(safeUaeImmutableDiagnostic({...safe,readErrorCode:{toString:()=> 'uae_storage_read'}}),null);
});

test('the real private-generation adapter saves and restores exact files across a transient create refusal and a lost complete acknowledgement',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'uae-immutable-generation-'));
  const objects=new Map(),writes=[],owner={runId:'123',attempt:'1',revision:'a'.repeat(40)};let failedPart=false,lostComplete=false;
  const storage=createPrivateUaeGenerationStorage({owner,storage:{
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
      'RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite'];
    const files={},contents={};for(const name of names){files[name]=path.join(directory,name);contents[name]=Buffer.from(name.repeat(200));await fs.writeFile(files[name],contents[name]);}
    const sha=bytes=>createHash('sha256').update(bytes).digest('hex');let authority=0;
    const saved=await savePrivateUaeGeneration({storage,owner,files,binding:{market:'uae',generationId:'gen_uae_123_1',runtimeSha:'b'.repeat(40),
      sourceDescriptorSha256:sha(contents['SOURCE.json']),generationManifestSha256:sha(contents['GENERATION.json'])},assertAuthority:async()=>{authority++;}});
    assert.equal(writes.filter(key=>key===writes[0]).length,2);assert.equal(writes.filter(key=>key.endsWith('/complete.json')).length,1);
    assert.ok(writes.at(-1).endsWith('/complete.json'));assert.ok(authority>=names.length*2);
    const restored=await restorePrivateUaeGeneration({storage,owner,expectedReceiptSha256:saved.receiptSha256,
      outputDirectory:path.join(directory,'restored'),names});
    for(const name of names)assert.deepEqual(await fs.readFile(restored.paths[name]),contents[name]);

    // Reconciliation reads a canonical intent, while the immutable receipt
    // retains its original key order and must retain its exact checksum.
    const recovered=JSON.parse(uaeStateBytes({candidate:{owner}})).candidate.owner;
    assert.notEqual(JSON.stringify(recovered),JSON.stringify(owner));
    const resume=async identity=>restorePrivateUaeGeneration({storage,owner:identity,
      expectedReceiptSha256:saved.receiptSha256,outputDirectory:path.join(directory,'resume'),names});
    for(const mismatch of [{...recovered,revision:'c'.repeat(40)},{...recovered,runId:123},
      {...recovered,attempt:1},{...recovered,extra:true}]){
      await assert.rejects(resume(mismatch),/uae_generation_receipt_identity/);
    }
    const resumed=await resume(recovered);
    assert.equal(resumed.receiptSha256,saved.receiptSha256);
    for(const name of names)assert.deepEqual(await fs.readFile(resumed.paths[name]),contents[name]);
  }finally{await fs.rm(directory,{recursive:true,force:true});}
});

test('the real private-generation adapter writes complete only after a timed-out acknowledged part is verified',async()=>{
  for(const recover of [true,false]){
    const directory=await fs.mkdtemp(path.join(os.tmpdir(),'uae-immutable-readback-'));
    const owner={runId:'123',attempt:'1',revision:'a'.repeat(40)},objects=new Map(),writes=[],verified=new Set();
    const deadlineAt=new Date(Date.now()+60000).toISOString(),expectedDeadline=Date.parse(deadlineAt);
    let timedOutKey,failedReads=0,authorities=0,authorityAtFailure=0;
    const storage=createPrivateUaeGenerationStorage({owner,storage:{
      assertPrivateBucket:async()=>({verified:true}),
      async write(key,bytes,condition,options){
        assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(options.deadlineAt,expectedDeadline);
        assert.equal(objects.has(key),false,'read failure must never replay PUT');
        if(key.endsWith('/complete.json')){
          assert.equal(recover,true);assert.equal(verified.size,9);assert.ok(verified.has(timedOutKey));
        }
        writes.push(key);objects.set(key,Buffer.from(bytes));
      },
      async read(key,options){
        assert.equal(options.deadlineAt,expectedDeadline);
        timedOutKey??=key;
        if(key===timedOutKey){
          failedReads++;
          if(failedReads===1){authorityAtFailure=authorities;throw readTimeout();}
          assert.ok(authorities>authorityAtFailure,'fresh authority is required before the extra GET');
          if(!recover)throw readTimeout();
        }
        if(key.includes('/files/'))verified.add(key);
        return {found:true,data:Buffer.from(objects.get(key))};
      },
    }});
    try{
      const names=['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json','RECONCILIATION.json',
        'RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite'];
      const files={},contents={};for(const name of names){files[name]=path.join(directory,name);contents[name]=Buffer.from(name.repeat(200));await fs.writeFile(files[name],contents[name]);}
      const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
      const save=()=>savePrivateUaeGeneration({storage,owner,files,deadlineAt,
        binding:{market:'uae',generationId:'gen_uae_123_1',runtimeSha:'b'.repeat(40),
          sourceDescriptorSha256:sha(contents['SOURCE.json']),generationManifestSha256:sha(contents['GENERATION.json'])},
        assertAuthority:async()=>{authorities++;}});
      if(recover){
        const saved=await save();assert.equal(saved.receipt.files.length,9);
        assert.ok(writes.at(-1).endsWith('/complete.json'));assert.equal(writes.length,10);
      }else{
        await assert.rejects(save,/uae_immutable_readback_failed/);
        assert.equal(writes.some(key=>key.endsWith('/complete.json')),false);assert.equal(writes.length,1);
      }
      assert.equal(failedReads,2);assert.equal(writes.filter(key=>key===timedOutKey).length,1);
    }finally{await fs.rm(directory,{recursive:true,force:true});}
  }
});
