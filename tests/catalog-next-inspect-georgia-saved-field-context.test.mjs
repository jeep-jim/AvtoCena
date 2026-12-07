import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {SAVED_FIELD_PINS} from '../scripts/catalog-next/inspect-georgia-saved-fields.mjs';
import {MARKER,OPERATION,WORKFLOW,MAX_GETS,MAX_RESPONSE_BYTES,MAX_CARDS,MAX_CARD_BYTES,MAX_BODY_LEAVES,
  createGeorgiaSavedFieldContextReader,projectGeorgiaRawFieldContext,readGeorgiaSavedFieldContext,
  verifyGeorgiaSavedFieldContextInvocation,georgiaSavedFieldContextMain} from '../scripts/catalog-next/inspect-georgia-saved-field-context.mjs';
import {collectAutoPapaProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {captureGeorgiaRetainedMyAuto} from '../scripts/catalog-next/georgia-retained-provider.mjs';
import {assembleGeorgiaProviderPreservingSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {preservingMemory} from './helpers/georgia-preserving-source-fixture.mjs';

const AUTO='autopapa_georgia_open',CANARY='PRIVATE_CONTEXT_CANARY';
const hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)),canonical=value=>Buffer.from(JSON.stringify(value)+'\n');
const PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/';
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'offline-access',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:CANARY};
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const clock=()=>Date.parse('2026-12-07T07:00:00.000Z');
const card=(body,id='900410')=>'<article class="car-card"><a class="title" href="/en/usd/toyota/camry/'+id+'">Toyota Camry</a>'+body+'</article>';
const rawRow=(html,id='900410')=>({sourceId:AUTO,sourceOfferId:id,rawCard:{boundary:'single_id_article',html,sha256:hash(html)}});
const project=body=>projectGeorgiaRawFieldContext(rawRow(card(body)));
const values=result=>[...new Set(result.nodes.flatMap(node=>[...(node.technical?.direct?.mileage??[]),...(node.technical?.subtree?.mileage??[])]))];

// Synthetic layout examples exercise safe projection; they do not establish
// the production DOM or justify interpreting the historical "K. km" label.
test('technical label/value siblings retain structural association and literal paired units',()=>{
  const out=project('<div class="specs"><div class="line_4"><span class="k">Mileage</span><span class="v">22 K. km <i>· 14 Miles</i></span></div>'
    +'<div><span class="k">Body Type</span><span class="v">SUV</span></div></div>');
  assert.deepEqual(values(out),['22 K. km','14 Miles']);
  const label=out.nodes.find(node=>node.technical?.direct?.labels.includes('Mileage'));
  const value=out.nodes.find(node=>node.technical?.direct?.mileage.includes('22 K. km'));
  assert.equal(label.parent,value.parent);assert.equal(value.tag,'span');assert.equal(value.insideLink,false);
  assert.ok(out.nodes.some(node=>node.classes.includes('line_4')));assert.equal(out.normalizedValuesProduced,false);
  assert.equal(JSON.stringify(out).includes('22000'),false);
});
test('zero, grouping and split text nodes remain tokens without inferred scale or conversion',()=>{
  assert.deepEqual(values(project('<div>0 K. km / 0 Miles</div>')),['0 K. km','0 Miles']);
  const out=project('<div><span>90&nbsp;000</span><span> K. km</span> / <i>56 250 Miles</i></div>');
  assert.ok(values(out).includes('90 000 K. km'));assert.ok(values(out).includes('56 250 Miles'));
  assert.equal(JSON.stringify(out).includes('mileageKm'),false);
});
test('allowlisted body, gearbox, drive and color words are diagnostic text only',()=>{
  const out=project('<div>Body Type: sedan</div><div>Transmission: automatic</div><div>Drive: front-wheel drive</div><div>Color: black</div>');
  const words=out.nodes.flatMap(node=>node.technical?.direct?.words??[]);
  assert.deepEqual(words,['sedan','automatic','front-wheel drive','black']);assert.equal(out.normalizedValuesProduced,false);
});
test('heading/link/title/price/contact descendants cannot leak tokens through ancestors',()=>{
  const out=project('<div><h2>pickup 777 Miles</h2><a href="/en/usd/toyota/camry/900410">SUV 888 Miles</a>'
    +'<div class="price">999 Miles</div><div class="contact">444 Miles</div><span>20 800 km</span></div>');
  assert.deepEqual(values(out),['20 800 km']);const encoded=JSON.stringify(out);
  for(const value of ['777 Miles','888 Miles','999 Miles','444 Miles','pickup'])assert.equal(encoded.includes(value),false);
  assert.ok(out.suppressedNodes>=5);
});
test('title, price and contact classes are suppressed regardless of their case',()=>{
  const out=project('<div><div class="Title">SUV 444 Miles</div><span class="PRICE">555 Miles</span>'
    +'<div class="Contact">666 Miles</div><span>Body Type: sedan</span><span>123 km</span></div>');
  assert.deepEqual(values(out),['123 km']);const encoded=JSON.stringify(out);
  for(const token of ['SUV','444 Miles','555 Miles','666 Miles'])assert.equal(encoded.includes(token),false);
});

