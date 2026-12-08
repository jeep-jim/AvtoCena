import {createHash} from 'node:crypto';

// Read-only diagnostics for the two failures actually observed in the sealed
// 480109 gallery archive. The lexical/tree/photo predicates below reproduce
// georgia-autopapa-gallery.mjs SHA256 40ff0d42…298519. They confer no gallery
// authority. The caller first runs that unchanged production parser, then
// requires this diagnostic's first failing stage to agree with its error.
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_unknown_scoped_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const has=(node,key)=>Object.hasOwn(node.attrs,key);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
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
  return match?{photo:{id:match[1],url:url.href,original:match[2].toLowerCase()==='original.jpg'},rejection:null}:{photo:null,rejection:'non_car_photo_path'};
}
function detailId(value,currencyRequired=false){
  const u=safeUrl(value);if(!u||u.hostname!=='autopapa.ge'||u.search)return null;
  const pattern=currencyRequired?/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,31})\/?$/:/^\/en\/(?:usd\/)?[^/?#]+\/[^/?#]+\/([1-9]\d{4,31})\/?$/;
  return pattern.exec(u.pathname)?.[1]??null;
}
const inside=(outer,node)=>node.start>=outer.content&&node.end!==null&&node.end<=outer.end;
function nodePhotos(node,base){
  const values=['src','data-src','data-original','data-full','data-lazy-src','href'].map(key=>node.attrs[key]);
  for(const key of ['srcset','data-srcset'])if(node.attrs[key])for(const token of node.attrs[key].split(','))values.push(token.trim().split(/\s+/)[0]);
  return values.map(value=>photo(value,base).photo).filter(Boolean);
}

// Finite descriptor classes only; no URL is requested, rewritten or exported.
function videoReference(value,base){
  const u=safeUrl(value,base);if(!u||[...u.searchParams.keys()].some(key=>/token|signature|credential|key|session|auth/i.test(key)))return null;
  let family=null,id=null;
  if(['youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(u.hostname)){
    const match=/^\/embed\/([A-Za-z0-9_-]{11})\/?$/.exec(u.pathname),watch=u.pathname==='/watch'?u.searchParams.get('v'):null;
    if(match||/^[A-Za-z0-9_-]{11}$/.test(watch??'')){family='youtube';id=match?.[1]??watch;}
  }else if(u.hostname==='youtu.be'){
    const match=/^\/([A-Za-z0-9_-]{11})\/?$/.exec(u.pathname);if(match){family='youtube';id=match[1];}
  }else if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(u.hostname)){
    const match=/^\/(?:video\/)?([1-9]\d{0,19})\/?$/.exec(u.pathname);if(match){family='vimeo';id=match[1];}
  }else if(u.hostname==='autopapa.ge'&&/\.(?:mp4|webm|m4v)$/i.test(u.pathname)){family='provider_video_file';id=u.href;}
  return family?{family,identity:family+':'+id,urlSha256:hash(u.href)}:null;
}
const TERMINAL_ATTRIBUTES=Object.freeze(['aria-label','type','role','data-video','data-video-url','data-video-src','data-video-id',
  'data-youtube','data-youtube-id','data-gallery-video','data-media','data-media-type','data-type','data-slide-type',
  'data-target','data-bs-target','aria-controls','href','src','data-src','data-url','data-video-embed','data-embed',
  'data-gallery-next','data-gallery-prev','data-gallery-fullscreen']);
const VIDEO_ATTRIBUTES=['data-video','data-video-url','data-video-src','data-youtube','data-gallery-video','data-media','href',
  'src','data-src','data-url','data-video-embed','data-embed'];
