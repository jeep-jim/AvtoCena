import {createHash} from 'node:crypto';
import ts from 'typescript';

const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_binding_analysis_'+code);};
const MAX_BYTES=32*1024*1024,REPORT_BYTES=360*1024;
const SECTION_BYTES={publicApiLiterals:20*1024,bindingContexts:16*1024,moduleBindings:24*1024,importedReferences:32*1024,
  requestMappings:48*1024,responseMappings:44*1024,currencyEvidence:16*1024,localCallSites:64*1024,namedHelperBindings:32*1024,publicListingCode:50*1024};
const ORIGINS=new Set(['https://api2.myauto.ge','https://api.myauto.ge']);
const PRIVATE=/auth|login|logout|sign[-_]?in|sign[-_]?up|password|registr|deactivat|phone|vin(?:data|code)?|payment|checkout|favorite|message|inbox|session|token|account|profile|attach-detach|toggle-folding|(?:^|\/)users?(?:\/|$)/i;
const PUBLIC=/(?:^|\/)(?:products?|search(?:-[a-z-]+)?|cars?|currenc(?:y|ies)|filters?|catalog)(?:\/|$|\?|:[A-Za-z_])/i;
const field=value=>typeof value==='string'&&/^[$A-Za-z_][$A-Za-z0-9_.\[\]-]{0,119}$/.test(value)?value:null;
const prop=node=>node&&(ts.isIdentifier(node)||ts.isStringLiteralLike(node))?field(node.text):null;
const fn=node=>node&&(ts.isArrowFunction(node)||ts.isFunctionExpression(node)||ts.isFunctionDeclaration(node)||ts.isMethodDeclaration(node));
const directName=node=>!node?null:ts.isIdentifier(node)?field(node.text):ts.isPropertyAccessExpression(node)
  ?[directName(node.expression),field(node.name.text)].filter(Boolean).join('.'):
  ts.isElementAccessExpression(node)&&ts.isStringLiteralLike(node.argumentExpression)
    ?[directName(node.expression),field(node.argumentExpression.text)].filter(Boolean).join('.'):null;
function returned(node){
  if(!fn(node))return null;if(!ts.isBlock(node.body))return node.body;
  return node.body.statements.length===1&&ts.isReturnStatement(node.body.statements[0])?node.body.statements[0].expression:null;
}
const literal=node=>node&&ts.isStringLiteralLike(node)?node.text:null;
const unparenthesized=node=>{while(node&&ts.isParenthesizedExpression(node))node=node.expression;return node;};

/** Literal paths originate in the saved public script, never from a guessed
 * endpoint. Query values, identifiers and all authentication paths are withheld.
 * A language placeholder remains a placeholder; no language is substituted. */
