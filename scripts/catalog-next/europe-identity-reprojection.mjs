import fs from 'node:fs/promises';
import {constants,createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
import {createSourceTitleIdentityResolver,needsSourceTitleIdentity} from '../../apps/web/lib/catalog/source-title-identity.ts';
import {buildEuropeQueryIndex,openEuropeQueryIndex} from './europe-query-index.mjs';
import {openEuropeQuerySemantics,europeModelTerm} from './europe-query-semantics.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const jsonHash=value=>hash(JSON.stringify(value));
const need=(value,code)=>{if(!value)throw Error('europe_identity_reprojection_'+code);};
const SHA=/^[a-f0-9]{64}$/;
const required=['details.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json','RUNTIME_CONTEXT.json','SOURCE.json','DISPOSITIONS.ndjson','RECONCILIATION.json'];
const sameStat=(a,b)=>['dev','ino','size','mtimeMs','ctimeMs'].every(key=>a[key]===b[key]);

async function seal(filename) {
  const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink(),'file_type');
  const digest=createHash('sha256');let bytes=0;
  for await(const part of createReadStream(filename)){digest.update(part);bytes+=part.length;}
  need(sameStat(before,await fs.lstat(filename))&&before.size===bytes,'file_changed');
  return {descriptor:{name:path.basename(filename),bytes,sha256:digest.digest('hex')},stat:before};
}
const nonIdentityFingerprint=db=>{
  const cols=db.prepare('PRAGMA table_info(cards)').all().map(row=>row.name).filter(name=>name!=='make_key');
  need(cols.length===17&&cols.every(name=>/^[a-z_]+$/.test(name)),'card_schema');
  const digest=createHash('sha256');
  for(const row of db.prepare('SELECT '+cols.join(',')+' FROM cards ORDER BY canonical_ordinal').iterate())digest.update(JSON.stringify(row)+'\n');
  for(const row of db.prepare('SELECT * FROM city_prices ORDER BY city,id').iterate())digest.update(JSON.stringify(row)+'\n');
  return digest.digest('hex');
};

/** Offline identity-only generation preparation. The caller supplies a pinned
 * accepted generation directory. No supplier, FX, storage-write, pointer or
 * publication capability is accepted. All ordinary GETs retain their indexes.
 *
 * This is not a new observation of availability: sourceObservedAt, source/FX/
 * runtime-context receipts, prices, city ledgers, row membership and ordinal
 * order remain those of the accepted parent. Publication remains a separate
 * existing lease/receipt/host operation, with explicit parent verification. */