test('a separate body-only header leaf exposes ancestry while the vehicle title remains suppressed',()=>{
  const out=project('<header class="header"><h2 class="title"><a href="/en/usd/toyota/camry/900410">'+CANARY+' Sedan 2022</a></h2>'
    +'<span class="body">SUV</span></header>');
  assert.equal(out.technicalNodes,0);assert.equal(out.bodyLeafContexts.length,1);
  const leaf=out.bodyLeafContexts[0];assert.equal(leaf.token,'SUV');assert.equal(leaf.insideHeader,true);
  for(const flag of ['insideHeading','insideTitle','insideLink'])assert.equal(leaf[flag],false);
  assert.equal(leaf.genericSuppressed,true);assert.deepEqual(leaf.suppressionReasons,['header']);
  assert.equal(leaf.diagnosticOnly,true);assert.equal(leaf.normalizedValuesProduced,false);
  const ancestry=leaf.ancestry.map(id=>out.nodes.find(node=>node.node===id));
  assert.deepEqual(ancestry.map(node=>node.tag),['article','header','span']);assert.deepEqual(ancestry.at(-1).classes,['body']);
  assert.ok(out.nodes.some(node=>node.tag==='h2'&&node.classes.includes('title')&&node.technical===null));
  assert.equal(JSON.stringify(out).includes(CANARY),false);assert.equal(JSON.stringify(out).includes('Sedan'),false);
});
test('body-only title, heading and link leaves retain explicit exclusion flags without becoming facts',()=>{
  const out=project('<header><h2 class="Title"><a href="/en/usd/toyota/camry/900410">Sedan</a></h2></header>'
    +'<span class="body">hatchback</span>');
  assert.equal(out.bodyLeafContexts.length,2);const [title,field]=out.bodyLeafContexts;
  assert.equal(title.token,'Sedan');for(const flag of ['insideHeader','insideHeading','insideTitle','insideLink','genericSuppressed'])assert.equal(title[flag],true);
  assert.deepEqual(title.suppressionReasons,['header','heading','title','link']);
  assert.equal(field.token,'hatchback');for(const flag of ['insideHeader','insideHeading','insideTitle','insideLink','genericSuppressed'])assert.equal(field[flag],false);
  for(const leaf of out.bodyLeafContexts){assert.equal(leaf.diagnosticOnly,true);assert.equal(leaf.normalizedValuesProduced,false);
    assert.ok(leaf.ancestry.every(id=>out.nodes.some(node=>node.node===id)));}
  assert.equal(out.nodes.find(node=>node.node===title.node).technical,null);
});
test('body diagnostics never select substrings, numeric values, labels, arbitrary text or private classes',()=>{
  const excluded=['Toyota Sedan','Sedan 2022','SUV 777 Miles','Body Type: sedan','https://private.example/suv','sedan@example.invalid',
    'SUV '+CANARY,'sedans','Sedan / coupe','123'];
  const out=project('<header>'+excluded.map(text=>'<span>'+text+'</span>').join('')
    +'<div class="PRICE"><span>SUV</span></div><div class="Contact"><span>sedan</span></div>'
    +'<address><span>coupe</span></address><button>minivan</button></header>');
  assert.deepEqual(out.bodyLeafContexts,[]);assert.equal(out.technicalNodes,0);
  const projected=JSON.stringify({nodes:out.nodes,bodyLeafContexts:out.bodyLeafContexts});
  for(const value of [CANARY,'private.example','777','123','2022','https:','@'])assert.equal(projected.includes(value),false,value);
});
test('body diagnostic classes and attributes remain allowlisted metadata rather than source text',()=>{
  const out=project('<header class="header '+CANARY+'"><span class="body '+CANARY+'" data-body="'+CANARY+'" title="'+CANARY+'">coupe</span></header>');
  assert.deepEqual(out.bodyLeafContexts.map(leaf=>leaf.token),['coupe']);assert.equal(JSON.stringify(out).includes(CANARY),false);
  const node=out.nodes.find(node=>node.node===out.bodyLeafContexts[0].node);
  assert.deepEqual(node.classes,['body']);assert.equal(node.omittedClasses,1);assert.equal(node.technical,null);
});
test('body leaf and shared ancestry output stay within the existing finite card budget',()=>{
  assert.throws(()=>project('<header>'+'<span>sedan</span>'.repeat(MAX_BODY_LEAVES+1)+'</header>'),/body_leaf_bound/);
  const out=project('<header>'+'<span>sedan</span>'.repeat(MAX_BODY_LEAVES)+'</header>');
  assert.equal(out.bodyLeafContexts.length,MAX_BODY_LEAVES);assert.ok(out.nodes.length<=160);
  const long='<div>'.repeat(30)+'<span>sedan</span>'+'</div>'.repeat(30);
  assert.throws(()=>project('<header>'+long.repeat(6)+'</header>'),/report_node_bound/);
});

