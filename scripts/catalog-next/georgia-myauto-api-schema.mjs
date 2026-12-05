import {createHash} from 'node:crypto';

const need=(value,code)=>{if(!value)throw Error('georgia_myauto_api_schema_'+code);};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const key=value=>/^[A-Za-z_$][A-Za-z0-9_$.-]{0,79}$/.test(value)?value:':key_withheld';
const kind=value=>value===null?'null':Array.isArray(value)?'array':typeof value;
const IDS=new Set(['id','car_id','carId','product_id','productId','itemId','listingId']);
const YEARS=new Set(['year','issueYear','prod_year','productionYear','manufactureYear','modelYear']);
const PRICES=new Set(['price','sourcePrice','price_usd','price_gel','priceUsd','priceGel','priceValue','price_value']);
const CURRENCIES=new Set(['currency','currencyId','currency_id','currencyCode','priceCurrency','sourceCurrency']);
const PHOTOS=new Set(['photos','images','photo','image','imageUrl','thumbnail_url','thumbnailUrl']);
const PAGINATION=new Set(['current_page','last_page','per_page','total','currentPage','lastPage','perPage','totalCount','total_count','page','pageCount','page_count','count','nextPage','next_page']);
const PRIORITY=new Set([...IDS,...YEARS,...PRICES,...CURRENCIES,...PHOTOS,'items','meta','pagination']);
const numeric=value=>typeof value==='number'&&Number.isFinite(value)?value:
  typeof value==='string'&&/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)&&Number.isFinite(Number(value))?Number(value):null;
function stats(rows,name){
  const types=new Map(),result={name:key(name),present:0,missing:0,null:0,emptyString:0,types:[]};
  const values=[];
  for(const row of rows){if(!Object.hasOwn(row,name)){result.missing++;continue;}const value=row[name];result.present++;
    types.set(kind(value),(types.get(kind(value))||0)+1);if(value===null)result.null++;if(value==='')result.emptyString++;values.push(value);}
  result.types=[...types].map(([type,count])=>({type,count}));
  if(IDS.has(name)){
    const identifiers=values.filter(value=>(typeof value==='string'&&/^[1-9]\d*$/.test(value))||Number.isSafeInteger(value)&&value>0).map(String);
    result.numericIdentifierCandidates={valid:identifiers.length,unique:new Set(identifiers).size,duplicates:identifiers.length-new Set(identifiers).size,valuesWithheld:true,canonicalBindingVerified:false};
  }
  if(YEARS.has(name)){
    const years=values.map(numeric).filter(value=>Number.isInteger(value)&&value>=1886&&value<=9999);
    result.yearCandidates={known:years.length,minimum:years.length?years.reduce((minimum,value)=>Math.min(minimum,value),Infinity):null,
      maximum:years.length?years.reduce((maximum,value)=>Math.max(maximum,value),-Infinity):null,
      before2015:years.filter(year=>year<2015).length,from2015:years.filter(year=>year>=2015).length,fieldBindingVerified:false};
  }
  if(PRICES.has(name)){
    const prices=values.map(numeric).filter(value=>value!==null);
    result.priceCandidates={numeric:prices.length,positiveFinite:prices.filter(value=>value>0&&value<=Number.MAX_SAFE_INTEGER).length,
      zero:prices.filter(value=>value===0).length,fractional:prices.filter(value=>!Number.isInteger(value)).length,valuesWithheld:true,currencyBindingVerified:false};
  }
  if(CURRENCIES.has(name)){
    const labels=new Map(),codes=new Map();let other=0;
    for(const value of values){if(typeof value==='string'&&['USD','GEL','EUR','RUB','JPY','₾','$','€'].includes(value))labels.set(value,(labels.get(value)||0)+1);
      else if(Number.isSafeInteger(value)&&value>=0&&value<=100)codes.set(value,(codes.get(value)||0)+1);else other++;}
    result.currencyCandidates={explicitLabels:[...labels].map(([label,count])=>({label,count})),numericCodes:[...codes].map(([code,count])=>({code,count})),other,
      numericCodeMeaningVerified:false};
  }
  if(PHOTOS.has(name))result.photoCandidates={nonemptyArrays:values.filter(value=>Array.isArray(value)&&value.length>0).length,
    nonemptyStrings:values.filter(value=>typeof value==='string'&&value.length>0).length,objects:values.filter(object).length,valuesWithheld:true};
  const shapes=new Map();for(const value of values.filter(object)){const names=Object.keys(value).map(key).sort().slice(0,80),signature=JSON.stringify(names);
    const prior=shapes.get(signature);if(prior)prior.count++;else if(shapes.size<8)shapes.set(signature,{keys:names,count:1});}
  if(shapes.size)result.objectShapes=[...shapes.values()];return result;
}

