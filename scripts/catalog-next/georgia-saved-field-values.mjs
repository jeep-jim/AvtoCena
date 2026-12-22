import {createHash} from 'node:crypto';

const AUTO='autopapa_georgia_open',GEORGIA_RAW_ROW_KIND='georgia-observed-listing-row-v1';
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_saved_fields_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const v of Object.values(value))freeze(v);}return value;};
const FIELDS=['mileageKm','bodyType','transmission','drive','powerHp'],STATUSES=['exact','missing','ambiguous','conflict'];
const values={bodyType:new Set(['suv','offroad','sedan','hatchback','wagon','minivan','coupe','convertible','pickup','van']),
  transmission:new Set(['automatic','manual','cvt','dct'])};
export const GEORGIA_FIELD_CONTEXT_SHA256='c68c0b30f8949de4ea93cd9e4cb2ab6b865803c6ab3fa3c0afeed3d31afbfcaf';
export const GEORGIA_BODY_CONTEXT_SHA256='6e01ad0e10ab4dab9c5b6bbdc8b71843a0c8bbb22b72b3c922eddfbc194de31a';
const unknown=(status='missing')=>({status,value:null,witness:null});

function rawIdentity(raw){
  need(raw?.version===1&&raw.kind===GEORGIA_RAW_ROW_KIND&&raw.sourceId===AUTO&&/^[1-9]\d{4,31}$/.test(raw.sourceOfferId??'')
    &&object(raw.facts)&&object(raw.rawCard)&&typeof raw.rawCard.html==='string'
    &&['single_id_article','canonical_anchor_only'].includes(raw.rawCard.boundary)&&hash(raw.rawCard.html)===raw.rawCard.sha256,'raw_identity');
  let u;try{u=new URL(raw.detailUrl);}catch{throw Error('georgia_saved_fields_source_url');}
  need(u.origin==='https://autopapa.ge'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.href===raw.detailUrl
    &&/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,})\/?$/.exec(u.pathname)?.[1]===raw.sourceOfferId,'source_url');
}
function historical(raw,field){
  if(field==='drive'||!Object.hasOwn(raw.facts,field))return unknown();
  const fact=raw.facts[field];need(object(fact)&&Object.keys(fact).sort().join(',')==='rawValues,status,value'
    &&STATUSES.includes(fact.status)&&Array.isArray(fact.rawValues)&&fact.rawValues.every(value=>typeof value==='string')
    &&(fact.status==='exact'?fact.value!==null&&fact.value!==undefined&&fact.rawValues.length>0:fact.value===null),'historical_fact');
  if(fact.status!=='exact')return unknown(fact.status);
  const numeric=field==='mileageKm'||field==='powerHp',value=numeric?fact.value:typeof fact.value==='string'?fact.value.trim().toLowerCase():null;
  if(numeric?!Number.isFinite(value)||typeof value!=='number'||value<(field==='powerHp'?1:0)
    ||field==='powerHp'&&value>2500:!values[field].has(value))return unknown('ambiguous');
  return {status:'exact',value,witness:{kind:'historical_parser_fact',field,originalValue:fact.value}};
}