test('reports cannot include arbitrary text, classes, attribute values, URLs, money or contact payloads',()=>{
  const out=project('<div class="specs '+CANARY+'" data-mileage="'+CANARY+'" title="'+CANARY+'">'
    +'<span>Mileage</span><span>20 800 K. km</span><span>'+CANARY+'</span></div>'
    +'<div>Call +7 123 456 7890 '+CANARY+' 77 Miles</div><div>USD 998877 66 Miles</div>'
    +'<div>https://private.example/'+CANARY+'/55Miles</div><div>owner@example.invalid 44 Miles</div>'
    +'<img src="https://private.example/'+CANARY+'.jpg"><!-- '+CANARY+' -->');
  const encoded=JSON.stringify(out);for(const text of [CANARY,'private.example','owner@','998877','77 Miles','66 Miles','55Miles','44 Miles','https:','<div'])assert.equal(encoded.includes(text),false,text);
  assert.ok(out.nodes.some(node=>node.omittedClasses===1));assert.ok(out.nodes.some(node=>node.technical?.semanticAttributes.includes('data-mileage')));
});
test('script/template/style/comment text is excluded and escaped labels stay inert',()=>{
  const out=project('<script>999 Miles</script><style>.x{content:"888 Miles"}</style><template>777 Miles</template><!-- 666 Miles -->'
    +'<div><span>Mile&#97;ge</span><span>20&#160;800 km</span></div>');
  assert.deepEqual(values(out),['20 800 km']);assert.ok(out.nodes.some(node=>node.technical?.direct?.labels.includes('Mileage')));
});
test('nontechnical source text produces no free-text excerpt or field claim',()=>{
  const out=project('<p>'+CANARY+' 2022 year $ 12000</p>');assert.equal(out.technicalNodes,0);assert.deepEqual(out.nodes,[]);
});
test('raw-card checksum, single-article boundary and source identity are required',()=>{
  const row=rawRow(card('<span>123 km</span>'));row.rawCard.sha256='f'.repeat(64);assert.throws(()=>projectGeorgiaRawFieldContext(row),/raw_card/);
  assert.throws(()=>projectGeorgiaRawFieldContext(rawRow(card('<span>123 km</span>')+card('999 km','900411'))),/article_boundary/);
  assert.throws(()=>projectGeorgiaRawFieldContext(rawRow(card('<a href="/en/usd/toyota/camry/900411">Other</a>'))),/card_identity/);
  const boundary=rawRow(card('123 km'));boundary.rawCard.boundary='canonical_anchor_only';assert.throws(()=>projectGeorgiaRawFieldContext(boundary),/raw_card/);
});
test('byte, depth, node and report-size bounds fail closed',()=>{
  assert.throws(()=>project('x'.repeat(MAX_CARD_BYTES)),/raw_card/);
  assert.throws(()=>project('<div>'.repeat(70)+'12 km'+'</div>'.repeat(70)),/tree_bound/);
  assert.throws(()=>project('<i></i>'.repeat(2050)),/tree_bound/);
  assert.throws(()=>project('<div>12 km</div>'.repeat(170)),/report_node_bound/);
});

