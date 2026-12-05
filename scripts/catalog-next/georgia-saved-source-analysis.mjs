import {createHash} from 'node:crypto';
import {GEORGIA_OBSERVATION_SOURCES,georgiaObservationRoot,openGeorgiaSourceObservations} from './georgia-source-observation.mjs';

export const GEORGIA_SAVED_OBSERVATION=Object.freeze({
  identity:Object.freeze({runId:'47538612095',attempt:'1',revision:'ad93459eded90e78ef6a46dd8d46c455fe1b314d'}),
  collectionSha256:'71671246dab1088ab6a1250fdbacf74a77bca101b7c358dbf107a7ecd655a02d',
  autopapa:Object.freeze({httpStatus:200,bytes:219531,rawSha256:'f363386f6641ab4402de05aca0dceddb3cda81fae795e7fff0b9f8fcfb718488',
    observedAt:'2026-12-05T15:52:11.359Z'}),
});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_saved_analysis_'+code);};
const source=id=>GEORGIA_OBSERVATION_SOURCES.find(row=>row.sourceId===id);
const unique=values=>[...new Set(values)];
const one=values=>unique(values).length===1?values[0]:null;
const range=values=>values.reduce((result,value)=>({count:result.count+1,minimum:result.minimum===null?value:Math.min(result.minimum,value),
  maximum:result.maximum===null?value:Math.max(result.maximum,value)}),{count:0,minimum:null,maximum:null});