const VIDEO_MARKERS=['data-video','data-video-url','data-video-src','data-video-id','data-youtube','data-youtube-id','data-gallery-video'];
function mediaFacts(nodes,base){
  const refs=[];let videos=0,typedVideoSources=0,iframes=0,recognizedVideoIframes=0;
  for(const node of nodes){
    if(node.tag==='video')videos++;
    if(node.tag==='iframe'){iframes++;const found=['src','data-src'].map(key=>videoReference(node.attrs[key],base)).filter(Boolean);
      if(found.length)recognizedVideoIframes++;refs.push(...found);}
    if(node.tag==='video'||node.tag==='source'&&/^video\/(?:mp4|webm|ogg)$/i.test(node.attrs.type??'')){
      if(node.tag==='source')typedVideoSources++;
      refs.push(...['src','data-src'].map(key=>videoReference(node.attrs[key],base)).filter(Boolean));
    }
  }
  const identities=unique(refs.map(ref=>ref.identity));
  return {privateIdentities:identities,report:{videos,typedVideoSources,iframes,recognizedVideoIframes,
    recognizedVideoIdentities:identities.length,endpointFamilies:unique(refs.map(ref=>ref.family)).sort(),
    identitySha256:identities.map(identity=>hash(identity)).sort()}};
}
function terminalControlFacts({buttons,scoped,nodes,sourceUrl}){
  if(buttons.length===0)return null;
  const terminal=buttons.at(-1),label=terminal.attrs['aria-label'],normalLabel=typeof label==='string'?label.trim().toLowerCase():null;
  const labelKinds=new Map([['video','video'],['play video','play_video'],['watch video','watch_video'],['видео','video_ru'],
    ['play','play'],['next','next'],['previous','previous'],['fullscreen','fullscreen'],['zoom in','zoom_in'],['zoom out','zoom_out']]);
  const knownAttributes=TERMINAL_ATTRIBUTES.filter(key=>has(terminal,key)).map(attribute=>{
    const value=terminal.attrs[attribute],ref=videoReference(value,sourceUrl);
    return {attribute,bytes:Buffer.byteLength(value),sha256:hash(value),valueKind:value===''?'empty':ref?'recognized_video_reference':
      value==='video'?'video_token':value==='button'?'button_token':/^#[A-Za-z][A-Za-z0-9_:.-]{0,127}$/.test(value)?'fragment_target':'opaque',
      videoEndpointFamily:ref?.family??null};
  });
  const unknownNames=Object.keys(terminal.attrs).filter(key=>!TERMINAL_ATTRIBUTES.includes(key)).sort();
  const directRefs=VIDEO_ATTRIBUTES.map(key=>videoReference(terminal.attrs[key],sourceUrl)).filter(Boolean),
    directIdentities=unique(directRefs.map(ref=>ref.identity));
  const declaresVideo=VIDEO_MARKERS.some(key=>has(terminal,key))||['data-media-type','data-type','data-slide-type'].some(key=>terminal.attrs[key]==='video');
  const targetValues=['data-target','data-bs-target','href'].filter(key=>has(terminal,key))
    .map(key=>terminal.attrs[key]).filter(value=>/^#[A-Za-z][A-Za-z0-9_:.-]{0,127}$/.test(value)).map(value=>value.slice(1));
  if(/^[A-Za-z][A-Za-z0-9_:.-]{0,127}$/.test(terminal.attrs['aria-controls']??''))targetValues.push(terminal.attrs['aria-controls']);
  const targetIds=unique(targetValues),targets=targetIds.length===1?nodes.filter(node=>node.attrs.id===targetIds[0]):[],
    target=targets.length===1&&targets[0].closed?targets[0]:null;
  const galleryMedia=mediaFacts(scoped,sourceUrl),targetMedia=mediaFacts(target?[target,...nodes.filter(node=>inside(target,node))]:[],sourceUrl),
    ownMedia=mediaFacts([terminal,...scoped.filter(node=>inside(terminal,node))],sourceUrl);
  const bareYoutubeId=terminal.attrs['data-youtube-id'],bareIds=/^[A-Za-z0-9_-]{11}$/.test(bareYoutubeId??'')?['youtube:'+bareYoutubeId]:[];
  const positiveReasons=[];
  if(directIdentities.length===1)positiveReasons.push('single_direct_known_video_reference');
  if(target&&targetMedia.privateIdentities.length===1)positiveReasons.push('unique_explicit_target_known_video');
  if(ownMedia.privateIdentities.length===1)positiveReasons.push('contained_known_video');
  if(declaresVideo&&galleryMedia.privateIdentities.length===1)positiveReasons.push('explicit_video_marker_unique_gallery_video');
  const boundIdentities=unique([...(directIdentities.length===1?directIdentities:[]),
    ...(target&&targetMedia.privateIdentities.length===1?targetMedia.privateIdentities:[]),
    ...(ownMedia.privateIdentities.length===1?ownMedia.privateIdentities:[]),
    ...(declaresVideo&&galleryMedia.privateIdentities.length===1?galleryMedia.privateIdentities:[])]);
  const identityConflict=boundIdentities.length>1||directIdentities.length>1||bareIds.length>0&&boundIdentities.some(id=>id!==bareIds[0]);
  const targetAmbiguous=targetIds.length>1||targetIds.length===1&&(!target||targets.length!==1);
  const confirmed=positiveReasons.length>0&&boundIdentities.length===1&&!identityConflict&&!targetAmbiguous;
  return {position:buttons.length,closed:terminal.closed,ariaLabelCategory:normalLabel===null?'absent':labelKinds.get(normalLabel)??'unclassified',
    ariaLabelBytes:typeof label==='string'?Buffer.byteLength(label):0,ariaLabelSha256:typeof label==='string'?hash(label):null,
    knownAttributes,unclassifiedAttributeNames:unknownNames.length,unclassifiedAttributeNamesSha256:hash(JSON.stringify(unknownNames)),
    explicitVideoMarker:declaresVideo,labelAloneIsProof:false,
    declaredControlRoles:['data-gallery-next','data-gallery-prev','data-gallery-fullscreen'].filter(key=>has(terminal,key)),
    target:{references:targetValues.length,distinctTargets:targetIds.length,matchingElements:targets.length,uniqueClosedTarget:target!==null,ambiguous:targetAmbiguous},
    media:{insideGallery:galleryMedia.report,insideTarget:targetMedia.report,insideControl:ownMedia.report},
    directRecognizedVideoReferences:directRefs.length,directRecognizedVideoIdentities:directIdentities.length,
    positiveVideoBinding:{confirmed,reasons:positiveReasons,identityConflict,identitySha256:confirmed?hash(boundIdentities[0]):null},
    serviceControlProven:false,publicationAuthority:false};
}

// Equivalent own-listing JSON-LD identity and original-photo predicates to the
// unchanged production parser. Conflicts are recorded as failure, never used
// to fill a missing original or to authorize a serialized gallery.
function ownStructuredOriginals(markup,sourceOfferId,base){
  const originals=[],facts={scripts:0,jsonFailures:0,eligibleEntities:0,matchingEntities:0,foreignEntities:0,unboundEntities:0,identityConflicts:0};
  for(const match of markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
    if(attrs(match[1]).type!=='application/ld+json')continue;facts.scripts++;
    let value;try{value=JSON.parse(match[2]);}catch{facts.jsonFailures++;continue;}
    const stack=[value];
    while(stack.length){
      const row=stack.pop();if(!row||typeof row!=='object')continue;
      const types=Array.isArray(row['@type'])?row['@type']:[row['@type']];
      if(types.some(type=>['Car','Vehicle','Product'].includes(type))){
        facts.eligibleEntities++;const offers=Array.isArray(row.offers)?row.offers:[row.offers],
          ids=[row.url,row['@id'],...offers.filter(object).map(offer=>offer.url)].map(value=>detailId(value)).filter(Boolean);
        if(ids.includes(sourceOfferId)){
          facts.matchingEntities++;
          if(ids.some(id=>id!==sourceOfferId))facts.identityConflicts++;
          else for(const image of Array.isArray(row.image)?row.image:[row.image]){
            const p=photo(typeof image==='string'?image:object(image)?image.contentUrl??image.url:null,base).photo;
            if(p?.original)originals.push(p);
          }
        }else if(ids.length)facts.foreignEntities++;else facts.unboundEntities++;
      }
      for(const child of Object.values(row))if(child&&typeof child==='object')stack.push(child);
    }
  }
  return {originals,facts};
}
function originalBindingFacts({markup,sourceOfferId,sourceUrl,scoped,mains,thumbs,buttons,buttonFacts,counters,current}){
  const structured=ownStructuredOriginals(markup,sourceOfferId,sourceUrl),scopedOriginals=scoped.flatMap(node=>nodePhotos(node,sourceUrl)).filter(p=>p.original);
  const byFamily=values=>{const map=new Map();for(const p of values)map.set(p.id,unique([...(map.get(p.id)??[]),p.url]));return map;},
    before=byFamily(scopedOriginals),after=byFamily([...scopedOriginals,...structured.originals]),structuredMap=byFamily(structured.originals);
  const terminal=buttonFacts.at(-1)?.fact,photoPrefix=buttons.length>=2&&terminal&&!terminal.ordinalCanonicalDecimal&&terminal.ordinalPresent
    &&!terminal.dataFullPresent&&terminal.relatedPhotoFamilies===0&&terminal.closed
    &&buttonFacts.slice(0,-1).every(({fact})=>fact.closed&&fact.ordinalMatches&&fact.dataFullPhotoAccepted&&fact.relatedPhotoFamilies===1);
  const singleton=counters.length===0&&thumbs.length===0&&mains.length===1;
  const candidateNodes=photoPrefix?buttons.slice(0,-1):singleton?mains:[],kind=photoPrefix?'photo_prefix_before_opaque_terminal':singleton?'counterless_single_main':'unsupported_structure';
  const bindings=[],privateFamilies=[],resolvedUrls=[];let missingBefore=0,ambiguousBefore=0,missingAfter=0,ambiguousAfter=0,identityFailures=0,resolvedByStructured=0;
  for(const [index,node]of candidateNodes.entries()){
    const related=[node,...scoped.filter(child=>inside(node,child)&&child.tag==='img')],ids=unique(related.flatMap(child=>nodePhotos(child,sourceUrl)).map(p=>p.id)),
      family=ids.length===1?ids[0]:null,direct=photo(node.attrs['data-full'],sourceUrl).photo;
    if(family===null)identityFailures++;
    const choicesBefore=family===null?[]:direct?.original?[direct.url]:before.get(family)??[],
      choicesAfter=family===null?[]:direct?.original?[direct.url]:after.get(family)??[];
    if(choicesBefore.length===0)missingBefore++;if(choicesBefore.length>1)ambiguousBefore++;
    if(choicesAfter.length===0)missingAfter++;if(choicesAfter.length>1)ambiguousAfter++;
    const verified=family!==null&&choicesAfter.length===1&&structured.facts.identityConflicts===0,
      fromStructured=verified&&choicesBefore.length===0&&(structuredMap.get(family)??[]).includes(choicesAfter[0]);
    if(fromStructured)resolvedByStructured++;
    if(family!==null)privateFamilies.push(family);if(verified)resolvedUrls.push(choicesAfter[0]);
    bindings.push({position:index+1,photoFamilies:ids.length,familySha256:family===null?null:hash(family),
      scopedOrDirectOriginalChoices:choicesBefore.length,ownStructuredOriginalChoices:family===null?0:(structuredMap.get(family)??[]).length,
      combinedOriginalChoices:choicesAfter.length,uniqueOriginalBindingVerified:verified,resolvedByOwnStructured:fromStructured,
      originalUrlSha256:verified?hash(choicesAfter[0]):null});
  }
  const mainFamilies=unique(mains.flatMap(node=>nodePhotos(node,sourceUrl)).map(p=>p.id)),targetIndex=photoPrefix?current-1:0,
    mainMatches=Number.isSafeInteger(targetIndex)&&targetIndex>=0&&mainFamilies.length===1&&mainFamilies[0]===privateFamilies[targetIndex];
  const allBound=candidateNodes.length>0&&identityFailures===0&&missingAfter===0&&ambiguousAfter===0
    &&structured.facts.identityConflicts===0&&new Set(privateFamilies).size===candidateNodes.length&&mainMatches;
  const extraStructured=unique(structured.originals.map(p=>p.id)).filter(id=>!privateFamilies.includes(id)).length;
  return {version:1,kind:'georgia-own-structured-original-diagnostic-v1',candidateKind:kind,
    structured:{...structured.facts,originalFamilies:structuredMap.size,uniqueOriginalUrls:unique(structured.originals.map(p=>p.url)).length,
      extraFamiliesOutsideCandidate:extraStructured},candidatePhotoPositions:candidateNodes.length,
    originalBindingsMissingBefore:missingBefore,originalBindingsAmbiguousBefore:ambiguousBefore,
    originalBindingsMissingAfter:missingAfter,originalBindingsAmbiguousAfter:ambiguousAfter,
    photoIdentityFailures:identityFailures,resolvedByOwnStructured:resolvedByStructured,mainMatchesCandidatePosition:mainMatches,
    allCandidateOriginalBindingsVerified:allBound,singletonCandidateNoExtraStructuredPhotos:singleton&&allBound&&extraStructured===0,
    orderedOriginalUrlsSha256:allBound?hash(JSON.stringify(resolvedUrls)):null,
    bindings:bindings.slice(0,REPORT_BUTTON_LIMIT),bindingsReported:Math.min(bindings.length,REPORT_BUTTON_LIMIT),bindingsTotal:bindings.length,
    bindingsTruncated:bindings.length>REPORT_BUTTON_LIMIT,galleryComplete:false,publicationAuthority:false};
}

/** Only counts, booleans, finite enums, positions and SHA256 leave this helper.
 * No text or URL from the document, no synthesized URL, and no network access. */
export function georgiaGalleryUnknownScopedFacts({bytes,sourceUrl,sourceOfferId,expectedFailure}){
  need(bytes instanceof Uint8Array&&bytes.byteLength<=4*1024**2&&typeof sourceUrl==='string'
    &&typeof sourceOfferId==='string'&&detailId(sourceUrl,true)===sourceOfferId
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
  return {version:2,kind:'georgia-gallery-scoped-diagnostic-v2',productionFailureCode:stage,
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
    terminalControl:terminalControlFacts({buttons,scoped,nodes,sourceUrl}),
    originalBindings:originalBindingFacts({markup,sourceOfferId,sourceUrl,scoped,mains,thumbs,buttons,buttonFacts,counters,current}),
    publicationAuthority:false,availabilityEstablished:false};
}