const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const entities=value=>value.replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
  const name=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  if(Object.hasOwn(known,name))return known[name];const n=name.startsWith('#x')?parseInt(name.slice(2),16):Number(name.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';});
const plain=values=>entities(values.join(' ')).replace(/\s+/g,' ').trim();
function attributes(raw){const result=Object.create(null),duplicates=new Set();
  for(const m of raw.matchAll(/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+))/g)){
    const key=m[1].toLowerCase();if(Object.hasOwn(result,key))duplicates.add(key);else result[key]=entities(m[2]??m[3]??m[4]);}
  for(const key of duplicates)delete result[key];return result;
}
function cardNodes(raw){
  need(Buffer.byteLength(raw.rawCard.html)<=128*1024,'card_bound');
  const html=raw.rawCard.html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,''),nodes=[];
  const root={id:-1,parent:null,children:[],direct:[],all:[]},stack=[root];let end=0;
  const add=text=>{if(text){stack.at(-1).direct.push(text);for(const node of stack)node.all.push(text);}};
  for(const m of html.matchAll(/<\/?([a-z][a-z0-9:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)){
    add(html.slice(end,m.index));end=m.index+m[0].length;const tag=m[1].toLowerCase();
    if(m[0][1]==='/'){const at=stack.findLastIndex(node=>node.tag===tag);need(at>0&&at===stack.length-1,'card_structure');stack.splice(at);continue;}
    const parent=stack.at(-1),node={id:nodes.length,tag,parent,children:[],direct:[],all:[],attrs:attributes(m[0].slice(1+m[1].length,-1))};
    nodes.push(node);parent.children.push(node);need(nodes.length<=2048&&stack.length<=64,'card_bound');
    if(!VOID.has(tag)&&!/\/\s*>$/.test(m[0]))stack.push(node);
  }add(html.slice(end));need(stack.length===1||stack.length===2&&stack[1]===nodes[0],'card_structure');
  need(nodes[0]?.tag==='article'&&nodes.filter(node=>node.tag==='article').length===1
    &&nodes.every(node=>node===nodes[0]||node.parent.id>=0),'card_structure');
  const ids=[];
  for(const node of nodes)if(node.tag==='a'&&node.attrs.href){let u;try{u=new URL(node.attrs.href,'https://autopapa.ge');}catch{continue;}
    const id=u.origin==='https://autopapa.ge'&&!u.search&&!u.hash?/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,})\/?$/.exec(u.pathname)?.[1]:null;if(id)ids.push(id);}
  need(ids.length>0&&ids.every(id=>id===raw.sourceOfferId),'card_binding');
  for(const node of nodes){node.directText=plain(node.direct);node.text=plain(node.all);
    node.excluded=Boolean(node.parent.excluded)||node.tag==='a'||/^h[1-6]$/.test(node.tag)
      ||['header','footer','nav','address','button'].includes(node.tag)
      ||/(?:^|[\s_-])(?:title|price|cost|amount|contact|contacts|phone|seller|location|city)(?:$|[\s_-])/i.test(node.attrs.class??'');}
  return nodes;
}
function integer(token){
  const normalized=token.replace(/\u00a0/g,' ');if(!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?: \d{3})+)$/.test(normalized))return null;
  const value=Number(normalized.replaceAll(' ',''));return Number.isSafeInteger(value)&&value>=0?value:null;
}
function nodePath(node){const result=[];for(let n=node;n&&n.id>=0;n=n.parent)result.unshift(n.parent.children.indexOf(n));return result;}
function icon(node){return node.tag==='svg'&&node.text===''&&(()=>{const stack=[node];while(stack.length){const n=stack.pop();
  if(!['svg','g','path','use','defs','circle','ellipse','line','polyline','polygon','rect','symbol','clippath','mask'].includes(n.tag))return false;
  stack.push(...n.children);}return true;})();}
