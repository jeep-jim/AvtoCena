import {createHash} from 'node:crypto';
import {GEORGIA_OBSERVATION_SOURCES} from './georgia-source-observation.mjs';
import {GEORGIA_RAW_ROW_KIND,GEORGIA_SOURCE_FACT_FIELDS} from './georgia-normalized-source.mjs';

export const AUTOPAPA_SOURCE_ID='autopapa_georgia_open';
export const AUTOPAPA_FIRST_URL=GEORGIA_OBSERVATION_SOURCES.find(row=>row.sourceId===AUTOPAPA_SOURCE_ID).url;
export const AUTOPAPA_HEADERS=GEORGIA_OBSERVATION_SOURCES.find(row=>row.sourceId===AUTOPAPA_SOURCE_ID).headers;
const need=(value,code)=>{if(!value)throw Error('georgia_autopapa_html_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const unique=values=>[...new Set(values)];
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
function entities(value) {return String(value).replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
  const name=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  if(Object.hasOwn(known,name))return known[name];const n=name.startsWith('#x')?parseInt(name.slice(2),16):Number(name.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
});}
const plain=value=>entities(value.replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
function attrs(value) {const result=Object.create(null),duplicate=new Set();
  for(const match of value.matchAll(/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+))/g)) {
    const key=match[1].toLowerCase();if(Object.hasOwn(result,key))duplicate.add(key);else result[key]=entities(match[2]??match[3]??match[4]);
  }for(const key of duplicate)delete result[key];return result;
}
function tree(html) {const root={tag:'root',start:0,content:0,end:html.length,attrs:{},parent:null},nodes=[],stack=[root];
  for(const match of html.matchAll(/<\/?([a-z][a-z0-9:-]*)\b([^>]*)>/gi)) {
    const tag=match[1].toLowerCase();if(match[0][1]==='/') {const index=stack.findLastIndex(node=>node.tag===tag);
      if(index>=1)for(const node of stack.splice(index))node.end=match.index;continue;}
    const node={tag,start:match.index,content:match.index+match[0].length,end:html.length,attrs:attrs(match[2]),parent:stack.at(-1)};
    nodes.push(node);need(nodes.length<=500000&&stack.length<=256,'complexity');
    if(VOID.has(tag)||/\/\s*>$/.test(match[0]))node.end=node.content;else stack.push(node);
  }return nodes;
}
function url(value,base=AUTOPAPA_FIRST_URL) {
  if(typeof value!=='string'||/[\x00-\x20\x7f\\]/.test(value))return null;
  try {const u=new URL(value,base);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password?u:null;}catch{return null;}
}
function detail(value) {const u=url(value);if(!u||u.hostname!=='autopapa.ge'||u.search||u.hash)return null;
  const match=/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,})\/?$/.exec(u.pathname);
  return match?{id:match[1],url:u.href}:null;
}
export function autoPapaSourceUrl(page) {
  need(Number.isSafeInteger(page)&&page>0,'page');const result=new URL(AUTOPAPA_FIRST_URL);result.searchParams.set('page',String(page));return result.href;
}
function pageLink(value) {
  const u=url(value),base=new URL(AUTOPAPA_FIRST_URL);if(!u||u.origin!==base.origin||u.pathname!==base.pathname||u.hash)return null;
  const token=u.searchParams.get('page');if(!/^[1-9]\d*$/.test(token??'')||u.searchParams.getAll('page').length!==1)return null;
  const page=Number(token);if(!Number.isSafeInteger(page))return null;
  const query=v=>[...v.searchParams].filter(([key])=>key!=='page').sort(([a,av],[b,bv])=>a.localeCompare(b)||av.localeCompare(bv));
  return {page,scopePreserved:same(query(u),query(base)),url:autoPapaSourceUrl(page)};
}
function evidence(values,rawValues=values.map(value=>String(value))) {
  const known=unique(values.filter(value=>value!==null&&value!==undefined&&value!==''));
  return {status:known.length===1?'exact':known.length>1?'conflict':'missing',value:known.length===1?known[0]:null,
    rawValues:unique(rawValues.filter(value=>typeof value==='string'&&value.length>0))};
}
const string=value=>typeof value==='string'&&value.trim()?value.trim():null;
const number=value=>typeof value==='number'&&Number.isFinite(value)&&value>0?value:
  typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value.trim())&&Number(value)>0?Number(value):null;
