import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {m1Binding,m1Requested} from '../scripts/catalog-next/m1-2027-pricing.mjs';

test('M1 retains the matching market source and rejects an unaudited checkout',()=>{
  const china=m1Binding('c867fbba0115baa8b4013ad40999cc782713e62e');
  const other=m1Binding('6721b3804bb3d0d5d5668678f90fc0f8b518bab3');
  assert.notEqual(china.calculationVersion,other.calculationVersion);
  assert.throws(()=>m1Binding('a'.repeat(40)),/unreviewed/);
  const host=fs.readFileSync(new URL('../scripts/catalog-next/china-live.py',import.meta.url),'utf8');
  for(const proof of [china,other]) assert(host.includes(proof.calculationVersion));
});
test('only an explicit matching push can request early refresh',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'m1-marker-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const env={GITHUB_EVENT_PATH:path.join(root,'event')};
  const push={event:'push',markerPath:'.github/market-runs/catalog-next-europe-cycle.json',sourceSha:'c'.repeat(40)};
  fs.writeFileSync(env.GITHUB_EVENT_PATH,JSON.stringify({head_commit:{id:push.sourceSha,message:'Refresh M1 2027 europe'}}));
  assert.equal(m1Requested('europe',push,env),true);
  for(const event of ['schedule','workflow_dispatch','workflow_run'])assert.equal(m1Requested('europe',{...push,event},env),false);
  assert.equal(m1Requested('korea',push,env),false);
  assert.equal(m1Requested('europe',{...push,sourceSha:'d'.repeat(40)},env),false);
});
