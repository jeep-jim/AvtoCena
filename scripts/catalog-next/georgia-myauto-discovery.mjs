import {createHash} from 'node:crypto';
import ts from 'typescript';
import {parserSourceRoot} from './parser-source-storage.mjs';
import {GEORGIA_SAVED_OBSERVATION} from './georgia-saved-source-analysis.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_discovery_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const SHA=/^[a-f0-9]{64}$/;
const AUTHORITY=Object.freeze({diagnosticOnly:true,sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false});
export const MYAUTO_SAVED_SEARCH_DOCUMENT=Object.freeze({
  identity:Object.freeze({runId:'47542732011',attempt:'1',revision:'8c6291a299c7f43b73eadf9bbe4d011804855a89'}),
  collectionSha256:'972d09408b557ad76d57c3b49ed333ca093a68b00965ed48719838459b754972',
  sequence:2,requestUrl:'https://myauto.ge/en/main',httpStatus:200,bytes:1030614,
  rawSha256:'c2c60bb94c2ae604a2fbb89d94faf1d400dfde2d16e5b4bdf50ad6486a25d66d',
  observedAt:'2026-12-05T16:34:51.015Z',
});
const sourceUrl='https://myauto.ge/en/main';
const unique=values=>[...new Set(values)];
function fieldName(value){
  if(typeof value!=='string'||value.length>120||!/^[$A-Za-z_][$A-Za-z0-9_.\[\]-]*$/.test(value))return null;
  // Numeric object indexes may be listing/user identities, not schema names.
  return value.replace(/\[\d+\]/g,'[]').replace(/\d{5,}/g,':number');
}
const numericFilter=name=>/^(?:year(?:[_-]?(?:from|to|min|max))?|(?:min|max)[_-]?year|page|page_size|pageSize|per_page|perPage|limit|sort|sort_by|sort_order|sortOrder|order|currency(?:_id)?|category_id|vehicle_type|car_type|for_rent|has_photo|has_video|customs_passed|man_id|manufacturer_id|model_id|fuel_type_id|gear_type_id|drive_type_id|location_id)(?:\[\])?$/.test(name??'');
function publicNumber(name,value){
  if(!numericFilter(name)||typeof value!=='string'||!/^\d{1,6}$/.test(value))return null;
  const number=Number(value);if(/year/i.test(name))return number>=1900&&number<=2100?number:null;
  return Number.isSafeInteger(number)&&number>=0&&number<=999999?number:null;
}
function entities(value){return value.replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token=>{
  const name=token.slice(1,-1).toLowerCase(),known={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  if(Object.hasOwn(known,name))return known[name];const n=name.startsWith('#x')?parseInt(name.slice(2),16):Number(name.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
});}
function attributes(tag){
  const attrs=Object.create(null),duplicates=new Set();
  for(const match of tag.replace(/^<\/?[^\s/>]+/,'').replace(/\/?\s*>$/,'').matchAll(/([^\s=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+)))?/g)){
    const name=match[1].toLowerCase();if(Object.hasOwn(attrs,name))duplicates.add(name);else attrs[name]=entities(match[2]??match[3]??match[4]??'');
  }
  for(const name of duplicates)delete attrs[name];return attrs;
}
const privatePath=/(?:^|\/)(?:auth(?:entication|enticate)?|login|logout|sign[-_]?in|sign[-_]?up|register|registration|account|profile|user|users|password|payment|checkout|session|token|favorites?|messages?|inbox)(?:\/|$)/i;
const staticSegment=/^(?:en|ru|ka|ge|s|api\d*|v\d+|main|index|home|ajax|search|filter|filters|list|listing|listings|product|products|car|cars|vehicle|vehicles|catalog|auto|data|count|options?|brands?|models?|makes?|pagination|page|results?|get|post|pr|json|public|assets|static|dist|build|js|scripts|frontend|common|client|_next|chunks)$/i;
/** No URL is returned with query values, credentials, fragments or a listing ID.
 * Exact same-site script asset names are public code references; other dynamic
 * path segments are explicitly represented as placeholders, never guessed. */
