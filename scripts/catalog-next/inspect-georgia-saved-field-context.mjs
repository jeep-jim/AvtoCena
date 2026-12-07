import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {SAVED_FIELD_PINS,createGeorgiaSavedFieldReader,sampledSequences} from './inspect-georgia-saved-fields.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {parseAutoPapaSavedPage} from './georgia-autopapa-html.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),AUTO='autopapa_georgia_open';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(v,c)=>{if(!v)throw Error('georgia_field_context_'+c);};
const parse=bytes=>{try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_field_context_json');}};
const safe=error=>/^(?:georgia_field_context|georgia_field_census|georgia_autopapa_html|georgia_preserving|parser_storage|parser_generation|parser_market_scope)_[a-z0-9_]{2,100}$/.test(error?.message??'')?error.message:'georgia_field_context_unavailable';
const NAMES=['GENERATION.json','SOURCE.json'],PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/';
export const MARKER='.github/market-runs/georgia-saved-field-context-readonly.json';
export const OPERATION='inspect-georgia-saved-field-context';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-saved-field-context.yml@refs/heads/main';
export const MAX_GETS=64,MAX_ELAPSED_MS=180000,MAX_RESPONSE_BYTES=16*1024**2;
export const MAX_CARDS=20,MAX_CARD_BYTES=128*1024,MAX_NODES=2048,MAX_REPORT_NODES=160;
export const MAX_BODY_LEAVES=8;

/** The existing receipt/source/raw verifier remains unchanged. This narrower
 * facade additionally forbids NORMALIZED/query/other generation part reads and
 * applies a smaller physical GET, byte and elapsed-time budget. */
export function createGeorgiaSavedFieldContextReader({environment=process.env,fetcher=fetch,clock=Date.now,pins=SAVED_FIELD_PINS}={}){
  const started=clock();let gets=0,bytes=0;
  const inScope=key=>key===null||key===pins.generation.root+'/complete.json'
    ||NAMES.some(name=>key.startsWith(pins.generation.root+'/files/'+name+'/'))
    ||key===pins.provider.root+'collection.json'
    ||key.startsWith(pins.provider.root+'response-receipts/autopapa-list/')
    ||key.startsWith(pins.provider.root+'raw/autopapa-list/');
  const physicalFetch=async(url,init)=>{
    const u=new URL(url),key=u.pathname==='/avtocena-staging-8120751'?null:u.pathname.startsWith(PHYSICAL)?u.pathname.slice(PHYSICAL.length):undefined;
    need(key!==undefined&&inScope(key),'read_scope');need(gets<MAX_GETS&&clock()-started<MAX_ELAPSED_MS,'request_budget');gets++;
    const signal=AbortSignal.any([init.signal,AbortSignal.timeout(Math.max(1,MAX_ELAPSED_MS-(clock()-started)))]);
    const response=await fetcher(url,{...init,signal});
    need(!response.redirected&&(!response.url||response.url===String(url))&&!(response.status>=300&&response.status<400),'response');
    const chunks=[];let size=0;
    for await(const chunk of response.body??[]){size+=chunk.byteLength;bytes+=chunk.byteLength;
      need(bytes<=MAX_RESPONSE_BYTES&&clock()-started<MAX_ELAPSED_MS&&!signal.aborted,'response_bound');chunks.push(Buffer.from(chunk));}
    need(clock()-started<MAX_ELAPSED_MS&&!signal.aborted,'deadline');return new Response(Buffer.concat(chunks,size),{status:response.status,headers:response.headers});
  };
  const base=createGeorgiaSavedFieldReader({environment,fetcher:physicalFetch,clock,pins});
  const read=async key=>{need(typeof key==='string'&&inScope(key),'read_scope');return base.read(key);};
  return Object.freeze({pins:base.pins,read,authorizeSource:base.authorizeSource,assertPrivateBucket:base.assertPrivateBucket,counts:base.counts,
    generationStorage:Object.freeze({root:base.pins.generation.root,assertPrivateBucket:base.assertPrivateBucket,getBinary:async key=>({data:await read(key)})})});
}

const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const TAGS=new Set(['article','section','div','span','p','ul','ol','li','dl','dt','dd','table','tbody','tr','th','td','a','h1','h2','h3','h4','h5','h6','header','footer','nav','address','button','label','small','strong','b','em','i','s','br','img','input','time','svg','path','use']);
// Only fixed, non-identifying presentation words may leave the saved source as
// class names. Unknown classes are counted, never copied, hashed or decoded.
const CLASS_WORDS=new Set(('source car auto card cards item items list listing catalog content body title head header sub meta info details detail specs spec specification specifications technical tech data field fields label value values line row col column cols grid flex block box main side left right top bottom center middle small large xs sm md lg xl xxl clearfix clear pull float text bold muted light primary secondary active hidden visible mobile desktop badge tag type mileage odometer transmission gearbox gear drive wheel color colour fuel engine year price cost amount contact contacts phone seller location city k v separator sep icon km miles').split(' '));
const safeClass=value=>value.length<=64&&/^[a-z][a-z0-9_-]*$/.test(value)&&value.split(/[-_]+/).every(word=>CLASS_WORDS.has(word)||/^(?:[1-9]|1[0-2])$/.test(word));
const entities=value=>value.replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
  const name=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  if(Object.hasOwn(known,name))return known[name];const n=name.startsWith('#x')?parseInt(name.slice(2),16):Number(name.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';});
const plain=value=>entities(value).replace(/\s+/g,' ').trim();
function attributes(raw){const result=Object.create(null),duplicates=new Set();
  for(const match of raw.matchAll(/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+))/g)){
    const key=match[1].toLowerCase();if(Object.hasOwn(result,key))duplicates.add(key);else result[key]=entities(match[2]??match[3]??match[4]);}
  for(const key of duplicates)delete result[key];return result;
}
const LABEL=/\b(?:mileage|odometer|body\s+type|transmission|gearbox|drive(?:\s+type)?|colou?r)\b/gi;
const MILEAGE=/\b\d[\d ,.'\u00a0]{0,24}\s*(?:K\.\s*km|km|kms|kilomet(?:er|re)s?|miles?|mi|км)\b/gi;
const WORD=/\b(?:suv|sedan|hatchback|wagon|estate|coupe|convertible|cabriolet|minivan|pickup|crossover|mpv|automatic|manual|cvt|dct|tiptronic|front[- ]wheel(?:\s+drive)?|rear[- ]wheel(?:\s+drive)?|all[- ]wheel(?:\s+drive)?|four[- ]wheel(?:\s+drive)?|fwd|rwd|awd|4wd|4x4|black|white|silver|grey|gray|red|blue|green|yellow|orange|brown|beige|gold|purple)\b/gi;
const UNIT=/\b(?:K\.\s*km|km|kms|kilomet(?:er|re)s?|miles?|mi|км)\b/gi;
const attributeNames=new Set(['data-mileage','data-odometer','data-body','data-body-type','data-transmission','data-gearbox','data-drive','data-color','data-colour']);
const BODY_WORDS=new Set(['suv','sedan','hatchback','wagon','estate','coupe','convertible','cabriolet','minivan','pickup','crossover','mpv']);
const BODY_PRIVATE_CLASS=/(?:^|[\s_-])(?:price|cost|amount|contact|contacts|phone|seller|location|city)(?:$|[\s_-])/i;
const BODY_TITLE_CLASS=/(?:^|[\s_-])title(?:$|[\s_-])/i;
function bodyLeafContext(nodes,suppressed,selected){
  const result=[];
  for(const node of nodes){
    if(node.children.length!==0)continue;
    // Only one complete allowlisted word may leave a suppressed subtree.
    // Vehicle titles, labelled phrases, numbers and partial word matches do not
    // qualify. These are structural diagnostics, never normalized body facts.
    const token=plain(node.direct.join(' '));if(!BODY_WORDS.has(token.toLowerCase()))continue;
    const chain=[];for(let p=node;p&&p.id>=0;p=p.parent)chain.push(p);
    if(chain.some(p=>BODY_PRIVATE_CLASS.test(p.attrs.class??'')||['footer','nav','address','button'].includes(p.tag)))continue;
    const insideHeader=chain.some(p=>p.tag==='header'),insideHeading=chain.some(p=>/^h[1-6]$/.test(p.tag)),
      insideTitle=chain.some(p=>p.tag==='title'||BODY_TITLE_CLASS.test(p.attrs.class??'')),insideLink=chain.some(p=>p.tag==='a');
    const suppressionReasons=[...(insideHeader?['header']:[]),...(insideHeading?['heading']:[]),
      ...(insideTitle?['title']:[]),...(insideLink?['link']:[])];
    result.push({node:node.id,parent:node.parent?.id??-1,token,ancestry:chain.toReversed().map(p=>p.id),
      insideHeader,insideHeading,insideTitle,insideLink,genericSuppressed:suppressed.has(node.id),suppressionReasons,
      diagnosticOnly:true,normalizedValuesProduced:false});
    need(result.length<=MAX_BODY_LEAVES,'body_leaf_bound');
    for(const p of chain)selected.add(p.id);
    for(const sibling of node.parent?.children??[])selected.add(sibling.id);
  }
  return result;
}
function tokens(text){
  if(!text)return null;
  // Never emit values from contact/currency/URL text, even if it also contains
  // a word matching the technical vocabulary. There is no free-text excerpt.
  if(text.length>512||/(?:https?:|www\.|@|\b(?:tel|phone|whatsapp|telegram|call|usd|gel|eur|rub)\b|[$€₽₾]|\+\s*\d)/i.test(text))return null;
  const take=regexp=>[...text.matchAll(regexp)].map(match=>match[0]);
  const result={labels:take(LABEL),mileage:take(MILEAGE),words:take(WORD),units:take(UNIT)};
  if(!Object.values(result).some(values=>values.length))return null;
  need(Object.values(result).every(values=>values.length<=16),'token_bound');
  result.otherTextPresent=Boolean(text.replace(MILEAGE,'').replace(LABEL,'').replace(WORD,'').replace(UNIT,'').replace(/[\s:;,./·|()\-.]/g,''));
  return result;
}
function contextTree(html){
  const clean=html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,''),nodes=[];
  const root={id:-1,tag:'root',parent:null,children:[],direct:[],all:[]},stack=[root];let end=0;
  const addText=text=>{if(text){stack.at(-1).direct.push(text);for(const node of stack)node.all.push(text);}};
  for(const match of clean.matchAll(/<\/?([a-z][a-z0-9:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)){
    addText(clean.slice(end,match.index));end=match.index+match[0].length;const tag=match[1].toLowerCase();
    if(match[0][1]==='/'){const at=stack.findLastIndex(node=>node.tag===tag);if(at>0)stack.splice(at);continue;}
    const attrs=attributes(match[0].slice(1+match[1].length,-1)),parent=stack.at(-1),node={id:nodes.length,tag,parent,children:[],direct:[],all:[],attrs};
    nodes.push(node);parent.children.push(node);need(nodes.length<=MAX_NODES&&stack.length<=64,'tree_bound');
    if(!VOID.has(tag)&&!/\/\s*>$/.test(match[0]))stack.push(node);
  }addText(clean.slice(end));return nodes;
}

/** Safe structural evidence, not normalized values. The caller must first
 * verify the complete historical parser analysis against the saved receipt.
 * K. km is preserved as written; no magnitude or conversion is inferred. */
export function projectGeorgiaRawFieldContext(row){
  need(row?.sourceId===AUTO&&/^[1-9]\d{4,31}$/.test(row.sourceOfferId??'')&&row.rawCard?.boundary==='single_id_article'
    &&typeof row.rawCard.html==='string'&&Buffer.byteLength(row.rawCard.html)<=MAX_CARD_BYTES
    &&hash(row.rawCard.html)===row.rawCard.sha256,'raw_card');
  const nodes=contextTree(row.rawCard.html);need(nodes[0]?.tag==='article'&&nodes.filter(node=>node.tag==='article').length===1
    &&nodes.every(node=>node===nodes[0]||node.parent?.id>=0),'article_boundary');
  const canonical=[];
  for(const node of nodes)if(node.tag==='a'&&node.attrs.href){let u;try{u=new URL(node.attrs.href,'https://autopapa.ge');}catch{continue;}
    const id=u.origin==='https://autopapa.ge'&&!u.username&&!u.password&&!u.search&&!u.hash?/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,})\/?$/.exec(u.pathname)?.[1]:null;
    if(id)canonical.push(id);}
  need(canonical.length>0&&canonical.every(id=>id===row.sourceOfferId),'card_identity');
  const selected=new Set(),projected=new Map(),suppressed=new Set(),blockedSubtrees=new Set();
  for(const node of nodes){
    const own=node.tag==='a'||/^h[1-6]$/.test(node.tag)||['header','footer','nav','address','button'].includes(node.tag)
      ||/(?:^|[\s_-])(?:title|price|cost|amount|contact|contacts|phone|seller|location|city)(?:$|[\s_-])/i.test(node.attrs.class??'');
    if(own||suppressed.has(node.parent?.id)){suppressed.add(node.id);for(let p=node;p&&p.id>=0;p=p.parent)blockedSubtrees.add(p.id);}
  }
  for(const node of nodes){
    if(suppressed.has(node.id))continue;
    const chain=[];for(let p=node;p&&p.id>=0;p=p.parent)chain.push(p);
    const direct=plain(node.direct.join(' ')),subtree=plain(node.all.join(' '));
    const directTokens=tokens(direct),subtreeTokens=blockedSubtrees.has(node.id)||node.children.length>8?null:tokens(subtree);
    const semanticAttributes=Object.keys(node.attrs).filter(name=>attributeNames.has(name));
    if(!directTokens&&!subtreeTokens&&!semanticAttributes.length)continue;
    projected.set(node.id,{direct:directTokens,subtree:subtreeTokens,semanticAttributes});
    for(const p of chain)selected.add(p.id);
    // Immediate siblings expose label/value association by stable node IDs,
    // while their nontechnical text and attribute values remain absent.
    for(const sibling of node.parent?.children??[])selected.add(sibling.id);
  }
  const bodyLeafContexts=bodyLeafContext(nodes,suppressed,selected);
  need(selected.size<=MAX_REPORT_NODES,'report_node_bound');
  const output=nodes.filter(node=>selected.has(node.id)).map(node=>{
    const classes=(node.attrs.class??'').split(/\s+/).filter(Boolean),allowed=classes.filter(safeClass);let insideLink=false;
    for(let p=node;p&&p.id>=0;p=p.parent)if(p.tag==='a')insideLink=true;
    return {node:node.id,parent:node.parent?.id??-1,tag:TAGS.has(node.tag)?node.tag:'other',classes:[...new Set(allowed)],
      omittedClasses:classes.length-allowed.length,insideLink,suppressed:suppressed.has(node.id),technical:projected.get(node.id)??null};
  });
  return {boundary:'single_id_article',rawCardSha256:row.rawCard.sha256,rawCardBytes:Buffer.byteLength(row.rawCard.html),
    totalNodes:nodes.length,suppressedNodes:suppressed.size,technicalNodes:projected.size,nodes:output,
    bodyLeafContexts,normalizedValuesProduced:false};
}

