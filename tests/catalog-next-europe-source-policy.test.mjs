import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {EUROPE_SOURCE_POLICY_PATH,EUROPE_SOURCE_POLICY_INSTRUCTION_DATE,checkedEuropeSourcePolicy,europeSourcePolicySha256}
  from '../scripts/catalog-next/europe-source-policy.mjs';
import {checkedEuropeSourceScope,europeSourceScopeSha256,europeRawSourcePageKey,validateEuropeSourceCompleteness,europeSourceRefreshDue}
  from '../scripts/catalog-next/europe-source-contract.mjs';

const policyFile = new URL('../' + EUROPE_SOURCE_POLICY_PATH,import.meta.url);
const policy = () => JSON.parse(readFileSync(policyFile,'utf8'));
const hash = value => createHash('sha256').update(value).digest('hex');

test('committed Europe policy binds the latest owner clarification to mobile.de2015+ with no power, cc or upper-year cap', () => {
  const checked = checkedEuropeSourcePolicy(policy());
  assert.equal(EUROPE_SOURCE_POLICY_INSTRUCTION_DATE,'2026-12-05');
  assert.deepEqual(checked.scope,checkedEuropeSourceScope({version:1,market:'europe',sourceId:'mobile_de_open',
    years:{mode:'range',min:2015,max:null},powerHp:{mode:'all'},engineCc:{mode:'all'}}));
  assert.deepEqual(checked.damage,{mode:'unspecified'});
  assert.deepEqual(checked.limits,{maximumSourceRows:null,maximumPages:null});
  assert.deepEqual(checked.authority,{collection:false,sourceCompleteness:false,publication:false,withdrawal:false});
  assert.equal(checked.refresh.intervalHours,48);
});

test('policy rejects inherited rolling years, new upper years, volume/power caps and damage exclusions', async t => {
  const cases = [
    ['old2020',p=>{p.scope.years.min=2020;}],
    ['old2022',p=>{p.scope.years.min=2022;}],
    ['rollingYear',p=>{p.scope.years={mode:'rolling',years:6};}],
    ['upperYear',p=>{p.scope.years.max=2026;}],
    ['unconfirmedAllYears',p=>{p.scope.years={mode:'all'};}],
    ['engineCap',p=>{p.scope.engineCc={mode:'range',min:null,max:2000};}],
    ['powerCap',p=>{p.scope.powerHp={mode:'range',min:null,max:160};}],
    ['positivePowerOnly',p=>{p.scope.powerHp={mode:'range',min:1,max:null};}],
    ['damFalse',p=>{p.damage={mode:'exclude_damaged'};}],
    ['implicitDamQuery',p=>{p.scope.dam=false;}],
    ['anotherProvider',p=>{p.sourceId=p.scope.sourceId='autoscout_europe_open';}],
    ['historicVolumeQuota',p=>{p.limits.maximumSourceRows=50000;}],
    ['pageQuota',p=>{p.limits.maximumPages=2000;}],
  ];
  for (const [name,change] of cases) await t.test(name,() => {
    const value=policy();change(value);assert.throws(()=>checkedEuropeSourcePolicy(value),/europe_(?:policy|source)_/);
  });
});

test('raw unknown, invalid and unpriced retention cannot be replaced by admission filtering', async t => {
  for (const [name,replacement] of [['beforeParsing',false],['beforeAdmission',false],['unknownValues','drop'],
    ['missingPrice','drop'],['invalidRows','drop']]) await t.test(name,() => {
      const value=policy();value.rawCapture[name]=replacement;
      assert.throws(()=>checkedEuropeSourcePolicy(value),/europe_policy_raw_capture/);
    });
});

