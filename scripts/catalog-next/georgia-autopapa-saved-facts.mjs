import {createHash} from 'node:crypto';
import {georgiaStableOfferId} from './georgia-normalized-source.mjs';

const SOURCE='autopapa_georgia_open',verified=new WeakSet();
const need=(value,code)=>{if(!value)throw Error('georgia_autopapa_saved_facts_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const frozen=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const child of Object.values(value))frozen(child);}return value;};
function entities(value){return String(value).replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
  const name=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  if(Object.hasOwn(known,name))return known[name];const n=name.startsWith('#x')?parseInt(name.slice(2),16):Number(name.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
});}
const plain=value=>entities(value.replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
function attrs(value){
  const result=Object.create(null),duplicates=new Set();
  for(const match of value.matchAll(/([^\s=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>`]+)))?/g)){
    const key=match[1].toLowerCase();if(Object.hasOwn(result,key))duplicates.add(key);
    else result[key]=entities(match[2]??match[3]??match[4]??'');
  }
  for(const key of duplicates)delete result[key];return result;
}
function tree(html){
  const nodes=[],stack=[{tag:'root',start:0,content:0,end:html.length,closed:true,attrs:{}}];
  for(const match of html.matchAll(/<\/?([a-z][a-z0-9:-]*)\b([^>]*)>/gi)){
    const tag=match[1].toLowerCase();
    if(match[0][1]==='/'){
      const index=stack.findLastIndex(node=>node.tag===tag);
      if(index>=1)for(const [i,node] of stack.splice(index).entries()){node.end=match.index;node.closed=i===0;}
      continue;
    }
    const node={tag,start:match.index,content:match.index+match[0].length,end:null,closed:false,attrs:attrs(match[2])};
    nodes.push(node);need(nodes.length<=500000&&stack.length<=256,'complexity');
    if(VOID.has(tag)||/\/\s*>$/.test(match[0])){node.end=node.content;node.closed=true;}else stack.push(node);
  }
  return nodes;
}
function safeUrl(value,base){
  if(typeof value!=='string'||/[\x00-\x20\x7f\\]/.test(value))return null;
  try{const u=new URL(value,base);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash?u:null;}catch{return null;}
}
function detailId(value,currencyRequired=false){
  const u=safeUrl(value);if(!u||u.hostname!=='autopapa.ge'||u.search)return null;
  const pattern=currencyRequired?/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,31})\/?$/:/^\/en\/(?:usd\/)?[^/?#]+\/[^/?#]+\/([1-9]\d{4,31})\/?$/;
  return pattern.exec(u.pathname)?.[1]??null;
}
const inside=(outer,node)=>node.start>=outer.content&&node.end!==null&&node.end<=outer.end;
const hasClass=(node,name)=>String(node.attrs.class??'').split(/\s+/).includes(name);
function directChildren(nodes,parent){
  const scoped=nodes.filter(node=>inside(parent,node));
  return scoped.filter(node=>!scoped.some(other=>other!==node&&inside(other,node)));
}
function exactSpecificationValues(nodes,html){
  const sections=nodes.filter(node=>node.tag==='section'&&node.closed&&node.attrs['aria-labelledby']==='h-specs'&&hasClass(node,'box'));
  if(sections.length!==1)return null;
  const section=sections[0],headings=nodes.filter(node=>node.tag==='h2'&&node.closed&&node.attrs.id==='h-specs'&&inside(section,node));
  if(headings.length!==1||plain(html.slice(headings[0].content,headings[0].end))!=='Specifications')return null;
  const specs=nodes.filter(node=>node.tag==='div'&&node.closed&&hasClass(node,'specs')&&inside(section,node));
  if(specs.length!==1)return null;
  const values=new Map();
  for(const row of directChildren(nodes,specs[0]).filter(node=>node.tag==='div'&&node.closed)){
    const spans=directChildren(nodes,row).filter(node=>node.tag==='span'&&node.closed);
    if(spans.length!==2||!hasClass(spans[0],'k')||!hasClass(spans[1],'v'))continue;
    const key=plain(html.slice(spans[0].content,spans[0].end)).toLowerCase(),value=plain(html.slice(spans[1].content,spans[1].end));
    if(!values.has(key))values.set(key,[]);values.get(key).push(value);
  }
  return values;
}
function exactDrive(values){
  const raw=values?.get('drive');if(raw?.length!==1)return null;
  const value={'four-wheel drive':'awd','all-wheel drive':'awd','front-wheel drive':'fwd','rear-wheel drive':'rwd'}[raw[0].toLowerCase()];
  return value?{status:'exact',value,rawValue:raw[0],source:'autopapa_detail_spec_v1'}:null;
}
function exactPowerHp(values){
  const raw=values?.get('power');if(raw?.length!==1)return null;
  const match=/^([1-9]\d{0,3})\s+hp$/i.exec(raw[0]);if(!match)return null;
  const value=Number(match[1]);return value<=2500?{status:'exact',value,rawValue:raw[0],source:'autopapa_detail_spec_v1'}:null;
}

/** Extracts only source-confirmed non-monetary facts from one immutable,
 * identity-bound AutoPapa detail response. Missing or ambiguous values remain
 * unknown; this module has no request, storage, pricing or publication access. */
export function parseAutoPapaSavedFacts(input){
  need(object(input),'input');const a={...input};
  need(typeof a.sourceOfferId==='string'&&/^[1-9]\d{4,31}$/.test(a.sourceOfferId)
    &&a.offerId===georgiaStableOfferId(SOURCE,a.sourceOfferId),'identity');
  need(detailId(a.sourceUrl,true)===a.sourceOfferId&&safeUrl(a.sourceUrl)?.href===a.sourceUrl
    &&a.responseUrl===a.sourceUrl,'response_binding');
  need(a.httpStatus===200&&typeof a.contentType==='string'&&a.contentType.split(';')[0].trim().toLowerCase()==='text/html','http');
  need(typeof a.observedAt==='string'&&Number.isFinite(Date.parse(a.observedAt))&&new Date(a.observedAt).toISOString()===a.observedAt,'date');
  need(a.bytes instanceof Uint8Array&&Number.isSafeInteger(a.expectedBytes)&&a.expectedBytes>0
    &&a.expectedBytes<=32*1024*1024&&/^[a-f0-9]{64}$/.test(a.expectedSha256??''),'body_pin');
  const bytes=Buffer.from(a.bytes);need(bytes.length===a.expectedBytes&&hash(bytes)===a.expectedSha256,'body_pin');
  let markup;try{markup=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('georgia_autopapa_saved_facts_encoding');}
  const title=plain(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(markup)?.[1]??'');
  need(!/just a moment|access denied|captcha|security check|verify (?:you|that)/i.test(title)
    &&!/<form\b[^>]*\bid\s*=\s*["']challenge-form["']/i.test(markup),'challenge');
  markup=markup.replace(/<!--[\s\S]*?-->/g,'');
  const html=markup.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,''),nodes=tree(html),bindings=[];
  for(const node of nodes){
    if(node.tag==='link'&&String(node.attrs.rel??'').toLowerCase().split(/\s+/).includes('canonical'))bindings.push(node.attrs.href);
    if(node.tag==='meta'&&node.attrs.property==='og:url')bindings.push(node.attrs.content);
  }
  need(bindings.length>0&&bindings.every(value=>detailId(value)===a.sourceOfferId),'document_identity');
  const specifications=exactSpecificationValues(nodes,html);
  const result=frozen({version:1,kind:'autopapa-saved-facts-v1',sourceId:SOURCE,sourceOfferId:a.sourceOfferId,
    offerId:a.offerId,sourceUrl:a.sourceUrl,observedAt:a.observedAt,body:{bytes:bytes.length,sha256:a.expectedSha256},
    drive:exactDrive(specifications),powerHp:exactPowerHp(specifications)});
  verified.add(result);return result;
}
export function isVerifiedAutoPapaSavedFacts(value){return object(value)&&verified.has(value);}