function reconcile(candidates){
  if(!candidates.length)return unknown();if(candidates.some(value=>value.status==='ambiguous'))return unknown('ambiguous');
  const distinct=[...new Set(candidates.map(value=>value.value))];if(distinct.length!==1)return unknown('conflict');
  return candidates[0];
}
const BODY_BADGES=new Set(['suv','sedan','hatchback','wagon','minivan','coupe','convertible','pickup','van']);
function observedBodyBadge(nodes,technicalLists,raw){
  const candidates=[];
  for(const heading of nodes){
    if(heading.tag!=='h3'||heading.parent.tag!=='div'||heading.parent.parent?.tag!=='div'
      ||heading.parent.parent.parent?.tag!=='article'||!/^[\s/·|]*$/.test(heading.directText))continue;
    const container=heading.parent.parent;
    if(!nodes.some(node=>technicalLists.has(node.id)&&node.parent===container))continue;
    const [link,badge]=heading.children;
    if(heading.children.length!==2||link.tag!=='a'||badge.tag!=='span'||badge.children.length!==0
      ||(badge.attrs.class??'').trim()!==''||!link.text)continue;
    let privateContext=false;for(let n=heading;n&&n.id>=0;n=n.parent){
      if(n.tag==='a'||['footer','nav','address','button'].includes(n.tag)
        ||/(?:^|[\s_-])(?:price|cost|amount|contact|contacts|phone|seller|location|city)(?:$|[\s_-])/i.test(n.attrs.class??''))privateContext=true;}
    if(privateContext)continue;
    let target;try{target=new URL(link.attrs.href,'https://autopapa.ge');}catch{continue;}
    if(target.href!==raw.detailUrl)continue;
    const token=badge.text.toLowerCase();
    if(!BODY_BADGES.has(token)){candidates.push(unknown('ambiguous'));continue;}
    // Context2 proves a separate unlinked classless span, beside the canonical
    // title anchor. The containing h3 is not itself a body value, and no word
    // from the anchor/title text participates in this extraction.
    candidates.push({status:'exact',value:token,witness:{kind:'autopapa_saved_card_body_badge_v1',
      layoutEvidenceSha256:GEORGIA_BODY_CONTEXT_SHA256,path:nodePath(badge),originalToken:badge.text,
      separateFromCanonicalTitleLink:true}});
  }
  return reconcile(candidates);
}
function observedCardFields(raw){
  const out={mileageKm:unknown(),transmission:unknown(),bodyType:unknown()};if(raw.rawCard.boundary!=='single_id_article')return out;
  let nodes;try{nodes=cardNodes(raw);}catch(error){if(/^georgia_saved_fields_card_(?:bound|structure|binding)$/.test(error?.message??''))return {mileageKm:unknown('ambiguous'),transmission:unknown('ambiguous'),bodyType:unknown('ambiguous')};throw error;}
  const mileages=[],lists=new Set();
  for(const node of nodes){if(node.tag!=='li'||node.parent.tag!=='ul'||node.excluded||!/\bK\.\s*km\b/i.test(node.directText))continue;
    const primary=/^([\d ,.']+)\s+(K\.\s*km)\s*[/·]?$/i.exec(node.directText),secondary=node.children.filter(child=>child.tag==='i');
    const number=primary?integer(primary[1]):null,secondaryToken=secondary.length===1?/^[ /·]*([\d ,.']+)\s+(Miles?)\s*$/i.exec(secondary[0].text):null;
    const shape=primary&&number!==null&&secondary.length<=1&&node.children.every(child=>icon(child)||child===secondary[0])
      &&(secondary.length===0||secondaryToken&&secondary[0].children.length===0&&integer(secondaryToken[1])!==null);
    if(!shape){mileages.push(unknown('ambiguous'));continue;}
    lists.add(node.parent.id);mileages.push({status:'exact',value:number,witness:{kind:'autopapa_saved_card_primary_km_v1',
      layoutEvidenceSha256:GEORGIA_FIELD_CONTEXT_SHA256,path:nodePath(node),primary:{numberToken:primary[1],unit:primary[2]},
      // Actual saved detail 900410 binds visible 20 800 K. km to JSON-LD
      // 20800 KMT. The smaller italic Miles rendering is not a second primary
      // odometer. Never multiply the primary number by 1000 or recalculate it.
      secondary:secondaryToken?{numberToken:secondaryToken[1],unit:secondaryToken[2],role:'source_display_only'}:null,conversion:null}});
  }
  out.mileageKm=reconcile(mileages);
  const transmissions=[];
  for(const node of nodes)if(node.tag==='li'&&lists.has(node.parent.id)&&!node.excluded){
    if(!/^(?:automatic|manual|cvt|dct)$/i.test(node.directText))continue;
    if(node.children.some(child=>!icon(child))||node.text.toLowerCase()!==node.directText.toLowerCase()){transmissions.push(unknown('ambiguous'));continue;}
    transmissions.push({status:'exact',value:node.directText.toLowerCase(),witness:{kind:'autopapa_saved_card_transmission_v1',
      layoutEvidenceSha256:GEORGIA_FIELD_CONTEXT_SHA256,path:nodePath(node),originalToken:node.directText}});
  }
  out.transmission=reconcile(transmissions);out.bodyType=observedBodyBadge(nodes,lists,raw);return out;
}
function combine(previous,observed){
  if(observed.status==='missing')return previous;if(previous.status==='missing')return observed;
  if(previous.status==='conflict'||observed.status==='conflict')return unknown('conflict');
  if(previous.status==='ambiguous'||observed.status==='ambiguous')return unknown('ambiguous');
  if(previous.value!==observed.value)return unknown('conflict');
  return {...previous,witness:{...previous.witness,corroboratingSavedCard:observed.witness}};
}
/** Pure values are not a capability. Existing raw facts/receipt bytes remain
 * untouched. Body requires the observed separate badge; drive remains unknown. */
export function extractGeorgiaSavedFields(raw){
  rawIdentity(raw);const fields=Object.fromEntries(FIELDS.map(field=>[field,historical(raw,field)])),observed=observedCardFields(raw);
  for(const field of ['mileageKm','transmission','bodyType'])fields[field]=combine(fields[field],observed[field]);return freeze(fields);
}
