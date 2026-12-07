import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {buildGeorgiaGeneration,georgiaSourceDescriptor} from '../scripts/catalog-next/georgia-generation.mjs';
import {buildGeorgiaPreparedPresentationGeneration} from '../scripts/catalog-next/georgia-presentation-generation.mjs';
import {completeGeorgiaPreparedPresentation} from '../scripts/catalog-next/georgia-prepared-presentation.mjs';
import {captureGeorgiaPresentationSources} from '../scripts/catalog-next/georgia-presentation-capture.mjs';
import {historicalGeorgiaFxRequest} from '../scripts/catalog-next/georgia-presentation-fx.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration,restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {quoteCityDelivery,DELIVERY_TARIFF_VERSION} from '../apps/web/lib/catalog/city-delivery.ts';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const sourceAt='2026-12-06T10:42:25.698Z',pricedAt='2026-12-06T11:22:14.100Z',observedAt='2026-12-07T01:24:11.350Z';
const runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66',AUTO='autopapa_georgia_open',MY='myauto_georgia_list';
const sourceUrl='https://autopapa.ge/en/usd/chevrolet/trailblazer/900410',sourceOfferId='900410';
const flag='https://autopapa.ge/system/flags/2.jpg',medium='https://autopapa.ge/system/car/photos/008/613/855/medium.jpg?1749760374';
const city='Новокузнецк',owner={runId:'91',attempt:'1',revision:'e'.repeat(40)},generationId='gen_georgia_91_1';
const fxXml=Buffer.from('<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>');
const image=url=>({id:hash(url),url,objectKey:'',checksum:'',size:0,mimeType:''});

