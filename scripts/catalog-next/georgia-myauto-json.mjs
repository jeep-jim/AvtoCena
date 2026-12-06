import {MYAUTO_API_OBSERVATION_SOURCE} from './georgia-myauto-api-observation.mjs';
import {GEORGIA_RAW_ROW_KIND,GEORGIA_SOURCE_FACT_FIELDS} from './georgia-normalized-source.mjs';
import {MYAUTO_ENUM_EVIDENCE,MYAUTO_OBSERVED_ENUMS} from './georgia-myauto-enums.mjs';

export const MYAUTO_SOURCE_ID='myauto_georgia_list';
export const MYAUTO_SOURCE_HEADERS=MYAUTO_API_OBSERVATION_SOURCE.headers;
const FIRST=MYAUTO_API_OBSERVATION_SOURCE.url;
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_html_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const positive=value=>Number.isSafeInteger(value)&&value>0;
const text=value=>typeof value==='string'&&value.trim()?value.trim():null;
const number=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
const missing=()=>({status:'missing',value:null,rawValues:[]});
const exact=(value,raw)=>({status:'exact',value,rawValues:[raw]});
const ambiguous=raw=>({status:'ambiguous',value:null,rawValues:[raw]});
const frozen=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(frozen);Object.freeze(value);}return value;};

/** These bindings are established by the retained frontend mapping and the
 * actual HTTP200 reply from native run47557219467. Type enums come from the
 * separately observed public appdata dictionary. Price uses price_usd directly. */
export const MYAUTO_SOURCE_EVIDENCE=Object.freeze({
  nativeRunId:'47557219467',nativeRevision:'65c12cf49c89eaefc287e229e36866a15ca94d0e',
  responseSha256:'cf7e86f478576205896221f7e615ed07327b497c418f463db73b2d1055f81240',
  reportSha256:'2da209cf9950dd19d777a2f8e39c1db2048c6e95bccca3a2aae7a839729fe555',
  items:'data.items',pagination:'data.meta',identifier:'car_id',year:'prod_year',priceUsd:'price_usd',
  currencyCodeMeaningInferred:false,upstreamAtomicSnapshot:false,
});

export function myAutoSourceUrl(page){
  need(positive(page),'page');const url=new URL(FIRST);url.searchParams.set('Page',String(page));return url.href;
}
function pageNumber(url){
  let parsed;try{parsed=new URL(url);}catch{throw Error('georgia_myauto_html_request_url');}
  const token=parsed.searchParams.get('Page');need(/^[1-9]\d*$/.test(token??''),'request_url');
  const page=Number(token);need(positive(page)&&myAutoSourceUrl(page)===url,'request_url');return page;
}
function metric(value,key,{zero=false,integer=false}={}){
  if(value===null||value===undefined||value==='')return missing();
  const n=number(value),raw=key+'='+String(value);
  return n!==null&&(zero?n>=0:n>0)&&n<=Number.MAX_SAFE_INTEGER&&(!integer||Number.isSafeInteger(n))?exact(n,raw):ambiguous(raw);
}
function label(value,key){const v=text(value);return v?exact(v,key+'='+value):missing();}
function typedLabel(row,idKey,table,versionMatches){
  const id=row[idKey];if(id===null||id===undefined)return missing();
  const raw=idKey+'='+String(id),value=versionMatches&&positive(id)?table[String(id)]:null;
  return value?exact(value,raw+';appdata_sha256='+MYAUTO_ENUM_EVIDENCE.sha256):ambiguous(raw);
}
function detailUrl(row,id){
  for(const candidate of [row.detail_url,row.url,row.link]){
    if(typeof candidate!=='string')continue;
    try{const url=new URL(candidate,'https://myauto.ge');
      if(url.protocol==='https:'&&['myauto.ge','www.myauto.ge'].includes(url.hostname)&&!url.port&&!url.username&&!url.password&&!url.search&&!url.hash
        &&new RegExp('^/en/pr/'+id+'(?:/[^/?#]+)?/?$').test(url.pathname))return url.href;
    }catch{}
  }
  // Use the identity route, never manufacture a title/slug from missing data.
  return 'https://myauto.ge/en/pr/'+id;
}
function photos(row,id){
  // This exact photo layout is already implemented and exercised by the
  // deployed MyAuto product adapter. Missing/invalid fields yield no image;
  // photo count is the provider's count, without the old thirty-image cap.
  const photo=typeof row.photo==='string'?row.photo:'',count=row.pic_number,version=row.photo_ver;
  if(!/^\d+(?:\/\d+){4}$/.test(photo)||!natural(count)||!natural(version)
    ||count>Buffer.byteLength(JSON.stringify(row)))return [];
  return Array.from({length:count},(_,index)=>'https://static.tnet.ge/myauto/photos/'+photo+'/large/'+id+'_'+(index+1)+'.jpg?v='+version);
}
function rawRow(row,versionMatches){
  need(object(row)&&positive(row.car_id),'row_identity');const id=String(row.car_id),facts=Object.fromEntries(GEORGIA_SOURCE_FACT_FIELDS.map(key=>[key,missing()]));
  facts.make=label(row.man_name,'man_name');facts.model=label(row.model_name,'model_name');
  facts.title=label(row.car_model,'car_model');facts.year=metric(row.prod_year,'prod_year',{integer:true});
  facts.sourcePrice=metric(row.price_usd,'price_usd');facts.sourceCurrency=exact('USD','price_usd');
  facts.mileageKm=metric(row.car_run_km,'car_run_km',{zero:true});
  facts.powerHp=metric(row.hp,'hp');
  facts.fuel=typedLabel(row,'fuel_type_id',MYAUTO_OBSERVED_ENUMS.fuel,versionMatches);
  facts.transmission=typedLabel(row,'gear_type_id',MYAUTO_OBSERVED_ENUMS.transmission,versionMatches);
  facts.bodyType=typedLabel(row,'category_id',MYAUTO_OBSERVED_ENUMS.body,versionMatches);
  // engine_volume is a coarse source label in the established MyAuto contract.
  // Only independently explicit engine_cc is exact; retain coarse evidence.
  facts.engineCc=row.engine_cc!==null&&row.engine_cc!==undefined?metric(row.engine_cc,'engine_cc',{integer:true}):
    row.engine_volume!==null&&row.engine_volume!==undefined?ambiguous('engine_volume='+String(row.engine_volume)):missing();
  const status=row.for_rent===false&&row.vehicle_type===0?'present':'unknown';
  return frozen({version:1,kind:GEORGIA_RAW_ROW_KIND,sourceId:MYAUTO_SOURCE_ID,sourceOfferId:id,
    detailUrl:detailUrl(row,id),listingStatus:status,imageUrls:photos(row,id),facts});
}