export function myAutoPublicApiLiteral(value){
  if(typeof value!=='string'||value.length>4096||/[\x00-\x20\x7f\\]/.test(value))return null;
  let url;try{url=new URL(value);}catch{return null;}
  if(!ORIGINS.has(url.origin)||url.username||url.password||url.port)return null;
  let pathname;try{pathname=decodeURIComponent(url.pathname);}catch{return null;}
  if(/[\x00-\x20\x7f\\]/.test(pathname)||PRIVATE.test(pathname))return null;
  if(pathname!=='/'&&!PUBLIC.test(pathname))return null;
  const parts=pathname.split('/').map(part=>/^\d+$/.test(part)?':number':/^[a-f0-9]{20,}$/i.test(part)?':identifier':part);
  const pathTemplate=parts.join('/');
  if(!/^[A-Za-z0-9_./:{}$%-]*$/.test(pathTemplate))return null;
  return {origin:url.origin,pathTemplate,queryNames:[...new Set([...url.searchParams.keys()].map(field).filter(Boolean))].sort(),
    literalOnly:true,languageSubstituted:false,queryValuesWithheld:true,fragmentWithheld:Boolean(url.hash)};
}
function safeString(value){
  const api=myAutoPublicApiLiteral(value);if(api)return {type:'public_api_literal',...api};
  if(/^(?:GET|POST|HEAD|PUT|PATCH|DELETE|OPTIONS|json|en|ka|ru|ge|USD|GEL|EUR|RUB|JPY|\$|€|₾|\{(?:lang|language|locale)\})$/.test(value))return {type:'enum_literal',value};
  if(value==='/'||value==='?'||value==='&'||value==='=')return {type:'syntax_literal',value};
  if(value.length<=256&&!PRIVATE.test(value)&&PUBLIC.test(value)&&/^(?:\/?[A-Za-z_{}:-]+)+(?:\/[A-Za-z_{}:-]+)*\/?$/.test(value))
    return {type:'relative_public_path_literal',pathTemplate:value,baseBinding:'unresolved'};
  return {type:'string_literal',valueWithheld:true};
}
function nameShape(node){
  if(!node)return null;if(ts.isIdentifier(node))return field(node.text)||':dynamic';
  if(ts.isObjectBindingPattern(node)||ts.isArrayBindingPattern(node))return {kind:'binding_pattern',names:node.elements.slice(0,24).map(item=>
    ts.isBindingElement(item)?{property:prop(item.propertyName),name:nameShape(item.name)}:{kind:ts.SyntaxKind[item.kind]}),truncated:node.elements.length>24};
  return {kind:ts.SyntaxKind[node.kind]};
}
function shape(node,{budget={left:210},depth=0,enumNumbers=false,priority=null}={}){
  if(!node)return null;if(--budget.left<0||depth>9)return {type:'shape_limit'};
  const child=value=>shape(value,{budget,depth:depth+1,enumNumbers,priority});
  const list=(values,limit=16)=>({items:[...values].slice(0,limit).map(child),count:values.length,truncated:values.length>limit});
  if(ts.isIdentifier(node))return {type:'reference',name:field(node.text)||':dynamic'};
  if(ts.isStringLiteralLike(node))return safeString(node.text);
  if(ts.isNumericLiteral(node))return enumNumbers&&Number(node.text)>=0&&Number(node.text)<=10
    ?{type:'small_enum_number',value:Number(node.text)}:{type:'number_literal',valueWithheld:true};
  if(node.kind===ts.SyntaxKind.NullKeyword)return {type:'null'};
  if(node.kind===ts.SyntaxKind.TrueKeyword||node.kind===ts.SyntaxKind.FalseKeyword)return {type:'boolean_literal',value:node.kind===ts.SyntaxKind.TrueKeyword};
  if(ts.isPropertyAccessExpression(node))return {type:'member',receiver:child(node.expression),name:field(node.name.text)};
  if(ts.isElementAccessExpression(node))return {type:'member',receiver:child(node.expression),key:ts.isStringLiteralLike(node.argumentExpression)&&field(node.argumentExpression.text)
    ?{type:'property_name',name:field(node.argumentExpression.text)}:child(node.argumentExpression)};
  if(ts.isCallExpression(node)||ts.isNewExpression(node))return {type:ts.isNewExpression(node)?'new':'call',callee:child(node.expression),arguments:list(node.arguments||[])};
  if(ts.isObjectLiteralExpression(node))return {type:'object',properties:node.properties.map((row,index)=>({row,index}))
    .sort((a,b)=>Number(Boolean(priority?.has(prop(b.row.name))))-Number(Boolean(priority?.has(prop(a.row.name))))).slice(0,40).map(({row,index})=>{
    if(ts.isSpreadAssignment(row))return {sourcePropertyIndex:index,type:'spread',expression:child(row.expression)};
    const name=prop(row.name)||':dynamic_key';return {sourcePropertyIndex:index,name,...(ts.isPropertyAssignment(row)?{value:child(row.initializer)}:
      ts.isShorthandPropertyAssignment(row)?{value:child(row.name)}:{value:{type:ts.SyntaxKind[row.kind]}})};
  }),count:node.properties.length,truncated:node.properties.length>40};
  if(ts.isArrayLiteralExpression(node))return {type:'array',...list(node.elements)};
  if(ts.isParenthesizedExpression(node))return child(node.expression);
  if(ts.isBinaryExpression(node))return {type:'binary',operator:ts.tokenToString(node.operatorToken.kind)||ts.SyntaxKind[node.operatorToken.kind],left:child(node.left),right:child(node.right)};
  if(ts.isConditionalExpression(node))return {type:'conditional',condition:child(node.condition),whenTrue:child(node.whenTrue),whenFalse:child(node.whenFalse)};
  if(ts.isPrefixUnaryExpression(node)||ts.isPostfixUnaryExpression(node))return {type:'unary',operator:ts.tokenToString(node.operator),operand:child(node.operand)};
  if(ts.isAwaitExpression(node)||ts.isVoidExpression(node)||ts.isTypeOfExpression(node))return {type:ts.SyntaxKind[node.kind],expression:child(node.expression)};
  if(ts.isTemplateExpression(node))return {type:'template',head:safeString(node.head.text),spans:node.templateSpans.map(span=>({expression:child(span.expression),literal:safeString(span.literal.text)}))};
  if(fn(node))return {type:'function',name:node.name?nameShape(node.name):null,parameters:node.parameters.slice(0,12).map(param=>nameShape(param.name)),body:child(node.body)};
  if(ts.isBlock(node))return {type:'block',...list(node.statements,16)};
  if(ts.isReturnStatement(node))return {type:'return',expression:child(node.expression)};
  if(ts.isVariableDeclaration(node))return {type:'declaration',name:nameShape(node.name),initializer:child(node.initializer)};
  if(ts.isVariableStatement(node))return {type:'declarations',...list(node.declarationList.declarations,20)};
  if(ts.isExpressionStatement(node))return child(node.expression);
  if(ts.isIfStatement(node))return {type:'if',condition:child(node.expression),then:child(node.thenStatement),else:child(node.elseStatement)};
  if(ts.isPropertyAssignment(node))return {type:'property',name:prop(node.name)||':dynamic',value:child(node.initializer)};
  if(ts.isCommaListExpression(node))return {type:'comma',...list(node.elements)};
  if(ts.isSpreadElement(node))return {type:'spread',expression:child(node.expression)};
  return {type:ts.SyntaxKind[node.kind]};
}
const REQUEST_KEYS=new Set(['yearFrom','yearTo','year_from','year_to','vehicleType','bargainType','mansNModels','currId','mileageType','layoutId',
  'page','perPage','per_page','limit','offset','params','query','url','uri','method','body']);