export async function reprojectEuropeIdentity({directory,expectedManifestSha256,outputDirectory,generationId,
  assertAuthority=async()=>{},onProgress=async()=>{}}={}) {
  need(path.isAbsolute(directory)&&await fs.realpath(directory)===directory&&path.isAbsolute(outputDirectory)
    &&path.resolve(outputDirectory)===outputDirectory&&await fs.realpath(path.dirname(outputDirectory))===path.dirname(outputDirectory)
    &&directory!==outputDirectory&&!outputDirectory.startsWith(directory+path.sep)&&SHA.test(expectedManifestSha256??'')
    &&/^gen_europe_[1-9]\d*_[1-9]\d*$/.test(generationId??'')&&typeof assertAuthority==='function','arguments');
  const parentRaw=await fs.readFile(path.join(directory,'GENERATION.json'));
  need(parentRaw.length<=1024*1024&&hash(parentRaw)===expectedManifestSha256,'manifest_checksum');
  const parent=JSON.parse(parentRaw);
  need(parent.version===1&&parent.schemaVersion===1&&parent.kind==='europe-local-generation-v1'&&parent.market==='europe'
    &&parent.prepared===true&&parent.generationId!==generationId&&parent.rows>0
    &&parent.queryIndex?.binding?.generationId===parent.generationId
    &&parent.queryIndex.binding.filterSemanticsSha256===parent.filterSemanticsSha256,'manifest');
  const descriptors=Object.values(parent.files??{});
  need(descriptors.length===required.length&&required.every(name=>descriptors.some(file=>file.name===name)),'file_set');
  const pins=new Map();
  const checked=async(name,expected)=>{
    need(expected?.name===name&&SHA.test(expected.sha256??'')&&Number.isSafeInteger(expected.bytes)&&expected.bytes>0,'descriptor');
    const filename=path.join(directory,name),value=await seal(filename);
    need(value.descriptor.sha256===expected.sha256&&value.descriptor.bytes===expected.bytes,'file_checksum');pins.set(filename,value.stat);
  };
  for(const file of descriptors)await checked(file.name,file);
  await checked('query.sqlite',parent.queryIndex.file);
  const manifestSeal=await seal(path.join(directory,'GENERATION.json'));
  need(manifestSeal.descriptor.sha256===expectedManifestSha256&&manifestSeal.descriptor.bytes===parentRaw.length,'manifest_changed');
  pins.set(path.join(directory,'GENERATION.json'),manifestSeal.stat);
  const check=async()=>{need(await assertAuthority()!==false,'authority');for(const [name,stat]of pins)need(sameStat(stat,await fs.lstat(name)),'parent_changed');};
  await check();
  const oldSemanticsRaw=await fs.readFile(path.join(directory,'FILTER_SEMANTICS.json'));
  const oldSemantics=JSON.parse(oldSemanticsRaw);
  openEuropeQuerySemantics(oldSemantics,parent.filterSemanticsSha256);
  const resolveIdentity=createSourceTitleIdentityResolver(oldSemantics.models,oldSemantics.modelPairs);
  const oldQuery=await openEuropeQueryIndex({filename:path.join(directory,'query.sqlite'),manifest:parent.queryIndex,assertAuthority:()=>{}});
  oldQuery.close();
  await fs.mkdir(outputDirectory,{mode:0o700});
  let oldDb,newDb,details,completed=false;
  try{
    for(const file of descriptors)await fs.copyFile(path.join(directory,file.name),path.join(outputDirectory,file.name),constants.COPYFILE_EXCL);
    await fs.chmod(path.join(outputDirectory,'details.sqlite'),0o600);
    details=new DatabaseSync(path.join(outputDirectory,'details.sqlite'),{allowExtension:false});
    details.exec('PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE; BEGIN;');
    oldDb=new DatabaseSync(path.join(directory,'query.sqlite'),{readOnly:true,allowExtension:false});
    oldDb.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    const beforeFingerprint=nonIdentityFingerprint(oldDb);
    const get=details.prepare('SELECT full_json,full_sha256,projection_json,projection_sha256 FROM offers WHERE id=?');
    const getProjection=details.prepare('SELECT projection_json,full_sha256 FROM offers WHERE id=?');
    const update=details.prepare('UPDATE offers SET full_json=?,full_sha256=?,projection_json=?,projection_sha256=? WHERE id=?');
    const rows=()=>oldDb.prepare('SELECT c.*,p.projection_json,p.locator_json,p.price_ledger_sha256 FROM cards c JOIN card_payloads p ON c.id=p.id ORDER BY c.canonical_ordinal').iterate();
    const changed=new Map(),pairs=new Map();let count=0,missingDelta=0;
    for(const row of rows()){
      const original=JSON.parse(row.projection_json);let projection=original;
      if(needsSourceTitleIdentity(original)){
        const saved=get.get(row.id),locator=JSON.parse(row.locator_json);
        need(saved&&hash(saved.full_json)===saved.full_sha256&&saved.full_sha256===locator.sha256
          &&locator.id===row.id&&locator.version===1&&locator.file==='details.sqlite'
          &&hash(saved.projection_json)===saved.projection_sha256&&saved.projection_json===row.projection_json,'detail_checksum');
        const full=JSON.parse(saved.full_json);
        need(full.id===row.id&&full.market==='europe'&&full.sourceId==='mobile_de_open'&&full.operational?.provider==='auto_api_mobilede'
          &&full.make===original.make&&full.model===original.model,'detail_identity');
        const identity=resolveIdentity(full);
        if(identity){
          const next={...full,...identity};projection={...original,...identity};
          const fullJson=JSON.stringify(next),projectionJson=JSON.stringify(projection);
          need(JSON.stringify({...next,make:full.make,model:full.model})===saved.full_json
            &&JSON.stringify({...projection,make:original.make,model:original.model})===row.projection_json,'non_identity_change');
          update.run(fullJson,hash(fullJson),projectionJson,hash(projectionJson),row.id);
          changed.set(row.id,{detailSha256:hash(fullJson),projectionSha256:hash(projectionJson)});
          if(!original.make||!original.model)missingDelta++;
        }
      }
      pairs.set(europeModelTerm(projection.make,projection.model),{make:projection.make,model:projection.model});count++;
      if(count%1000===0){await check();await onProgress({phase:'europe_identity_projection',rows:count,recovered:changed.size});}
    }
    need(count===parent.rows&&changed.size>0,'no_complete_repair');details.exec('COMMIT;');
    const semanticsReceipt={...oldSemantics,modelPairs:[...pairs.values()]};
    const semanticsSha256=jsonHash(semanticsReceipt);
    const semantics=openEuropeQuerySemantics(semanticsReceipt,semanticsSha256);
    need(Number(oldDb.prepare('SELECT COUNT(*) n FROM model_terms').get().n)===parent.rows,'model_term_coverage');
    const term=oldDb.prepare('SELECT term FROM model_terms WHERE term=? AND id=?');
    const cityPrice=oldDb.prepare('SELECT filter_rub,ledger_sha256 FROM city_prices WHERE city=? AND id=?');
    const cityLedger=details.prepare('SELECT patches_gzip,patches_sha256 FROM city_ledgers WHERE id=?');
    const projectedRows=async function*(){
      for(const row of rows()){
        const saved=getProjection.get(row.id),projection=JSON.parse(saved.projection_json),locator=JSON.parse(row.locator_json);
        const original=JSON.parse(row.projection_json),originalTerm=europeModelTerm(original.make,original.model);
        need(term.get(originalTerm,row.id),'model_term_identity');
        const packed=cityLedger.get(row.id),text=gunzipSync(packed.patches_gzip,{maxOutputLength:64*1024*1024}).toString('utf8');
        need(hash(text)===packed.patches_sha256,'city_checksum');const ledger=JSON.parse(text);
        const cityPrices=Object.fromEntries(parent.cityKeys.map(city=>{
          const price=cityPrice.get(city,row.id);need(price,'city_coverage');
          return [city,{totalRub:projection.totalRub?ledger[city].offer.totalRub:null,ledgerSha256:price.ledger_sha256}];
        }));
        const keys={make:row.make_key,color:row.color_key,fuel:row.fuel_key,bodyType:row.body_key,transmission:row.transmission_key,
          drive:row.drive_key,auctionGrade:row.grade_key,filterPowerHp:row.filter_power_hp,modelTerms:[originalTerm]};
        if(changed.has(row.id)){keys.make=semantics.buildRowKeys(projection).make;keys.modelTerms=[europeModelTerm(projection.make,projection.model)];}
        yield {projection,keys,canonicalOrdinal:row.canonical_ordinal,detailLocator:{...locator,sha256:saved.full_sha256},
          frozenPrice:{totalRub:projection.totalRub??null,ledgerSha256:row.price_ledger_sha256},cityPrices};
      }
    };
    const queryIndex=await buildEuropeQueryIndex({filename:path.join(outputDirectory,'query.sqlite'),
      binding:{...parent.queryIndex.binding,generationId,filterSemanticsSha256:semanticsSha256},
      rows:projectedRows(),expectedRows:parent.rows,cityKeys:parent.cityKeys,assertAuthority:check});
    need(queryIndex.frozenPricesSha256===parent.queryIndex.frozenPricesSha256,'frozen_prices_changed');
    newDb=new DatabaseSync(path.join(outputDirectory,'query.sqlite'),{readOnly:true,allowExtension:false});
    need(nonIdentityFingerprint(newDb)===beforeFingerprint,'filter_or_city_prices_changed');newDb.close();newDb=undefined;
    const repair={version:1,kind:'europe-source-title-identity-reprojection-v1',parentGenerationId:parent.generationId,
      parentManifestSha256:expectedManifestSha256,recoveredRows:changed.size,unchangedRows:count-changed.size,
      sourceObservedAt:parent.sourceObservedAt,pricingAsOf:parent.pricingAsOf,frozenPricesSha256:queryIndex.frozenPricesSha256,
      nonIdentityQuerySha256:beforeFingerprint,providerRequests:0,fxRequests:0,priceCalculations:0};
    const dispositionFile=path.join(outputDirectory,'DISPOSITIONS.ndjson');await fs.chmod(dispositionFile,0o600);
    const output=await fs.open(dispositionFile,'w',0o600);let rewritten=0;
    try{for await(const line of createInterface({input:createReadStream(path.join(directory,'DISPOSITIONS.ndjson')),crlfDelay:Infinity})){
      const record=JSON.parse(line),replacement=record.decision==='admitted'?changed.get(record.id):null;
      if(replacement)rewritten++;await output.writeFile((replacement?JSON.stringify({...record,...replacement}):line)+'\n');
    }}finally{await output.close();}
    need(rewritten===changed.size,'disposition_coverage');
    const reconciliation={...parent.reconciliation,generationId,missingMakeModelRows:parent.reconciliation.missingMakeModelRows-missingDelta,identityRepair:repair};
    const write=async(name,value)=>{const filename=path.join(outputDirectory,name);await fs.chmod(filename,0o600);await fs.writeFile(filename,JSON.stringify(value));};
    await write('FILTER_SEMANTICS.json',semanticsReceipt);await write('RECONCILIATION.json',reconciliation);
    details.close();details=undefined;
    const files={};for(const [key,file]of Object.entries(parent.files)){
      const filename=path.join(outputDirectory,file.name);files[key]=(await seal(filename)).descriptor;await fs.chmod(filename,0o400);
    }
    for(const key of ['fx','context','source'])need(JSON.stringify(files[key])===JSON.stringify(parent.files[key]),'accepted_context_changed');
    const manifest={...parent,generationId,files,queryIndex,filterSemanticsSha256:semanticsSha256,reconciliation,identityRepair:repair,
      prepared:true,published:false,activationAuthorized:false};
    await check();
    const manifestPath=path.join(outputDirectory,'GENERATION.json');await fs.writeFile(manifestPath,JSON.stringify(manifest),{flag:'wx',mode:0o400});
    const descriptor=(await seal(manifestPath)).descriptor;completed=true;
    return {manifest,manifestSha256:descriptor.sha256,manifestPath,repair,outputDirectory};
  }finally{
    for(const db of [newDb,oldDb,details])if(db)try{db.close();}catch{}
    if(!completed)await fs.rm(outputDirectory,{recursive:true,force:true});
  }
}
