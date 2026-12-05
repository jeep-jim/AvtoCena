import {createHash} from 'node:crypto';
import {myAutoPublicUrlShape} from './georgia-myauto-discovery.mjs';

const need=(value,code)=>{if(!value)throw Error('myauto_search_structure_'+code);};
const unique=values=>[...new Set(values)];
const fixedUrl='https://myauto.ge/en/s?year_from=2015';
const hash=value=>createHash('sha256').update(value).digest('hex');
const safeName=value=>typeof value==='string'&&/^[A-Za-z_][A-Za-z0-9_-]{0,79}$/.test(value)&&!/[0-9]{4,}/.test(value)?value:null;
function entities(value){return String(value).replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
  const key=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  if(Object.hasOwn(known,key))return known[key];const n=key.startsWith('#x')?parseInt(key.slice(2),16):Number(key.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
});}
function attributes(tag){
  const result=Object.create(null),duplicates=new Set();
  for(const m of tag.replace(/^<\/?[^\s/>]+/,'').replace(/\/?\s*>$/,'').matchAll(/([^\s=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+)))?/g)){
    const key=m[1].toLowerCase();if(Object.hasOwn(result,key))duplicates.add(key);else result[key]=entities(m[2]??m[3]??m[4]??'');
  }
  for(const key of duplicates)delete result[key];return result;
}
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
function tree(source){
  // No script string, style or comment can become a DOM card or a navigation link.
  const html=source.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|noscript|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const root={tag:'root',attrs:{},start:0,content:0,end:html.length,parent:null,children:[],ids:new Set()},nodes=[],stack=[root];
  for(const m of html.matchAll(/<\/?([a-z][a-z0-9:-]*)(?:"[^"]*"|'[^']*'|[^'">])*>/gi)){
    const tag=m[1].toLowerCase();if(m[0][1]==='/'){const at=stack.findLastIndex(node=>node.tag===tag);if(at>0)for(const node of stack.splice(at))node.end=m.index;continue;}
    const node={tag,attrs:attributes(m[0]),start:m.index,content:m.index+m[0].length,end:html.length,parent:stack.at(-1),children:[],ids:new Set()};
    node.parent.children.push(node);nodes.push(node);need(nodes.length<=250000&&stack.length<256,'complexity');
    if(VOID.has(tag)||/\/\s*>$/.test(m[0]))node.end=node.content;else stack.push(node);
  }
  return {html,nodes};
}
const text=(html,node)=>entities(html.slice(node.content,node.end).replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
const classes=node=>unique(String(node.attrs.class??'').split(/\s+/).map(safeName).filter(Boolean)).sort();
function url(value,base){try{if(typeof value!=='string'||/[\x00-\x20\x7f\\]/.test(value))return null;const u=new URL(value,base);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u:null;}catch{return null;}}
function idOf(value){if(!value||!['myauto.ge','www.myauto.ge'].includes(value.hostname)||value.search||value.hash)return null;
  return /^\/en\/pr\/([1-9]\d*)\/[^/?#]+\/?$/.exec(value.pathname)?.[1]??null;}
const descriptor=node=>({tag:/^[a-z][a-z-]{0,30}$/.test(node.tag)?node.tag:'other',classes:classes(node)});
const tokens=value=>unique((value.match(/\b(?:USD|GEL|EUR|Petrol|Gasoline|Diesel|Electric|Hybrid|LPG|CNG|Hydrogen|Automatic|Manual|Variator|Year|Mileage|Engine|Volume|Price|Sold|Removed)\b|[$₾€]/gi)??[]).map(v=>v.toLowerCase())).sort();
const numeric=(name,value)=>/^(?:page|year_from|year_to|stype|category_type|category_id|currency_id|for_rent|ord|per_page|limit)$/.test(name)&&/^\d{1,6}$/.test(value)?Number(value):null;
function publicSearchUrl(value,base){
  const u=url(value,base);if(!u)return {status:'invalid'};
  const shape=myAutoPublicUrlShape(u.href,{base});if(shape.status!=='same_myauto_public')return shape;
  const numericParameters=Object.fromEntries(unique([...u.searchParams.keys()]).filter(name=>safeName(name)).map(name=>[
    name,u.searchParams.getAll(name).map(value=>numeric(name,value)).filter(value=>value!==null)]).filter(([,values])=>values.length));
  return {...shape,numericParameters,exactTargetScope:u.hostname==='myauto.ge'&&['/en/s','/en/s/'].includes(u.pathname)
    &&u.searchParams.getAll('year_from').length===1&&u.searchParams.get('year_from')==='2015',
    scopeValuesWithheld:true};
}

/** Aggregate, structural evidence for implementing the actual search parser.
 * Neither raw HTML, listing IDs, arbitrary text/attribute values nor script
 * scalar values leave this function. Candidate fields never prove completeness. */
export function analyzeMyAutoSearchPageStructure({bytes,url:documentUrl}={}){
  need(documentUrl===fixedUrl,'url');need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=32*1024*1024,'bytes');
  let source;try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('myauto_search_structure_utf8');}
  const {html,nodes}=tree(source),first=new Map();let anchors=0;
  for(const node of nodes)if(node.tag==='a'){
    const id=idOf(url(node.attrs.href,documentUrl));if(!id)continue;anchors++;if(!first.has(id))first.set(id,node);
    for(let p=node;p;p=p.parent)p.ids.add(id);
  }
  const boundaries=new Map(),fields=new Map();let images=0,rawCandidates=0;
  for(const [,anchor]of first){
    let card=anchor;for(let p=anchor.parent;p&&!['html','body','root'].includes(p.tag)&&p.ids.size===1;p=p.parent)card=p;
    const key=JSON.stringify(descriptor(card));boundaries.set(key,(boundaries.get(key)??0)+1);
    const stack=[card];let cardImages=0;
    while(stack.length){
      const node=stack.pop();stack.push(...node.children);if(node.tag==='img'){cardImages++;images++;}
      // Leaf nodes expose a location and types. Their contents are never returned.
      if(node.children.length&&!['a','time','img','input','svg'].includes(node.tag))continue;
      const d=descriptor(node),key=JSON.stringify(d);need(fields.size<2048||fields.has(key),'field_shapes');
      const value=text(html,node),row=fields.get(key)??{...d,occurrences:0,numericText:0,groupedNumberText:0,fourDigitYearText:0,
        litreUnitText:0,ccUnitText:0,kmUnitText:0,hpUnitText:0,kwUnitText:0,semanticTokens:[],attributeNames:[],attributeTypes:Object.create(null)};
      row.occurrences++;row.numericText+=/^\d+(?:[.,]\d+)?$/.test(value)?1:0;
      row.groupedNumberText+=/\b\d{1,3}(?:[ ,.\u00a0]\d{3})+\b/.test(value)?1:0;
      row.fourDigitYearText+=/^(?:19|20)\d{2}(?:\s*(?:year|წ))?$/i.test(value)?1:0;
      for(const [name,re]of [['litreUnitText',/\b\d+(?:[.,]\d+)?\s*l\b/i],['ccUnitText',/\b\d+\s*(?:cc|cm3)\b/i],
        ['kmUnitText',/\b\d+(?:[ ,.\u00a0]\d+)*\s*km\b/i],['hpUnitText',/\b\d+(?:[.,]\d+)?\s*(?:hp|ps)\b/i],['kwUnitText',/\b\d+(?:[.,]\d+)?\s*kw\b/i]])row[name]+=re.test(value)?1:0;
      row.semanticTokens=unique([...row.semanticTokens,...tokens(value)]).sort();
      const names=Object.keys(node.attrs).map(safeName).filter(Boolean);row.attributeNames=unique([...row.attributeNames,...names]).sort();
      for(const name of names){const v=node.attrs[name],type=/^-?\d+(?:\.\d+)?$/.test(v)?'number':v===''?'empty':/^https?:\/\//.test(v)?'url':'string';
        row.attributeTypes[name]=unique([...(row.attributeTypes[name]??[]),type]).sort();}
      fields.set(key,row);
    }
    rawCandidates+=cardImages>0?1:0;
  }
  const navigation=[],navSeen=new Set();
  for(const node of nodes){
    if(node.tag!=='a'&&node.tag!=='link'&&node.attrs['aria-current']!=='page')continue;
    const cls=classes(node),rel=String(node.attrs.rel??'').toLowerCase().split(/\s+/),u=url(node.attrs.href,documentUrl),label=text(html,node);
    const parentClasses=classes(node.parent??{attrs:{}}),paginationClass=[...cls,...parentClasses].some(v=>/page|pagin|next|prev|active|current/i.test(v));
    if(!rel.some(v=>['next','prev','last','first'].includes(v))&&!paginationClass&&!(u&&u.searchParams.has('page')))continue;
    const item={...descriptor(node),parent:descriptor(node.parent??{tag:'root',attrs:{}}),rel:rel.filter(v=>['next','prev','last','first'].includes(v)),
      ariaCurrentPage:node.attrs['aria-current']==='page',numericLabel:/^[1-9]\d{0,5}$/.test(label)?Number(label):null,
      recognizedText:/^(?:next|previous|prev|first|last|\.{3}|…|›|‹|»|«)$/i.test(label)?label.toLowerCase():null,
      target:node.attrs.href?publicSearchUrl(node.attrs.href,documentUrl):null};
    const key=JSON.stringify(item);if(!navSeen.has(key)){need(navigation.length<512,'navigation_count');navSeen.add(key);navigation.push(item);}
  }
  // Model-year application is distinct from a 2015 option existing in the form.
  const years=[];
  for(const node of nodes)if(['input','select'].includes(node.tag)&&['year_from','year_to'].includes(node.attrs.name)){
    const options=node.children.filter(child=>child.tag==='option'),selected=options.filter(child=>Object.hasOwn(child.attrs,'selected'));
    const numericYears=rows=>unique(rows.map(row=>row.attrs.value).filter(value=>/^(?:19|20)\d{2}$/.test(value??'')).map(Number)).sort((a,b)=>a-b);
    const current=node.tag==='input'?numericYears([node]):numericYears(selected),available=numericYears(options);
    years.push({name:node.attrs.name,tag:node.tag,available2015:available.includes(2015),currentNumbers:current,
      explicitSelection:node.tag==='input'?'input_value':selected.length?'selected_attribute':'none'});
  }
  const result={version:1,kind:'myauto-search-page-structure-v1',rawSha256:hash(bytes),bytes:bytes.length,
    canonicalIds:first.size,canonicalAnchors:anchors,boundaryShapes:[...boundaries].map(([key,count])=>({...JSON.parse(key),count})),
    candidateCardsWithImages:rawCandidates,imageElements:images,fieldShapes:[...fields.values()].map(row=>({...row,attributeTypes:{...row.attributeTypes}})),navigation,yearControls:years,
    sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,valuesPolicy:'aggregate-dom-shapes-only-v1'};
  need(Buffer.byteLength(JSON.stringify(result))<=512*1024,'report_size');return result;
}