/** First-response JSON diagnostics only. No endpoint, ID field, currency enum,
 * page count or completeness is inferred from these structural candidates. */
export function analyzeMyAutoApiResponse({bytes,response}={}){
  need(bytes instanceof Uint8Array&&bytes.length<=32*1024*1024,'body');
  const result={version:1,kind:'myauto-public-api-response-structure-v1',bytes:bytes.length,rawSha256:hash(bytes),
    httpStatus:response?.httpStatus??null,contentType:response?.contentType??null,providerRequests:0,evaluatedScripts:0,
    diagnosticOnly:true,responseSchemaVerified:false,sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,
    scalarValuesWithheld:true,status:'unclassified',root:null,arrays:[],objectFields:[],paginationCandidates:[],omitted:{arrays:0,objectFields:0,paginationCandidates:0}};
  if(response?.redirected||response?.httpStatus>=300&&response.httpStatus<400){result.status='redirect_not_followed';return result;}
  if(response?.httpStatus!==200){result.status='http_response_not_successful';return result;}
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{result.status='non_utf8_body_retained';return result;}
  let value;try{value=JSON.parse(text);}catch{result.status=/^\s*</.test(text)?'html_document_observed':'non_json_body_retained';return result;}
  result.status='json_structure_observed';result.root={type:kind(value),...(object(value)?{keys:Object.keys(value).map(key).slice(0,120)}:{})};
  const queue=[{value,path:'$',depth:0,inRow:false}],visited=new WeakSet();let budget=220*1024;
  const add=(section,row,limit)=>{const size=Buffer.byteLength(JSON.stringify(row));if(result[section].length>=limit||size>budget){result.omitted[section]++;return;}
    budget-=size;result[section].push(row);};
  while(queue.length){const current=queue.shift(),node=current.value;if(node===null||typeof node!=='object'||visited.has(node))continue;visited.add(node);
    if(current.depth>8)continue;
    if(Array.isArray(node)){
      const rows=node.filter(object),fieldNames=[...new Set(rows.flatMap(row=>Object.keys(row)))].sort((a,b)=>Number(PRIORITY.has(b))-Number(PRIORITY.has(a))||a.localeCompare(b));
      add('arrays',{path:current.path,length:node.length,objectRows:rows.length,otherRows:node.length-rows.length,
        fieldCount:fieldNames.length,fieldStats:fieldNames.slice(0,80).map(name=>stats(rows,name)),fieldsTruncated:fieldNames.length>80},20);
      // Nested row structures are sampled by shape only. Their scalar values
      // never become top-level pagination or a source-selected request.
      for(const row of rows.slice(0,2))for(const [name,child]of Object.entries(row))if(child&&typeof child==='object')queue.push({value:child,path:current.path+'[].'+key(name),depth:current.depth+1,inRow:true});
    }else{
      const names=Object.keys(node);add('objectFields',{path:current.path,fields:names.slice(0,120).map(name=>({name:key(name),type:kind(node[name])})),truncated:names.length>120},60);
      for(const [name,child]of Object.entries(node)){
        if(!current.inRow&&PAGINATION.has(name)&&(Number.isSafeInteger(child)&&child>=0||child===null||typeof child==='boolean'))
          add('paginationCandidates',{path:current.path+'.'+key(name),value:child,fieldBindingVerified:false},60);
        if(child&&typeof child==='object')queue.push({value:child,path:current.path+'.'+key(name),depth:current.depth+1,inRow:current.inRow});
      }
    }
  }
  need(Buffer.byteLength(JSON.stringify(result))<=256*1024,'report_size');return result;
}