const RESPONSE_KEYS=new Set(['items','products','vehicles','cars','meta','pagination','currentPage','lastPage','perPage','current_page','last_page','per_page','total',
  'issueYear','engineVolume','mileageType','currencyId','prices','photos']);
const keysOf=node=>node.properties.flatMap(row=>row.name?[prop(row.name)].filter(Boolean):[]);

/** Syntax-only extraction of public listing helper bindings. Numeric function
 * property IDs are source module locations, never listing/customer IDs. No
 * script evaluation, request, dynamic import or source-selected URL occurs. */
export function analyzeMyAutoListingBindings({bytes}={}){
  need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=MAX_BYTES,'body');let code;
  try{code=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('georgia_myauto_binding_analysis_utf8');}
  const file=ts.createSourceFile('saved-myauto-main.js',code,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  need(file.parseDiagnostics.length===0,'parse');
  const modules=new Map(),moduleNodes=new WeakMap(),nodes=[],apiNodes=[],requestObjects=[],responseObjects=[],currencyNodes=[],namedHelpers=[];
  const moduleForms={numericPropertyFunction:0,numericMethod:0,numericStringPropertyFunction:0,numericStringMethod:0};
  let astNodes=0;const stack=[{node:file,module:null}];
  while(stack.length){const current=stack.pop(),node=current.node;let module=current.module;need(++astNodes<=3000000,'complexity');
    const numericName=node.name&&(ts.isNumericLiteral(node.name)||ts.isStringLiteralLike(node.name)&&/^[1-9]\d*$/.test(node.name.text));
    if(numericName&&(ts.isMethodDeclaration(node)||ts.isPropertyAssignment(node)&&fn(unparenthesized(node.initializer)))){
      const body=ts.isMethodDeclaration(node)?node:unparenthesized(node.initializer),parameters=body.parameters.map(row=>directName(row.name));
      if(parameters.length<=3&&parameters.every(Boolean)){
        const form=(ts.isStringLiteralLike(node.name)?'numericString':'numeric')+(ts.isMethodDeclaration(node)?'Method':'PropertyFunction');moduleForms[form]++;
        const id=node.name.text;if(!modules.has(id)){module={id,node,body,parameters,imports:[],exports:[],nodes:[]};modules.set(id,module);}
      }
    }
    moduleNodes.set(node,module);nodes.push(node);if(module)module.nodes.push(node);
    if(ts.isStringLiteralLike(node)){const api=myAutoPublicApiLiteral(node.text);if(api)apiNodes.push({node,api,module});
      if(['USD','GEL','EUR','₾','$','€'].includes(node.text))currencyNodes.push(node);}
    if((ts.isPropertyAssignment(node)||ts.isMethodDeclaration(node))&&['fetchVehicles','fetchVehicleCount','fetchCurrencies'].includes(prop(node.name)))namedHelpers.push(node);
    if(ts.isObjectLiteralExpression(node)){
      const keys=keysOf(node),requestHits=keys.filter(key=>REQUEST_KEYS.has(key)),responseHits=keys.filter(key=>RESPONSE_KEYS.has(key));
      if(keys.some(key=>/^year_?[Ff]rom$/.test(key))||requestHits.length>=4||keys.includes('params')&&(keys.includes('url')||keys.includes('method')))requestObjects.push(node);
      if(responseHits.length>=3||keys.includes('items')&&keys.includes('meta')||keys.includes('issueYear')&&keys.includes('price'))responseObjects.push(node);
    }
    const children=[];ts.forEachChild(node,child=>{children.push(child);});for(let index=children.length-1;index>=0;index--)stack.push({node:children[index],module});
  }
  // Name matching alone is insufficient in minified modules: a callback may
  // shadow the imported client name. Resolve its lexical declaration before
  // recording an import/export use as a binding.
  const declarations=new WeakMap();
  const boundNames=name=>!name?[]:ts.isIdentifier(name)?[name.text]:ts.isObjectBindingPattern(name)||ts.isArrayBindingPattern(name)
    ?name.elements.flatMap(item=>ts.isBindingElement(item)?boundNames(item.name):[]):[];
  const nearestScope=(node,lexical)=>{for(let p=node;p;p=p.parent)if(ts.isSourceFile(p)||fn(p)||lexical&&ts.isBlock(p))return p;return file;};
  const declare=(scope,name,node)=>{const table=declarations.get(scope)??new Map();declarations.set(scope,table);
    for(const key of boundNames(name)){const values=table.get(key)??new Set();values.add(node);table.set(key,values);}};
  for(const node of nodes){
    if(fn(node)){for(const parameter of node.parameters)declare(node,parameter.name,parameter);
      if(node.name)declare(ts.isFunctionExpression(node)?node:nearestScope(node.parent,true),node.name,node);}
    if(ts.isVariableDeclaration(node)){
      const list=node.parent,lexical=ts.isVariableDeclarationList(list)&&Boolean(list.flags&(ts.NodeFlags.Let|ts.NodeFlags.Const));
      declare(ts.isCatchClause(list)?list.block:nearestScope(list,lexical),node.name,node);
    }
    if(ts.isClassDeclaration(node)&&node.name)declare(nearestScope(node.parent,true),node.name,node);
  }
  const resolveDeclaration=node=>{if(!ts.isIdentifier(node))return null;for(let p=node;p;p=p.parent){const values=declarations.get(p)?.get(node.text);
    if(values)return values.size===1?[...values][0]:null;}return null;};
  for(const module of modules.values()){
    const requireName=module.parameters[2],exportsName=module.parameters[1];if(!requireName)continue;
    for(const node of module.nodes){
      if(moduleNodes.get(node)!==module)continue;
      if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name)){
        const value=unparenthesized(node.initializer);
        if(value&&ts.isCallExpression(value)&&ts.isIdentifier(value.expression)&&value.expression.text===requireName
          &&value.arguments.length===1&&ts.isNumericLiteral(value.arguments[0]))module.imports.push({localBinding:node.name.text,moduleId:value.arguments[0].text,declaration:node});
      }
      if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&ts.isIdentifier(node.expression.expression)
        &&node.expression.expression.text===requireName&&node.expression.name.text==='d'&&node.arguments.length===2
        &&directName(node.arguments[0])===exportsName&&ts.isObjectLiteralExpression(node.arguments[1])){
        for(const entry of node.arguments[1].properties){if(!ts.isPropertyAssignment(entry))continue;const local=directName(returned(entry.initializer));
          if(prop(entry.name)&&local)module.exports.push({exportName:prop(entry.name),localBinding:local});}
      }
    }
  }
  function context(node){
    const module=moduleNodes.get(node);let selected=node,localBinding=null,rootBinding=null;
    for(let current=node;current&&current!==module?.body;current=current.parent){
      if(ts.isVariableDeclaration(current)||ts.isFunctionDeclaration(current)){
        localBinding=directName(current.name);rootBinding=localBinding?.split('.')[0]??null;selected=current;break;
      }
      if(ts.isPropertyAssignment(current)||ts.isReturnStatement(current)||ts.isExpressionStatement(current))selected=current;
    }
    const position={start:selected.getStart(file),end:selected.end,syntaxKind:ts.SyntaxKind[selected.kind]};
    return {module,selected,localBinding,rootBinding,position};
  }
  const output={version:1,kind:'saved-myauto-listing-binding-analysis-v1',sourceBytes:bytes.length,sourceSha256:hash(bytes),astNodes,
    parseErrors:0,providerRequests:0,evaluatedScripts:0,responseSchemaVerified:false,diagnosticOnly:true,
    numericFunctionModules:modules.size,moduleForms,apiLiteralCount:apiNodes.length,publicApiLiterals:[],bindingContexts:[],moduleBindings:[],importedReferences:[],
    requestMappings:[],responseMappings:[],currencyEvidence:[],localCallSites:[],namedHelperBindings:[],publicListingCode:[],
    omitted:{publicApiLiterals:0,bindingContexts:0,moduleBindings:0,importedReferences:0,requestMappings:0,responseMappings:0,currencyEvidence:0,localCallSites:0,namedHelperBindings:0,publicListingCode:0},
    scalarPolicy:'structured_fields_withhold_non_enum_scalars;bounded_public_listing_code_exact',apiRequestAuthorized:false};
  let reportBytes=2500;const seen=new Map(),sectionBytes=Object.fromEntries(Object.keys(SECTION_BYTES).map(key=>[key,0])),selectedModules=new Set(),queue=[],queued=new Set();
  const add=(key,value,maximum=80)=>{const serial=JSON.stringify(value),digest=hash(serial),found=seen.get(key)??new Set();seen.set(key,found);
    if(found.has(digest))return;found.add(digest);const size=Buffer.byteLength(serial)+1;
    if(output[key].length>=maximum||reportBytes+size>REPORT_BYTES||sectionBytes[key]+size>SECTION_BYTES[key]){output.omitted[key]++;return;}
    output[key].push(value);reportBytes+=size;sectionBytes[key]+=size;};
  const describe=(node,enumNumbers=false)=>{const c=context(node);if(c.module)selectedModules.add(c.module.id);
    return {moduleId:c.module?.id??null,localBinding:c.localBinding,...c.position,expression:shape(c.selected,{enumNumbers})};};
  const enqueue=(module,localBinding,depth)=>{if(!module||!localBinding||depth>2)return;
    for(const row of module.exports)if(row.localBinding.split('.')[0]===localBinding.split('.')[0]){
      const key=module.id+':'+row.exportName;if(!queued.has(key)){queued.add(key);queue.push({module,exportName:row.exportName,depth});}
    }};
  const apiPriority=row=>/\/products(?::[^/]+)?$/.test(row.api.pathTemplate)?0:/\/products\//.test(row.api.pathTemplate)?1:/\/currency$/.test(row.api.pathTemplate)?2:3;
  apiNodes.sort((a,b)=>apiPriority(a)-apiPriority(b)||a.node.pos-b.node.pos);
  for(const {node,api,module}of apiNodes){const c=context(node);
    const literalPropertyPath=[];
    for(let current=node.parent;current&&current!==c.selected&&current!==module?.body;current=current.parent)
      if(ts.isPropertyAssignment(current))literalPropertyPath.unshift(prop(current.name)||':dynamic_key');
    add('publicApiLiterals',{...api,moduleId:module?.id??null,start:node.getStart(file),end:node.end,localBinding:c.localBinding,literalPropertyPath},128);
    add('bindingContexts',describe(node),60);enqueue(module,c.rootBinding,0);
    // Reset depth at the real expression containing the URL. A Babel
    // regenerator wrapper may be arbitrarily deep without hiding this site.
    for(let current=node.parent;current&&!fn(current);current=current.parent)if(ts.isCallExpression(current))
      add('localCallSites',{moduleId:module?.id??null,urlLiteralStart:node.getStart(file),url:api,
        start:current.getStart(file),end:current.end,expression:shape(current,{budget:{left:500}})},60);
  }
  function descendants(node){const found=[],todo=[node];while(todo.length){const value=todo.pop();found.push(value);const children=[];
    ts.forEachChild(value,child=>{children.push(child);});for(let index=children.length-1;index>=0;index--)todo.push(children[index]);}return found;}
  function listingCode(node,purpose){
    const start=node.getStart(file),end=node.end,text=code.slice(start,end),subtree=descendants(node);
    // These finite snippets come only from the already public script. Never
    // expose literal credentials or auth/account/phone implementations. Runtime
    // field references are code, not their unknown values.
    const referenceOnly=value=>Boolean(value&&(ts.isIdentifier(value)
      ||ts.isPropertyAccessExpression(value)&&referenceOnly(value.expression)
      ||ts.isElementAccessExpression(value)&&referenceOnly(value.expression)
        &&(ts.isStringLiteralLike(value.argumentExpression)||ts.isIdentifier(value.argumentExpression))));
    const forbiddenSecretProperty=subtree.some(value=>ts.isPropertyAssignment(value)
      &&/secret|password|token|authoriz|cookie|session/i.test(prop(value.name)||'')&&!referenceOnly(value.initializer));
    const forbiddenLiteral=subtree.some(value=>ts.isStringLiteralLike(value)&&(
      /PRIVATE_|secret|password|bearer\s+|access[_-]?token|authorization/i.test(value.text)
      ||/^https?:/i.test(value.text)&&!myAutoPublicApiLiteral(value.text)
      ||value.text.length>160&&!myAutoPublicApiLiteral(value.text)
      ||/^[A-Za-z0-9_-]{40,}$/.test(value.text)));
    const forbiddenCall=subtree.some(value=>ts.isCallExpression(value)&&/auth|login|logout|phone|account|password|register/i.test(directName(value.expression)||''));
    if(forbiddenSecretProperty||forbiddenLiteral||forbiddenCall||Buffer.byteLength(text)>12000){output.omitted.publicListingCode++;return;}
    add('publicListingCode',{purpose,moduleId:moduleNodes.get(node)?.id??null,start,end,offsetEncoding:'utf16_code_units',
      sourceSha256:output.sourceSha256,bytes:Buffer.byteLength(text),sha256:hash(text),publicJavaScriptOnly:true,executed:false,text},16);
  }
  for(const node of namedHelpers){const name=prop(node.name),module=moduleNodes.get(node);if(module)selectedModules.add(module.id);
    const subtree=descendants(node),calls=subtree.filter(value=>ts.isCallExpression(value)
      &&!['mark','wrap','apply','stop','abrupt'].includes(directName(value.expression)?.split('.').at(-1)))
      .filter(value=>value.arguments.length>0);
    add('namedHelperBindings',{name,moduleId:module?.id??null,start:node.getStart(file),end:node.end,callCount:calls.length,
      calls:calls.slice(0,16).map(value=>({start:value.getStart(file),end:value.end,expression:shape(value,{budget:{left:220}})})),callsTruncated:calls.length>16},12);
    listingCode(node,'public_'+name);
  }
  while(queue.length){const target=queue.shift();
    for(const module of modules.values())for(const imported of module.imports.filter(row=>row.moduleId===target.module.id)){
      for(const node of module.nodes){if(!ts.isPropertyAccessExpression(node)||directName(node.expression)!==imported.localBinding||node.name.text!==target.exportName
        ||resolveDeclaration(node.expression)!==imported.declaration)continue;
        let use=node;for(let p=node.parent;p&&p!==module.body;p=p.parent){if(ts.isCallExpression(p)){use=p;break;}if(ts.isVariableDeclaration(p)||ts.isExpressionStatement(p))break;}
        const c=context(use);selectedModules.add(module.id);
        add('importedReferences',{targetModuleId:target.module.id,targetExport:target.exportName,callerModuleId:module.id,importBinding:imported.localBinding,depth:target.depth,
          use:{start:use.getStart(file),end:use.end,expression:shape(use)},context:describe(use)},80);
        enqueue(module,c.rootBinding,target.depth+1);
      }
    }
  }
  for(const node of requestObjects){add('requestMappings',{keys:keysOf(node),moduleId:moduleNodes.get(node)?.id??null,start:node.getStart(file),end:node.end,expression:shape(node,{priority:REQUEST_KEYS})},40);
    if(keysOf(node).some(key=>['yearFrom','year_from'].includes(key)))listingCode(node,'public_request_year_mapping');}
  for(const node of responseObjects){add('responseMappings',{keys:keysOf(node),moduleId:moduleNodes.get(node)?.id??null,start:node.getStart(file),end:node.end,expression:shape(node,{priority:RESPONSE_KEYS})},40);
    if(['currentPage','lastPage','perPage','total'].every(key=>keysOf(node).includes(key)))listingCode(node,'public_response_pagination_mapping');}
  for(const node of currencyNodes.slice(0,60))add('currencyEvidence',describe(node,true),20);
  for(const id of selectedModules){const module=modules.get(id);add('moduleBindings',{moduleId:id,parameters:module.parameters,
    imports:module.imports.map(({declaration,...row})=>row),exports:module.exports},100);}
  need(Buffer.byteLength(JSON.stringify(output))<=384*1024,'report_size');return output;
}