// Pricing amounts and the pagination proof below are explicit offline inputs.
// Actual builders, SQLite, gallery replay and private part writer are exercised.
function inputs({empty=false}={}){
  const row={id:hash(AUTO+':'+sourceOfferId).slice(0,24),sourceId:AUTO,sourceOfferId,market:'georgia',offerType:'fixed',status:'active',
    make:'Chevrolet',model:'Trailblazer',year:2022,fuel:'petrol',engineCc:1300,powerHp:155,mileageKm:60000,
    sourcePrice:16500,sourceCurrency:'USD',updatedAt:sourceAt,firstSeenAt:sourceAt,images:[image(medium),image(flag)],cardImageUrl:medium,
    operational:{sourceUrl,raw:{unchanged:'synthetic pricing input with real gallery identity'}}};
  const count=empty?0:1;
  const paginationProof={version:1,kind:'autopapa-observed-next-chain-proof-v1',scopeSha256:'a'.repeat(64),pageCount:1,
    rawRows:count,uniqueSourceIds:count,duplicateRows:0,firstPage:1,terminalPage:1,terminalReceiptSha256:'b'.repeat(64),
    fixedRequestScope:true,continuousObservedNext:true,terminalPagerProven:true,allCanonicalRowsAccountedFor:true,
    canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false};
  const providers=[{sourceId:AUTO,status:'captured_complete',sourceCount:count,pageCount:1,rawRows:count,paginationProof},
    {sourceId:MY,status:'not_collected',sourceCount:null,pageCount:null,rawRows:null,paginationProof:null}];
  const source={identity:{runId:'90',attempt:'1',revision:'d'.repeat(40)},sourceRoot:'catalog/market-rebuild/v1/georgia/runs/90/1/source/',
    collection:{key:'collection.json',bytes:1000,sha256:'c'.repeat(64)},sourceStartedAt:sourceAt,sourceObservedAt:sourceAt,sourceFinishedAt:sourceAt,
    sourceCount:count,captureComplete:true,marketCoverageComplete:false,requiredSourceIds:[AUTO,MY],providers,
    paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256:'f'.repeat(64),rawRows:count,uniqueSourceIds:count,providers}};
  const normalizedSnapshot={version:1,updatedAt:sourceAt,sourceCount:count,items:empty?[]:[row]},semanticModels=[{make:row.make,model:row.model,aliases:[],makeAliases:[]}];
  const rate={currency:'USD',cbrRate:83.3782,nominal:1,effectiveRate:83.3782,rateDate:'2026-12-05',rateSource:'cbr_live'};
  const fxReceipt={version:1,market:'georgia',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:pricedAt,observedAt:pricedAt,rates:{USD:rate}};
  const fxBatch={receipt:fxReceipt,receiptSha256:digest(fxReceipt)};
  const receipt={version:1,kind:'georgia-pricing-context-v1',market:'georgia',pricingMarket:'georgia',runtimeSha,sourceObservedAt:sourceAt,pricingAsOf:pricedAt,
    sourceBinding:{sourceCollectionSha:source.collection.sha256,sourceDescriptorSha256:digest(georgiaSourceDescriptor(source))},
    sourceSnapshotSha256:digest(normalizedSnapshot),semanticModelsSha256:digest(semanticModels),counts:{sourceOffers:count},fxBatch};
  const context={receipt,receiptSha256:digest(receipt)},base=1234567.4,currencyRate={...rate,sourcePrice:row.sourcePrice,sourcePriceRub:1375740};
  const preparedRow={...row,totalRub:base,sellerPriceRub:1375740,catalogPricingMode:'seller',calculationStatus:'needs_data',
    calculationSnapshot:{currencyRate},savedCalculationPreview:{version:'offline',totalRub:base,currencyRate:{...currencyRate},deliveryCity:''}};
  const prices={baseRub:base,values:{},quoteStatuses:{},patches:{}};
  for(const key of [city,'__unquoted__']){const quote=quoteCityDelivery(key,'georgia'),totalRub=base+quote.amountRub;
    prices.values[key]=totalRub;prices.quoteStatuses[key]=quote.status;prices.patches[key]={totalRub,deliveryQuote:quote,
      breakdownPatch:{replace:[{id:'rf-delivery',amountRub:quote.amountRub,amountType:'fixed'}],order:['car','rf-delivery']}};}
  const preparedBatch={version:1,kind:'georgia-pricing-batch-v1',completed:true,market:'georgia',pricingMarket:'georgia',
    contextReceiptSha256:context.receiptSha256,sourceCollectionSha:source.collection.sha256,runtimeSha,sourceObservedAt:sourceAt,pricingAsOf:pricedAt,
    networkAttempts:0,storageWrites:0,unsealedReads:0,deliveryCities:[city],deliveryTariffVersion:DELIVERY_TARIFF_VERSION,
    deliveryQuoteStatuses:{[city]:quoteCityDelivery(city,'georgia').status},offers:[preparedRow],
    dispositions:[{id:row.id,sourceOfferId,admitted:true,state:'priced',reason:'saved_scenario',missing:[]}],cityPrices:{[row.id]:prices},
    calculations:{[row.id]:{path:'saved_scenario',parameters:{year:2022,fuel:'petrol',engineCc:1300,powerHp:155},
      calculation:{totalRub:base,currencyRate:{...currencyRate},deliveryQuote:quoteCityDelivery('','georgia'),warnings:[],
        breakdown:[{id:'car',amountRub:base,amountType:'fixed'},{id:'rf-delivery',amountRub:0,amountType:'fixed'}]}}}};
  if(empty){preparedBatch.offers=[];preparedBatch.dispositions=[];preparedBatch.cityPrices={};preparedBatch.calculations={};}
  return {source,context,normalizedSnapshot,semanticModels,fxBatch,preparedBatch};
}
async function fixture(t,{galleryStatus=200,empty=false}={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-prepared-presentation-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const input=inputs({empty}),generation=await buildGeorgiaGeneration({...input,generationId,outputDirectory:path.join(root,'generation')});
  const pricingContextArchive=path.join(root,'PRICING_CONTEXT.tar.gz');
  await fs.writeFile(pricingContextArchive,'explicit offline archive bytes; the actual native archiver has separate replay tests');
  const prepared={...input,generation,paths:{directory:root,generation:path.join(root,'generation')}};
  const objects=new Map(),events=[],requests=[];
  const rawStorage={market:'georgia',assertPrivateBucket:async()=>({verified:true}),
    read:async key=>{events.push({kind:'read',key});return objects.has(key)?{found:true,data:Buffer.from(objects.get(key))}:{found:false,data:null};},
    write:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);
      events.push({kind:'write',key});objects.set(key,Buffer.from(bytes));}};
  const storage=createPrivateParserGenerationStorage({market:'georgia',owner,storage:rawStorage});
  const html=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url));
  const historical=historicalGeorgiaFxRequest(input.fxBatch);
  const request=async(url,options)=>{requests.push({url,method:options.method});
    assert.ok(url===sourceUrl||url===historical.requestUrl,'no source listing/current FX/other target');
    const response=new Response(url===sourceUrl?(galleryStatus===200?html:'source unavailable'):fxXml,
      {status:url===sourceUrl?galleryStatus:200,headers:{'content-type':url===sourceUrl?'text/html':'application/xml'}});
    Object.defineProperty(response,'url',{value:url});return response;};
  return {root,input,prepared,pricingContextArchive,objects,events,requests,storage,rawStorage,historical,
    args:{prepared,pricingContextArchive,owner,storage,assertAuthority:async()=>true,request,now:()=>observedAt}};
}
const connect=filename=>new DatabaseSync(filename,{readOnly:true,allowExtension:false});
async function fileHashes(directory){return Object.fromEntries(await Promise.all((await fs.readdir(directory)).map(async name=>
  [name,hash(await fs.readFile(path.join(directory,name)))])));}