const text=value=>entities(value.replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
function entities(value) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
    const name=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
    if(Object.hasOwn(known,name))return known[name];
    const n=name.startsWith('#x')?parseInt(name.slice(2),16):Number(name.slice(1));
    return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
  });
}
function attrs(value) {
  const result=Object.create(null),duplicates=new Set();
  for(const match of value.matchAll(/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+))/g)) {
    const name=match[1].toLowerCase();if(Object.hasOwn(result,name))duplicates.add(name);
    else result[name]=entities(match[2]??match[3]??match[4]);
  }
  for(const name of duplicates)delete result[name];return result;
}
const classes=node=>String(node.attrs.class??'').split(/\s+/);
const SAFE_CLASSES=new Set(['pagination','pager','pages','boxPages','pagination-list','pagination__list','page-item','page-link',
  'active','current','selected','next','prev','previous','first','last','disabled','card','item','list-item','car-item','car-list','cars-list']);
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
function tree(html) {
  const root={tag:'root',attrs:{},start:0,content:0,end:html.length,parent:null,ids:new Set()},nodes=[],stack=[root];
  for(const match of html.matchAll(/<\/?([a-z][a-z0-9:-]*)\b([^>]*)>/gi)) {
    const tag=match[1].toLowerCase();
    if(match[0][1]==='/') {
      const index=stack.findLastIndex(node=>node.tag===tag);if(index<1)continue;
      for(const node of stack.splice(index))node.end=match.index;continue;
    }
    const node={tag,attrs:attrs(match[2]),start:match.index,content:match.index+match[0].length,end:html.length,
      parent:stack.at(-1),ids:new Set()};nodes.push(node);
    need(nodes.length<=500000&&stack.length<=256,'html_complexity');
    if(VOID.has(tag)||/\/\s*>$/.test(match[0]))node.end=node.content;else stack.push(node);
  }
  return {root,nodes};
}
function urlOf(value,base) {
  if(typeof value!=='string'||/[\x00-\x20\x7f\\]/.test(value))return null;
  try {const url=new URL(value,base);return url.protocol==='https:'&&!url.username&&!url.password&&!url.port?url:null;}catch{return null;}
}
function detailId(url,id) {
  if(!url)return null;
  const allowed=id==='autopapa_georgia_open'?['autopapa.ge']:['www.myauto.ge','myauto.ge'];
  if(!allowed.includes(url.hostname)||url.search||url.hash)return null;
  return (id==='autopapa_georgia_open'?/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,})\/?$/i:
    /^\/en\/pr\/([1-9]\d*)\/[^/?#]+\/?$/i).exec(url.pathname)?.[1]??null;
}
const query=url=>[...url.searchParams].filter(([name])=>name!=='page').sort(([a,b],[c,d])=>a.localeCompare(c)||b.localeCompare(d));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function pageOf(url,base) {
  if(!url||url.origin!==base.origin||url.pathname!==base.pathname||url.hash||url.searchParams.getAll('page').length!==1)return null;
  const token=url.searchParams.get('page'),page=/^[1-9]\d*$/.test(token)?Number(token):NaN;
  return Number.isSafeInteger(page)&&page>0?{page,scopePreserved:same(query(url),query(base))}:null;
}
function date(value) {
  if(typeof value!=='string'||!/^20\d\d-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d))?$/.test(value))return null;
  const parsed=Date.parse(value);return Number.isFinite(parsed)?new Date(parsed).toISOString():null;
}
function dateRange(values) {const sorted=values.filter(Boolean).sort();return {count:sorted.length,minimum:sorted[0]??null,maximum:sorted.at(-1)??null};}
function schemaEvidence(markup) {
  const types=Object.fromEntries(['Car','Vehicle','Product','Offer','AggregateOffer','ItemList','BreadcrumbList','WebPage','WebSite','Organization'].map(key=>[key,0]));
  const knownArrays=Object.fromEntries(['items','products','offers','cars','data','list','itemListElement'].map(key=>[key,{occurrences:0,totalElements:0}]));
  const pageFields=Object.fromEntries(['page','current_page','currentPage','last_page','lastPage','totalPages','per_page','perPage','pageSize','total','totalCount'].map(key=>[key,[]]));
  const prices=[],years=[],published=[],modified=[];let scripts=0,parsed=0,invalid=0,documentNodes=0;
  for(const match of markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const a=attrs(match[1]);if(!['application/json','application/ld+json'].includes(a.type)&&!['__NEXT_DATA__','__NUXT_DATA__'].includes(a.id))continue;
    scripts++;let document;try{document=JSON.parse(match[2]);parsed++;}catch{invalid++;continue;}
    const stack=[document];while(stack.length) {
      const row=stack.pop();if(!row||typeof row!=='object')continue;documentNodes++;
      for(const type of Array.isArray(row['@type'])?row['@type']:[row['@type']])if(Object.hasOwn(types,type))types[type]++;
      for(const name of Object.keys(knownArrays))if(Array.isArray(row[name])){knownArrays[name].occurrences++;knownArrays[name].totalElements+=row[name].length;}
      for(const name of Object.keys(pageFields))if(Number.isSafeInteger(row[name])&&row[name]>=0)pageFields[name].push(row[name]);
      if((typeof row.price==='number'||typeof row.price==='string'&&/^\d+(?:\.\d+)?$/.test(row.price))&&Number.isFinite(Number(row.price))&&Number(row.price)>0)prices.push(Number(row.price));
      if(Number.isSafeInteger(Number(row.vehicleModelDate))&&/^\d{4}$/.test(String(row.vehicleModelDate)))years.push(Number(row.vehicleModelDate));
      if(date(row.datePublished))published.push(date(row.datePublished));if(date(row.dateModified))modified.push(date(row.dateModified));
      for(const child of Object.values(row))if(child&&typeof child==='object')stack.push(child);
    }
  }
  return {scripts,parsed,invalid,documentNodes,types,knownArrays,
    numericPaginationFields:Object.fromEntries(Object.entries(pageFields).map(([key,values])=>[key,{...range(values),uniqueValue:one(values)}])),
    priceCandidates:{...range(prices),boundToListing:false,currencyVerified:false},modelYearCandidates:range(years),
    publishedDates:dateRange(published),modifiedDates:dateRange(modified),boundToListing:false};
}