export function myAutoPublicUrlShape(value,{base=sourceUrl,script=false}={}){
  if(typeof value!=='string'||value.startsWith(':expression')||value.length>8192||/[\x00-\x20\x7f\\]/.test(value))return {status:'invalid_or_dynamic'};
  let url;try{url=new URL(value||base,base);}catch{return {status:'invalid_or_dynamic'};}
  if(url.protocol!=='https:'||url.username||url.password||url.port||!/(?:^|\.)myauto\.ge$/.test(url.hostname)
    ||!url.hostname.split('.').every(part=>/^[a-z][a-z0-9-]{0,30}$/.test(part)))return {status:'external_or_unsupported'};
  let pathname;try{pathname=decodeURIComponent(url.pathname);}catch{return {status:'invalid_or_dynamic'};}
  if(/[\x00-\x20\x7f\\]/.test(pathname)||pathname.includes('//')||pathname.split('/').some(part=>part==='.'||part==='..'))return {status:'invalid_or_dynamic'};
  if(privatePath.test(pathname))return {status:'private_or_auth_path'};
  const parts=pathname.split('/');let redacted=false;
  const shaped=parts.map((part,index)=>{
    if(!part)return '';
    if(staticSegment.test(part)||/^(?:get|search|filter|list|count|load|find|fetch)[a-z_-]{0,50}(?:\.php)?$/i.test(part))return part;
    if(script&&/\.(?:js|mjs)$/.test(parts.at(-1))&&/^[a-zA-Z0-9_.-]{1,180}$/.test(part))return part;
    redacted=true;return /^\d+$/.test(part)?':number':part===':expression'?':expression':':segment';
  }).join('/');
  const queryNames=unique([...url.searchParams.keys()].map(fieldName).filter(Boolean)).sort();
  const numericFilters=Object.fromEntries(queryNames.map(name=>[name,unique(url.searchParams.getAll(name).map(value=>publicNumber(name,value)).filter(value=>value!==null))]).filter(([,values])=>values.length));
  return {status:'same_myauto_public',host:url.hostname,pathShape:shaped,...(!redacted?{path:shaped}:{}),queryNames,numericFilters,fragmentWithheld:Boolean(url.hash),queryValuesWithheld:true};
}
function htmlParts(html){
  const nodes=[],scripts=[],stack=[];const tags=/<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][^\s/>]*(?:"[^"]*"|'[^']*'|[^'">])*>/g;
  const voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);let match;
  while((match=tags.exec(html))){
    if(match[0].startsWith('<!'))continue;const name=/^<\/?([^\s/>]+)/.exec(match[0])[1].toLowerCase();
    if(match[0][1]==='/'){const n=stack.findLastIndex(node=>node.tag===name);if(n>=0)stack.splice(n);continue;}
    const attrs=attributes(match[0]);
    if(['script','style','textarea','noscript'].includes(name)){
      const close=new RegExp('</'+name+'\\s*>','ig');close.lastIndex=tags.lastIndex;const end=close.exec(html);
      const content=html.slice(tags.lastIndex,end?.index??html.length);tags.lastIndex=end?close.lastIndex:html.length;
      if(name==='script'){need(scripts.length<2048,'script_count');scripts.push({attrs,content});}continue;
    }
    const node={tag:name,attrs,parent:stack.at(-1)??null};nodes.push(node);
    need(nodes.length<=200000&&stack.length<512,'html_complexity');
    if(!voids.has(name)&&!/\/\s*>$/.test(match[0]))stack.push(node);
  }
  return {nodes,scripts};
}
const ancestors=node=>{const values=[];for(let parent=node.parent;parent;parent=parent.parent)values.push(parent);return values;};
const method=value=>['GET','POST','HEAD'].includes(String(value??'GET').toUpperCase())?String(value??'GET').toUpperCase():'other';
function formStructure(nodes){
  const forms=nodes.filter(node=>node.tag==='form'),indices=new Map(forms.map((node,index)=>[node,index+1]));need(forms.length<=128,'form_count');
  const byId=new Map();for(const node of forms)if(node.attrs.id){if(byId.has(node.attrs.id))byId.set(node.attrs.id,null);else byId.set(node.attrs.id,node);}
  const result=forms.map(node=>({ordinal:indices.get(node),method:method(node.attrs.method),action:myAutoPublicUrlShape(node.attrs.action||sourceUrl),controls:[]}));
  const standalone=[];let count=0,withheldNames=0;
  for(const node of nodes.filter(node=>['input','select','button'].includes(node.tag))){
    if(!Object.hasOwn(node.attrs,'name'))continue;need(++count<=4096,'control_count');
    const name=fieldName(node.attrs.name);if(!name){withheldNames++;continue;}
    const tag=node.tag,type=tag==='select'?'select':String(node.attrs.type||(tag==='button'?'submit':'text')).toLowerCase();
    const safeType=['text','hidden','number','checkbox','radio','submit','button','email','password','tel','search','range','select','date','file'].includes(type)?type:'other';
    const options=tag==='select'?nodes.filter(child=>child.tag==='option'&&ancestors(child).find(value=>value.tag==='select')===node):[];
    const available=options.length?options.map(row=>row.attrs.value):[node.attrs.value];
    const explicit=options.filter(row=>Object.hasOwn(row.attrs,'selected')).map(row=>row.attrs.value);
    const current=tag==='input'&&(!['checkbox','radio'].includes(type)||Object.hasOwn(node.attrs,'checked'))?[node.attrs.value]:explicit;
    const numeric=values=>unique(values.map(value=>publicNumber(name,value)).filter(value=>value!==null)).sort((a,b)=>a-b);
    const all=numeric(available),selected=numeric(explicit),active=numeric(current);
    const control={tag,type:safeType,name,disabled:Object.hasOwn(node.attrs,'disabled'),multiple:Object.hasOwn(node.attrs,'multiple'),
      checked:Object.hasOwn(node.attrs,'checked'),optionCount:options.length,numericFilter:numericFilter(name),
      availableNumbers:all.slice(0,256),availableNumbersTruncated:all.length>256,
      explicitlySelectedNumbers:selected,currentNumbers:active,
      selectionBasis:tag==='select'?(explicit.length?'explicit_selected_attribute':'no_explicit_selection'):'input_value_and_checked_state',
      available2015:all.includes(2015),explicitlySelected2015:selected.includes(2015),current2015:active.includes(2015),
      nonNumericValuesWithheld:true,...(Object.hasOwn(node.attrs,'formaction')?{submitAction:myAutoPublicUrlShape(node.attrs.formaction),submitMethod:Object.hasOwn(node.attrs,'formmethod')?method(node.attrs.formmethod):'inherit_form_method'}:{})};
    const owner=Object.hasOwn(node.attrs,'form')?byId.get(node.attrs.form):ancestors(node).find(value=>value.tag==='form');
    const position=indices.get(owner);if(position)result[position-1].controls.push(control);else standalone.push(control);
  }
  return {count:forms.length,controlCount:count,withheldNames,forms:result,standaloneControls:standalone};
}
const nodeName=node=>ts.isIdentifier(node)?fieldName(node.text):ts.isPropertyAccessExpression(node)?[nodeName(node.expression),fieldName(node.name.text)].filter(Boolean).join('.'):
  ts.isElementAccessExpression(node)&&node.argumentExpression&&ts.isStringLiteralLike(node.argumentExpression)?[nodeName(node.expression),fieldName(node.argumentExpression.text)].filter(Boolean).join('.'):null;
