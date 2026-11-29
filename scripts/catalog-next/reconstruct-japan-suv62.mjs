// Reconstruct bytes only. No supplier/host calls, application startup or storage writes.
import {createHash, createHmac} from 'node:crypto';
import * as crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {gunzipSync} from 'node:zlib';
import {build} from 'esbuild';

export const PROFILE = Object.freeze({
  runtimeSha: 'e4a435f81adbc80c685850be587fd684e1082372',
  runtimeTree: '785121def629bbde740971e047afd83495f1340e',
  bindingReleaseSha: '83ff17075e9188dcf227c8752dc064248d5f42e0',
  indexDigest: 'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b',
  directorySqlSha256: 'b8ca04002358cc6bc7b5b07e9c660bbefc8b5cf93354f386b5c281ae0c8ec174',
  directoryCacheHash: '3ca7d59547abc601810781b28d23f2e8cd205aeafdae5890737e6c8b19440bcd',
  failedRunId: '46284942532',
  failedRuntimeSha: 'e4a435f81adbc80c685850be587fd684e1082372',
  powerQuerySha256: '5ecccf08f4189b1455e01a305e0a4d49e52bee058b8fdb2845ceef66a54f42a8',
  plainQuerySha256: '7f7b34136741cb10d915f31a7c897911d2cc043923aa38faa40a2af6c8bf7398',
  plainCacheSha256: '5bfd43524f9b1eb82c7537f4d56c4ee0820122836cae0f738ef01a55a6da5b43',
});
export const LIMIT = Object.freeze({objects: 6, totalMs: 180_000, requestMs: 30_000,
  bindingBytes: 256 * 1024, indexBytes: 256 * 1024 * 1024, editorialBytes: 8 * 1024 * 1024,
  modules: 192, moduleBytes: 2 * 1024 * 1024, sourceBytes: 8 * 1024 * 1024,
  bundleBytes: 2 * 1024 * 1024, compileMs: 5000, sqlBytes: 16 * 1024, outputBytes: 32 * 1024,
  bodyReads: 65_536});
export const OBJECTS = Object.freeze([
  Object.freeze({role: 'binding', key: `knowledge/encyclopedia/calculation-releases/${PROFILE.bindingReleaseSha}.json`, maxBytes: LIMIT.bindingBytes}),
  Object.freeze({role: 'index', key: `knowledge/encyclopedia/calculation-indexes/${PROFILE.indexDigest}.json`, maxBytes: LIMIT.indexBytes}),
  Object.freeze({role: 'editorial', key: 'catalog-editorial/current.json', maxBytes: LIMIT.editorialBytes}),
  Object.freeze({role: 'directory', key: 'catalog/partner-cache/ajes/queries/directories/completed-models-5.json', maxBytes: 256 * 1024}),
  Object.freeze({role: 'powerList', querySha256: PROFILE.powerQuerySha256, expectedObservedAt: '2026-11-29T16:53:29.144Z', maxBytes: 256 * 1024}),
  Object.freeze({role: 'plainList', querySha256: PROFILE.plainQuerySha256, expectedObservedAt: '2026-11-29T16:30:44.891Z', maxBytes: 256 * 1024}),
]);
const ERRORS = new Set(['arguments', 'runtime_pin_mismatch', 'runtime_source_changed', 'module_scope', 'module_limit',
  'query_binding_mismatch', 'saved_page_invalid', 'bundle_unavailable', 'configuration_unavailable', 'deadline', 'transport_unavailable', 'input_missing',
  'object_limit', 'encoding_invalid', 'body_invalid', 'index_binding', 'editorial_invalid',
  'directory_invalid', 'directory_input_required', 'plan_unresolved', 'compile_unavailable', 'sql_limit', 'sql_binding_mismatch', 'output_limit']);