/** Pure saved-response parser. Caller retains and reads back original bytes
 * before calling this function. Every raw row remains in the source archive;
 * minimum-year/publication decisions belong to the generation stage. */
export function parseMyAutoSavedPage(bytes,url){
  need(bytes instanceof Uint8Array&&bytes.length<=32*1024*1024,'body');const page=pageNumber(url);
  let payload;try{payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_myauto_html_json');}
  need(object(payload)&&payload.statusCode===1&&payload.statusMessage==='statusSuccess'
    &&object(payload.data)&&Array.isArray(payload.data.items)&&object(payload.data.meta),'schema');
  const {total,per_page:per,current_page:current,last_page:last}=payload.data.meta;
  need(natural(total)&&positive(per)&&positive(current)&&positive(last)&&current===page&&current<=last
    &&last===Math.max(1,Math.ceil(total/per)),'pagination');
  const expected=current===last?total-(current-1)*per:per;
  need(expected>=0&&payload.data.items.length===expected,'page_count');
  const versionMatches=payload.versioning?.app_data_version===MYAUTO_ENUM_EVIDENCE.listingAppDataVersion;
  const items=payload.data.items.map(row=>rawRow(row,versionMatches));need(new Set(items.map(row=>row.sourceOfferId)).size===items.length,'duplicate_identity');
  const terminal=current===last,next=terminal?null:current+1;
  return frozen({pageNumber:page,items,pagination:{currentPage:current,nextPage:next,nextUrl:next===null?null:myAutoSourceUrl(next),
    linkedPages:[...new Set([current,last])],terminal,declaredTotal:total,perPage:per,lastPage:last,
    proof:'observed_data_meta_exact_page_rows',upstreamAtomicSnapshot:false},
  diagnostics:{sourceRows:items.length,declaredTotal:total,unknownYear:items.filter(row=>row.facts.year.status!=='exact').length,
    before2015:items.filter(row=>row.facts.year.status==='exact'&&row.facts.year.value<2015).length,
    withPhotos:items.filter(row=>row.imageUrls.length>0).length,sourcePriceKnown:items.filter(row=>row.facts.sourcePrice.status==='exact').length,
    numericCurrencyNotInterpreted:true,unknownEnumsPreserved:true,enumVersionMatched:versionMatches,
    enumSourceSha256:MYAUTO_ENUM_EVIDENCE.sha256}});
}