const propertyName=node=>ts.isIdentifier(node)||ts.isStringLiteralLike(node)?fieldName(node.text):null;
function literalShape(node,depth=0){
  if(depth>5)return {type:'depth_limit'};
  if(ts.isStringLiteralLike(node))return {type:'string'};
  if(ts.isNumericLiteral(node)||ts.isPrefixUnaryExpression(node)&&ts.isNumericLiteral(node.operand))return {type:'number'};
  if(node.kind===ts.SyntaxKind.TrueKeyword||node.kind===ts.SyntaxKind.FalseKeyword)return {type:'boolean'};
  if(node.kind===ts.SyntaxKind.NullKeyword)return {type:'null'};
  if(ts.isArrayLiteralExpression(node))return {type:'array',length:node.elements.length,elementShapes:unique(node.elements.slice(0,8).map(row=>JSON.stringify(literalShape(row,depth+1)))).map(JSON.parse),sampled:node.elements.length>8};
  if(ts.isObjectLiteralExpression(node)){
    const properties=node.properties.filter(ts.isPropertyAssignment),keys=properties.slice(0,64).map(row=>({name:propertyName(row.name)||':dynamic_key',shape:literalShape(row.initializer,depth+1)}));
    return {type:'object',propertyCount:node.properties.length,properties:keys,truncated:properties.length>64};
  }
  if(ts.isIdentifier(node))return {type:'reference',name:fieldName(node.text)||':dynamic'};
  if(ts.isArrowFunction(node)||ts.isFunctionExpression(node))return {type:'function'};
  return {type:'expression'};
}
function staticUrl(node,depth=0){
  if(!node||depth>16)return null;
  if(ts.isStringLiteralLike(node))return node.text;
  if(ts.isTemplateExpression(node))return node.head.text+node.templateSpans.map(span=>':expression'+span.literal.text).join('');
  if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.PlusToken){
    const left=staticUrl(node.left,depth+1),right=staticUrl(node.right,depth+1);
    return left!==null||right!==null?(left??':expression')+(right??':expression'):null;
  }
  return null;
}
function inlineStructure(scripts){
  const assignments=[],requests=[],functions=[],jsonDocuments=[],external=[],seen=new Set();let astNodes=0,parseErrors=0,inlineCount=0,omittedAssignments=0;
  const request=(kind,node,verb='unbound',data)=>{const literal=staticUrl(node);if(literal===null)return;const shape=myAutoPublicUrlShape(literal);if(shape.status!=='same_myauto_public')return;
    const row={kind,method:verb,...shape,...(data?{dataShape:literalShape(data)}:{})},key=JSON.stringify(row);if(!seen.has(key)){need(requests.length<512,'request_shapes');seen.add(key);requests.push(row);}};
  for(const script of scripts){
    if(script.attrs.src){external.push(myAutoPublicUrlShape(script.attrs.src,{script:true}));continue;}
    if(!script.content.trim())continue;inlineCount++;need(script.content.length<=4*1024*1024,'inline_bytes');
    const type=String(script.attrs.type||'').toLowerCase();
    if(type&&!['module','text/javascript','application/javascript','text/ecmascript','application/json','application/ld+json'].includes(type))continue;
    const file=ts.createSourceFile('saved-myauto-inline.js',type.includes('json')?'('+script.content+')':script.content,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
    parseErrors+=file.parseDiagnostics.length;
    if(type.includes('json')){const expression=file.statements[0]?.expression;jsonDocuments.push(expression&&ts.isParenthesizedExpression(expression)?literalShape(expression.expression):{type:'invalid_json_shape'});}
    const assignment=(target,value)=>{if(!target||!value)return;if(/(?:url|uri|endpoint|action|api)$/i.test(target))request('url_assignment',value);
      if(assignments.length>=256){omittedAssignments++;return;}assignments.push({target,shape:literalShape(value)});};
    const visit=node=>{
      need(++astNodes<=750000,'ast_complexity');
      if(ts.isVariableDeclaration(node))assignment(nodeName(node.name),node.initializer);
      else if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken)assignment(nodeName(node.left),node.right);
      else if(ts.isFunctionDeclaration(node)&&node.name&&functions.length<256)functions.push({name:fieldName(node.name.text),parameters:node.parameters.map(row=>nodeName(row.name)||':pattern')});
      if(ts.isPropertyAssignment(node)&&/(?:url|uri|endpoint|action|api)$/i.test(propertyName(node.name)||''))request('url_property',node.initializer);
      if(ts.isCallExpression(node)){
        const callee=nodeName(node.expression)||'';
        if(/(?:^|\.)fetch$/.test(callee)){
          const options=node.arguments[1],properties=options&&ts.isObjectLiteralExpression(options)?new Map(options.properties.filter(ts.isPropertyAssignment).map(row=>[propertyName(row.name),row.initializer])):null;
          const explicit=properties?.get('method'),verb=staticUrl(explicit);request('fetch',node.arguments[0],explicit?(verb?method(verb):'dynamic'):options&&!properties?'dynamic':'GET',properties?.get('body')||options);
        }
        else if(/\.(?:get|post|ajax|request)$/.test(callee)){
          const options=node.arguments[0];
          if(options&&ts.isObjectLiteralExpression(options)){
            const fields=new Map(options.properties.filter(ts.isPropertyAssignment).map(row=>[propertyName(row.name),row.initializer]));
            const verb=staticUrl(fields.get('method')||fields.get('type'));
            request('request_object',fields.get('url'),verb?method(verb):'unbound',fields.get('data')||fields.get('params'));
          }else request(callee.endsWith('.post')?'post':'get',options,callee.endsWith('.post')?'POST':'GET',node.arguments[1]);
        }else if(/\.open$/.test(callee)&&node.arguments.length>=2){const verb=staticUrl(node.arguments[0]);if(['GET','POST','HEAD'].includes(verb?.toUpperCase()))request('open',node.arguments[1],verb.toUpperCase());}
      }
      ts.forEachChild(node,visit);
    };visit(file);
  }
  return {count:scripts.length,externalScripts:external,inlineScripts:inlineCount,parseErrors,astNodes,
    assignments,omittedAssignments,functions:unique(functions.map(JSON.stringify)).map(JSON.parse),jsonDocuments,requestShapes:requests,
    evaluatedScripts:0,scalarValuesWithheld:true};
}

