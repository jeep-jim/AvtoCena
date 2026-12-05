import {createHash} from 'node:crypto';
import ts from 'typescript';
import {MYAUTO_MODERN_RESOURCES,MYAUTO_MODERN_MAX_BODY,MYAUTO_MODERN_NO_AUTHORITY} from './georgia-myauto-modern-scope.mjs';

const need=(value,code)=>{if(!value)throw Error('georgia_myauto_modern_analysis_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const unique=values=>[...new Set(values)];
const field=value=>typeof value==='string'&&/^[$A-Za-z_][$A-Za-z0-9_.\[\]-]{0,119}$/.test(value)
  ?value.replace(/\[\d+\]/g,'[]').replace(/\d{5,}/g,':number'):null;
const privatePath=/(?:^|\/)(?:auth(?:entication|enticate)?|login|logout|sign[-_]?in|sign[-_]?up|register|registration|account|profile|users?|password|payments?|checkout|sessions?|tokens?|favorites?|messages?|inbox)(?:\/|$)/i;
const publicSegment=/^(?:en|ru|ka|ge|s|api\d*|v\d+|main|index|home|ajax|search|filter|filters|list|listing|listings|product|products|car|cars|vehicle|vehicles|catalog|auto|data|count|counts|options?|brands?|models?|makes?|manufacturers?|categories|attributes|dictionaries|dictionary|types|locations|currencies|currency|colors|fuels|gears|drives|conditions|cities|regions|countries|pagination|page|pages|results?|get|post|json|public|parameters|params|statistics|seo|recommendations|similar|for-sell-cars-2015|for-sale|all)$/i;
const actionSegment=/^(?:get|search|filter|list|count|load|find|fetch)[a-z_-]{0,48}(?:\.php)?$/i;
/** URL values are never fetched here. Unknown path segments, all query values,
 * fragments and credentials are withheld. A relative path keeps its base
 * explicitly unresolved; this analyzer never attaches a convenient origin. */
export function myAutoModernUrlShape(value,{asset=false}={}) {
  if(typeof value!=='string'||!value||value.length>8192||/[\x00-\x20\x7f\\]/.test(value))return null;
  const absolute=/^https?:\/\//i.test(value),bareRelative=!value.startsWith('/')&&!value.startsWith('.')
    &&publicSegment.test(value.split(/[/?#]/)[0]),relative=/^(?:\/[^/]|\/$|\.\.?\/)/.test(value)||bareRelative;
  if(!absolute&&!relative)return null;
  let url;try{url=new URL(value,'https://relative.invalid');}catch{return null;}
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port)return null;
  if(absolute&&!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(url.hostname))return null;
  let decoded;try{decoded=decodeURIComponent(absolute?url.pathname:value.split(/[?#]/)[0]);}catch{return null;}
  if(/[\x00-\x20\x7f\\]/.test(decoded)||decoded.includes('//')||privatePath.test(decoded))return null;
  let redacted=false;
  const parts=decoded.split('/'),pathShape=parts.map(part=>{
    if(!part||part==='.'||part==='..'||publicSegment.test(part)||actionSegment.test(part))return part;
    if(asset&&/\.(?:js|mjs)$/.test(parts.at(-1))&&/^[A-Za-z0-9_.-]{1,180}$/.test(part))return part;
    redacted=true;return /^\d+$/.test(part)?':number':part.includes(':expression')?':expression':':segment';
  }).join('/');
  // A bare private/identity slug is not useful endpoint evidence.
  const namedParts=pathShape.split('/').filter(Boolean);
  if(!asset&&namedParts.length>0&&namedParts.every(part=>part.startsWith(':')))return null;
  const queryNames=unique([...url.searchParams.keys()].map(field).filter(Boolean)).sort();
  const relativeForm=value.startsWith('/')?'root_relative':value.startsWith('../')?'parent_relative':value.startsWith('./')?'dot_relative':'path_relative';
  return {kind:absolute?'absolute_literal':'relative_literal',...(absolute?{origin:url.origin}:{relativeForm}),
    pathShape,...(!redacted?{path:pathShape}:{}),queryNames,
    baseBinding:absolute?'literal_origin':'unresolved',queryValuesWithheld:true,fragmentWithheld:Boolean(url.hash)};
}
const name=node=>!node?null:ts.isIdentifier(node)?field(node.text):ts.isPropertyAccessExpression(node)
  ?[name(node.expression),field(node.name.text)].filter(Boolean).join('.'):
  ts.isElementAccessExpression(node)&&node.argumentExpression&&ts.isStringLiteralLike(node.argumentExpression)
    ?[name(node.expression),field(node.argumentExpression.text)].filter(Boolean).join('.'):null;
const propertyName=node=>ts.isIdentifier(node)||ts.isStringLiteralLike(node)?field(node.text):null;
function properties(node){return node&&ts.isObjectLiteralExpression(node)
  ?new Map(node.properties.filter(ts.isPropertyAssignment).map(row=>[propertyName(row.name),row.initializer])):null;}
function staticString(node,depth=0){
  if(!node||depth>16)return null;
  if(ts.isStringLiteralLike(node))return node.text;
  if(ts.isParenthesizedExpression(node))return staticString(node.expression,depth+1);
  if(ts.isTemplateExpression(node))return node.head.text+node.templateSpans.map(span=>':expression'+span.literal.text).join('');
  if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.PlusToken){
    const left=staticString(node.left,depth+1),right=staticString(node.right,depth+1);
    return left!==null||right!==null?(left??':expression')+(right??':expression'):null;
  }
  return null;
}
function shape(node,depth=0,budget={remaining:128}){
  if(!node)return {type:'absent'};if(depth>4||--budget.remaining<0)return {type:'shape_limit'};
  if(ts.isStringLiteralLike(node)||ts.isTemplateExpression(node))return {type:'string'};
  if(ts.isNumericLiteral(node)||ts.isPrefixUnaryExpression(node)&&ts.isNumericLiteral(node.operand))return {type:'number'};
  if([ts.SyntaxKind.TrueKeyword,ts.SyntaxKind.FalseKeyword].includes(node.kind))return {type:'boolean'};
  if(node.kind===ts.SyntaxKind.NullKeyword)return {type:'null'};
  if(ts.isArrayLiteralExpression(node))return {type:'array',length:node.elements.length,
    elementShapes:unique(node.elements.slice(0,4).map(value=>JSON.stringify(shape(value,depth+1,budget)))).map(JSON.parse),sampled:node.elements.length>4};
  if(ts.isObjectLiteralExpression(node))return {type:'object',propertyCount:node.properties.length,
    properties:node.properties.slice(0,24).map(row=>({name:row.name?propertyName(row.name)||':dynamic_key':':spread',
      shape:ts.isPropertyAssignment(row)?shape(row.initializer,depth+1,budget):{type:ts.isShorthandPropertyAssignment(row)?'reference':'expression'}})),truncated:node.properties.length>24};
  if(ts.isIdentifier(node)||ts.isPropertyAccessExpression(node))return {type:'reference',name:name(node)||':dynamic'};
  return {type:'expression'};
}
const schemaField=/^(?:yearFrom|yearTo|year_from|year_to|vehicleType|bargainType|mansNModels|currId|mileageType|layoutId|page|current_page|currentPage|last_page|lastPage|pageSize|per_page|perPage|limit|offset|total|totalCount|total_count|count|items|products|vehicles|cars|results|pagination|links|meta|params|filters)$/;
const verb=value=>typeof value==='string'&&/^(GET|POST|HEAD|PUT|PATCH|DELETE|OPTIONS)$/i.test(value)?value.toUpperCase():'unbound';

/** A bounded syntax tree only: no evaluation, module loading, browser or network
 * dependency exists in this module. Names and shapes are evidence; expression
 * values and receiver/base relationships are not inferred. */
export function analyzeMyAutoModernJavaScript({bytes}={}) {
  need(bytes instanceof Uint8Array&&bytes.length<=MYAUTO_MODERN_MAX_BODY,'body');
  let code;try{code=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('georgia_myauto_modern_analysis_utf8');}
  const file=ts.createSourceFile('saved-myauto-public-script.js',code,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const endpoints=[],baseUrls=[],requests=[],schemas=[],responseAccess=[],assignments=[];
  const seen=new Map(),omitted={endpointShapes:0,baseUrls:0,requestShapes:0,objectSchemas:0,responseAccess:0,assignments:0};
  const add=(list,key,value,max)=>{const serial=JSON.stringify(value),set=seen.get(key)??new Set();seen.set(key,set);
    if(set.has(serial))return;set.add(serial);if(list.length<max)list.push(value);else omitted[key]++;};
  const endpoint=(value,evidence)=>{const url=myAutoModernUrlShape(value);if(!url)return null;
    add(endpoints,'endpointShapes',{...url,evidence},512);if(url.origin)add(baseUrls,'baseUrls',{origin:url.origin,evidence:'absolute_string_literal'},128);return url;};
  let dynamicRequests=0;
  const request=(kind,target,method='unbound',body,receiver)=>{
    const value=staticString(target),url=value===null?null:myAutoModernUrlShape(value);
    // An unresolved expression remains a shape without exposing its text.
    if(!url&&value!==null)return;
    if(!url&&++dynamicRequests>64){omitted.requestShapes++;return;}
    add(requests,'requestShapes',{kind,method,target:url??{kind:'dynamic_expression',baseBinding:'unresolved'},
      ...(receiver?{receiver}:{}),...(body?{dataShape:shape(body)}:{}),binding:'syntax_only_no_request_performed'},512);
  };
  let astNodes=0;const stack=[file];
  while(stack.length){
    const node=stack.pop();need(++astNodes<=3000000,'ast_complexity');
    if(ts.isStringLiteralLike(node)&&/^(?:https?:\/\/|\/[^/]|\/$|\.\.?\/|(?:api\d*|v\d+|ka|en|ru|ge)\/)/.test(node.text))endpoint(node.text,'string_literal');
    if(ts.isPropertyAssignment(node)){
      const key=propertyName(node.name),value=staticString(node.initializer);
      if(key&&/(?:baseURL|baseUrl|apiUrl|apiURL|endpoint|requestURL|requestUrl|url|uri)$/i.test(key)&&value!==null){
        const url=endpoint(value,'url_property');if(url)add(assignments,'assignments',{target:key,url,shape:shape(node.initializer)},128);
      }
    }
    if(ts.isVariableDeclaration(node)||ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken){
      const target=ts.isVariableDeclaration(node)?name(node.name):name(node.left),value=ts.isVariableDeclaration(node)?node.initializer:node.right;
      if(target&&/(?:url|uri|endpoint|api|base)$/i.test(target)){
        const literal=staticString(value),url=literal===null?null:endpoint(literal,'url_assignment');
        if(url)add(assignments,'assignments',{target,url,shape:shape(value)},128);
      }
    }
    if(ts.isObjectLiteralExpression(node)){
      const keys=node.properties.flatMap(row=>row.name?[propertyName(row.name)].filter(Boolean):[]);
      if(keys.some(key=>schemaField.test(key)))add(schemas,'objectSchemas',{keys:unique(keys).sort(),shape:shape(node)},128);
    }
    if(ts.isPropertyAccessExpression(node)&&schemaField.test(node.name.text)){
      const access=name(node);if(access)add(responseAccess,'responseAccess',{access,binding:'property_access_only'},256);
    }
    if(ts.isCallExpression(node)){
      const callee=name(node.expression)||'',args=node.arguments,last=callee.split('.').at(-1),fields=properties(args[0]);
      if(last==='fetch'){
        const options=properties(args[1]),explicit=options?.get('method');request('fetch',args[0],explicit?verb(staticString(explicit)):args[1]&&!options?'unbound':'GET',options?.get('body')||args[1],callee);
      }else if(['get','post','head','put','patch','delete','request','ajax'].includes(last)){
        if(fields)request('request_object',fields.get('url')||fields.get('uri'),verb(staticString(fields.get('method')||fields.get('type'))),fields.get('params')||fields.get('data')||fields.get('body'),callee);
        else request('method_call',args[0],verb(last),args[1],callee);
      }else if(last==='open'&&args.length>=2&&verb(staticString(args[0]))!=='unbound')request('xhr_open',args[1],verb(staticString(args[0])),null,callee);
      if(fields?.has('baseURL')||fields?.has('baseUrl')){
        const value=staticString(fields.get('baseURL')||fields.get('baseUrl')),url=value===null?null:endpoint(value,'client_base_literal');
        if(url)add(assignments,'assignments',{target:callee||':dynamic',url,shape:shape(args[0]),binding:'client_configuration_literal'},128);
      }
    }
    const children=[];ts.forEachChild(node,child=>{children.push(child);});for(let i=children.length-1;i>=0;i--)stack.push(children[i]);
  }
  return {parseErrors:file.parseDiagnostics.length,astNodes,endpointShapes:endpoints,baseUrls,requestShapes:requests,
    objectSchemas:schemas,responseAccess,assignments,omitted,evaluatedScripts:0,scalarValuesWithheld:true,
    responseSchemaVerified:false,relativeBaseBinding:'unresolved_unless_literal_absolute'};
}
function htmlStructure(bytes){
  let html;try{html=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('georgia_myauto_modern_analysis_utf8');}
  need(/<(?:!doctype|html|script|body)\b/i.test(html),'html');
  const externalScripts=[],inline=[];let count=0,totalInlineBytes=0;
  for(const match of html.matchAll(/<script\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/script\s*>/gi)){
    need(++count<=2048,'script_count');
    const attributes=match[1],srcs=[...attributes.matchAll(/(?:^|\s)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)];
    if(srcs.length===1){const raw=srcs[0][1]??srcs[0][2]??srcs[0][3],url=myAutoModernUrlShape(raw,{asset:true});
      if(url)externalScripts.push(url);continue;}
    if(srcs.length>1)continue;
    if(match[2].trim()){const raw=Buffer.from(match[2]);totalInlineBytes+=raw.length;need(totalInlineBytes<=8*1024*1024,'inline_bytes');
      if(inline.length<64){const type=/\btype\s*=\s*["']([^"']*)["']/i.exec(attributes)?.[1]??'';
        if(!type||['module','text/javascript','application/javascript'].includes(type.toLowerCase()))inline.push(analyzeMyAutoModernJavaScript({bytes:raw}));
        else if(['application/json','application/ld+json'].includes(type.toLowerCase()))inline.push(analyzeMyAutoModernJavaScript({bytes:Buffer.from('('+match[2]+')')}));}}
  }
  const expected=MYAUTO_MODERN_RESOURCES.slice(1).map(resource=>new URL(resource.url).pathname);
  return {scriptCount:count,externalScripts,observedApprovedScriptPaths:expected.filter(p=>externalScripts.some(row=>row.path===p&&(!row.origin||row.origin==='https://myauto.ge'))),
    formCount:[...html.matchAll(/<form\b/gi)].length,inlineScripts:inline,
    challengeMarkersObserved:/cf-chl|challenge-platform|<title>\s*(?:Just a moment|Access Denied)|captcha/i.test(html),
    evaluatedScripts:0,scalarValuesWithheld:true};
}
export function analyzeMyAutoModernResource({resourceId,bytes,response}={}) {
  const resource=MYAUTO_MODERN_RESOURCES.find(value=>value.resourceId===resourceId);need(resource,'resource');
  need(bytes instanceof Uint8Array&&bytes.length<=MYAUTO_MODERN_MAX_BODY,'body');
  const base={version:1,kind:'georgia-myauto-modern-resource-discovery-v1',resourceId,...MYAUTO_MODERN_NO_AUTHORITY,
    rawSha256:hash(bytes),bytes:bytes.length,evaluatedScripts:0,providerRequests:0};
  if(response?.redirected)return {...base,status:'unexpected_redirect',analysis:null};
  if(response?.httpStatus>=300&&response.httpStatus<400)return {...base,status:'redirect_not_followed',analysis:null};
  if(response?.httpStatus!==200)return {...base,status:'http_response_not_successful',analysis:null};
  if(!['identity','missing'].includes(response.contentEncoding))return {...base,status:'encoded_body_retained',analysis:null};
  if(bytes.length===0)return {...base,status:'empty_body_retained',analysis:null};
  const allowed=resource.kind==='html'?['text/html','application/xhtml+xml']:['application/javascript','text/javascript','application/x-javascript','text/plain','application/octet-stream'];
  if(!allowed.includes(response.contentType))return {...base,status:'content_type_not_expected',analysis:null};
  try{
    const analysis=resource.kind==='html'?htmlStructure(bytes):analyzeMyAutoModernJavaScript({bytes});
    const result={...base,status:'static_structure_observed',analysis};need(Buffer.byteLength(JSON.stringify(result))<=768*1024,'report_size');return result;
  }catch(error){return {...base,status:'static_analysis_unavailable',analysis:null,
    reason:/^georgia_myauto_modern_analysis_[a-z_]+$/.test(error?.message??'')?error.message:'georgia_myauto_modern_analysis_failed'};}
}