test('a normal preparation captures the complete saved gallery and older comparison before its only private save',async t=>{
  const f=await fixture(t),before=await fileHashes(f.prepared.paths.generation),result=await completeGeorgiaPreparedPresentation(f.args);
  assert.deepEqual(await fileHashes(f.prepared.paths.generation),before);
  assert.equal(result.presentationPrepared,true);assert.equal(result.galleryRequests,1);assert.equal(result.historicalFxRequests,1);
  assert.deepEqual(f.requests.map(row=>row.url),[f.historical.requestUrl,sourceUrl]);
  assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  const next=result.generation,manifest=next.manifest;
  assert.equal(manifest.generationId,generationId);assert.equal(manifest.sourceObservedAt,sourceAt);assert.equal(manifest.pricingAsOf,pricedAt);
  assert.equal(manifest.presentationEnrichment.kind,'georgia-prepared-presentation-completion-v1');
  assert.equal(manifest.presentationEnrichment.parent,undefined);assert.equal(next.presentation.parent,undefined);
  assert.equal(manifest.source.marketCoverageComplete,false);assert.equal(manifest.activationAuthorized,false);assert.equal(manifest.published,false);
  const db=connect(next.paths.details),old=connect(f.prepared.generation.paths.details);t.after(()=>{db.close();old.close();});
  const row=JSON.parse(db.prepare('SELECT full_json FROM offers').get().full_json);
  assert.equal(row.images.length,18);assert.equal(row.images.some(image=>image.url===flag),false);
  assert.equal(row.totalRub,f.input.preparedBatch.offers[0].totalRub);
  assert.equal(row.calculationSnapshot.currencyRate.effectiveRate,83.3782);
  assert.equal(row.calculationSnapshot.currencyRate.previousEffectiveRate,82.3782);
  assert.deepEqual(db.prepare('SELECT * FROM city_ledgers').all(),old.prepare('SELECT * FROM city_ledgers').all());
  for(const name of ['SOURCE.json','FX_RECEIPT.json','RUNTIME_CONTEXT.json','NORMALIZED.json'])
    assert.deepEqual(await fs.readFile(next.files[name]),await fs.readFile(path.join(f.prepared.paths.generation,name)));
  assert.deepEqual(await fs.readFile(next.files['PRICING_CONTEXT.tar.gz']),await fs.readFile(f.pricingContextArchive));
  const saved=await savePrivateParserGeneration({market:'georgia',owner,storage:f.storage,files:next.files,
    binding:{market:'georgia',generationId,runtimeSha,sourceDescriptorSha256:manifest.files.source.sha256,
      generationManifestSha256:next.manifestSha256}});
  assert.equal(saved.receipt.files.length,13);assert.equal(saved.receipt.published,false);
  assert.equal(f.events.filter(event=>event.kind==='write'&&event.key.endsWith('/complete.json')).length,1);
  const restored=await restorePrivateParserGeneration({market:'georgia',owner,storage:f.storage,
    expectedReceiptSha256:saved.receiptSha256,outputDirectory:path.join(f.root,'restored'),names:Object.keys(next.files)});
  assert.equal(hash(await fs.readFile(restored.paths['GENERATION.json'])),next.manifestSha256);
  assert.equal(hash(await fs.readFile(restored.paths['GALLERY_SOURCE.ndjson'])),manifest.files.gallerySource.sha256);
  assert.equal([...f.objects.keys()].every(key=>key.startsWith(f.storage.root+'/')),true);
});