/** Pure bounded structural inspection. No source client, fetch, evaluator,
 * SSH, storage writer or browser is reachable from this analyzer. */
export function analyzeSavedMyAutoSearchDocument({bytes,url=sourceUrl}={}){
  need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=4*1024*1024,'body');need(url===sourceUrl,'document_url');
  let html;try{html=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('georgia_myauto_discovery_utf8');}
  need(/<(?:html|form|script)\b/i.test(html),'html');const {nodes,scripts}=htmlParts(html);
  const result={version:1,kind:'georgia-saved-myauto-search-discovery-v1',sourceId:'myauto_georgia_list',...AUTHORITY,
    bytes:bytes.length,rawSha256:hash(bytes),targetMinimumModelYear:2015,
    forms:formStructure(nodes),scripts:inlineStructure(scripts),providerRequests:0,storageWrites:0,sshSessions:0,
    valuesPolicy:'public-filter-integers-only-no-prices-or-listing-personal-values-v1'};
  need(Buffer.byteLength(JSON.stringify(result))<=512*1024,'report_size');return result;
}
function checkedJson(bytes,code){try{return JSON.parse(Buffer.from(bytes));}catch{throw Error('georgia_myauto_discovery_'+code);}}
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
/** Reopen exactly the six immutable objects from the completed two-response
 * followup. Incoming pins cannot select another key or neighboring namespace. */