async function checkedInputs(restored,p){
  const manifestBytes=await fs.readFile(restored.paths['GENERATION.json']),manifest=parse(manifestBytes),sourceBytes=await fs.readFile(restored.paths['SOURCE.json']);
  const source=georgiaProviderPreservingDescriptor(parse(sourceBytes)),g=p.generation,pin=manifest.files?.source,saved=restored.receipt.files.find(file=>file.name==='SOURCE.json');
  need(hash(manifestBytes)===g.manifestSha256&&manifest.kind==='georgia-local-generation-v1'&&manifest.generationId===g.generationId
    &&manifest.rows===g.rows&&manifest.sourceRows===g.rows&&manifest.sourceObservedAt===g.sourceObservedAt&&manifest.pricingAsOf===g.pricingAsOf
    &&manifest.pricingRuntimeSha===g.runtimeSha&&same(manifest.source,source),'generation_binding');
  need(pin?.name==='SOURCE.json'&&pin.bytes===saved.bytes&&pin.sha256===saved.sha256&&hash(sourceBytes)===pin.sha256,'source_file_binding');
  return {sourceBytes,proof:{generationId:g.generationId,manifestSha256:hash(manifestBytes),sourceSha256:hash(sourceBytes),
    sourceBytes:sourceBytes.length,providerCollectionSha256:p.provider.collectionSha256}};
}
export async function readGeorgiaSavedFieldContext({reader,temporaryRoot=os.tmpdir(),clock=Date.now}={}){
  const p=reader.pins,started=clock(),report={version:1,kind:'georgia-saved-field-context-readonly-v1',completed:false,
    generationId:p.generation.generationId,manifestSha256:p.generation.manifestSha256,receiptSha256:p.generation.receiptSha256,
    scope:{maximumGets:MAX_GETS,maximumResponseBytes:MAX_RESPONSE_BYTES,maximumElapsedMs:MAX_ELAPSED_MS,
      selectedGenerationFiles:NAMES,maximumSavedPages:5,maximumCards:MAX_CARDS,maximumCardBytes:MAX_CARD_BYTES,maximumReportNodesPerCard:MAX_REPORT_NODES,
      maximumBodyLeavesPerCard:MAX_BODY_LEAVES,
      listRequests:0,sourceRequests:0,hostRequests:0,stateReads:0,controlReads:0,remoteWrites:0,fullSourceReplay:false,
      sourceCompleteness:false,marketCoverageComplete:false,normalizedValuesProduced:false,publicationAuthority:false}};
  let temporary=null,phase='bucket_privacy';
  try{need((await reader.assertPrivateBucket())?.verified===true,'privacy');phase='current_saved_binding';
    temporary=await fs.mkdtemp(path.join(temporaryRoot,'georgia-field-context-'));
    const restored=await restorePrivateParserGeneration({market:'georgia',storage:reader.generationStorage,owner:p.generation.owner,
      expectedReceiptSha256:p.generation.receiptSha256,outputDirectory:path.join(temporary,'selected'),names:NAMES});
    const current=await checkedInputs(restored,p);reader.authorizeSource(current.sourceBytes);report.inputProof=current.proof;
    phase='saved_technical_context';const collection=parse(await reader.read(p.provider.root+'collection.json')),sequences=sampledSequences(collection.responses.length);
    need(sequences.length===5,'sample_count');const sample={totalSavedResponses:collection.responses.length,sequences,selection:'first_four_rows_of_five_fixed_quantile_responses',pages:[],rows:[]};report.savedListingContext=sample;
    for(const sequence of sequences){const reference=collection.responses[sequence-1],receipt=parse(await reader.read(reference.receipt.key)),raw=await reader.read(receipt.raw.key);
      need(receipt.response.httpStatus===200&&receipt.response.redirected===false&&['text/html','application/xhtml+xml'].includes(receipt.response.contentType)&&receipt.failure===null,'sample_response');
      const page=parseAutoPapaSavedPage(raw,receipt.request.url),analysis={sourcePageNumber:page.pageNumber,pagination:page.pagination,diagnostics:page.diagnostics,
        rows:page.items.map(row=>({sourceOfferId:row.sourceOfferId,rawRowSha256:digest(row)}))};
      // Mandatory original analysis replay BEFORE any new field projection.
      need(same(analysis,receipt.analysis),'historical_analysis_changed');need(page.items.length>=4,'sample_rows');
      sample.pages.push({sequence,sourcePageNumber:receipt.sourcePageNumber,observedAt:receipt.receivedAt,receiptSha256:reference.receipt.sha256,
        rawSha256:hash(raw),rawBytes:raw.length,originalAnalysisVerified:true,parsedRows:page.items.length,selectedRows:4});
      for(const [rowIndex,row]of page.items.slice(0,4).entries())sample.rows.push({sequence,rowIndex,sourceId:AUTO,sourceOfferId:row.sourceOfferId,
        id:hash(AUTO+':'+row.sourceOfferId).slice(0,24),rawRowSha256:digest(row),context:projectGeorgiaRawFieldContext(row)});
    }
    need(sample.rows.length===MAX_CARDS,'sample_rows');phase='final_immutable_check';
    await reader.read(p.provider.root+'collection.json');await reader.read(p.generation.root+'/complete.json');
    need((await reader.assertPrivateBucket())?.verified===true&&clock()-started<MAX_ELAPSED_MS,'final_privacy');report.completed=true;
  }catch(error){report.failure={phase,errorCode:safe(error)};}
  finally{if(temporary)await fs.rm(temporary,{recursive:true,force:true});}
  report.observedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=reader.counts();return report;
}
export function verifyGeorgiaSavedFieldContextInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'&&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect','invocation');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
export async function georgiaSavedFieldContextMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
  output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
  try{need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');const invocation=verifyGeorgiaSavedFieldContextInvocation({root,environment});
    if(argv[0]==='--verify'){output({version:1,kind:'georgia-saved-field-context-readonly-v1',verified:true});return 0;}
    const report=await readGeorgiaSavedFieldContext({reader:createGeorgiaSavedFieldContextReader({environment,fetcher,pins:SAVED_FIELD_PINS})});
    report.invocation=invocation;output(report);return report.completed?0:1;
  }catch(error){output({version:1,kind:'georgia-saved-field-context-readonly-v1',completed:false,errorCode:safe(error)});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await georgiaSavedFieldContextMain();