test('an actually verified empty source keeps the original prepared generation and performs no presentation requests',async t=>{
  const f=await fixture(t,{empty:true}),before=await fileHashes(f.prepared.paths.generation);
  const never=()=>assert.fail('empty source must not fetch, capture or build a presentation');
  const result=await completeGeorgiaPreparedPresentation({...f.args,request:never,capture:never,build:never});
  assert.equal(result.generation,f.prepared.generation);assert.equal(result.presentationPrepared,false);
  assert.equal(result.presentationStatus,'not_applicable_empty_source');assert.equal(result.galleryRequests,0);assert.equal(result.historicalFxRequests,0);
  assert.deepEqual(await fileHashes(f.prepared.paths.generation),before);assert.equal(f.objects.size,0);
  assert.equal(result.generation.manifest.rows,0);assert.equal(result.generation.manifest.sourceRows,0);
  assert.equal(result.generation.manifest.presentationEnrichment,undefined);assert.equal(Object.keys(result.files).length,11);
  const saved=await savePrivateParserGeneration({market:'georgia',owner,storage:f.storage,files:result.files,
    binding:{market:'georgia',generationId,runtimeSha,sourceDescriptorSha256:result.generation.manifest.files.source.sha256,
      generationManifestSha256:result.generation.manifestSha256}});
  assert.equal(saved.receipt.files.length,11);assert.equal(saved.receipt.published,false);
  assert.equal(f.requests.length,0);assert.equal([...f.objects.keys()].some(key=>key.includes('GALLERY_SOURCE')||key.includes('PRESENTATION.json')),false);
});

test('forged, changed or mismatched prepared inputs fail before any gallery, FX or private write',async t=>{
  for(const change of ['copy','manifest','snapshot','fx','file','owner'])await t.test(change,async t=>{
    const f=await fixture(t);
    if(change==='copy')f.prepared.generation=structuredClone(f.prepared.generation);
    if(change==='manifest')f.prepared.generation.manifest.rows++;
    if(change==='snapshot')f.prepared.normalizedSnapshot={...f.prepared.normalizedSnapshot,items:[]};
    if(change==='fx')f.prepared.fxBatch={...f.prepared.fxBatch,receiptSha256:'f'.repeat(64)};
    if(change==='file'){await fs.chmod(f.prepared.generation.paths.details,0o600);await fs.appendFile(f.prepared.generation.paths.details,'changed');}
    if(change==='owner')f.args.owner={...owner,runId:'92'};
    await assert.rejects(completeGeorgiaPreparedPresentation(f.args),/georgia_(?:generation|presentation_generation|prepared_presentation)_/);
    assert.equal(f.requests.length,0);assert.equal(f.objects.size,0);
  });
});

test('the fresh request boundary denies other IDs, listing URLs, current FX, credentialed or redirected requests',async t=>{
  for(const change of ['other_id','listing','current_fx','post','redirect','cookie','body'])await t.test(change,async t=>{
    const f=await fixture(t);let url=sourceUrl,options={method:'GET',redirect:'error',credentials:'omit'};
    if(change==='other_id')url=sourceUrl.replace('900410','900411');
    if(change==='listing')url='https://autopapa.ge/en/search';
    if(change==='current_fx')url='https://www.cbr.ru/scripts/XML_daily.asp';
    if(change==='post')options.method='POST';if(change==='redirect')options.redirect='follow';
    if(change==='cookie')options.headers={cookie:'synthetic=1'};if(change==='body')options.body='not permitted';
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,capture:async({request})=>request(url,options)}),
      /georgia_prepared_presentation_request_(?:scope|target)/);
    assert.equal(f.requests.length,0);assert.equal(f.objects.size,0);
  });
});

test('each source identity has a bounded retry capability and the older official publication is single-use',async t=>{
  for(const kind of ['gallery','historical'])await t.test(kind,async t=>{
    const f=await fixture(t),url=kind==='gallery'?sourceUrl:f.historical.requestUrl,limit=kind==='gallery'?5:1;
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,capture:async({request})=>{
      for(let index=0;index<=limit;index++)await request(url,{method:'GET',redirect:'error',credentials:'omit'});
    }}),new RegExp('georgia_prepared_presentation_'+kind+'_request_count'));
    assert.equal(f.requests.length,limit);assert.equal(f.objects.size,0);
  });
});