// The real capture/parser, descriptor assembler, private-file restorer and
// closed REG transport are exercised. Unselected NORMALIZED/query bytes are
// canaries and have no source-data role in this structural observation.
async function fixture({analysisMutation=false}={}){
  const pins=structuredClone(SAVED_FIELD_PINS),ids=Array.from({length:14600},(_,i)=>String(2000000+i)),now=()=>pins.generation.sourceObservedAt;
  const provider=preservingMemory(pins.provider.root);
  const htmls=Array.from({length:5},(_,index)=>autoPapaHtml({page:index+1,last:5,rows:ids.slice(index*4,index*4+4).map((id,n)=>({id,year:2022,price:10000,
    extra:'<span class="specs"><span class="k">Mileage</span><span class="v">'+(n===0?'0':'22')+' K. km / '+(n===0?'0':'14')+' Miles</span><span>Body Type: SUV</span></span>'}))})+'<!-- '+CANARY+' -->');
  const saved=await collectAutoPapaProviderSource({identity:pins.provider.identity,storage:provider,assertAuthority:async()=>true,now,pause:async()=>{},
    request:async url=>new Response(htmls[Number(new URL(url).searchParams.get('page'))-1],{headers:{'content-type':'text/html'}})});
  const collection=JSON.parse(provider.objects.get(pins.provider.root+'collection.json'));
  if(analysisMutation){let previous=null;
    for(const [index,ref]of collection.responses.entries()){const receipt=JSON.parse(provider.objects.get(ref.receipt.key));receipt.previousReceiptSha256=previous;
      if(index===0)receipt.analysis.rows[0].rawRowSha256='f'.repeat(64);
      const bytes=canonical(receipt);provider.objects.set(ref.receipt.key,bytes);ref.receipt={...ref.receipt,bytes:bytes.length,sha256:hash(bytes)};previous=hash(bytes);}}
  const proof={...collection.providers[0].paginationProof,rawRows:14600,uniqueSourceIds:14600,duplicateRows:0};
  collection.providers[0]={...collection.providers[0],sourceCount:14600,rawRows:14600,paginationProof:proof};
  collection.paginationProof={...collection.paginationProof,rawRows:14600,uniqueSourceIds:14600,providers:collection.providers};
  provider.objects.set(pins.provider.root+'collection.json',canonical(collection));pins.provider.collectionSha256=hash(canonical(collection));
  const old='2026-11-13T22:57:29.333Z',offer={id:hash(AUTO+':'+ids[0]).slice(0,24),sourceId:AUTO,sourceOfferId:ids[0],market:'georgia',offerType:'fixed',year:2022,updatedAt:old};
  const original=new Map([['catalog/internal/manifest.json',json({updatedAt:old,sources:{}})],
    ['catalog/manifest.json',json({version:2,generationId:'gen_fixture_old',updatedAt:old,markets:{georgia:{count:1,chunks:['chunk-0001'],updatedAt:old}}})],
    ['catalog/generations/gen_fixture_old/offers/georgia/chunk-0001.json',json([offer])]]);
  const retained=await captureGeorgiaRetainedMyAuto({now,storage:{assertPrivateBucket:async()=>({verified:true}),
    read:async key=>original.has(key)?{bytes:original.get(key),etag:'"'+hash(original.get(key))+'"'}:null}});
  const reference={sourceId:AUTO,identity:pins.provider.identity,sourceRoot:pins.provider.root,collectionSha256:pins.provider.collectionSha256};
  const source=await assembleGeorgiaProviderPreservingSource({identity:pins.source.identity,storage:preservingMemory(pins.source.root),
    autoPapaReference:reference,openProviderStorage:async()=>provider,retainedCapture:retained,assertAuthority:async()=>true,now,
    openProvider:async({storage})=>{for(const key of provider.objects.keys())await storage.read(key);
      return {...saved,sourceCount:14600,collection:{key:pins.provider.root+'collection.json',bytes:canonical(collection).length,sha256:pins.provider.collectionSha256},
        canonicalSourceIds:ids,providers:collection.providers,paginationProof:collection.paginationProof,pages:(async function*(){})()};}});
  pins.source.collectionSha256=source.collection.sha256;const sourceBytes=json(source),buffers=new Map([['SOURCE.json',sourceBytes]]);
  const manifest={version:1,kind:'georgia-local-generation-v1',generationId:pins.generation.generationId,source,sourceObservedAt:now(),
    pricingAsOf:pins.generation.pricingAsOf,pricingRuntimeSha:pins.generation.runtimeSha,sourceRows:14600,rows:14600,
    files:{source:{name:'SOURCE.json',bytes:sourceBytes.length,sha256:hash(sourceBytes)}}};
  buffers.set('GENERATION.json',json(manifest));pins.generation.manifestSha256=hash(buffers.get('GENERATION.json'));
  for(const name of ['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','NORMALIZED.json','PRICING_CONTEXT.tar.gz','RECONCILIATION.json',
    'RUNTIME_CONTEXT.json','details.sqlite','query.sqlite','PRESENTATION.json','GALLERY_SOURCE.ndjson'])buffers.set(name,Buffer.from(CANARY+'-unselected-'+name));
  const objects=new Map(provider.objects),files=[];
  for(const [name,raw]of buffers){const packed=gzipSync(raw),sha256=hash(packed),part={key:pins.generation.root+'/files/'+name+'/0-'+sha256,
    bytes:packed.length,sha256,encoding:'gzip',rawBytes:raw.length,rawSha256:hash(raw)};
    objects.set(part.key,packed);files.push({name,bytes:raw.length,sha256:hash(raw),parts:[part]});}
  const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner:pins.generation.owner,root:pins.generation.root,
    binding:{market:'georgia',generationId:pins.generation.generationId,runtimeSha:pins.generation.runtimeSha,
      sourceDescriptorSha256:hash(sourceBytes),generationManifestSha256:pins.generation.manifestSha256},files,
    totalBytes:files.reduce((n,f)=>n+f.bytes,0),storedBytes:files.flatMap(f=>f.parts).reduce((n,p)=>n+p.bytes,0),published:false,liveCatalogWrites:0,deletions:0};
  const bytes=json(receipt);pins.generation.receiptSha256=hash(bytes);objects.set(pins.generation.root+'/complete.json',bytes);
  pins.generation.totalBytes=receipt.totalBytes;pins.generation.storedBytes=receipt.storedBytes;pins.generation.parts=files.length;
  return {pins,objects,receipt,collection};
}
let shared,badAnalysis;
async function setup(options={}){
  if(options.analysisMutation)badAnalysis??=await fixture({analysisMutation:true});else shared??=await fixture();
  const source=options.analysisMutation?badAnalysis:shared,f={...source,pins:structuredClone(source.pins),objects:new Map(source.objects),calls:[],bodyCounts:new Map()};
  options.change?.(f);
  const fetcher=async(url,init)=>{const u=new URL(url),key=u.pathname.startsWith(PHYSICAL)?u.pathname.slice(PHYSICAL.length):null;
    assert.equal(u.origin,'https://s3.regru.cloud');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
    f.calls.push({key,query:[...u.searchParams]});if(options.transportError)throw Error(CANARY);
    if(u.searchParams.has('acl'))return new Response(acl(options.foreignAcl&&key!==null?'foreign':'owner'));
    if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    assert.ok(key,'no LIST capability');const count=(f.bodyCounts.get(key)??0)+1;f.bodyCounts.set(key,count);let bytes=f.objects.get(key);
    if(options.changeOnSecond===key&&count===2)bytes=Buffer.from('tampered');
    return options.respond?.({key,count,bytes})??new Response(bytes??'missing',{status:bytes?200:404,headers:{etag:'"fixture"'}});
  };
  f.reader=createGeorgiaSavedFieldContextReader({environment,fetcher,clock:options.clock??clock,pins:f.pins});return f;
}
test('real saved-only chain verifies original analysis and exposes exactly twenty bounded cards',async()=>{
  const f=await setup(),report=await readGeorgiaSavedFieldContext({reader:f.reader,clock});
  assert.equal(report.completed,true,JSON.stringify(report.failure));assert.equal(report.savedListingContext.rows.length,MAX_CARDS);
  assert.equal(report.savedListingContext.pages.length,5);assert.ok(report.savedListingContext.pages.every(page=>page.originalAnalysisVerified&&page.selectedRows===4));
  assert.ok(report.savedListingContext.rows.every(row=>row.context.normalizedValuesProduced===false));
  assert.deepEqual(report.scope.selectedGenerationFiles,['GENERATION.json','SOURCE.json']);
  assert.ok(report.requests.totalGets<=MAX_GETS);assert.ok(report.requests.responseBytes<=MAX_RESPONSE_BYTES);
  const requestsBefore=f.calls.length;
  for(const key of [f.pins.provider.root+'response-receipts/autopapa-list/6.json',f.pins.provider.root+'raw/autopapa-list/6.bin'])
    await assert.rejects(f.reader.read(key),/unreferenced_key/);
  assert.equal(f.calls.length,requestsBefore);
  for(const key of f.bodyCounts.keys())assert.ok(!/\/files\/(?:NORMALIZED|query|details|PRICING|FX|PRESENTATION|GALLERY)/.test(key),key);
  for(const key of ['listRequests','sourceRequests','hostRequests','stateReads','controlReads','remoteWrites'])assert.equal(report.scope[key],0);
  const encoded=JSON.stringify(report);for(const secret of [CANARY,'https:','catalog/market','<article'])assert.equal(encoded.includes(secret),false,secret);
});
test('wider inherited generation capability is inaccessible through the narrower facade',async()=>{
  const f=await setup();await f.reader.assertPrivateBucket();await f.reader.read(f.pins.generation.root+'/complete.json');const before=f.calls.length;
  for(const name of ['NORMALIZED.json','query.sqlite','details.sqlite','PRICING_CONTEXT.tar.gz','PRESENTATION.json']){
    const key=f.receipt.files.find(file=>file.name===name).parts[0].key;await assert.rejects(f.reader.read(key),/read_scope/);
    await assert.rejects(f.reader.generationStorage.getBinary(key),/read_scope/);}
  for(const key of ['catalog/market-rebuild/v1/georgia/accepted.json','catalog/operations/collection-controls-v1.json'])
    await assert.rejects(f.reader.read(key),/read_scope/);
  assert.equal(f.calls.length,before);assert.equal('write' in f.reader,false);assert.equal('list' in f.reader,false);
});
test('historical analysis mismatch fails before any new field context is projected',async()=>{
  const f=await setup({analysisMutation:true}),report=await readGeorgiaSavedFieldContext({reader:f.reader,clock});
  assert.equal(report.completed,false);assert.equal(report.failure.errorCode,'georgia_field_context_historical_analysis_changed');
  assert.deepEqual(report.savedListingContext.rows,[]);assert.deepEqual(report.savedListingContext.pages,[]);
});
test('raw or selected-source bytes with changed hashes are never inspected',async()=>{
  const base=await setup();
  for(const key of [base.pins.provider.root+'raw/autopapa-list/1.bin',base.receipt.files.find(file=>file.name==='SOURCE.json').parts[0].key]){
    const f=await setup({change:f=>f.objects.set(key,Buffer.from(CANARY))}),report=await readGeorgiaSavedFieldContext({reader:f.reader,clock});
    assert.equal(report.completed,false);assert.match(report.failure.errorCode,/checksum|unavailable/);assert.equal(JSON.stringify(report).includes(CANARY),false);}
});
test('foreign ACL and changed terminal collection fail closed',async()=>{
  const base=await setup();
  for(const options of [{foreignAcl:true},{changeOnSecond:base.pins.provider.root+'collection.json'}]){
    const f=await setup(options),report=await readGeorgiaSavedFieldContext({reader:f.reader,clock});assert.equal(report.completed,false);}
});
test('transport errors, redirects and oversized responses have sanitized failures and no escape',async()=>{
  for(const options of [{transportError:true},{respond:()=>new Response('redirect',{status:302,headers:{location:'https://invalid.example'}})},
    {respond:()=>new Response(Buffer.alloc(MAX_RESPONSE_BYTES+1))}]){
    const f=await setup(options),report=await readGeorgiaSavedFieldContext({reader:f.reader,clock});assert.equal(report.completed,false);
    assert.equal(JSON.stringify(report).includes(CANARY),false);assert.ok(f.bodyCounts.size<=1);}
});
test('context physical read deadline and GET budget are narrower than the shared reader',async()=>{
  let time=clock();const f=await setup({clock:()=>time});time+=180001;await assert.rejects(f.reader.assertPrivateBucket(),{message:'parser_storage_transport'});
  assert.equal(f.calls.length,0);
  const bounded=await setup();for(let i=0;i<MAX_GETS/2;i++)await bounded.reader.assertPrivateBucket();
  const before=bounded.calls.length;await assert.rejects(bounded.reader.assertPrivateBucket(),{message:'parser_storage_transport'});assert.equal(bounded.calls.length,before);
});
test('native entry accepts only exact attempt1 marker-only main push and no repin CLI',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'field-context-marker-'));
  const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{git(['init','-b','main']);git(['config','user.email','offline@example.invalid']);git(['config','user.name','Offline']);
    await fs.writeFile(path.join(root,'controller'),'fixed');git(['add','.']);git(['commit','-m','base']);const parent=git(['rev-parse','HEAD']);
    await fs.mkdir(path.dirname(path.join(root,MARKER)),{recursive:true});await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:parent}));
    git(['add',MARKER]);git(['commit','-m','marker']);const head=git(['rev-parse','HEAD']),eventPath=path.join(root,'event.json');
    await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const env={GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'inspect',
      GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath};
    assert.equal(verifyGeorgiaSavedFieldContextInvocation({root,environment:env}).approvedSourceSha,parent);
    for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_JOB:'publish'},{GITHUB_REF:'refs/heads/other'}])
      assert.throws(()=>verifyGeorgiaSavedFieldContextInvocation({root,environment:{...env,...change}}));
    const outputs=[];let calls=0;
    assert.equal(await georgiaSavedFieldContextMain({root,environment:env,argv:['--inspect','--owner=other'],fetcher:async()=>{calls++;},output:v=>outputs.push(v)}),1);
    assert.equal(calls,0);assert.equal(outputs[0].completed,false);
    await fs.writeFile(path.join(root,'controller'),'changed');assert.throws(()=>verifyGeorgiaSavedFieldContextInvocation({root,environment:env}));
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
