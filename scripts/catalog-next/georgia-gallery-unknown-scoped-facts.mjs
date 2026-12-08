import {createHash} from 'node:crypto';

// Read-only diagnostics for the two failures actually observed in the sealed
// 480109 gallery archive. The lexical/tree/photo predicates below reproduce
// georgia-autopapa-gallery.mjs SHA256 40ff0d42…298519. They confer no gallery
// authority. The caller first runs that unchanged production parser, then
// requires this diagnostic's first failing stage to agree with its error.
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_unknown_scoped_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const has=(node,key)=>Object.hasOwn(node.attrs,key);
const unique=values=>[...new Set(values)];
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const safeNumber=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const REPORT_BUTTON_LIMIT=256;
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
      if(index>=1)for(const [i,node]of stack.splice(index).entries()){node.end=match.index;node.closed=i===0;}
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
function photo(value,base){
  const url=safeUrl(value,base);
  if(!url)return {photo:null,rejection:typeof value==='string'?'unsafe_url':'missing_attribute'};
  if(url.hostname!=='autopapa.ge')return {photo:null,rejection:'foreign_host'};
  if([...url.searchParams.keys()].some(key=>/token|signature|credential|key|session|auth/i.test(key)))return {photo:null,rejection:'credential_query'};
  const match=/^\/system\/car\/photos\/(\d{3}\/\d{3}\/\d{3})\/([^/]+\.(?:jpe?g|png|webp|avif))$/i.exec(url.pathname);
  return match?{photo:{id:match[1],original:match[2].toLowerCase()==='original.jpg'},rejection:null}:{photo:null,rejection:'non_car_photo_path'};
}
const inside=(outer,node)=>node.start>=outer.content&&node.end!==null&&node.end<=outer.end;
function nodePhotos(node,base){
  const values=['src','data-src','data-original','data-full','data-lazy-src','href'].map(key=>node.attrs[key]);
  for(const key of ['srcset','data-srcset'])if(node.attrs[key])for(const token of node.attrs[key].split(','))values.push(token.trim().split(/\s+/)[0]);
  return values.map(value=>photo(value,base).photo).filter(Boolean);
}

/** Only counts, booleans, finite enums, positions and SHA256 leave this helper.
 * No text or URL from the document, no synthesized URL, and no network access. */