test('confirmed scope passes the raw receipt contract without turning unknown years or reconciled pages into publication authority', () => {
  const checked=checkedEuropeSourcePolicy(policy()), owner={runId:'601',attempt:'1'};
  const rows=[{id:'1001',year:2015,powerHp:180,engineCc:4500,price:15000},
    {id:'1002',year:null,powerHp:null,engineCc:null,price:null},{id:'1003',year:2014,powerHp:'invalid',price:-1}];
  const start='2026-12-05T05:00:00.000Z',received='2026-12-05T05:00:01.000Z',retained='2026-12-05T05:00:02.000Z',
    parsed='2026-12-05T05:00:03.000Z',finished='2026-12-05T05:00:04.000Z';
  const bytes=Buffer.from(JSON.stringify(rows)),rawHash=hash(bytes);
  const result=validateEuropeSourceCompleteness({version:1,kind:'europe-source-capture-v1',identity:owner,scope:checked.scope,
    startedAt:start,providerCount:3,routes:[{routeId:'declared',providerCount:3,pageCount:1}],
    pages:[{routeId:'declared',pageNumber:1,scopeSha256:europeSourceScopeSha256(checked.scope),providerCount:3,pageCount:1,
      hasNext:false,truncated:false,receivedAt:received,parsedAt:parsed,rawRowCount:3,sourceIds:rows.map(row=>row.id),
      raw:{storage:'reg',key:europeRawSourcePageKey(owner,'declared',1),bytes:bytes.length,sha256:rawHash,
        readbackBytes:bytes.length,readbackSha256:rawHash,retainedAt:retained}}],
    completion:{completed:true,providerCount:3,finishedAt:finished}});
  assert.equal(result.rawRows,3);assert.equal(result.uniqueSourceRows,3);assert.equal(result.sourceCompleteness,false);
  assert.equal(result.publicationAuthority,false);assert.equal(result.withdrawalAuthority,false);
  assert.equal(result.partitionCoverage,'unproven');assert.equal(result.upstreamSnapshotConsistency,'unproven');
  assert.deepEqual(rows[1],{id:'1002',year:null,powerHp:null,engineCc:null,price:null});
});

test('48h policy uses accepted source observation and grants no authority through a due decision', () => {
  const p=policy();assert.equal(checkedEuropeSourcePolicy(p).refresh.basis,'accepted_source_observed_at');
  assert.equal(europeSourceRefreshDue({acceptedSourceObservedAt:'2026-12-05T05:00:00.000Z',now:'2026-12-07T04:59:59.999Z'}),false);
  assert.equal(europeSourceRefreshDue({acceptedSourceObservedAt:'2026-12-05T05:00:00.000Z',now:'2026-12-07T05:00:00.000Z'}),true);
  for (const hours of [24,72]) {
    const value=policy();value.refresh.intervalHours=hours;assert.throws(()=>checkedEuropeSourcePolicy(value),/europe_policy_refresh/);
  }
  for (const key of Object.keys(p.authority)) {
    const value=policy();value.authority[key]=true;assert.throws(()=>checkedEuropeSourcePolicy(value),/europe_policy_authority/);
  }
});

test('canonical policy is detached, deeply frozen and digest-stable under JSON key order changes', () => {
  const input=policy(),checked=checkedEuropeSourcePolicy(input),fingerprint=europeSourcePolicySha256(input);
  const reversed=Object.fromEntries(Object.entries(input).reverse());
  assert.equal(europeSourcePolicySha256(reversed),fingerprint);
  assert.match(fingerprint,/^[a-f0-9]{64}$/);
  assert.equal(Object.isFrozen(checked),true);assert.equal(Object.isFrozen(checked.scope.years),true);
  assert.equal(Object.isFrozen(checked.rawCapture),true);assert.equal(Object.isFrozen(checked.authority),true);
  input.scope.years.min=2022;input.authority.collection=true;
  assert.equal(checked.scope.years.min,2015);assert.equal(checked.authority.collection,false);
  const stale=policy();stale.ownerInstruction.date='2026-11-24';
  assert.throws(()=>checkedEuropeSourcePolicy(stale),/europe_policy_instruction/);
});