function explicitUsdTextPrice(token) {
  // Accept comma/space grouping and at most two decimal digits. A dot followed
  // by exactly three digits can also be a decimal fraction; without independent
  // structured evidence that token must not be multiplied by 1000.
  const plain=/^\d+(?:\.\d{1,2})?$/.test(token);
  const grouped=/^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d{1,2})?$/.test(token)
    ||/^[1-9]\d{0,2}(?:[ \u00a0]\d{3})+(?:\.\d{1,2})?$/.test(token);
  if(!plain&&!grouped)return null;
  const value=Number(token.replace(/[ ,\u00a0]/g,''));return Number.isFinite(value)&&value>0&&value<=Number.MAX_SAFE_INTEGER?value:null;
}
function typed(value,type) {return (Array.isArray(value?.['@type'])?value['@type']:[value?.['@type']]).includes(type);}
function canonicalFuel(value) {
  const text=String(value).trim().toLowerCase().replace(/^https?:\/\/schema\.org\//,'').replaceAll('_',' ').replace(/\s+/g,' ');
  if(['gasoline','petrol'].includes(text))return 'petrol';
  if(['electric','electricity','ev'].includes(text))return 'electric';
  if(['plug-in hybrid','plug in hybrid','pluginhybrid','phev'].includes(text))return 'plug-in hybrid';
  if(['hybrid','diesel','lpg','petrol/gas'].includes(text))return text;
  return String(value).trim();
}
function litresCc(value) {
  const [whole,fraction='']=value.replace(',','.').split('.');
  if(!/^\d{1,8}$/.test(whole)||!/^\d{0,8}$/.test(fraction))return null;
  return Number(whole)*1000+(fraction?Number(fraction)*1000/10**fraction.length:0);
}
function structuredCars(markup,canonical) {
  const result=new Map();for(const match of markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if(!['application/ld+json','application/json'].includes(attrs(match[1]).type))continue;
    let value;try{value=JSON.parse(match[2]);}catch{continue;}
    const stack=[value];while(stack.length){const row=stack.pop();if(!row||typeof row!=='object')continue;
      if(typed(row,'Car')||typed(row,'Vehicle')||typed(row,'Product')) {
        const binding=detail(typeof row.url==='string'?row.url:typeof row['@id']==='string'?row['@id']:null);
        if(binding&&canonical.has(binding.id)){const list=result.get(binding.id)??[];list.push(row);result.set(binding.id,list);}
      }
      for(const child of Object.values(row))if(child&&typeof child==='object')stack.push(child);
    }
  }return result;
}
const KNOWN_MAKES=['Mercedes-Benz','Land Rover','Range Rover','Rolls-Royce','Alfa Romeo','Aston Martin','Great Wall','Li Auto',
  'Toyota','Lexus','Nissan','Infiniti','Honda','Acura','Mazda','Mitsubishi','Subaru','Suzuki','Daihatsu','Isuzu','Hyundai','Genesis','Kia',
  'KGM','SsangYong','BMW','Audi','Volkswagen','Volvo','Porsche','Ford','Chevrolet','Cadillac','Jeep','Dodge','Renault','Peugeot','Citroen',
  'Skoda','SEAT','MINI','Fiat','Opel','Tesla','BYD','Geely','Changan','Chery','GAC','Haval','Zeekr','Nio','XPeng','Jetour','Denza',
  'Hongqi','Tank','Voyah','Aito','Leapmotor','Arcfox','Neta'].sort((a,b)=>b.length-a.length);
function identityFromTitle(title) {
  const make=KNOWN_MAKES.find(make=>title.toLowerCase().startsWith(make.toLowerCase()+' '));
  if(!make)return {make:null,model:null};
  const remainder=title.slice(make.length).trim().replace(/\b(?:19\d{2}|20\d{2})\s*year\b.*$/i,'').trim();
  return {make,model:remainder||null};
}
function rowFrom(id,binding,card,anchors,structured,html) {
  const markup=card?html.slice(card.start,card.end):'',text=plain(markup),nodes=tree(markup);
  const titles=unique(anchors.map(node=>plain(html.slice(node.content,node.end))).filter(value=>value.length>=3&&!/^(?:view|details?|save|image)$/i.test(value)));
  const data=Object.fromEntries(GEORGIA_SOURCE_FACT_FIELDS.map(key=>[key,[]])),tokens=Object.fromEntries(GEORGIA_SOURCE_FACT_FIELDS.map(key=>[key,[]]));
  const push=(key,value,raw=String(value))=>{if(value!==null&&value!==undefined&&value!==''){
    data[key].push(key==='fuel'?canonicalFuel(value):value);tokens[key].push(raw);
  }};
  for(const raw of structured) {
    push('make',string(typeof raw.brand==='string'?raw.brand:raw.brand?.name));push('model',string(raw.model));push('title',string(raw.name));
    const y=raw.vehicleModelDate;if(/^\d{4}$/.test(String(y)))push('year',Number(y));
    push('fuel',string(raw.fuelType));
    const engine=object(raw.vehicleEngine)?raw.vehicleEngine.engineDisplacement:null;
    if(object(engine)&&['CMQ','cm3','cc'].includes(engine.unitCode??engine.unitText))push('engineCc',number(engine.value));
    for(const offer of Array.isArray(raw.offers)?raw.offers:[raw.offers])if(object(offer)) {
      push('sourcePrice',number(offer.price));push('sourceCurrency',string(offer.priceCurrency));
    }
    const mileage=raw.mileageFromOdometer;if(object(mileage)&&['KMT','km','KM'].includes(mileage.unitCode??mileage.unitText)) {
      const value=mileage.value;if(typeof value==='number'&&Number.isFinite(value)&&value>=0)push('mileageKm',value);
    }
    push('transmission',string(raw.vehicleTransmission));push('bodyType',string(raw.bodyType));push('sourcePublishedAt',string(raw.datePublished));
  }
  for(const title of titles)push('title',title);
  // Explicit title identity is a fallback; structured make/model never gets a
  // guessed first-word brand. Unknown brands remain raw rows with null facts.
  if(!data.make.length||!data.model.length)for(const title of titles){const identity=identityFromTitle(title);
    if(!data.make.length)push('make',identity.make,title);if(!data.model.length)push('model',identity.model,title);}
  for(const match of text.matchAll(/\b(19\d{2}|20\d{2})\s*year\b/gi))push('year',Number(match[1]));
  const ambiguousPrices=[];
  for(const match of text.matchAll(/(?:USD|US\$|\$)\s*([0-9]+(?:[.,][0-9]+)*(?:[ \u00a0][0-9]{3})*(?:[.,][0-9]+)?)(?![\d.,])/g)) {
    const value=explicitUsdTextPrice(match[1]);
    if(value!==null){push('sourcePrice',value,match[0]);push('sourceCurrency','USD',match[0]+' [source URL /en/usd/]');}
    else ambiguousPrices.push(match[0]);
  }
  for(const match of text.matchAll(/\b([0-9]+(?:[.,][0-9]+)?)\s*l\b/gi))push('engineCc',litresCc(match[1]),match[0]);
  for(const match of text.matchAll(/\b([0-9]+(?:[.,][0-9]+)?)\s*(hp|kw)\b/gi))push(match[2].toLowerCase()==='hp'?'powerHp':'powerKw',Number(match[1].replace(',','.')),match[0]);
  for(const match of text.matchAll(/\b(petrol\/gas|plug[- ]in hybrid|phev|hybrid|petrol|gasoline|diesel|electric|lpg)\b/gi))push('fuel',match[1].toLowerCase(),match[0]);
  const images=[];
  for(const node of nodes)if(node.tag==='img')for(const key of ['src','data-src','data-original'])if(node.attrs[key]) {
    const target=url(node.attrs[key],binding.url);if(target)images.push(target.href);
  }
  for(const raw of structured)for(const image of Array.isArray(raw.image)?raw.image:[raw.image]) {
    const target=url(typeof image==='string'?image:object(image)?image.contentUrl??image.url:null,binding.url);if(target)images.push(target.href);
  }
  const facts=Object.fromEntries(Object.entries(data).map(([key,values])=>[key,evidence(values,tokens[key])]));
  if(facts.sourcePrice.status==='missing'&&ambiguousPrices.length)facts.sourcePrice={status:'ambiguous',value:null,rawValues:unique(ambiguousPrices)};
  return {version:1,kind:GEORGIA_RAW_ROW_KIND,sourceId:AUTOPAPA_SOURCE_ID,sourceOfferId:id,detailUrl:binding.url,
    listingStatus:'present',facts,imageUrls:unique(images),
    rawCard:{boundary:card?'single_id_article':'canonical_anchor_only',html:markup,sha256:hash(markup),structured}};
}

/** Actual AutoPapa contract observed on 2026-12-05: canonical detail links in
 * article cards; .pager, numeric active marker and rel=next preserving query.
 * Highest linked page is never treated as a declared count. Every next request
 * must come from the previous saved page; terminal requires the same recognized
 * pager/current structure, no next relation, and no higher linked page. */
// The legacy parser and every archived v1/v2 profile remain strict. A
// scheduled capture can recognize a sparse page only from the immediately
// preceding verified bytes, never from a caller-supplied receipt or the URL
// alone. This also runs during both immutable replays.
export function parseAutoPapaSavedPage(bytes,requestedUrl) {
  return parseObservedPage(bytes,requestedUrl,false,null);
}
export function parseAutoPapaCyclePage(bytes,requestedUrl,previous=null) {
  return parseObservedPage(bytes,requestedUrl,true,previous);
}
// v4 also handles a shorter result list. Keep v3 byte-for-byte replay
// semantics for its existing receipts and the original refused response.
export function parseAutoPapaListingPage(bytes,requestedUrl,previous=null) {
  return parseObservedPage(bytes,requestedUrl,true,previous,true);
}
function sharedPageScripts(markup) {
  const resources=[];
  for(const match of markup.matchAll(/<script\b([^>]*)>/gi)){
    const address=attrs(match[1]).src;
    if(!address||!/[a-z0-9_]captcha|captcha[a-z0-9_]/i.test(address))continue;
    const parsed=url(address);if(!parsed)continue;
    const field=/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+))/i.exec(match[0]);
    if(!field)continue;
    const original=field[1]??field[2]??field[3];
    if(entities(original)!==address)continue;
    const start=match.index+field.index+field[0].lastIndexOf(original);
    resources.push({id:hash(parsed.origin+parsed.pathname),start,end:start+original.length});
  }
  return resources;
}
function parseObservedPage(bytes,requestedUrl,cycle,previous,shortListings=false) {
  need(bytes instanceof Uint8Array&&bytes.length<=32*1024*1024,'bytes');const requested=pageLink(requestedUrl);
  need(requested&&requested.scopePreserved&&requested.url===requestedUrl,'request_scope');
  let markup;try{markup=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('georgia_autopapa_html_encoding');}
  const prefix=markup.slice(0,8000),markers=[...prefix.matchAll(/just a moment|cf-chl|captcha|access denied/gi)];
  const resources=cycle?sharedPageScripts(markup):[];
  const prior=cycle&&previous?.page===requested.page-1&&previous?.nextPage===requested.page
    &&previous.lastListing>0&&previous.highest>=requested.page?previous:null;
  // An embedded library name may move into the prefix when the result list is
  // empty or short. No standalone marker, additional marker, new script or visible
  // challenge can authorize collection. A normal listing still uses v2 rules.
  const marker=markers[0],shared=prior&&resources.find(item=>prior.scripts.includes(item.id)
    &&item.start<=marker?.index&&marker?.index+7<=item.end);
  if(markers.length)need(markers.length===1&&shared&&/^captcha$/i.test(marker[0])
    &&/[a-z0-9_]/i.test((prefix[marker.index-1]??'')+(prefix[marker.index+7]??'')),'challenge');
  markup=markup.replace(/<!--[\s\S]*?-->/g,'');const html=markup.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,''),nodes=tree(html);
  const canonical=new Map(),anchors=new Map();
  for(const node of nodes)if(node.tag==='a'){const binding=detail(node.attrs.href);if(!binding)continue;
    const previous=canonical.get(binding.id);need(!previous||previous.url===binding.url,'canonical_identity_conflict');canonical.set(binding.id,binding);
    const list=anchors.get(binding.id)??[];list.push(node);anchors.set(binding.id,list);}
  const articles=nodes.filter(node=>node.tag==='article'),cards=new Map();
  for(const article of articles){const ids=[...anchors].filter(([,list])=>list.some(node=>node.start>=article.content&&node.end<=article.end)).map(([id])=>id);
    if(ids.length===1){need(!cards.has(ids[0]),'duplicate_article');cards.set(ids[0],article);}}
  const structured=structuredCars(markup,canonical);
  const items=[...canonical].map(([id,binding])=>rowFrom(id,binding,cards.get(id),anchors.get(id),structured.get(id)??[],html));
  const sparse=items.length===0;
  // On a short page every result must have its own unambiguous article.
  // A lone link, a full-size response, a changed library, or the first page
  // cannot satisfy this exception. The width comes only from verified bytes.
  const short=shortListings&&markers.length===1&&!sparse;
  if(markers.length)need(sparse||short&&items.length<prior.maxRows
    &&articles.length===items.length&&cards.size===items.length,'challenge');
  if(sparse||short){
    need(prior&&shared&&(!sparse||articles.length===0)&&nodes.some(node=>node.tag==='body')
      &&nodes.some(node=>node.tag==='title'),'empty_listing_unproven');
    const body=plain(html);
    need(!/just a moment|cf-chl|captcha|access denied|service unavailable|temporarily unavailable|too many requests|verify (?:you|that)|security check|not a robot|are you (?:a )?human|request blocked|forbidden/i.test(body)
      &&!nodes.some(node=>node.tag==='iframe'||['input','form','textarea'].includes(node.tag)
        &&Object.values(node.attrs).some(value=>/captcha|cf-chl|challenge-platform/i.test(value))),'challenge');
    if(sparse)need(/\b(?:no (?:matching )?(?:results|cars|vehicles|listings|ads|offers|advertisements)(?: (?:were )?found)?|nothing (?:was )?found|no matches|no records|no items|could not find|no data)\b|ничего не найдено|нет (?:результатов|объявлений)|არ მოიძებნა|ვერ მოიძებნა/i.test(body),'empty_listing_unproven');
  }
  const pagers=nodes.filter(node=>String(node.attrs.class??'').split(/\s+/).includes('pager'));need(pagers.length===1,'pager_unknown');
  const pager=pagers[0],inside=node=>node.start>=pager.content&&node.end<=pager.end;
  const current=[],next=[],linked=[];let disabledLinks=0;
  for(const node of nodes) {
    const rel=String(node.attrs.rel??'').toLowerCase().split(/\s+/),cls=String(node.attrs.class??'').split(/\s+/);
    if(inside(node)&&(cls.includes('active')||node.attrs['aria-current']==='page')) {
      const value=plain(html.slice(node.content,node.end));if(/^[1-9]\d*$/.test(value)&&Number.isSafeInteger(Number(value)))current.push(Number(value));
    }
    if(!inside(node)&&!rel.includes('next'))continue;
    if(!['a','link'].includes(node.tag)||!node.attrs.href)continue;
    const page=pageLink(node.attrs.href);
    if(!page) {
      let disabled=node.attrs['aria-disabled']==='true',active=cls.includes('active')||node.attrs['aria-current']==='page';
      for(let parent=node;parent&&parent!==pager.parent;parent=parent.parent) {
        const tokens=String(parent.attrs.class??'').split(/\s+/);disabled||=tokens.includes('disabled');active||=tokens.includes('active');
      }
      const text=plain(html.slice(node.content,node.end)),placeholder=['#','javascript:void(0)','javascript:void(0);','javascript:;'].includes(node.attrs.href);
      if(inside(node)&&placeholder&&(disabled||/^(?:\.\.\.|…)$/.test(text))) {disabledLinks++;continue;}
      if(inside(node)&&placeholder&&active&&text===String(requested.page)){linked.push(requested.page);continue;}
    }
    need(page&&page.scopePreserved,'pager_link_scope');linked.push(page.page);
    if(rel.includes('next'))next.push(page.page);
  }
  need(unique(current).length===1&&current[0]===requested.page,'current_page_binding');
  need(unique(next).length<=1,'next_conflict');let nextPage=next.length?next[0]:null;
  if(nextPage!==null)need(nextPage===requested.page+1,'next_sequence');
  else need(linked.length>0&&linked.every(page=>page<=requested.page),'terminal_unproven');
  if(sparse||short){
    const wordsForRel=node=>String(node.attrs.rel??'').toLowerCase().split(/\s+/);
    need(nodes.some(node=>inside(node)&&node.tag==='a'&&pageLink(node.attrs.href)?.page===requested.page-1),'empty_previous');
    need(!nodes.some(node=>['a','link'].includes(node.tag)&&node.attrs.href&&
      (wordsForRel(node).includes('last')&&!pageLink(node.attrs.href)?.scopePreserved
       ||pageLink(node.attrs.href)?.scopePreserved&&pageLink(node.attrs.href).page>prior.highest)),'empty_scope');
    need(unique(current).length===1&&linked.includes(requested.page-1)&&linked.every(n=>n<=prior.highest),'empty_pager');
    if(nextPage===null)need(requested.page===prior.highest&&linked.every(n=>n<=requested.page),'empty_terminal');
    else need(unique(next).length===1&&requested.page<prior.highest&&linked.includes(prior.highest),'empty_next');
  }
  // Inventory can shrink by one page during a multi-hour walk. Follow
  // only a final link observed in the immediately preceding verified pager.
  // The extra response must still independently prove its page and contents.
  const priorFinalLink=shortListings && !sparse && !short && nextPage===null
    && prior?.highest===requested.page+1 && prior.linkedFinal===prior.highest
    && linked.includes(requested.page-1) && !prior.followedFinal;
  if(priorFinalLink)nextPage=prior.highest;
  const pagination={version:1,kind:'autopapa-observed-pager-v1',requestedPage:requested.page,currentPage:current[0],
    nextPage,nextUrl:nextPage===null?null:autoPapaSourceUrl(nextPage),linkedPages:unique(linked).sort((a,b)=>a-b),
    fixedQueryScope:true,pagerCount:1,disabledPlaceholderLinks:disabledLinks,terminal:nextPage===null,declaredPageCount:null,declaredInventoryTotal:null};
  if(priorFinalLink)pagination.finalLinkEvidence={version:1,observedOn:prior.page,page:prior.highest};
  if(sparse)pagination.emptyEvidence={version:1,previousPage:prior.page,lastNonemptyPage:prior.lastListing,
    highestAdvertisedPage:prior.highest,sharedScriptSha256:shared.id};
  if(short)pagination.shortListingEvidence={version:1,previousPage:prior.page,priorMaxRows:prior.maxRows,
    highestAdvertisedPage:prior.highest,sharedScriptSha256:shared.id};
  const result={sourceId:AUTOPAPA_SOURCE_ID,pageNumber:requested.page,items,pagination,
    diagnostics:{canonicalIds:canonical.size,articleBoundIds:cards.size,structuredBoundIds:structured.size,unknownCardBoundaries:canonical.size-cards.size}};
  if(cycle){
    const highest=linked.reduce((maximum,n)=>Math.max(maximum,n),previous?.highest??1);
    const scripts=sparse||short?[shared.id]:unique(resources.map(item=>item.id));
    Object.defineProperty(result,'continuation',{value:Object.freeze({page:requested.page,nextPage,highest,
      ...(shortListings?{linkedFinal:linked.includes(highest)?highest:null,followedFinal:Boolean(priorFinalLink),maxRows:Math.max(previous?.maxRows??0,items.length)}:{}),
      lastListing:sparse?prior.lastListing:requested.page,scripts:Object.freeze(scripts)})});
  }
  return result;
}