/** Aggregate structural diagnostics only. No guessed endpoint, ID, title, raw
 * attribute, script content or arbitrary text is returned. Card statistics are
 * explicitly heuristic and never authorize inventory admission/withdrawals. */
export function analyzeGeorgiaHtml({sourceId,url,httpStatus,contentType,bytes,legacy}={}) {
  const descriptor=source(sourceId);need(descriptor&&bytes instanceof Uint8Array&&bytes.length<=32*1024*1024,'input');
  const base=urlOf(url,descriptor.url);need(base&&(sourceId==='autopapa_georgia_open'?['autopapa.ge']:['www.myauto.ge','myauto.ge']).includes(base.hostname),'url');
  need(Number.isInteger(httpStatus)&&httpStatus>=100&&httpStatus<=599,'http_status');
  const common={version:1,kind:'georgia-saved-html-structure-v1',sourceId,bytes:bytes.length,rawSha256:hash(bytes),
    sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,terminalPageProven:false};
  if([401,403,429].includes(httpStatus))return {...common,status:'access_refused',evidence:null};
  if(httpStatus>=300&&httpStatus<400)return {...common,status:'redirect_not_followed',evidence:null};
  if(httpStatus<200||httpStatus>=300)return {...common,status:'http_error',evidence:null};
  if(!['text/html','application/xhtml+xml'].includes(contentType))return {...common,status:'unsupported_content_type',evidence:null};
  let markup;try{markup=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return {...common,status:'invalid_utf8',evidence:null};}
  if(/just a moment|cf-chl|captcha|access denied/i.test(markup.slice(0,8000)))return {...common,status:'challenge_observed',evidence:null};
  markup=markup.replace(/<!--[\s\S]*?-->/g,'');
  const structured=schemaEvidence(markup),html=markup.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,''),{nodes}=tree(html);
  const first=new Map();let anchors=0;
  for(const node of nodes)if(node.tag==='a') {
    const id=detailId(urlOf(node.attrs.href,base),sourceId);if(!id)continue;anchors++;if(!first.has(id))first.set(id,node);
    for(let parent=node;parent;parent=parent.parent)parent.ids.add(id);
  }
  const cards=[];for(const [id,anchor]of first) {
    let candidate=anchor;
    for(let parent=anchor.parent;parent&&!['root','html','body'].includes(parent.tag)&&parent.ids.size===1;parent=parent.parent)candidate=parent;
    cards.push({id,node:candidate,markup:html.slice(candidate.start,candidate.end),text:text(html.slice(candidate.start,candidate.end))});
  }
  const yearBins={before2015:0,from2015:0,unknown:0,conflicting:0},priceValues=[],yearValues=[],dates=[];
  let photoCards=0,priceCards=0,engineCards=0,powerCards=0,dateCards=0;
  const cardTags={};for(const card of cards) {
    const ys=unique([...card.text.matchAll(/\b(19\d{2}|20\d{2})\s*year\b/gi)].map(m=>Number(m[1])));
    if(ys.length===1){yearValues.push(ys[0]);yearBins[ys[0]>=2015?'from2015':'before2015']++;}
    else yearBins[ys.length?'conflicting':'unknown']++;
    const prices=[...card.text.matchAll(/(?:USD|US\$|\$)\s*([0-9]{1,3}(?:[ ,.]\d{3})*|\d+)(?![\d.,])/g)].map(m=>Number(m[1].replace(/[ ,.]/g,''))).filter(n=>Number.isSafeInteger(n)&&n>0);
    if(prices.length){priceCards++;priceValues.push(...prices);}
    if(/<img\b/i.test(card.markup))photoCards++;
    if(/\b\d+(?:[.,]\d+)?\s*(?:l|cc|cm3)\b/i.test(card.text))engineCards++;
    if(/\b\d+(?:[.,]\d+)?\s*(?:hp|ps|kw)\b/i.test(card.text))powerCards++;
    const found=[...card.markup.matchAll(/\bdatetime\s*=\s*["']([^"']+)["']/gi)].map(m=>date(m[1])).filter(Boolean);
    if(found.length){dateCards++;dates.push(...found);}
    const tag=['article','li','div','tr','td','section','ul','ol','main','figure','a','span','p'].includes(card.node.tag)?card.node.tag:'other';
    cardTags[tag]=(cardTags[tag]??0)+1;
  }
  const linked=[],next=[],last=[],current=[],labelLast=[],classCounts={};let queryScopeChanged=0,foreignNavigation=0;
  for(const node of nodes) {
    const rel=String(node.attrs.rel??'').toLowerCase().split(/\s+/),target=urlOf(node.attrs.href,base),page=pageOf(target,base);
    const cls=classes(node);for(const token of cls)if(SAFE_CLASSES.has(token))classCounts[token]=(classCounts[token]??0)+1;
    if(page) {
      linked.push(page.page);if(!page.scopePreserved)queryScopeChanged++;
      if(rel.includes('next'))next.push(page.page);if(rel.includes('last'))last.push(page.page);
      if(/\blast\b/i.test(node.attrs['aria-label']??'')||cls.includes('last')||/^last(?:\s+page)?$/i.test(text(html.slice(node.content,node.end))))labelLast.push(page.page);
    } else if(rel.includes('next')||rel.includes('last'))foreignNavigation++;
    const active=node.attrs['aria-current']==='page'||cls.some(value=>['active','current','selected'].includes(value));
    if(active){const token=text(html.slice(node.content,node.end));if(/^[1-9]\d*$/.test(token)&&Number.isSafeInteger(Number(token)))current.push(Number(token));}
  }
  const knownFields=['order','page','show_comments','s[year_from]','s[year_to]','year_from','year_to','yearFrom','yearTo','sort','sort_by','limit','per_page'];
  const controls=Object.fromEntries(knownFields.map(key=>[key,{count:0,value2015Observed:false,dateDescendingObserved:false}]));
  let forms=0,getForms=0,postForms=0,listingActionForms=0,unknownNamedControls=0;
  for(const node of nodes) {
    if(node.tag==='form'){forms++;const method=(node.attrs.method??'get').toLowerCase();if(method==='get')getForms++;if(method==='post')postForms++;
      const action=urlOf(node.attrs.action??base.href,base);if(action&&action.origin===base.origin&&action.pathname===base.pathname)listingActionForms++;}
    if(!['input','select','button','textarea'].includes(node.tag)||!node.attrs.name)continue;
    if(!Object.hasOwn(controls,node.attrs.name)){unknownNamedControls++;continue;}
    const field=controls[node.attrs.name];field.count++;
    const candidate=node.attrs.value??'';field.value2015Observed||=candidate==='2015';field.dateDescendingObserved||=candidate==='date_desc';
    if(node.tag==='select')for(const option of nodes)if(option.tag==='option'&&option.start>=node.content&&option.end<=node.end) {
      // The existence of a 2015 option is distinct from the server applying it.
      field.value2015Observed||=option.attrs.value==='2015';field.dateDescendingObserved||=option.attrs.value==='date_desc';
    }
  }
  const pages=unique(linked).sort((a,b)=>a-b),evidence={canonicalIds:first.size,canonicalAnchors:anchors,
    cardCandidates:{boundary:'highest_single_canonical_id_ancestor',heuristicOnly:true,count:cards.length,tags:cardTags,yearBins,
      explicitYearCandidates:range(yearValues),priceCurrencyTokenCards:priceCards,priceCandidates:range(priceValues),
      photoElementCards:photoCards,engineUnitCards:engineCards,powerUnitCards:powerCards,datetimeCards:dateCards,datetimeCandidates:dateRange(dates)},
    navigation:{linkedPages:pages.slice(0,32),linkedPageValuesTruncated:pages.length>32,uniqueLinkedPages:pages.length,
      highestLinkedPage:pages.at(-1)??null,explicitRelNextPage:one(next),explicitRelLastPage:one(last),
      lastLabelCandidate:one(labelLast),activeNumberCandidate:one(current),activeNumberConflicts:unique(current).length>1,
      queryScopeChangedLinks:queryScopeChanged,foreignNavigationLinks:foreignNavigation,recognizedClasses:classCounts,
      completePageCount:null,completeInventoryTotal:null},
    forms:{count:forms,getForms,postForms,listingActionForms,knownControls:controls,unknownNamedControls},structured,legacyComparison:null};
  if(legacy&&sourceId==='autopapa_georgia_open') {
    const rows=legacy.parse(markup,base.href);need(Array.isArray(rows),'legacy_rows');const ids=unique(rows.map(row=>String(row.id)));
    evidence.legacyComparison={parsedRows:rows.length,uniqueIds:ids.length,canonicalIdsAbsentFromLegacy:[...first.keys()].filter(id=>!ids.includes(id)).length,
      legacyIdsOutsideCanonical:ids.filter(id=>!first.has(id)).length,years:range(rows.map(row=>row.year).filter(Number.isSafeInteger)),
      pagination:legacy.pagination(markup,base.href),noSourceRequests:true};
    const pagination=evidence.legacyComparison.pagination;
    need(pagination===null||pagination&&Object.keys(pagination).sort().join(',')==='finished,nextCursor'
      &&typeof pagination.finished==='boolean'&&(pagination.nextCursor===null||/^[1-9]\d*$/.test(pagination.nextCursor)),'legacy_pagination');
  }
  return {...common,status:first.size?'listing_structure_observed':'listing_structure_unknown',evidence};
}

