import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {PINS,SELECTED_FILES,MAX_GETS,MAX_RESPONSE_BYTES,MAX_ELAPSED_MS,MAX_LINE_BYTES,
  createGalleryUnknownReader} from './inspect-georgia-gallery-unknown.mjs';
import {PLAN,GEORGIA_GALLERY_V2_SELECTION_SHA256,V2_PARSER_SOURCE,checkedGeorgiaGalleryV2ReplayPlan,
  verifyGalleryV2ReplaySources,projectGalleryV2Replay} from './inspect-georgia-gallery-v2-replay.mjs';
import {parseAutoPapaSavedGalleryV2} from './georgia-autopapa-gallery-v2.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),MiB=1024**2;
const hash=value=>createHash('sha256').update(value).digest('hex'),same=isDeepStrictEqual;
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_singleton_controls_'+code);};
export const MARKER='.github/market-runs/georgia-gallery-singleton-controls-readonly.json';
export const OPERATION='inspect-georgia-gallery-singleton-controls';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-gallery-singleton-controls.yml@refs/heads/main';
const TAGS=new Set(['div','img','button','svg','path','span','a','iframe','video','audio','source','object','embed','picture','i']);
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const ATTRS=['data-gallery-main','data-gallery-full','data-gallery-prev','data-gallery-next','data-gallery-thumbs','data-gallery-count',
  'data-video','type','aria-label','aria-current','role','tabindex','hidden','disabled','class','style','id','src','data-src','data-full',
  'data-original','data-lazy-src','srcset','data-srcset','href','title','allowfullscreen','loading','width','height','viewbox','fill','d','alt'];
