import {createHash} from 'node:crypto';
import {georgiaStableOfferId} from './georgia-normalized-source.mjs';

// Separate authority profile for the exact empty fullscreen control proved in
// all19 fixed singleton bodies by native48036228454 (V5). This profile still
// requires full saved-body replay before any repair publication. Original V1,
// original V2 and historical read-only diagnostics keep their own frozen files.

const SOURCE='autopapa_georgia_open', verified=new WeakSet();
const need=(value,code)=>{if(!value)throw Error('georgia_autopapa_gallery_v2_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const unique=values=>[...new Set(values)];
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const frozen=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const child of Object.values(value))frozen(child);}return value;};
function entities(value) {return String(value).replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
  const name=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  if(Object.hasOwn(known,name))return known[name];const n=name.startsWith('#x')?parseInt(name.slice(2),16):Number(name.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
});}
const plain=value=>entities(value.replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
function attrs(value) {
  const result=Object.create(null),duplicates=new Set();
  for(const match of value.matchAll(/([^\s=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>`]+)))?/g)) {
    const key=match[1].toLowerCase();if(Object.hasOwn(result,key))duplicates.add(key);
    else result[key]=entities(match[2]??match[3]??match[4]??'');
  }
  for(const key of duplicates)delete result[key];return result;
}
function tree(html) {
  const nodes=[],stack=[{tag:'root',start:0,content:0,end:html.length,closed:true,attrs:{}}];
  for(const match of html.matchAll(/<\/?([a-z][a-z0-9:-]*)\b([^>]*)>/gi)) {
    const tag=match[1].toLowerCase();
    if(match[0][1]==='/') {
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
function safeUrl(value,base) {
  if(typeof value!=='string'||/[\x00-\x20\x7f\\]/.test(value))return null;
  try {const u=new URL(value,base);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash?u:null;}catch{return null;}
}
function detailId(value,currencyRequired=false) {
  const u=safeUrl(value);if(!u||u.hostname!=='autopapa.ge'||u.search)return null;
  const pattern=currencyRequired?/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,31})\/?$/:/^\/en\/(?:usd\/)?[^/?#]+\/[^/?#]+\/([1-9]\d{4,31})\/?$/;
  return pattern.exec(u.pathname)?.[1]??null;
}
function photo(value,base) {
  const url=safeUrl(value,base);if(!url||url.hostname!=='autopapa.ge'
    ||[...url.searchParams.keys()].some(key=>/token|signature|credential|key|session|auth/i.test(key)))return null;
  const match=/^\/system\/car\/photos\/(\d{3}\/\d{3}\/\d{3})\/([^/]+\.(?:jpe?g|png|webp|avif))$/i.exec(url.pathname);
  return match?{url:url.href,id:match[1],original:match[2].toLowerCase()==='original.jpg'}:null;
}
const inside=(outer,node)=>node.start>=outer.content&&node.end!==null&&node.end<=outer.end;
function nodePhotos(node,base) {
  const values=['src','data-src','data-original','data-full','data-lazy-src','href'].map(key=>node.attrs[key]);
  for(const key of ['srcset','data-srcset'])if(node.attrs[key])for(const token of node.attrs[key].split(','))values.push(token.trim().split(/\s+/)[0]);
  return values.map(value=>photo(value,base)).filter(Boolean);
}

function boundStructuredPhotos(markup,sourceOfferId,base){
  const originals=[],families=[];let matchingEntities=0;
  for(const match of markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
    if(attrs(match[1]).type!=='application/ld+json')continue;
    let value;try{value=JSON.parse(match[2]);}catch{continue;}
    const stack=[value];
    while(stack.length){
      const row=stack.pop();if(!row||typeof row!=='object')continue;
      const types=Array.isArray(row['@type'])?row['@type']:[row['@type']];
      if(types.some(type=>['Car','Vehicle','Product'].includes(type))){
        const offers=Array.isArray(row.offers)?row.offers:[row.offers];
        const ids=[row.url,row['@id'],...offers.filter(object).map(offer=>offer.url)].map(value=>detailId(value)).filter(Boolean);
        if(ids.includes(sourceOfferId)){
          need(ids.every(id=>id===sourceOfferId),'structured_identity');matchingEntities++;
          for(const image of Array.isArray(row.image)?row.image:[row.image]){
            const p=photo(typeof image==='string'?image:object(image)?image.contentUrl??image.url:null,base);
            if(p){families.push(p.id);if(p.original)originals.push(p);}
          }
        }
      }
      for(const child of Object.values(row))if(child&&typeof child==='object')stack.push(child);
    }
  }
  return {originals,families:unique(families),matchingEntities};
}

function youtubeEmbed(value,base){
  const u=safeUrl(value,base);
  if(!u||!['youtube.com','www.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(u.hostname)
    ||[...u.searchParams.keys()].some(key=>/token|signature|credential|key|session|auth/i.test(key)))return null;
  const match=/^\/embed\/([A-Za-z0-9_-]{11})\/?$/.exec(u.pathname);
  return match?{identity:'youtube:'+match[1],url:u.href}:null;
}
function knownEmptyFullscreenControl(node,scoped,html){
  if(node.tag!=='button'||!node.closed||node.attrs.type!=='button'||node.attrs['aria-label']!=='Fullscreen'
    ||!Object.hasOwn(node.attrs,'data-gallery-full')||node.attrs['data-gallery-full']!==''
    ||Object.keys(node.attrs).sort().join(',')!=='aria-label,class,data-gallery-full,type'
    ||(node.attrs.class??'').split(/\s+/).filter(Boolean).sort().join(',')!=='gallery__full,gallery__round')return false;
  const descendants=scoped.filter(child=>child!==node&&inside(node,child));
  return descendants.length===2&&descendants[0].tag==='svg'&&descendants[1].tag==='path'
    &&inside(descendants[0],descendants[1])&&descendants.every(child=>child.closed)
    &&[node,...descendants].every(child=>!Object.hasOwn(child.attrs,'data-video')&&!Object.keys(child.attrs).some(key=>/^on/i.test(key))
      &&['src','data-src','data-full','data-original','data-lazy-src','srcset','data-srcset','href'].every(key=>!Object.hasOwn(child.attrs,key)))
    &&plain(html.slice(node.content,node.end))==='';
}
function checkedVideoTail({buttons,scoped,sourceUrl,declared}){
  need(buttons.length===declared&&declared>=2&&buttons.every(node=>node.closed),'media_count');
  const tail=buttons.at(-1),photoSlides=buttons.slice(0,-1);
  need(tail.attrs.type==='button'&&tail.attrs['aria-label']==='Video'
    &&Object.hasOwn(tail.attrs,'data-video')&&tail.attrs['data-video']===''
    &&!Object.hasOwn(tail.attrs,'data-full'),'video_tail');
  need([tail,...scoped.filter(node=>inside(tail,node))].flatMap(node=>nodePhotos(node,sourceUrl)).length===0,'video_tail_photo');
  need(photoSlides.every((node,index)=>node.attrs['aria-label']===String(index+1)
    &&!Object.hasOwn(node.attrs,'data-video')&&photo(node.attrs['data-full'],sourceUrl)),'photo_slides');
  const frames=scoped.filter(node=>node.tag==='iframe');
  need(frames.length===1&&frames[0].closed
    &&!scoped.some(node=>['video','audio','source','object','embed'].includes(node.tag)),'video_scope');
  const frame=frames[0],references=[];
  for(const key of ['src','data-src'])if(Object.hasOwn(frame.attrs,key)){
    const value=frame.attrs[key];
    if(key==='src'&&['','about:blank'].includes(value))continue;
    const ref=youtubeEmbed(value,sourceUrl);need(ref,'video_binding');references.push(ref);
  }
  need(references.length>0&&unique(references.map(ref=>ref.identity)).length===1,'video_binding');
  return {photoSlides,videoBinding:{kind:'single-youtube-embed-v1',identitySha256:hash(references[0].identity),
    observedUrlSha256:unique(references.map(ref=>hash(ref.url))).sort()}};
}

/** Strict new authority for the two independently observed saved formats.
 * This is deliberately not a V1 fallback: a regular numeric photo gallery is
 * rejected here and remains owned by parseAutoPapaSavedGallery / its WeakSet.
 * Counts distinguish source-declared media from the extracted photo sequence. */
export function parseAutoPapaSavedGalleryV2(input){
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
  let markup;try{markup=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('georgia_autopapa_gallery_v2_encoding');}
  const title=plain(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(markup)?.[1]??'');
  need(!/just a moment|access denied|captcha|security check|verify (?:you|that)/i.test(title)
    &&!/<form\b[^>]*\bid\s*=\s*["']challenge-form["']/i.test(markup),'challenge');
  markup=markup.replace(/<!--[\s\S]*?-->/g,'');
  const html=markup.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,''),nodes=tree(html),bodyBindings=[];
  for(const node of nodes){
    if(node.tag==='link'&&String(node.attrs.rel??'').toLowerCase().split(/\s+/).includes('canonical'))bodyBindings.push(node.attrs.href);
    if(node.tag==='meta'&&node.attrs.property==='og:url')bodyBindings.push(node.attrs.content);
  }
  need(bodyBindings.length>0&&bodyBindings.every(value=>detailId(value)===a.sourceOfferId),'document_identity');
  const galleries=nodes.filter(node=>Object.hasOwn(node.attrs,'data-gallery'));
  need(galleries.length===1&&galleries[0].closed,'gallery_boundary');
  const scoped=nodes.filter(node=>inside(galleries[0],node)),counters=scoped.filter(node=>Object.hasOwn(node.attrs,'data-gallery-count')),
    mains=scoped.filter(node=>node.tag==='img'&&Object.hasOwn(node.attrs,'data-gallery-main')),
    thumbs=scoped.filter(node=>Object.hasOwn(node.attrs,'data-gallery-thumbs'));
  need(mains.length===1,'gallery_main');
  let format,photoSlides,declaredMediaCount=null,currentPhotoIndex=0,videoBinding=null,videoCount=0,countKind;
  if(counters.length===0&&thumbs.length===0){
    const controls=scoped.filter(node=>['button','iframe','video','audio','source','object','embed'].includes(node.tag)
      ||Object.hasOwn(node.attrs,'data-video')),fullscreen=scoped.filter(node=>Object.hasOwn(node.attrs,'data-gallery-full'));
    need(controls.length<=1&&controls.every(node=>knownEmptyFullscreenControl(node,scoped,html))
      &&(controls.length===0?fullscreen.length===0:fullscreen.length===1&&fullscreen[0]===controls[0]),'singleton_media');
    format='counterless-single-photo-v1';photoSlides=mains;countKind='single-photo-structure';
  }else{
    need(counters.length===1&&counters[0].closed&&thumbs.length===1&&thumbs[0].closed,'format');
    const count=/^([1-9]\d*)\s*\/\s*([1-9]\d*)$/.exec(plain(html.slice(counters[0].content,counters[0].end)));
    need(count&&Number.isSafeInteger(Number(count[2]))&&Number(count[2])>=2
      &&Number.isSafeInteger(Number(count[1]))&&Number(count[1])<=Number(count[2]),'media_count');
    declaredMediaCount=Number(count[2]);currentPhotoIndex=Number(count[1])-1;
    const buttons=scoped.filter(node=>node.tag==='button'&&inside(thumbs[0],node));
    const checked=checkedVideoTail({buttons,scoped,sourceUrl:a.sourceUrl,declared:declaredMediaCount});
    photoSlides=checked.photoSlides;videoBinding=checked.videoBinding;videoCount=1;
    format='photo-video-tail-v1';countKind='declared-media';
    need(currentPhotoIndex<photoSlides.length,'main_points_to_video');
  }
  const structured=boundStructuredPhotos(markup,a.sourceOfferId,a.sourceUrl);
  need(structured.matchingEntities>0,'own_structured_identity');
  const scopedPhotos=scoped.flatMap(node=>nodePhotos(node,a.sourceUrl)),
    originals=[...scopedPhotos.filter(p=>p.original),...structured.originals],byId=new Map();
  for(const p of originals)byId.set(p.id,unique([...(byId.get(p.id)??[]),p.url]));
  const imageUrls=[],photoIds=[];
  for(const slide of photoSlides){
    const related=[slide,...scoped.filter(node=>inside(slide,node)&&node.tag==='img')],
      ids=unique(related.flatMap(node=>nodePhotos(node,a.sourceUrl)).map(p=>p.id));
    need(ids.length===1,'slide_identity');const id=ids[0],choices=byId.get(id)??[];
    need(choices.length===1,'missing_or_conflicting_original');
    const direct=photo(slide.attrs['data-full'],a.sourceUrl);
    need(!direct?.original||direct.url===choices[0],'direct_original_binding');
    imageUrls.push(choices[0]);photoIds.push(id);
  }
  need(imageUrls.length===photoSlides.length&&photoIds.length>0&&new Set(photoIds).size===photoIds.length,'photo_reconciliation');
  need(unique(scopedPhotos.map(p=>p.id)).every(id=>photoIds.includes(id))
    &&structured.families.every(id=>photoIds.includes(id)),'extra_photo_family');
  const mainIds=unique(nodePhotos(mains[0],a.sourceUrl).map(p=>p.id));
  need(mainIds.length===1&&mainIds[0]===photoIds[currentPhotoIndex],'gallery_main_binding');
  if(format==='counterless-single-photo-v1'){
    need(photoIds.length===1&&structured.families.length===1&&structured.families[0]===photoIds[0]
      &&unique(structured.originals.map(p=>p.url)).length===1,'singleton_original_binding');
  }
  const photoCount=imageUrls.length,mediaCount=photoCount+videoCount;
  need(declaredMediaCount===null?mediaCount===1:declaredMediaCount===mediaCount,'media_reconciliation');
  const result=frozen({version:2,kind:'autopapa-saved-gallery-v2',format,sourceId:SOURCE,sourceOfferId:a.sourceOfferId,
    offerId:a.offerId,sourceUrl:a.sourceUrl,observedAt:a.observedAt,body:{bytes:bytes.length,sha256:a.expectedSha256},
    galleryComplete:true,imageUrls,images:imageUrls.map(url=>({id:hash(url),url,objectKey:'',checksum:'',size:0,mimeType:''})),
    gallerySha256:hash(JSON.stringify(imageUrls)),photoCount,mediaCount,videoCount,declaredMediaCount,countKind,videoBinding});
  verified.add(result);return result;
}

/** Only this module's successful parse of exact retained bytes creates V2
 * authority. V1 objects, serialization and copied flags never create it. */
export function isVerifiedAutoPapaGalleryV2(value){return object(value)&&verified.has(value);}