class ReconstructionError extends Error { constructor(code, cause) { super(code, {cause}); this.code = code; } }
const need = (value, code) => { if (!value) throw new ReconstructionError(code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hash = value => createHash('sha256').update(value).digest('hex');
const exec = promisify(execFile);
const safeCode = error => error instanceof ReconstructionError && ERRORS.has(error.code) ? error.code : 'compile_unavailable';
const checkTime = (deadline, now) => need(Number.isFinite(now()) && now() < deadline, 'deadline');
const parse = bytes => {
  try { return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
  catch { throw new ReconstructionError('body_invalid'); }
};
const cancel = body => { try { void body?.cancel().catch(() => {}); } catch {} };

const ENTRY = String.raw`
import {createHash} from 'node:crypto';
import {modelKey} from './apps/web/lib/encyclopedia/calculation-index.ts';
import {ajesText,ajesCatalogQuery,ajesQuery,ajesSourceCacheSql,AjesInputError} from './apps/web/lib/catalog/ajes-query.ts';
import {buildJapanPowerCandidatePlan,resolveJapanLocalSourceSelection,resolveJapanSourceSelection} from './apps/web/lib/catalog/japan-source-selection.ts';
import {japanLiteralSourceSelectionSql,JapanSourceSelectionTooLarge} from './apps/web/lib/catalog/japan-source-selection-sql.ts';
import {buildJapanBodyCandidatePlan} from './apps/web/lib/catalog/japan-body-selection.ts';
const hash=value=>createHash('sha256').update(value).digest('hex');
const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>record(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const timestamp=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)?Date.parse(value):NaN;
export function reconstruct(input){
 const query=ajesCatalogQuery({market:'japan',page:'1',pageSize:'24',city:'Новокузнецк',powerTo:'160',yearFrom:'2008',yearTo:'2027'});
 const names={...query};delete names.page;delete names.pageSize;delete names.sort;delete names.powerFrom;delete names.powerTo;
 names.sourceModelCandidates=true;
 const directorySql=ajesQuery({...names,aggregate:'models'},input.index).sql;
 const directory=input.directory, rows=directory?.models;
 const directorySqlSha256=hash(directorySql),directoryCacheHash=hash(JSON.stringify(['japan-completed-model-directory-v1',directorySql]));
 const report={directorySqlSha256,directoryCacheHash};
 if(!Number.isFinite(input.now)||Buffer.byteLength(JSON.stringify(directory))>256*1024
  ||!exact(directory,['version','kind','policy','queryHash','observedAt','models','pages'])||directory.kind!=='ajes-completed-model-directory-v1'||directory.version!==1
  ||directory.policy!=='japan-completed-model-directory-v1'||directory.queryHash!==directoryCacheHash
  ||!Array.isArray(rows)||!rows.length||!Array.isArray(directory.pages)||directory.pages.length!==Math.floor(rows.length/500)+1
  ||rows.some(row=>!exact(row,['make','model','total'])||typeof row.make!=='string'||!row.make.trim()||typeof row.model!=='string'||!row.model.trim()
   ||!Number.isSafeInteger(row.total)||row.total<0)
  ||new Set(rows.map(row=>JSON.stringify([row.make,row.model]))).size!==rows.length)return {...report,status:'directory_invalid'};
 let oldest=Infinity,observedAt='';
 for(let i=0;i<directory.pages.length;i++){
  const page=directory.pages[i],models=rows.slice(i*500,(i+1)*500),at=timestamp(page?.observedAt);
  if(!exact(page,['page','received','observedAt','modelsSha256','queryHash'])||page.page!==i+1||page.received!==models.length||page.received!==(i===directory.pages.length-1?rows.length%500:500)
   ||page.modelsSha256!==hash(JSON.stringify(models))||page.queryHash!==hash(directorySql.replace(/ limit 0,500$/,' limit '+i*500+',500'))
   ||!Number.isFinite(at)||at>input.now||input.now-at>=7*86400000)return {...report,status:'directory_invalid'};
  if(at<oldest){oldest=at;observedAt=page.observedAt;}
 }
 if(directory.observedAt!==observedAt)return {...report,status:'directory_invalid'};
 Object.assign(report,{directoryRows:rows.length,directoryPages:directory.pages.length,directoryObservedAt:observedAt,
  directoryAgeMs:input.now-oldest,directoryContentSha256:hash(JSON.stringify(directory))});
 const power=buildJapanPowerCandidatePlan({powerTo:query.powerTo,index:input.index,editorial:input.editorial});
 const keys=new Set(power.models.map(row=>row.modelKey));
 const admitted=value=>ajesText(ajesText(value));
 const relevant=rows.filter(row=>keys.has(modelKey(admitted(row.make),admitted(row.model)))||power.ownerStepwgn
  &&/^honda$/i.test(admitted(row.make))&&/^(?:step\s*w(?:a)?g(?:o)?n|степ\s*вагон|ステップワゴン)(?:$|[\s-])/i.test(admitted(row.model)));
 const unsupported=relevant.flatMap(row=>[row.make,row.model]).filter(value=>!/^[\p{L}\p{N} .+()&/_-]{1,80}$/u.test(value)||value.trim()!==value);
 report.relevantUnsupportedNames=unsupported.length;
 report.unsupportedNameClasses={bang:0,apostrophe:0,doubleQuote:0,semicolon:0,percent:0,backslash:0,over80:0,trim:0,other:0};
 for(const value of unsupported){
  let found=false;
  for(const [key,character] of [['bang','!'],['apostrophe',"'"],['doubleQuote','"'],['semicolon',';'],['percent','%'],['backslash','\\']])
   if(value.includes(character)){report.unsupportedNameClasses[key]++;found=true;}
  if(value.length>80){report.unsupportedNameClasses.over80++;found=true;}
  if(value.trim()!==value){report.unsupportedNameClasses.trim++;found=true;}
  if(!found)report.unsupportedNameClasses.other++;
 }
 const local=resolveJapanLocalSourceSelection({power});
 const plan=resolveJapanSourceSelection({power,sourceModels:rows,directoryComplete:true});
 Object.assign(report,{localSelectionPresent:!!local.selection,powerCohorts:power.models.length,
  powerEditorialIds:power.ids.length,powerPlanComplete:power.complete,selectionPresent:!!plan.selection,
  sourcePlanComplete:plan.complete,resolvedModels:plan.selection?.power?.models.length??0,
  ownerModels:plan.selection?.power?.ownerModels.length??0});
 const allowed=new Set(['power_index_invalid','power_facts_invalid','power_fact_invalid','power_model_identity_invalid',
  'power_editorial_invalid','power_editorial_identity_invalid','power_plan_incomplete','model_cohort_invalid',
  'source_model_identity_invalid','source_model_spelling_unsupported','owner_model_spelling_unsupported',
  'source_model_directory_incomplete','source_selection_empty']);
 report.unresolved=[...new Set(plan.unresolved)].map(value=>allowed.has(value)?value:'other').sort();
 if(!local.selection)return {...report,status:'local_plan_unresolved'};
 if(!plan.selection)return {...report,status:'resolved_plan_unresolved'};
 try{
  const predicate=japanLiteralSourceSelectionSql(plan.selection,'k',1000000);
  report.literalEncodedBytes=new URLSearchParams({sql:predicate}).toString().length-4;
  report.literalBudgetEncodedBytes=4010;
 }catch(error){report.literalError=error instanceof JapanSourceSelectionTooLarge?'too_large':error instanceof AjesInputError?'invalid_query':'invalid_descriptor';}
 try{
  const compiled=ajesQuery({...query,sourceSelection:plan.selection,sourceSelectionMode:'literal',sourcePhase:'k'},input.index);
  return {...report,status:compiled.sql.includes('(1=1)')?'unbounded_predicate':'compiled',sqlSha256:hash(compiled.sql),
   sqlBytes:Buffer.byteLength(compiled.sql),encodedBytes:new URLSearchParams({sql:compiled.sql}).toString().length,
   ...bodyReconstruction(input,query,power,rows,compiled.sql)};
 }catch(error){return {...report,status:error instanceof JapanSourceSelectionTooLarge?'literal_budget_exceeded':error instanceof AjesInputError?'compiled_query_invalid':'compiler_failed'};}
}

function bodyReconstruction(input,query,power,rows,powerSql){
 const plainSql=ajesQuery(query,input.index).sql;
 const binding=(role,sql)=>{const cacheSha256=hash(ajesSourceCacheSql(sql));return {role,querySha256:hash(sql),cacheSha256,
  slot:parseInt(cacheSha256.slice(0,8),16)%128};};
 const savedPageBindings=[binding('powerList',powerSql),binding('plainList',plainSql)];
 if(!input.sourceSchemas)return {savedPageBindings};
 const reasons=new Set(['body_source_schema_unobserved','body_encyclopedia_unavailable','body_evidence_unproven',
  'body_evidence_identity_invalid','body_plan_incomplete','model_cohort_invalid','source_model_identity_invalid',
  'source_model_spelling_unsupported','source_model_directory_incomplete','source_selection_empty']);
 const safeReasons=values=>[...new Set(values)].map(value=>reasons.has(value)?value:'other').sort();
 const describe=selection=>{
  try{const value=ajesQuery({...query,sourceSelection:selection,sourceSelectionMode:'literal',sourcePhase:'k'},input.index).sql;
   return {status:value.includes('(1=1)')?'unbounded_predicate':'compiled',sqlSha256:hash(value),sqlBytes:Buffer.byteLength(value),
    encodedBytes:new URLSearchParams({sql:value}).toString().length,bodyFieldPredicate:/\bbody_type\b/i.test(value)};
  }catch(error){return {status:error instanceof JapanSourceSelectionTooLarge?'literal_budget_exceeded'
   :error instanceof AjesInputError?'compiled_query_invalid':'compiler_failed'};}
 };
 const powerKeys=new Set(power.models.map(row=>JSON.stringify([row.modelKey,row.year])));
 const directoryKeys=new Set(rows.map(row=>modelKey(ajesText(ajesText(row.make)),ajesText(ajesText(row.model)))));
 const bodyPlans=[];
 for(const [schema,observedSourceFields] of [['unobserved',undefined],['plainList',input.sourceSchemas.plainList],['powerList',input.sourceSchemas.powerList]]){
  const body=buildJapanBodyCandidatePlan({selection:'suv',index:input.index,editorial:input.editorial,observedSourceFields});
  const local=resolveJapanLocalSourceSelection({power,body});
  const resolved=resolveJapanSourceSelection({power,body,sourceModels:rows,directoryComplete:true});
  const knownKeys=new Set(body.models.map(row=>row.modelKey));
  const report={schema,observedSchemaProvided:Array.isArray(observedSourceFields),bodySourceFieldObserved:!!body.sourceBody,
   sourceBodyLabelCount:body.sourceBody?.labels.length??0,bodyCohorts:body.models.length,bodyModelKeys:knownKeys.size,
   bodyEditorialIds:body.ids.length,bodyPlanComplete:body.complete,bodyUnresolved:safeReasons(body.unresolved),
   bodyPowerCohortIntersection:body.models.filter(row=>powerKeys.has(JSON.stringify([row.modelKey,row.year]))).length,
   directoryMatchedBodyModelKeys:[...knownKeys].filter(key=>directoryKeys.has(key)).length,
   directoryMatchedBodyRows:rows.filter(row=>knownKeys.has(modelKey(ajesText(ajesText(row.make)),ajesText(ajesText(row.model))))).length,
   localSelectionPresent:!!local.selection,resolvedSelectionPresent:!!resolved.selection,
   resolvedBodyModels:resolved.selection?.body?.models.length??0,
   resolvedBodyModelYears:(resolved.selection?.body?.models??[]).reduce((total,row)=>total+row.years.length,0),
   sourcePlanComplete:resolved.complete,unresolved:safeReasons(resolved.unresolved),productionDropsBody:!body.complete};
  if(resolved.selection){
   report.knownBodyCandidate=describe(resolved.selection);
   const active={...resolved.selection};if(!body.complete)delete active.body;
   report.activeCompiler=describe(active);
  }
  bodyPlans.push(report);
 }
 const evidence=buildJapanBodyCandidatePlan({selection:'suv',index:input.index,editorial:input.editorial});
 const bodyKeys=new Set(evidence.models.map(row=>JSON.stringify([row.modelKey,row.year])));
 const savedPageCandidateCounts=Object.entries(input.pageCandidates??{}).map(([role,items])=>({role,
  sampledItems:items.length,
  sourceBodyNonEmpty:items.filter(row=>typeof row.sourceBody==='string'&&row.sourceBody.trim()!=='').length,
  bodyEvidenceCohortMatches:items.filter(row=>bodyKeys.has(JSON.stringify([modelKey(ajesText(row.make),ajesText(row.model)),row.year]))).length,
  bodyAndPowerEvidenceCohortMatches:items.filter(row=>{
   const key=JSON.stringify([modelKey(ajesText(row.make),ajesText(row.model)),row.year]);return bodyKeys.has(key)&&powerKeys.has(key);
  }).length}));
 return {savedPageBindings,bodyPlans,savedPageCandidateCounts};
}
`;
const ioStub = 'const denied=()=>{throw Error("readonly_io_denied")}; export const getDataRoot=denied; export default new Proxy({}, {get:()=>denied});';

/** Pure compiler seam: readSource returns immutable source text, never code from
 * JSON inputs. Relative imports stay within the pinned web-lib namespace. */
export async function bundleSuv62Compiler({readSource, files, deadline = Date.now() + LIMIT.totalMs, now = Date.now}) {
  need(typeof readSource === 'function' && files instanceof Set, 'module_scope');
  let modules = 0, bytes = 0;
  const cache = new Map();
  try {
    const compiled = await build({stdin: {contents: ENTRY, sourcefile: 'suv62-entry.ts', loader: 'ts'},
      bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', treeShaking: true, tsconfigRaw: {},
      plugins: [{name: 'pinned-readonly-modules', setup(b) {
        b.onResolve({filter: /.*/}, args => {
          checkTime(deadline, now);
          if (args.path === 'node:crypto') return {path: args.path, external: true};
          if (['node:fs', 'node:path', 'server-only'].includes(args.path)) return {path: args.path, namespace: 'denied-io'};
          need(args.path.startsWith('./') || args.path.startsWith('../'), 'module_scope');
          const base = args.importer ? path.posix.dirname(args.importer) : '.';
          const relative = path.posix.normalize(path.posix.join(base, args.path));
          need(relative.startsWith('apps/web/lib/') && !relative.includes('\\'), 'module_scope');
          const found = [relative, ...['.ts','.tsx','.mjs','.js','/index.ts','/index.mjs','/index.js'].map(suffix => relative + suffix)]
            .find(candidate => files.has(candidate));
          need(found, 'module_scope');
          if (found === 'apps/web/lib/data.ts') return {path: found, namespace: 'denied-io'};
          return {path: found, namespace: 'pinned-source'};
        });
        b.onLoad({filter: /.*/, namespace: 'denied-io'}, args => ({contents: args.path === 'server-only' ? '' : ioStub, loader: 'js'}));
        b.onLoad({filter: /.*/, namespace: 'pinned-source'}, async args => {
          checkTime(deadline, now);
          if (!cache.has(args.path)) {
            need(++modules <= LIMIT.modules, 'module_limit');
            const source = await readSource(args.path);
            need(typeof source === 'string' && Buffer.byteLength(source) <= LIMIT.moduleBytes, 'module_limit');
            bytes += Buffer.byteLength(source); need(bytes <= LIMIT.sourceBytes, 'module_limit'); cache.set(args.path, source);
          }
          return {contents: cache.get(args.path), loader: args.path.endsWith('.json') ? 'json'
            : args.path.endsWith('.tsx') ? 'tsx' : args.path.endsWith('.ts') ? 'ts' : 'js'};
        });
      }}]});
    checkTime(deadline, now);
    const source = compiled.outputFiles?.[0]?.text;
    need(typeof source === 'string' && Buffer.byteLength(source) <= LIMIT.bundleBytes, 'module_limit');
    // No process, network, filesystem, timers or dynamic import capability is
    // available to the pinned application helpers, including during execution.
    const module = {exports: {}};
    const context = vm.createContext({module, exports: module.exports, Buffer, URLSearchParams, TextDecoder, TextEncoder,
      require: name => { need(name === 'node:crypto', 'module_scope'); return crypto; }},
    {codeGeneration: {strings: false, wasm: false}});
    new vm.Script(source, {filename: 'pinned-suv62-compiler'}).runInContext(context, {timeout: LIMIT.compileMs});
    need(typeof module.exports.reconstruct === 'function', 'bundle_unavailable');
    return {compile(input) {
      checkTime(deadline, now); context.suv62Input = input;
      try {
        return new vm.Script('module.exports.reconstruct(suv62Input)').runInContext(context,
          {timeout: Math.max(1, Math.min(LIMIT.compileMs, deadline - now()))});
      } catch (error) { throw new ReconstructionError('compile_unavailable', error); }
      finally { delete context.suv62Input; }
    }};
  } catch (error) {
    if (error instanceof ReconstructionError) throw error;
    throw new ReconstructionError('bundle_unavailable', error);
  }
}

/** Actual source authority comes from git objects at the fixed commit. Neither
 * working-tree files, node_modules, tsconfig nor user-provided modules are loaded. */
export async function prepareSuv62Runtime(runtimeRoot, {deadline = Date.now() + LIMIT.totalMs, now = Date.now} = {}) {
  need(typeof runtimeRoot === 'string' && path.isAbsolute(runtimeRoot), 'arguments');
  const git = async args => {
    checkTime(deadline, now);
    try { return (await exec('git', ['-c', 'core.fsmonitor=false', '-C', runtimeRoot, ...args], {encoding: 'utf8',
      timeout: Math.max(1, Math.min(5000, deadline - now())), maxBuffer: LIMIT.moduleBytes,
      env: {PATH: process.env.PATH, LANG: 'C.UTF-8', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1'}})).stdout; }
    catch { throw new ReconstructionError('runtime_pin_mismatch'); }
  };
  const verify = async () => {
    const identity = (await git(['rev-parse', 'HEAD', 'HEAD^{tree}'])).trim().split('\n');
    need(identity[0] === PROFILE.runtimeSha && identity[1] === PROFILE.runtimeTree, 'runtime_pin_mismatch');
    need((await git(['status', '--porcelain', '--untracked-files=no'])).trim() === '', 'runtime_source_changed');
  };
  await verify();
  const files = new Set((await git(['ls-tree', '-r', '--name-only', PROFILE.runtimeSha, '--', 'apps/web/lib'])).trim().split('\n'));
  const compiler = await bundleSuv62Compiler({files, deadline, now,
    readSource: file => git(['show', `${PROFILE.runtimeSha}:${file}`])});
  await verify();
  return compiler;
}

export function validateSuv62Inputs(inputs, profile = PROFILE) {
  const {binding, index, editorial, directory} = inputs;
  const key = `knowledge/encyclopedia/calculation-indexes/${profile.indexDigest}.json`;
  need(object(binding) && binding.version === 1 && binding.release === profile.bindingReleaseSha
    && binding.digest === profile.indexDigest && binding.key === key, 'index_binding');
  need(object(index) && index.version === 1 && object(index.models) && index.digest === profile.indexDigest
    && hash(JSON.stringify(index.models)) === profile.indexDigest, 'index_binding');
  need(object(editorial) && typeof editorial.revision === 'string' && object(editorial.entries), 'editorial_invalid');
  need(object(directory), 'directory_invalid');
  return {index, editorial, directory};
}

const encode = value => encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const hmac = (key, value) => createHmac('sha256', key).update(value).digest();
/** Four fixed inputs, then two compiler-bound saved LIST slots. No URL/key, retries,
 * redirects, HEAD/listing, writes, provider or host transport is exposed. */
export function createSuv62Reader({environment, fetcher = globalThis.fetch, now = Date.now, deadline, counters}) {
  const access = environment?.REGCLOUD_S3_ACCESS_KEY_ID, secret = environment?.REGCLOUD_S3_SECRET_ACCESS_KEY;
  need(typeof access === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(access)
    && typeof secret === 'string' && secret.length >= 16 && secret.length <= 256, 'configuration_unavailable');
  let position = 0, pageBindings;
  const read = async role => {
    const definition = OBJECTS[position];
    const saved = definition?.querySha256 ? pageBindings?.find(row => row.role === role) : null;
    const object = definition?.querySha256 ? {...definition, key: saved?.key} : definition;
    need(object && role === object.role && typeof object.key === 'string', 'object_limit'); position++;
    checkTime(deadline, now);
    const controller = new AbortController(), duration = Math.max(1, Math.min(LIMIT.requestMs, deadline - now()));
    const timer = setTimeout(() => controller.abort(), duration);
    let response, reader, received = 0, pulls = 0, onAbort;
    const interrupted = new Promise((_, reject) => {
      onAbort = () => reject(new ReconstructionError('deadline')); controller.signal.addEventListener('abort', onAbort, {once: true});
    });
    interrupted.catch(() => {});
    const live = () => { checkTime(deadline, now); need(!controller.signal.aborted, 'deadline'); };
    try {
      const url = new URL('https://s3.regru.cloud/avtocena-staging-8120751/'
        + ('migration-staging/full-20261011/' + object.key).split('/').map(encode).join('/'));
      const stamp = new Date(now()).toISOString().replace(/[:-]|\.\d{3}/g, ''), day = stamp.slice(0, 8);
      const scope = `${day}/us-east-1/s3/aws4_request`, payload = hash('');
      const headers = {host: url.host, 'x-amz-content-sha256': payload, 'x-amz-date': stamp};
      const names = Object.keys(headers).sort(), canonicalHeaders = names.map(name => `${name}:${headers[name]}\n`).join('');
      const canonical = ['GET', url.pathname, '', canonicalHeaders, names.join(';'), payload].join('\n');
      const signing = hmac(hmac(hmac(hmac('AWS4' + secret, day), 'us-east-1'), 's3'), 'aws4_request');
      const signature = createHmac('sha256', signing).update(['AWS4-HMAC-SHA256', stamp, scope, hash(canonical)].join('\n')).digest('hex');
      headers.authorization = `AWS4-HMAC-SHA256 Credential=${access}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`;
      headers['accept-encoding'] = 'identity';
      live(); counters.objectGets++;
      response = await Promise.race([Promise.resolve(fetcher(url, {method: 'GET', headers, redirect: 'error', signal: controller.signal}))
        .then(value => { if (controller.signal.aborted) { cancel(value.body); throw new ReconstructionError('deadline'); } return value; }), interrupted]);
      live();
      if (response.status === 404 && definition.querySha256) return null;
      need(response.status !== 404, 'input_missing'); need(response.status === 200, 'transport_unavailable');
      const encoding = response.headers.get('content-encoding') || 'identity';
      need(['identity', 'gzip'].includes(encoding), 'encoding_invalid');
      const declared = response.headers.get('content-length');
      need(declared === null || /^\d{1,10}$/.test(declared) && Number(declared) > 0 && Number(declared) <= object.maxBytes, 'object_limit');
      reader = response.body?.getReader(); need(reader, 'body_invalid'); const chunks = [];
      while (true) {
        live(); need(++pulls <= LIMIT.bodyReads, 'object_limit');
        const item = await Promise.race([reader.read(), interrupted]); live(); if (item.done) break;
        need(item.value instanceof Uint8Array && received + item.value.byteLength <= object.maxBytes, 'object_limit');
        received += item.value.byteLength; chunks.push(item.value);
      }
      let body = Buffer.concat(chunks, received);
      // Node fetch may already decode Content-Encoding:gzip. Bound both the
      // streamed result and a still-compressed body's decoded size.
      if (encoding === 'gzip' && body[0] === 0x1f && body[1] === 0x8b) {
        need(declared === null || received === Number(declared), 'body_invalid');
        try { body = gunzipSync(body, {maxOutputLength: object.maxBytes}); }
        catch { throw new ReconstructionError('body_invalid'); }
      } else if (encoding === 'identity') need(declared === null || received === Number(declared), 'body_invalid');
      live(); need(body.length > 0 && body.length <= object.maxBytes, 'object_limit');
      counters.acceptedResponseBytes += received; counters.decodedBytes += body.length;
      return parse(body);
    } catch (error) {
      if (error instanceof ReconstructionError) throw error;
      throw new ReconstructionError(controller.signal.aborted ? 'deadline' : 'transport_unavailable');
    } finally {
      clearTimeout(timer); controller.signal.removeEventListener('abort', onAbort); controller.abort();
      if (reader) cancel(reader); else cancel(response?.body);
    }
  };
  read.bindSavedPages = values => {
    need(position === 4 && pageBindings === undefined, 'object_limit');
    pageBindings = checkedSuv62Bindings(values);
  };
  return read;
}

export function checkedSuv62Bindings(values, profile = PROFILE) {
  need(Array.isArray(values) && values.length === 2, 'query_binding_mismatch');
  return values.map((value, index) => {
    const definition = OBJECTS[index + 4], expected = index ? profile.plainQuerySha256 : profile.powerQuerySha256;
    need(object(value) && Object.keys(value).sort().join(',') === 'cacheSha256,querySha256,role,slot'
      && value.role === definition.role && value.querySha256 === expected && /^[a-f0-9]{64}$/.test(value.cacheSha256 ?? '')
      && (index === 0 || value.cacheSha256 === profile.plainCacheSha256)
      && value.slot === Number.parseInt(value.cacheSha256.slice(0, 8), 16) % 128, 'query_binding_mismatch');
    return Object.freeze({...value, key: `catalog/partner-cache/ajes/queries/${value.slot}.json`});
  });
}
const SOURCE_FIELDS = new Set(['ID','MARKA_NAME','MODEL_NAME','YEAR','GRADE','KUZOV','ENG_V','PRIV','KPP','TIME','PW','STATUS','COLOR',
  'BODY_TYPE','VEHICLE_CATEGORY','FUEL','AUCTION_TYPE','FINISH','START','IMAGES','EQUIP','KPP_TYPE','TOWN','SERIAL','MILEAGE',
  'AUCTION','LOT','AUCTION_DATE','RATE','MONTH','INFO']);
export function inspectSuv62SavedPage(saved, binding, {expectedObservedAt, now}) {
  const report = {role: binding.role, querySha256: binding.querySha256, cacheSha256: binding.cacheSha256, slot: binding.slot,
    expectedObservedAt, found: false, originalObservationMatched: false, schemaUsable: false, status: 'missing'};
  if (!object(saved)) return {report};
  need(saved.previous === undefined || Array.isArray(saved.previous) && saved.previous.length <= 3, 'saved_page_invalid');
  const candidates = [saved, ...(saved.previous ?? [])];
  const matches = candidates.map((value, position) => ({value, position})).filter(row => row.value?.hash === binding.cacheSha256);
  need(matches.length <= 1, 'saved_page_invalid');
  if (!matches.length) return {report};
  const {value: entry, position} = matches[0], value = entry.value;
  report.found = true; report.position = position;
  const at = Date.parse(value?.observedAt), age = now - at;
  if (!object(value) || value.schemaVersion !== 2 || value.page !== 1 || value.pageSize !== 24
    || !Number.isFinite(age) || age < 0 || typeof value.observedAt !== 'string'
    || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value.observedAt)
    || !Array.isArray(value.sourceFields) || value.sourceFields.length > 128
    || value.sourceFields.some(field => typeof field !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(field))
    || !Array.isArray(value.items) || value.items.length > 24
    || ![value.received,value.rejected].every(count => Number.isSafeInteger(count) && count >= 0 && count <= 24)
    || value.items.length + value.rejected !== value.received) return {report: {...report,status: 'invalid'}};
  const fields = [...new Set(value.sourceFields.map(field => field.toUpperCase()))].sort();
  Object.assign(report, {observedAt: value.observedAt, ageMs: age, originalObservationMatched: value.observedAt === expectedObservedAt,
    sourceFieldCount: fields.length, sourceFields: fields.filter(field => SOURCE_FIELDS.has(field)),
    unknownSourceFieldCount: fields.filter(field => !SOURCE_FIELDS.has(field)).length, bodyTypePresent: fields.includes('BODY_TYPE'),
    received: value.received, rejected: value.rejected, itemCount: value.items.length,
    status: age >= 7 * 86400000 ? 'expired' : value.observedAt === expectedObservedAt ? 'exact_observation' : 'observation_changed'});
  report.schemaUsable = report.status === 'exact_observation';
  const candidateFacts = report.schemaUsable ? value.items.filter(item => object(item)
    && typeof item.make === 'string' && item.make.length <= 160 && typeof item.model === 'string' && item.model.length <= 160
    && Number.isSafeInteger(item.year) && item.year >= 2008 && item.year <= 2027)
    .map(item => ({make: item.make, model: item.model, year: item.year,
      ...(typeof item.sourceBody === 'string' && item.sourceBody.length <= 256 ? {sourceBody: item.sourceBody} : {})})) : undefined;
  return {report, fields: report.schemaUsable ? report.sourceFields : undefined, candidateFacts};
}
export async function collectSuv62Reconstruction({readObject, compiler, deadline, now = Date.now}, profile = PROFILE) {
  const inputs = {};
  for (const {role} of OBJECTS.slice(0, 4)) { checkTime(deadline, now); inputs[role] = await readObject(role); }
  const input = validateSuv62Inputs(inputs, profile); checkTime(deadline, now);
  const result = compiler.compile({...input,now:now()}); checkTime(deadline,now);
  need(result?.directorySqlSha256 === profile.directorySqlSha256 && result?.directoryCacheHash === profile.directoryCacheHash,
    'sql_binding_mismatch');
  need(result.status === 'compiled', 'compile_unavailable');
  checkedSuv62Bindings(result.savedPageBindings, profile);
  readObject.bindSavedPages(result.savedPageBindings);
  const bindings = checkedSuv62Bindings(result.savedPageBindings, profile), savedPages = [], sourceSchemas = {}, pageCandidates = {};
  for (const [index, binding] of bindings.entries()) {
    checkTime(deadline, now);
    const inspected = inspectSuv62SavedPage(await readObject(binding.role), binding,
      {expectedObservedAt: OBJECTS[index + 4].expectedObservedAt, now: now()});
    savedPages.push(inspected.report); sourceSchemas[binding.role] = inspected.fields;
    if (inspected.candidateFacts) pageCandidates[binding.role] = inspected.candidateFacts;
  }
  const final = compiler.compile({...input,now:now(),sourceSchemas,pageCandidates}); checkTime(deadline,now);
  need(final?.status === 'compiled' && JSON.stringify(final.savedPageBindings) === JSON.stringify(result.savedPageBindings)
    && Array.isArray(final.bodyPlans) && final.bodyPlans.length === 3, 'compile_unavailable');
  return {...final, savedPages, completed: true};
}

/** Remove the only two granted secrets before git/esbuild subprocesses exist.
 * An injected environment cannot leave a real process credential behind. */
export function takeSuv62Credentials(environment) {
  const captured = {REGCLOUD_S3_ACCESS_KEY_ID: environment?.REGCLOUD_S3_ACCESS_KEY_ID,
    REGCLOUD_S3_SECRET_ACCESS_KEY: environment?.REGCLOUD_S3_SECRET_ACCESS_KEY};
  delete process.env.REGCLOUD_S3_ACCESS_KEY_ID; delete process.env.REGCLOUD_S3_SECRET_ACCESS_KEY;
  return captured;
}

export async function reconstructJapanSuv62(runtimeRoot, {environment = process.env, fetcher = globalThis.fetch, now = Date.now} = {}) {
  const report = {version: 1, kind: 'japan-suv62-reconstruction-v1', runtimeSha: PROFILE.runtimeSha,
    runtimeTree: PROFILE.runtimeTree, failedRunId:PROFILE.failedRunId, failedRuntimeSha:PROFILE.failedRuntimeSha,
    expectedDirectorySqlSha256:PROFILE.directorySqlSha256,
    completed: false, status: 'unavailable',
    attribution: 'current_saved_inputs_with_exact_list_observation_checks', historicalInputSnapshotVerified: false, supplierRootCauseEstablished: false,
    schemaEvidenceScope: 'two_already_requested_list_pages', inventoryCoverageVerified: false,
    originalRequestInputsAttested: false, observedAt:new Date(now()).toISOString(),
    queryYearRange: {from: 2008, to: 2027, attribution: 'fixed_2026_defaults_not_original_url_attestation'},
    sourceVerified: false, objectGets: 0, acceptedResponseBytes: 0, decodedBytes: 0,
    supplierRequests: 0, hostRequests: 0, storageWrites: 0, bucketListings: 0, historyReads: 0};
  const deadline = now() + LIMIT.totalMs;
  try {
    const credentials = takeSuv62Credentials(environment);
    const compiler = await prepareSuv62Runtime(runtimeRoot, {deadline, now}); report.sourceVerified = true;
    const readObject = createSuv62Reader({environment: credentials, fetcher, now, deadline, counters: report});
    Object.assign(report, await collectSuv62Reconstruction({readObject, compiler, deadline, now}, PROFILE));
  } catch (error) { report.status = safeCode(error); }
  if (Buffer.byteLength(JSON.stringify(report) + '\n') > LIMIT.outputBytes)
    return {...report, completed: false, status: 'output_limit', structure: undefined};
  return report;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    need(process.argv.length === 3, 'arguments');
    const report = await reconstructJapanSuv62(path.resolve(process.argv[2]));
    process.stdout.write(JSON.stringify(report) + '\n');
    if (!report.completed) process.exitCode = 1;
  } catch (error) { process.stdout.write(JSON.stringify({version: 1, kind: 'japan-suv62-reconstruction-v1', completed: false,
    status: safeCode(error), supplierRequests: 0, hostRequests: 0, storageWrites: 0}) + '\n'); process.exitCode = 1; }
}