const RESOURCE=['src','data-src','data-full','data-original','data-lazy-src','srcset','data-srcset','href'];
const forbidden=node=>['button','iframe','video','audio','source','object','embed'].includes(node.tag)||Object.hasOwn(node.attrs,'data-video');
const inside=(outer,node)=>node.start>=outer.content&&node.end!==null&&node.end<=outer.end;
function entities(value){return String(value).replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
  const name=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  if(Object.hasOwn(known,name))return known[name];const n=name.startsWith('#x')?parseInt(name.slice(2),16):Number(name.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';});}
function attrs(value){
  const result=Object.create(null),duplicates=new Set();
  for(const match of value.matchAll(/([^\s=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>`]+)))?/g)){
    const key=match[1].toLowerCase();if(Object.hasOwn(result,key))duplicates.add(key);else result[key]=entities(match[2]??match[3]??match[4]??'');}
  for(const key of duplicates)delete result[key];return result;
}
function tree(html){
  const nodes=[],stack=[{tag:'root',start:0,content:0,end:html.length,closed:true,attrs:{}}];
  for(const match of html.matchAll(/<\/?([a-z][a-z0-9:-]*)\b([^>]*)>/gi)){
    const tag=match[1].toLowerCase();
    if(match[0][1]==='/'){const index=stack.findLastIndex(node=>node.tag===tag);
      if(index>=1)for(const [i,node]of stack.splice(index).entries()){node.end=match.index;node.closed=i===0;}continue;}
    const node={tag,start:match.index,content:match.index+match[0].length,end:null,closed:false,attrs:attrs(match[2])};
    nodes.push(node);need(nodes.length<=500000&&stack.length<=256,'complexity');
    if(VOID.has(tag)||/\/\s*>$/.test(match[0])){node.end=node.content;node.closed=true;}else stack.push(node);
  }
  return nodes;
}
function families(node,base){
  const values=['src','data-src','data-original','data-full','data-lazy-src','href'].map(key=>node.attrs[key]);
  for(const key of ['srcset','data-srcset'])if(node.attrs[key])for(const token of node.attrs[key].split(','))values.push(token.trim().split(/\s+/)[0]);
  const found=new Set();for(const value of values){
    if(typeof value!=='string'||/[\x00-\x20\x7f\\]/.test(value))continue;
    try{const u=new URL(value,base),m=/^\/system\/car\/photos\/(\d{3}\/\d{3}\/\d{3})\/[^/]+\.(?:jpe?g|png|webp|avif)$/i.exec(u.pathname);
      if(u.protocol==='https:'&&u.hostname==='autopapa.ge'&&!u.username&&!u.password&&!u.port&&!u.hash&&m
        &&![...u.searchParams.keys()].some(key=>/token|signature|credential|key|session|auth/i.test(key)))found.add(m[1]);}catch{}
  }return [...found];
}
const plain=value=>entities(value.replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
/** Finite structural facts only. No extracted photo authority, markup, URL,
 * arbitrary attribute name/value or visible text is returned. */
export function georgiaSingletonControlFacts({bytes,sourceUrl}={}){
  need(bytes instanceof Uint8Array&&bytes.byteLength>0&&bytes.byteLength<=4*MiB,'body_bound');
  const markup=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/<!--[\s\S]*?-->/g,''),
    html=markup.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,''),nodes=tree(html),
    galleries=nodes.filter(node=>Object.hasOwn(node.attrs,'data-gallery'));
  need(galleries.length===1&&galleries[0].closed,'gallery_scope');const scoped=nodes.filter(node=>inside(galleries[0],node));
  need(scoped.length<=256,'scope_bound');const tagCounts={},facts=[];
  for(const [index,node]of scoped.entries()){
    const tag=TAGS.has(node.tag)?node.tag:'other';tagCounts[tag]=(tagCounts[tag]??0)+1;
    const descendants=scoped.filter(child=>child!==node&&inside(node,child)),keys=Object.keys(node.attrs).sort(),
      unknown=keys.filter(key=>!ATTRS.includes(key)),familyIds=new Set([node,...descendants].flatMap(child=>families(child,sourceUrl))),
      resources=RESOURCE.filter(key=>Object.hasOwn(node.attrs,key)),text=plain(html.slice(node.content,node.end)),
      aria=node.attrs['aria-label'],type=node.attrs.type;
    const knownFullscreen=node.tag==='button'&&node.closed&&type==='button'&&aria==='Fullscreen'
      &&Object.hasOwn(node.attrs,'data-gallery-full')&&node.attrs['data-gallery-full']===''
      &&same(keys,['aria-label','class','data-gallery-full','type'])
      &&same((node.attrs.class??'').split(/\s+/).filter(Boolean).sort(),['gallery__full','gallery__round'])
      &&descendants.length>0&&descendants.every(child=>['svg','path'].includes(child.tag)&&child.closed)
      &&[node,...descendants].every(child=>!Object.hasOwn(child.attrs,'data-video')&&!Object.keys(child.attrs).some(key=>/^on/i.test(key))
        &&RESOURCE.every(key=>!Object.hasOwn(child.attrs,key)))&&familyIds.size===0&&text==='';
    facts.push({index,tag,tagSha256:tag==='other'?hash(node.tag):null,closed:node.closed,
      parentIndex:scoped.findLastIndex((candidate,i)=>i<index&&inside(candidate,node)),
      recognizedAttributes:keys.filter(key=>ATTRS.includes(key)),unrecognizedAttributeCount:unknown.length,
      unrecognizedAttributeNamesSha256:hash(JSON.stringify(unknown)),eventHandlerAttributes:keys.filter(key=>/^on/i.test(key)).length,
      typeClass:type===undefined?'missing':['button','submit','reset'].includes(type)?type:'other',
      ariaLabelClass:aria===undefined?'missing':['Fullscreen','Previous','Next','Video','Close','Zoom'].includes(aria)?aria:'other',
      ariaLabelBytes:aria===undefined?null:Buffer.byteLength(aria),ariaLabelSha256:aria===undefined?null:hash(aria),
      dataGalleryFullEmpty:Object.hasOwn(node.attrs,'data-gallery-full')?node.attrs['data-gallery-full']==='':null,
      dataVideoEmpty:Object.hasOwn(node.attrs,'data-video')?node.attrs['data-video']==='':null,
      resourceAttributes:resources,nonemptyResourceAttributes:resources.filter(key=>node.attrs[key]!==''),
      descendantNodes:descendants.length,descendantTags:[...new Set(descendants.map(child=>TAGS.has(child.tag)?child.tag:'other'))].sort(),
      relatedPhotoFamilies:familyIds.size,relatedPhotoFamiliesSha256:hash(JSON.stringify([...familyIds].sort())),
      visibleTextBytes:Buffer.byteLength(text),visibleTextSha256:hash(text),
      forbiddenByCurrentSingletonPredicate:forbidden(node),knownEmptyFullscreenControl:knownFullscreen});
  }
  return {version:1,kind:'georgia-singleton-controls-diagnostic-v1',galleryContainers:1,galleryClosed:true,
    scopedNodes:scoped.length,tagCounts,forbiddenNodeCount:facts.filter(row=>row.forbiddenByCurrentSingletonPredicate).length,
    knownEmptyFullscreenControlCount:facts.filter(row=>row.knownEmptyFullscreenControl).length,nodes:facts,
    parserUnchanged:true,photoAuthority:false,publicationAuthority:false};
}
export function inspectGeorgiaSingletonControlRecord(line,pin){
  need(typeof line==='string'&&Buffer.byteLength(line)<=MAX_LINE_BYTES&&hash(line)===pin?.journalLineSha256,'line_pin');
  const row=JSON.parse(line),body=row.body;
  need(pin.format==='counterless-single-photo-v1'&&row.version===1&&row.httpStatus===200&&row.offerId===pin.offerId
    &&row.sourceOfferId===pin.sourceOfferId&&row.observedAt===pin.observedAt&&row.responseUrl===row.sourceUrl
    &&row.offerId===hash('autopapa_georgia_open:'+row.sourceOfferId).slice(0,24)
    &&same({bytes:body?.bytes,sha256:body?.sha256},pin.body)&&typeof body?.base64==='string','record_pin');
  const bytes=Buffer.from(body.base64,'base64');need(bytes.toString('base64')===body.base64&&bytes.length===body.bytes&&hash(bytes)===body.sha256,'body_pin');
  let errorCode=null;try{parseAutoPapaSavedGalleryV2({...row,bytes,expectedBytes:body.bytes,expectedSha256:body.sha256});}
  catch(error){errorCode=error?.message;}
  need(errorCode==='georgia_autopapa_gallery_v2_singleton_media','expected_parser_rejection');
  return {offerId:row.offerId,sourceOfferId:row.sourceOfferId,observedAt:row.observedAt,body:pin.body,
    journalLineSha256:pin.journalLineSha256,expectedGallerySha256:pin.gallerySha256,parserErrorCode:errorCode,
    facts:georgiaSingletonControlFacts({bytes,sourceUrl:row.sourceUrl}),availabilityEstablished:false,publicationAuthority:false};
}
export async function projectGeorgiaSingletonControls({filename,plan,pins=PINS,clock=Date.now,started=clock()}={}){
  const selected=new Map(plan.candidates.filter(row=>row.format==='counterless-single-photo-v1').map(row=>[row.offerId,row])),records=[],seen=new Set(),sum=createHash('sha256');
  need(selected.size>0,'selection');let pending=Buffer.alloc(0),bytes=0,rows=0;
  for await(const chunk of createReadStream(filename)){
    need(clock()-started<MAX_ELAPSED_MS,'deadline');sum.update(chunk);bytes+=chunk.length;pending=Buffer.concat([pending,chunk]);let end;
    while((end=pending.indexOf(10))!==-1){need(end>0&&end<=MAX_LINE_BYTES,'line_bound');
      const line=new TextDecoder('utf-8',{fatal:true}).decode(pending.subarray(0,end));pending=pending.subarray(end+1);rows++;
      const id=JSON.parse(line)?.offerId;if(selected.has(id)){need(!seen.has(id),'duplicate');seen.add(id);records.push(inspectGeorgiaSingletonControlRecord(line,selected.get(id)));}}
    need(pending.length<=MAX_LINE_BYTES,'line_bound');
  }
  need(pending.length===0&&rows===pins.rows&&bytes===pins.photoSource.bytes&&sum.digest('hex')===pins.photoSource.sha256
    &&records.length===selected.size,'raw_census');records.sort((a,b)=>a.offerId.localeCompare(b.offerId));
  return {selectedRows:selected.size,records,knownEmptyFullscreenRows:records.filter(row=>row.facts.knownEmptyFullscreenControlCount===1
    &&row.facts.forbiddenNodeCount===1).length,publicationAuthority:false};
}
export async function singletonControlsMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,clock=Date.now,scratch=os.tmpdir(),
  output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
  let directory,reader,phase='configuration';const started=clock(),report={version:5,kind:'georgia-gallery-singleton-controls-readonly-v5',completed:false,
    generationId:PINS.generationId,manifestSha256:PINS.manifestSha256,receiptSha256:PINS.receiptSha256,
    selectionPlanSha256:GEORGIA_GALLERY_V2_SELECTION_SHA256,selectedFiles:[{name:'GENERATION.json',sha256:PINS.manifestSha256},PINS.evidence,PINS.photoSource],
    parserSources:{...PINS.parserSources,[V2_PARSER_SOURCE.name]:V2_PARSER_SOURCE.sha256},
    scope:{sourceRequests:0,officialFxRequests:0,pricingCalculations:0,hostRequests:0,stateReads:0,remoteWrites:0,listRequests:0,
      transportRetries:0,publicationAuthority:false,maximumGets:MAX_GETS,maximumResponseBytes:MAX_RESPONSE_BYTES,maximumElapsedMs:MAX_ELAPSED_MS}};
  try{
    need(argv.length===1&&['--verify','--inspect'].includes(argv[0])&&environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
      &&environment.GITHUB_JOB==='inspect'&&environment.GITHUB_WORKFLOW_REF===WORKFLOW,'invocation');
    report.invocation=verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
    await verifyGalleryV2ReplaySources(root);const plan=checkedGeorgiaGalleryV2ReplayPlan(JSON.parse(await fs.readFile(path.join(root,PLAN))));
    need(plan.candidates.filter(row=>row.format==='counterless-single-photo-v1').length===19,'selection');
    if(argv[0]==='--verify'){output({...report,verified:true});return 0;}
    const disk=await fs.statfs(scratch);need(disk.bavail*disk.bsize>=PINS.photoSource.bytes+PINS.evidence.bytes+128*MiB,'local_disk');
    directory=await fs.mkdtemp(path.join(scratch,'georgia-singleton-controls-'));reader=createGalleryUnknownReader({environment,fetcher,clock});
    phase='restore_immutable';const saved=await restorePrivateParserGeneration({market:'georgia',storage:reader,owner:PINS.owner,
      expectedReceiptSha256:PINS.receiptSha256,outputDirectory:path.join(directory,'generation'),names:SELECTED_FILES});
    phase='verify_unchanged_v4';const replay=await projectGalleryV2Replay({paths:saved.paths,plan,clock,started});
    need(replay.rows===14600&&replay.legacy.acceptedRows===14498&&replay.legacy.rejectedRows===102&&replay.legacy.mismatchRows===0
      &&replay.legacy.images===209252&&replay.candidate.acceptedMatchingRows===60&&replay.candidate.parserRejectedRows===19
      &&replay.candidate.expectedMismatchRows===0&&replay.candidate.acceptedPhotoCount===1008&&replay.untouchedUnknownRows===23
      &&same(replay.candidate.reasonCounts,{georgia_autopapa_gallery_v2_singleton_media:19}),'v4_baseline');
    report.v4Baseline={legacy:replay.legacy,candidate:replay.candidate,untouchedUnknownRows:replay.untouchedUnknownRows};
    phase='diagnose_singleton_controls';report.analysis=await projectGeorgiaSingletonControls({filename:saved.paths['PHOTO_GALLERY_SOURCE.ndjson'],plan,clock,started});
    need(clock()-started<MAX_ELAPSED_MS,'deadline');report.completed=true;
  }catch(error){const message=String(error?.message??'');report.failure={phase,
    errorCode:/^(?:georgia_gallery_singleton_controls|georgia_gallery_v2_replay|georgia_gallery_unknown|parser_generation|parser_storage|parser_market_scope|readonly_invocation)_[a-z_]{2,100}$/.test(message)
      ?message:'georgia_gallery_singleton_controls_unavailable'};}
  finally{if(directory)await fs.rm(directory,{recursive:true,force:true});}
  report.observedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=reader?.counts()??null;output(report);return report.completed?0:1;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await singletonControlsMain();