/** Reads only the pinned historical subtree. V1's complete receipt/raw verifier
 * runs first; captured raw remains private in memory and is never returned. */
export async function readSavedGeorgiaAnalysis({storage,reference=GEORGIA_SAVED_OBSERVATION,legacy}={}) {
  const root=georgiaObservationRoot(reference.identity);need(storage?.root===root,'storage_scope');
  const allowed=new Set(['invocation.json','collection.json',...['myauto-list','autopapa-list'].flatMap(route=>[
    'raw/'+route+'/1.bin','response-receipts/'+route+'/1.json'])].map(tail=>root+tail));
  const captured=new Map();const read=async key=>{need(allowed.has(key),'read_scope');const value=await storage.read(key);
    if(value!==null){need(value instanceof Uint8Array,'read_shape');captured.set(key,Buffer.from(value));}return value;};
  await storage.assertPrivateBucket();const bytes=await read(root+'collection.json');
  need(bytes&&hash(bytes)===reference.collectionSha256,'collection_pin');
  const verified=await openGeorgiaSourceObservations({identity:reference.identity,storage:{root,assertPrivateBucket:()=>storage.assertPrivateBucket(),read},
    expectedCollection:{key:root+'collection.json',bytes:bytes.length,sha256:reference.collectionSha256}});
  const row=verified.observations.find(value=>value.sourceId==='autopapa_georgia_open');
  need(row&&Object.keys(reference.autopapa).every(key=>same(row[key],reference.autopapa[key])),'observation_pin');
  const raw=captured.get(root+'raw/autopapa-list/1.bin');need(raw&&hash(raw)===row.rawSha256,'raw_pin');
  const result=analyzeGeorgiaHtml({sourceId:row.sourceId,url:source(row.sourceId).url,httpStatus:row.httpStatus,
    contentType:row.contentType,bytes:raw,legacy});
  captured.clear();return {identity:reference.identity,collectionReceiptSha256:reference.collectionSha256,
    sourceObservedAt:row.observedAt,httpStatus:row.httpStatus,contentType:row.contentType,...result};
}