export async function readSavedMyAutoSearchDiscovery({storage,reference=MYAUTO_SAVED_SEARCH_DOCUMENT,assertAuthority=async()=>{}}={}){
  need(reference?.sequence===2&&reference.requestUrl===sourceUrl&&reference.httpStatus===200&&SHA.test(reference.collectionSha256??'')
    &&SHA.test(reference.rawSha256??'')&&Number.isSafeInteger(reference.bytes)&&reference.bytes>0&&reference.bytes<=4*1024*1024&&iso(reference.observedAt),'reference');
  const root=parserSourceRoot('georgia',reference.identity);need(storage?.root===root&&typeof storage.read==='function'&&typeof storage.assertPrivateBucket==='function','storage');
  const allowed=new Set(['collection.json','invocation.json',...['1','2'].flatMap(sequence=>['response-receipts/myauto-list/'+sequence+'.json','raw/myauto-list/'+sequence+'.bin'])].map(tail=>root+tail));
  let reads=0;
  const read=async(key,pin,max)=>{need(allowed.has(key),'key');await assertAuthority();await storage.assertPrivateBucket();await assertAuthority();const bytes=await storage.read(key);reads++;
    need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=max,'object');
    if(pin)need(object(pin)&&Object.keys(pin).sort().join(',')==='bytes,key,sha256'&&pin.key===key&&pin.bytes===bytes.length&&SHA.test(pin.sha256??'')&&hash(bytes)===pin.sha256,'object_pin');
    await assertAuthority();return Buffer.from(bytes);};
  const collectionBytes=await read(root+'collection.json',null,65536);need(hash(collectionBytes)===reference.collectionSha256,'collection_sha');
  const collection=checkedJson(collectionBytes,'collection_json');need(collection?.version===1&&collection.kind==='georgia-source-followup-collection-v1'
    &&same(collection.identity,reference.identity)&&same(collection.history,GEORGIA_SAVED_OBSERVATION)
    &&Object.entries(AUTHORITY).every(([key,value])=>collection[key]===value)&&iso(collection.startedAt)&&iso(collection.finishedAt)
    &&Date.parse(collection.finishedAt)>=Date.parse(collection.startedAt)&&Array.isArray(collection.sourceReceipts)&&collection.sourceReceipts.length===2,'collection');
  const invocationBytes=await read(root+'invocation.json',collection.invocation,65536),invocation=checkedJson(invocationBytes,'invocation_json');
  const expectedScope={autopapaNetworkRequests:0,myautoMaximumRequests:2,initialUrl:'https://www.myauto.ge/en/main',follow:'observed_same_domain_canonical_only',redirect:'manual',credentials:'omit',targetMinimumModelYear:2015};
  need(invocation?.version===1&&invocation.kind==='georgia-source-followup-invocation-v1'&&same(invocation.identity,reference.identity)
    &&same(invocation.history,GEORGIA_SAVED_OBSERVATION)&&same(invocation.scope,expectedScope)&&invocation.startedAt===collection.startedAt
    &&Object.entries(AUTHORITY).every(([key,value])=>invocation[key]===value),'invocation');
  let selected,previousFinished=Date.parse(collection.startedAt);
  for(const sequence of [1,2]){
    const receiptBytes=await read(root+'response-receipts/myauto-list/'+sequence+'.json',collection.sourceReceipts[sequence-1],65536),receipt=checkedJson(receiptBytes,'receipt_json'),response=receipt.response;
    need(receipt?.version===1&&receipt.kind==='georgia-source-followup-response-v1'&&same(receipt.identity,reference.identity)&&receipt.sequence===sequence
      &&receipt.invocationSha256===collection.invocation.sha256&&receipt.failure===null&&iso(receipt.requestedAt)&&iso(receipt.receivedAt)
      &&Date.parse(receipt.requestedAt)>=previousFinished&&Date.parse(receipt.receivedAt)>=Date.parse(receipt.requestedAt)
      &&Date.parse(receipt.receivedAt)<=Date.parse(collection.finishedAt),'receipt');
    previousFinished=Date.parse(receipt.receivedAt);
    need(response?.sourceId==='myauto_georgia_list'&&response.sequence===sequence&&response.requestUrl===(sequence===1?'https://www.myauto.ge/en/main':sourceUrl)
      &&response.httpStatus===(sequence===1?301:200)&&response.contentType==='text/html'&&same(response.locations,sequence===1?[sourceUrl]:[])
      &&Number.isSafeInteger(response.bodyBytes)&&response.bodyBytes>0&&SHA.test(response.bodySha256??''),'response');
    const bytes=await read(root+'raw/myauto-list/'+sequence+'.bin',receipt.raw,4*1024*1024);
    need(bytes.length===response.bodyBytes&&hash(bytes)===response.bodySha256,'response_body');
    if(sequence===2){need(bytes.length===reference.bytes&&hash(bytes)===reference.rawSha256&&receipt.receivedAt===reference.observedAt,'selected_response');selected=bytes;}
  }
  await assertAuthority();const analysis=analyzeSavedMyAutoSearchDocument({bytes:selected});await assertAuthority();
  return {sourceBinding:{identity:structuredClone(reference.identity),sourceRoot:root,collectionSha256:reference.collectionSha256,
    sequence:2,rawSha256:reference.rawSha256,bytes:reference.bytes,sourceObservedAt:reference.observedAt,verifiedObjects:reads},analysis};
}