export function georgiaGalleryUnknownScopedFacts({bytes,sourceUrl,expectedFailure}){
  need(bytes instanceof Uint8Array&&bytes.byteLength<=4*1024**2&&typeof sourceUrl==='string'
    &&['georgia_autopapa_gallery_gallery_count','georgia_autopapa_gallery_gallery_slides'].includes(expectedFailure),'input');
  const markup=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/<!--[\s\S]*?-->/g,'');
  const html=markup.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,''),nodes=tree(html);
  const galleries=nodes.filter(node=>has(node,'data-gallery'));
  need(galleries.length===1&&galleries[0].closed,'stage_mismatch');
  const gallery=galleries[0],scoped=nodes.filter(node=>inside(gallery,node));
  const counters=scoped.filter(node=>has(node,'data-gallery-count')),
    mains=scoped.filter(node=>node.tag==='img'&&has(node,'data-gallery-main')),
    thumbs=scoped.filter(node=>has(node,'data-gallery-thumbs'));
  const text=counters.length===1?plain(html.slice(counters[0].content,counters[0].end)):null;
  const parsed=text===null?null:/^([1-9]\d*)\s*\/\s*([1-9]\d*)$/.exec(text),current=parsed?Number(parsed[1]):NaN,
    declared=parsed?Number(parsed[2]):NaN;
  const countFailures=[];
  if(counters.length!==1)countFailures.push('counter_element_cardinality');
  if(counters.length===1&&!counters[0].closed)countFailures.push('counter_element_unclosed');
  if(counters.length===1&&!parsed)countFailures.push('counter_text_format');
  if(parsed&&(!Number.isSafeInteger(declared)||declared<=0))countFailures.push('declared_count_range');
  if(parsed&&!(current<=declared))countFailures.push('current_index_exceeds_declared');
  const countPassed=countFailures.length===0;
  const thumbContract=thumbs.length<=1&&(declared===1||thumbs.length===1)&&thumbs.every(node=>node.closed);
  const buttons=thumbs.length===1?scoped.filter(node=>node.tag==='button'&&inside(thumbs[0],node)):[];
  const buttonFacts=buttons.map((node,index)=>{
    const direct=photo(node.attrs['data-full'],sourceUrl),related=[node,...scoped.filter(child=>inside(node,child)&&child.tag==='img')],
      familyIds=unique(related.flatMap(child=>nodePhotos(child,sourceUrl)).map(p=>p.id)),ordinal=node.attrs['aria-label'];
    const fact={position:index+1,closed:node.closed,ordinalPresent:has(node,'aria-label'),
      ordinalCanonicalDecimal:typeof ordinal==='string'&&/^[1-9]\d*$/.test(ordinal)&&Number.isSafeInteger(Number(ordinal)),
      ordinalValue:typeof ordinal==='string'&&/^\d+$/.test(ordinal)?safeNumber(Number(ordinal)):null,
      ordinalMatches:ordinal===String(index+1),dataFullPresent:has(node,'data-full'),dataFullPhotoAccepted:direct.photo!==null,
      dataFullPhotoRejection:direct.rejection,dataFullOriginalJpg:direct.photo?.original??false,
      relatedPhotoFamilies:familyIds.length,directFamilyMatchesRelated:direct.photo?familyIds.length===1&&familyIds[0]===direct.photo.id:null};
    return {fact,directFamily:direct.photo?.id??null};
  });
  const slideFailures=[];
  if(countPassed&&thumbs.length===1){
    if(buttons.length!==declared)slideFailures.push('button_count_mismatch');
    // The complete set of rejected predicates is useful even when the parser
    // short-circuits at the first one. firstFailingPredicate follows its order.
    if(buttonFacts.some(({fact})=>!fact.closed))slideFailures.push('button_unclosed');
    if(buttonFacts.some(({fact})=>!fact.ordinalMatches))slideFailures.push('button_ordinal_mismatch');
    if(buttonFacts.some(({fact})=>!fact.dataFullPhotoAccepted))slideFailures.push('button_photo_binding');
  }
  const stage=!countPassed?'georgia_autopapa_gallery_gallery_count':
    mains.length===1&&thumbContract&&thumbs.length===1&&slideFailures.length?'georgia_autopapa_gallery_gallery_slides':null;
  need(stage===expectedFailure,'stage_mismatch');
  let firstFailingPredicate=countFailures[0]??null;
  if(countPassed){
    if(buttons.length!==declared)firstFailingPredicate='button_count_mismatch';
    else for(const {fact}of buttonFacts){
      if(!fact.closed){firstFailingPredicate='button_unclosed';break;}
      if(!fact.ordinalMatches){firstFailingPredicate='button_ordinal_mismatch';break;}
      if(!fact.dataFullPhotoAccepted){firstFailingPredicate='button_photo_binding';break;}
    }
  }
  need(firstFailingPredicate!==null,'stage_mismatch');
  const invalid=buttonFacts.filter(({fact})=>!fact.closed||!fact.ordinalMatches||!fact.dataFullPhotoAccepted);
  const scopedPhotos=scoped.flatMap(node=>nodePhotos(node,sourceUrl)),scopedFamilies=unique(scopedPhotos.map(p=>p.id)).sort(),
    directFamilies=buttonFacts.map(row=>row.directFamily),mainFamilies=unique(mains.flatMap(node=>nodePhotos(node,sourceUrl)).map(p=>p.id));
  return {version:1,kind:'georgia-gallery-scoped-diagnostic-v1',productionFailureCode:stage,
    firstFailingPredicate,failedPredicates:countPassed?slideFailures:countFailures,
    gallery:{containers:galleries.length,closed:gallery.closed,scopedNodes:scoped.length},
    counter:{elements:counters.length,closedElements:counters.filter(node=>node.closed).length,formatAccepted:parsed!==null,
      declaredPhotos:safeNumber(declared),currentIndex:safeNumber(current),contractPassed:countPassed},
    main:{elements:mains.length,photoFamilies:mainFamilies.length},
    thumbs:{containers:thumbs.length,closedContainers:thumbs.filter(node=>node.closed).length,
      contractPassed:countPassed?thumbContract:null,buttons:buttons.length,expectedButtons:countPassed?safeNumber(declared):null,
      buttonCountMatches:countPassed?buttons.length===declared:null,unclosedButtons:buttonFacts.filter(row=>!row.fact.closed).length,
      ordinalMismatches:buttonFacts.filter(row=>!row.fact.ordinalMatches).length,
      photoBindingFailures:buttonFacts.filter(row=>!row.fact.dataFullPhotoAccepted).length,
      relatedFamilyMismatches:buttonFacts.filter(row=>row.fact.relatedPhotoFamilies!==1).length,
      invalidButtons:invalid.slice(0,REPORT_BUTTON_LIMIT).map(row=>row.fact),invalidButtonsReported:Math.min(invalid.length,REPORT_BUTTON_LIMIT),
      invalidButtonsTotal:invalid.length,invalidButtonsTruncated:invalid.length>REPORT_BUTTON_LIMIT},
    photos:{scopedUniqueFamilies:scopedFamilies.length,scopedOriginalJpgFamilies:unique(scopedPhotos.filter(p=>p.original).map(p=>p.id)).length,
      directUniqueFamilies:unique(directFamilies.filter(id=>id!==null)).length,
      repeatedDirectFamilies:directFamilies.filter(id=>id!==null).length-unique(directFamilies.filter(id=>id!==null)).length,
      scopedFamiliesSha256:hash(JSON.stringify(scopedFamilies)),orderedButtonFamiliesSha256:hash(JSON.stringify(directFamilies))},
    publicationAuthority:false,availabilityEstablished:false};
}
