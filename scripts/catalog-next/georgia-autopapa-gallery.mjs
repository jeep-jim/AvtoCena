import {createHash} from 'node:crypto';
import {georgiaStableOfferId, isAutoPapaDecorativeImageUrl} from './georgia-normalized-source.mjs';

export {isAutoPapaDecorativeImageUrl};
const SOURCE='autopapa_georgia_open', verified=new WeakSet();
const need=(value,code)=>{if(!value)throw Error('georgia_autopapa_gallery_'+code);};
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
function boundStructuredImages(markup,sourceOfferId,base) {
  const urls=[];
  for(const match of markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if(attrs(match[1]).type!=='application/ld+json')continue;
    let value;try{value=JSON.parse(match[2]);}catch{continue;}
    const stack=[value];
    while(stack.length) {
      const row=stack.pop();if(!row||typeof row!=='object')continue;
      const types=Array.isArray(row['@type'])?row['@type']:[row['@type']];
      if(types.some(type=>['Car','Vehicle','Product'].includes(type))) {
        const offers=Array.isArray(row.offers)?row.offers:[row.offers];
        const ids=[row.url,row['@id'],...offers.filter(object).map(offer=>offer.url)].map(value=>detailId(value)).filter(Boolean);
        if(ids.includes(sourceOfferId)) {
          need(ids.every(id=>id===sourceOfferId),'structured_identity');
          for(const image of Array.isArray(row.image)?row.image:[row.image]) {
            const p=photo(typeof image==='string'?image:object(image)?image.contentUrl??image.url:null,base);
            if(p?.original)urls.push(p);
          }
        }
      }
      for(const child of Object.values(row))if(child&&typeof child==='object')stack.push(child);
    }
  }
  return urls;
}

/** Parses one immutable, already-retained exact detail response. No request,
 * storage access, price/spec enrichment, URL synthesis or photo quota. The
 * original.jpg predicate is the existing AutoPapa exact-detail contract; the
 * observed gallery order/count additionally bind every selected original to a
 * real slide. JSON-LD is used only for this listing (not recommendations).
 * Raw-before-decode storage authority belongs to the caller's sealed reader. */
export function parseAutoPapaSavedGallery(input) {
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
  let markup;try{markup=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('georgia_autopapa_gallery_encoding');}
  // Ordinary detail pages include reCAPTCHA for the contact form. That script
  // is not an access challenge. Reject an actual refusal/challenge document;
  // the bound canonical identity and complete gallery are also mandatory.
  const title=plain(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(markup)?.[1]??'');
  need(!/just a moment|access denied|captcha|security check|verify (?:you|that)/i.test(title)
    &&!/<form\b[^>]*\bid\s*=\s*["']challenge-form["']/i.test(markup),'challenge');
  markup=markup.replace(/<!--[\s\S]*?-->/g,'');
  const html=markup.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,''),nodes=tree(html);
  const bodyBindings=[];
  for(const node of nodes) {
    if(node.tag==='link'&&String(node.attrs.rel??'').toLowerCase().split(/\s+/).includes('canonical'))bodyBindings.push(node.attrs.href);
    if(node.tag==='meta'&&node.attrs.property==='og:url')bodyBindings.push(node.attrs.content);
  }
  need(bodyBindings.length>0&&bodyBindings.every(value=>detailId(value)===a.sourceOfferId),'document_identity');
  const galleries=nodes.filter(node=>Object.hasOwn(node.attrs,'data-gallery'));
  need(galleries.length===1&&galleries[0].closed,'gallery_boundary');const gallery=galleries[0];
  const scoped=nodes.filter(node=>inside(gallery,node));
  const counts=scoped.filter(node=>Object.hasOwn(node.attrs,'data-gallery-count'));
  need(counts.length===1&&counts[0].closed,'gallery_count');
  const count=/^([1-9]\d*)\s*\/\s*([1-9]\d*)$/.exec(plain(html.slice(counts[0].content,counts[0].end)));
  const declared=count?Number(count[2]):NaN;
  need(Number.isSafeInteger(declared)&&declared>0&&Number(count[1])<=declared,'gallery_count');
  const mains=scoped.filter(node=>node.tag==='img'&&Object.hasOwn(node.attrs,'data-gallery-main'));
  need(mains.length===1,'gallery_main');
  const thumbs=scoped.filter(node=>Object.hasOwn(node.attrs,'data-gallery-thumbs'));
  need(thumbs.length<=1&&(declared===1||thumbs.length===1)&&thumbs.every(node=>node.closed),'gallery_thumbs');
  let slides;
  if(thumbs.length) {
    slides=scoped.filter(node=>node.tag==='button'&&inside(thumbs[0],node));
    need(slides.length===declared&&slides.every((node,i)=>node.closed&&node.attrs['aria-label']===String(i+1)
      &&photo(node.attrs['data-full'],a.sourceUrl)),'gallery_slides');
  } else slides=mains;
  const originals=[...scoped.flatMap(node=>nodePhotos(node,a.sourceUrl)).filter(p=>p.original),
    ...boundStructuredImages(markup,a.sourceOfferId,a.sourceUrl)];
  const byId=new Map();for(const p of originals){const values=byId.get(p.id)??[];values.push(p.url);byId.set(p.id,unique(values));}
  const imageUrls=[],photoIds=[];
  for(const slide of slides) {
    const related=[slide,...scoped.filter(node=>inside(slide,node)&&node.tag==='img')];
    const candidates=related.flatMap(node=>nodePhotos(node,a.sourceUrl));const ids=unique(candidates.map(p=>p.id));
    need(ids.length===1,'slide_identity');const id=ids[0];
    const direct=photo(slide.attrs['data-full'],a.sourceUrl);
    const choices=direct?.original?[direct.url]:byId.get(id)??[];
    need(choices.length===1,'missing_or_conflicting_original');
    imageUrls.push(choices[0]);photoIds.push(id);
  }
  need(imageUrls.length===declared&&new Set(photoIds).size===declared,'gallery_reconciliation');
  const mainIds=unique(nodePhotos(mains[0],a.sourceUrl).map(p=>p.id));
  need(mainIds.length===1&&mainIds[0]===photoIds[Number(count[1])-1],'gallery_main_binding');
  const result=frozen({version:1,kind:'autopapa-saved-gallery-v1',sourceId:SOURCE,sourceOfferId:a.sourceOfferId,
    offerId:a.offerId,sourceUrl:a.sourceUrl,observedAt:a.observedAt,body:{bytes:bytes.length,sha256:a.expectedSha256},
    galleryComplete:true,imageUrls,images:imageUrls.map(url=>({id:hash(url),url,objectKey:'',checksum:'',size:0,mimeType:''})),
    gallerySha256:hash(JSON.stringify(imageUrls)),declaredPhotoCount:declared});
  verified.add(result);return result;
}

/** Serialized flags do not confer authority. Reopen saved bytes and parse them
 * again before passing an archived gallery to the derivative builder. */
export function isVerifiedAutoPapaGallery(value) {return object(value)&&verified.has(value);}
