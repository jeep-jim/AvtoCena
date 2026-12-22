import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {extractGeorgiaSavedFields,openVerifiedGeorgiaSavedFields,isVerifiedGeorgiaSavedFieldRecord,GEORGIA_FIELD_CONTEXT_SHA256,GEORGIA_BODY_CONTEXT_SHA256}
  from '../scripts/catalog-next/georgia-saved-fields.mjs';
import {autoPapaSourceUrl,parseAutoPapaSavedPage} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {collectAutoPapaProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {assembleGeorgiaProviderPreservingSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {preservingFixture,preservingMemory} from './helpers/georgia-preserving-source-fixture.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const AUTO='autopapa_georgia_open',id='900410';
const car=(id,mileage,body='SUV',transmission='automatic')=>({'@type':'Car',url:'https://autopapa.ge/en/usd/toyota/camry/'+id,
  mileageFromOdometer:{value:mileage,unitCode:'KMT'},bodyType:body,vehicleTransmission:transmission});
const original=(extra='',structured=[])=>parseAutoPapaSavedPage(Buffer.from(autoPapaHtml({last:1,rows:[{id,year:2022,price:10000,extra}],jsonRows:structured})),autoPapaSourceUrl(1)).items[0];
// Literal technical skeleton projected from native run47768570397's verified
// node IDs: article/div/ul/li (direct N K. km), svg icon, child i (M Miles),
// sibling li automatic. Unknown class names and unrelated content are omitted.
// This is an illustrative fixture, not a saved HTML/raw-hash replacement.
const technical=(km='144 000',miles='90 000',transmission='automatic')=>'<div><ul><li><svg><g><use></use></g></svg>'
  +km+' K. km / <i>'+miles+' Miles</i></li><li><svg><path></path></svg>'+transmission+'</li><li>2.5 l</li><li>petrol</li></ul></div>';
const badgeLayout=body=>'<div><div><h3><a href="/en/usd/toyota/camry/'+id+'">Toyota Camry</a><span>'+body+'</span></h3></div>'
  +technical().slice(5,-6)+'</div>';
const withLayout=(layout,structured=[])=>parseAutoPapaSavedPage(Buffer.from(autoPapaHtml({last:1,rows:[{id,year:2022,price:10000}],jsonRows:structured})
  .replace('</article>',layout+'</article>')),autoPapaSourceUrl(1)).items[0];

test('actual separate body badge is outside the title link despite its containing heading',()=>{
  assert.equal(GEORGIA_BODY_CONTEXT_SHA256,'6e01ad0e10ab4dab9c5b6bbdc8b71843a0c8bbb22b72b3c922eddfbc194de31a');
  for(const body of ['suv','hatchback','sedan']){const raw=withLayout(badgeLayout(body)),before=digest(raw),field=extractGeorgiaSavedFields(raw).bodyType;
    assert.equal(raw.facts.bodyType.status,'missing');assert.equal(field.status,'exact');assert.equal(field.value,body);
    assert.equal(field.witness.kind,'autopapa_saved_card_body_badge_v1');assert.equal(field.witness.separateFromCanonicalTitleLink,true);
    assert.equal(field.witness.originalToken,body);assert.equal(digest(raw),before);}
});
test('body words inside the title link, labelled text, aliases and unrelated spans are not body facts',()=>{
  const examples=[badgeLayout('suv').replace('<span>suv</span>',''),
    badgeLayout('suv').replace('</a><span>suv</span>','<span>suv</span></a>'),
    badgeLayout('suv').replace('<span>suv</span>','<span class="title">suv</span>'),
    badgeLayout('suv').replace('<span>suv</span>','<span><b>suv</b></span>'),
    badgeLayout('suv').replace('Toyota Camry','Toyota SUV').replace('<span>suv</span>',''),
    '<span>suv</span>'+technical()];
  for(const layout of examples)assert.notEqual(extractGeorgiaSavedFields(withLayout(layout)).bodyType.status,'exact');
  for(const body of ['crossover','offroad','estate','Body Type: sedan','Toyota Sedan','sedan / coupe','suv 2022']){
    const field=extractGeorgiaSavedFields(withLayout(badgeLayout(body))).bodyType;assert.equal(field.status,'ambiguous',body);assert.equal(field.value,null);}
});
test('body badge requires the same technical container and rejects price/contact contexts',()=>{
  for(const layout of [badgeLayout('suv').replace(technical().slice(5,-6),''),
    badgeLayout('suv').replace('<div><div><h3>','<div class="Contact"><div><h3>'),
    badgeLayout('suv').replace('<div><div><h3>','<div><div class="PRICE"><h3>')]){
    assert.equal(extractGeorgiaSavedFields(withLayout(layout)).bodyType.status,'missing');}
});
test('incompatible body badges or historical body evidence stay unknown',()=>{
  for(const raw of [withLayout(badgeLayout('suv')+badgeLayout('sedan')),withLayout(badgeLayout('sedan'),[car(id,144000,'SUV')])]){
    const before=digest(raw),field=extractGeorgiaSavedFields(raw).bodyType;assert.equal(field.status,'conflict');assert.equal(field.value,null);assert.equal(digest(raw),before);}
});

test('saved primary K. km is copied literally, without thousand scaling or secondary-unit conversion',()=>{
  assert.equal(GEORGIA_FIELD_CONTEXT_SHA256,'c68c0b30f8949de4ea93cd9e4cb2ab6b865803c6ab3fa3c0afeed3d31afbfcaf');
  const raw=original(technical('20','13')),before=digest(raw),fields=extractGeorgiaSavedFields(raw);
  assert.equal(raw.facts.mileageKm.status,'missing');assert.equal(fields.mileageKm.status,'exact');assert.equal(fields.mileageKm.value,20);
  assert.deepEqual(fields.mileageKm.witness.primary,{numberToken:'20',unit:'K. km'});
  assert.deepEqual(fields.mileageKm.witness.secondary,{numberToken:'13',unit:'Miles',role:'source_display_only'});
  assert.equal(fields.mileageKm.witness.conversion,null);assert.equal(fields.transmission.value,'automatic');
  assert.equal(fields.bodyType.status,'missing');assert.equal(fields.drive.status,'missing');assert.equal(digest(raw),before);
  assert.equal(Object.isFrozen(fields.mileageKm.witness),true);assert.equal(isVerifiedGeorgiaSavedFieldRecord(fields),false);
});
test('actual grouped and zero primary examples remain exact numeric kilometres',()=>{
  for(const [km,miles,value]of [['144 000','90 000',144000],['35 000','21 875',35000],['1 600','1 000',1600],['0','0',0]]){
    const fact=extractGeorgiaSavedFields(original(technical(km,miles))).mileageKm;assert.equal(fact.status,'exact');assert.equal(fact.value,value);}
  assert.equal(extractGeorgiaSavedFields(original(technical('144&nbsp;000','90&nbsp;000'))).mileageKm.value,144000);
});
test('ambiguous grouping, decimals, signs and exponents never become guessed mileage',()=>{
  for(const token of ['12.345','12,345','12 34','00020','-20','1e5','12.5']){
    const fact=extractGeorgiaSavedFields(original(technical(token,'10'))).mileageKm;assert.equal(fact.status,'ambiguous',token);assert.equal(fact.value,null);}
});
test('malformed or multiple secondary units make the new mileage observation unknown',()=>{
  for(const extra of [technical().replace('90 000 Miles','90 000 kilometres'),technical().replace('</i>','</i><i>91 000 Miles</i>'),
    technical().replace('90 000 Miles','<span>90 000 Miles</span>')]){
    const fact=extractGeorgiaSavedFields(original(extra)).mileageKm;assert.equal(fact.status,'ambiguous');assert.equal(fact.value,null);}
});
test('empty SVG shapes cannot alter the primary value, while text-bearing or linked icons cannot supply evidence',()=>{
  const shapes=technical('20','13').replace('<g><use></use></g>','<g><rect></rect><circle></circle><path></path></g>');
  assert.equal(extractGeorgiaSavedFields(original(shapes)).mileageKm.value,20);
  for(const replacement of ['<text>9000 K. km</text>','<a href="/contact"></a>']){
    const fields=extractGeorgiaSavedFields(original(technical('20','13').replace('<g><use></use></g>',replacement)));
    assert.equal(fields.mileageKm.status,'ambiguous');assert.equal(fields.mileageKm.value,null);}
});
test('conflicting primary fields and conflicting historical exact mileage fail the field closed',()=>{
  let raw=original(technical('100','63')+technical('200','125')),fields=extractGeorgiaSavedFields(raw);
  assert.equal(fields.mileageKm.status,'conflict');assert.equal(fields.mileageKm.value,null);
  raw=original(technical('20','13'),[car(id,20000)]);const before=digest(raw);fields=extractGeorgiaSavedFields(raw);
  assert.equal(fields.mileageKm.status,'conflict');assert.equal(raw.facts.mileageKm.value,20000);assert.equal(digest(raw),before);
});
test('body/title/price/link words and another article cannot supply technical values',()=>{
  for(const wrapper of [value=>'<header>'+value+'</header>',value=>'<div class="Title">'+value+'</div>',
    value=>'<a href="/en/usd/toyota/camry/'+id+'">'+value+'</a>',value=>'<div class="PRICE">'+value+'</div>']){
    const fields=extractGeorgiaSavedFields(original(wrapper(technical())));assert.equal(fields.mileageKm.status,'missing');assert.equal(fields.transmission.status,'missing');}
  const html=autoPapaHtml({last:1,rows:[{id,year:2022,price:10000,extra:'SUV automatic 100 km'},
    {id:'900411',year:2022,price:10000,extra:technical()}]});
  const [first,second]=parseAutoPapaSavedPage(Buffer.from(html),autoPapaSourceUrl(1)).items;
  assert.equal(extractGeorgiaSavedFields(first).mileageKm.status,'missing');assert.equal(extractGeorgiaSavedFields(first).bodyType.status,'missing');
  assert.equal(extractGeorgiaSavedFields(second).mileageKm.value,144000);
});
test('a standalone Miles annotation and unrelated automatic text are not the observed primary layout',()=>{
  const fields=extractGeorgiaSavedFields(original('<div>automatic</div><ul><li>100 Miles</li><li>automatic</li></ul>'));
  assert.equal(fields.mileageKm.status,'missing');assert.equal(fields.transmission.status,'missing');
});
test('explicit historical parser facts are preserved, including zero and unknown units',()=>{
  let raw=original('',[car(id,0)]),fields=extractGeorgiaSavedFields(raw);assert.equal(fields.mileageKm.value,0);
  assert.equal(fields.mileageKm.witness.kind,'historical_parser_fact');assert.equal(fields.bodyType.value,'suv');assert.equal(fields.transmission.value,'automatic');
  raw=original('156 hp');fields=extractGeorgiaSavedFields(raw);assert.equal(fields.powerHp.value,156);
  assert.equal(fields.powerHp.witness.kind,'historical_parser_fact');
  raw=original('3000 hp');fields=extractGeorgiaSavedFields(raw);assert.equal(fields.powerHp.status,'ambiguous');
  const unsupported=car(id,'12000');fields=extractGeorgiaSavedFields(original('',[unsupported]));assert.equal(fields.mileageKm.status,'missing');
  const unit=car(id,12);unit.mileageFromOdometer.unitCode='MI';fields=extractGeorgiaSavedFields(original('',[unit]));assert.equal(fields.mileageKm.status,'missing');
});
test('same explicit historical and DOM facts corroborate without mutating original parser output',()=>{
  const raw=original(technical('20','13'),[car(id,20)]),before=digest(raw),fields=extractGeorgiaSavedFields(raw);
  assert.equal(fields.mileageKm.value,20);assert.equal(fields.mileageKm.witness.kind,'historical_parser_fact');
  assert.equal(fields.mileageKm.witness.corroboratingSavedCard.kind,'autopapa_saved_card_primary_km_v1');assert.equal(digest(raw),before);
});
test('foreign raw-card hashes fail and malformed field boundaries remain unknown',()=>{
  const raw=original(technical());raw.rawCard.sha256='f'.repeat(64);assert.throws(()=>extractGeorgiaSavedFields(raw),/raw_identity/);
  for(const html of ['<article><a href="/en/usd/toyota/camry/900410">Toyota</a><div><ul><li>20 K. km</div></ul>',
    '<article><a href="/en/usd/toyota/camry/900410">Toyota</a><ul><li>20 K. km</li></ul><article></article>']){
    const row=original();row.rawCard={...row.rawCard,html,sha256:hash(html)};assert.equal(extractGeorgiaSavedFields(row).mileageKm.status,'ambiguous');}
});

async function verifiedFixture(){
  const base=await preservingFixture({retained:true}),provider=preservingMemory(base.provider.root),at='2026-12-06T06:00:00.000Z';
  const pages=[{rows:[{id:'900410',year:2022,price:10000},{id:'900411',year:2022,price:10000}],jsonRows:[car('900410',0),car('900411',5000)]},
    {rows:[{id:'900411',year:2022,price:10000},{id:'900412',year:2022,price:10000}],jsonRows:[car('900411',40000),car('900412',80000)]}];
  const saved=await collectAutoPapaProviderSource({identity:base.reference.identity,storage:provider,assertAuthority:async()=>true,now:()=>at,pause:async()=>{},
    request:async url=>{const page=Number(new URL(url).searchParams.get('page'));return new Response(autoPapaHtml({page,last:2,...pages[page-1]}),{headers:{'content-type':'text/html'}});}});
  const reference={...base.reference,collectionSha256:saved.collection.sha256};
  const args={...base.args,autoPapaReference:reference,openProviderStorage:async ref=>{assert.deepEqual(ref,reference);return provider;}};
  const source=await assembleGeorgiaProviderPreservingSource(args);let guards=0;
  const open=()=>openVerifiedGeorgiaSavedFields({source,storage:base.storage,openProviderStorage:args.openProviderStorage,assertAuthority:async()=>{guards++;}});
  return {source,provider,aggregate:base.storage,open,guards:()=>guards};
}
test('only full original canonical replay can issue capabilities; duplicate winners and retained rows reconcile',async()=>{
  const f=await verifiedFixture(),before=new Map([...f.provider.objects].map(([key,bytes])=>[key,hash(bytes)])),opened=await f.open();
  assert.throws(()=>opened.getCompletion(),/not_exhausted/);const records=[];for await(const record of opened.records)records.push(record);
  assert.equal(records.length,3);assert.equal(records.filter(row=>row.sourceOfferId==='900411').length,1);
  const winner=records.find(row=>row.sourceOfferId==='900411');assert.equal(winner.fields.mileageKm.value,40000);assert.equal(winner.provenance.sequence,2);
  assert.equal(records.every(row=>row.sourceId===AUTO&&isVerifiedGeorgiaSavedFieldRecord(row)),true);
  assert.equal(isVerifiedGeorgiaSavedFieldRecord(structuredClone(winner)),false);assert.equal(Object.isFrozen(winner.fields.mileageKm.witness),true);
  const completion=opened.getCompletion();assert.equal(completion.replayComplete,true);assert.equal(completion.rows,3);assert.equal(completion.sourceRows,4);
  assert.equal(completion.retainedRows,1);assert.equal(completion.fields.mileageKm.exact,3);assert.equal(completion.fields.drive.missing,3);
  assert.equal(completion.recordsSha256,hash(records.map(record=>JSON.stringify(record)+'\n').join('')));assert.equal(f.guards(),3);
  assert.deepEqual(new Map([...f.provider.objects].map(([key,bytes])=>[key,hash(bytes)])),before);
});
test('abandonment invalidates already-issued records and cannot claim completion',async()=>{
  const f=await verifiedFixture(),opened=await f.open(),first=await opened.records.next();assert.equal(isVerifiedGeorgiaSavedFieldRecord(first.value),true);
  await opened.records.return();assert.equal(isVerifiedGeorgiaSavedFieldRecord(first.value),false);assert.throws(()=>opened.getCompletion(),/not_exhausted/);
});
test('changed raw bytes between the complete first replay and continuation cannot issue capabilities',async()=>{
  const f=await verifiedFixture(),opened=await f.open();
  f.provider.objects.set(f.provider.root+'raw/autopapa-list/2.bin',Buffer.from('changed'));
  await assert.rejects(async()=>{for await(const record of opened.records){void record;}},/provider_changed|raw_changed|changed/);
  assert.throws(()=>opened.getCompletion(),/not_exhausted/);
});
test('failure at the final authority check invalidates all previously issued records',async()=>{
  const f=await verifiedFixture();let checks=0;const records=[];
  const opened=await openVerifiedGeorgiaSavedFields({source:f.source,storage:f.aggregate,openProviderStorage:async()=>f.provider,
    assertAuthority:async()=>++checks<3});
  await assert.rejects(async()=>{for await(const record of opened.records)records.push(record);},/georgia_saved_fields_authority/);
  assert.equal(records.length,3);assert.equal(records.some(isVerifiedGeorgiaSavedFieldRecord),false);assert.throws(()=>opened.getCompletion(),/not_exhausted/);
});
test('wrong accepted descriptor, authority and storage privacy cannot open trusted records',async()=>{
  const f=await verifiedFixture();let providerCalls=0;
  await assert.rejects(openVerifiedGeorgiaSavedFields({source:f.source,storage:f.aggregate,openProviderStorage:async()=>{providerCalls++;return f.provider;},assertAuthority:async()=>false}),/authority/);
  assert.equal(providerCalls,0);
  const source=structuredClone(f.source);source.sourceObservedAt='2026-12-06T07:00:00.000Z';
  await assert.rejects(openVerifiedGeorgiaSavedFields({source,storage:f.aggregate,openProviderStorage:async()=>f.provider}),{message:'georgia_preserving_source_reconciliation'});
  await assert.rejects(openVerifiedGeorgiaSavedFields({source:f.source,storage:{...f.aggregate,assertPrivateBucket:async()=>({verified:false})},openProviderStorage:async()=>f.provider}),/private_bucket/);
});