test('a saved gallery refusal preserves images and raw evidence while the independent price comparison remains usable',async t=>{
  const f=await fixture(t,{galleryStatus:403});
  const result=await completeGeorgiaPreparedPresentation(f.args);
  assert.deepEqual(f.requests.map(row=>row.url),[f.historical.requestUrl,sourceUrl]);
  assert.ok([...f.objects.keys()].some(key=>key.includes('/GALLERY_SOURCE.ndjson/')));
  assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  assert.equal(result.presentationPrepared,true);assert.equal(result.presentationStatus,'price_comparison_only_gallery_access_refused');
  assert.equal(result.galleryRequests,1);assert.equal(result.historicalFxRequests,1);
  const next=result.generation,coverage=next.manifest.presentationEnrichment.gallery;
  assert.equal(next.manifest.presentationEnrichment.scope,'price_comparison_only');assert.equal(coverage.status,'access_refused');
  assert.equal(coverage.attemptedRows,1);assert.equal(coverage.refusedRows,1);assert.equal(coverage.completeRows,0);assert.equal(coverage.galleryComplete,false);
  const db=connect(next.paths.details),before=connect(f.prepared.generation.paths.details);t.after(()=>{db.close();before.close();});
  const row=JSON.parse(db.prepare('SELECT full_json FROM offers').get().full_json),old=JSON.parse(before.prepare('SELECT full_json FROM offers').get().full_json);
  assert.deepEqual(row.images,old.images);assert.equal(row.cardImageUrl,old.cardImageUrl);assert.equal(row.totalRub,old.totalRub);
  assert.equal(row.calculationSnapshot.currencyRate.previousEffectiveRate,82.3782);
  assert.deepEqual(db.prepare('SELECT * FROM city_ledgers').all(),before.prepare('SELECT * FROM city_ledgers').all());
  const saved=await savePrivateParserGeneration({market:'georgia',owner,storage:f.storage,files:next.files,
    binding:{market:'georgia',generationId,runtimeSha,sourceDescriptorSha256:next.manifest.files.source.sha256,
      generationManifestSha256:next.manifestSha256}});
  assert.equal(saved.receipt.files.length,13);
  const namedRaw=saved.receipt.files.find(file=>file.name==='GALLERY_SOURCE.ndjson');assert.ok(namedRaw);
  const receiptParts=new Set(saved.receipt.files.flatMap(file=>file.parts.map(part=>part.key)));
  for(const key of f.objects.keys())if(key.includes('/files/'))assert.equal(receiptParts.has(key),true,'no unreferenced failure raw part');
});

test('a caller-supplied error or a transient server failure cannot authorize price-only fallback',async t=>{
  for(const kind of ['forged','server'])await t.test(kind,async t=>{
    const f=await fixture(t,{galleryStatus:503});
    const options=kind==='forged'?{capture:async()=>{throw Error('georgia_presentation_capture_http_status');}}:{};
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,...options}),/georgia_presentation_capture_http_status/);
    await assert.rejects(fs.stat(path.join(f.root,'presentation-generation','GENERATION.json')),{code:'ENOENT'});
    assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  });
});

test('an actually unavailable detail preserves old car imagery, rejects flags and reports partial gallery coverage',async t=>{
  const f=await fixture(t,{galleryStatus:404}),result=await completeGeorgiaPreparedPresentation(f.args);
  const db=connect(result.generation.paths.details);t.after(()=>db.close());
  const row=JSON.parse(db.prepare('SELECT full_json FROM offers').get().full_json);
  assert.deepEqual(row.images.map(image=>image.url),[medium]);assert.equal(row.totalRub,f.input.preparedBatch.offers[0].totalRub);
  assert.equal(result.generation.manifest.presentationEnrichment.gallery.galleryComplete,false);
  assert.equal(result.generation.manifest.presentationEnrichment.gallery.httpUnavailableRows,1);
  assert.equal(result.generation.manifest.source.marketCoverageComplete,false);
});

test('loss of authority after the first official response prevents gallery requests and a private completion',async t=>{
  const f=await fixture(t);let enabled=true;
  await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,assertAuthority:async()=>enabled,
    request:async(...args)=>{const response=await f.args.request(...args);enabled=false;return response;}}),/authority/);
  assert.deepEqual(f.requests.map(row=>row.url),[f.historical.requestUrl]);
  assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
});

test('altered capture counts or a changed prepared input cannot reach the fresh SQL completion',async t=>{
  for(const change of ['capture_count','prepared_file','pricing_archive'])await t.test(change,async t=>{
    const f=await fixture(t);let builds=0;
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,capture:async args=>{
      const captured=await captureGeorgiaPresentationSources(args);
      if(change==='capture_count')return {...captured,census:2};
      if(change==='pricing_archive')await fs.appendFile(f.pricingContextArchive,'changed');
      else{await fs.chmod(f.prepared.generation.paths.details,0o600);await fs.appendFile(f.prepared.generation.paths.details,'changed');}
      return captured;
    },build:async args=>{builds++;return buildGeorgiaPreparedPresentationGeneration(args);}}),
    /georgia_(?:prepared_presentation_(?:capture_result|prepared_input_changed)|presentation_generation_file_checksum)/);
    assert.equal(builds,0);assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  });
});
