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
  runtimeSha: '695385b1612ec5c0d37769b96e9874c4b324d3e8',
  runtimeTree: '00151825c92ec1c706b55c8989ec926bcf3b650c',
  bindingReleaseSha: '83ff17075e9188dcf227c8752dc064248d5f42e0',
  indexDigest: 'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b',
  directorySqlSha256: 'b8ca04002358cc6bc7b5b07e9c660bbefc8b5cf93354f386b5c281ae0c8ec174',
  directoryCacheHash: '3ca7d59547abc601810781b28d23f2e8cd205aeafdae5890737e6c8b19440bcd',
  failedRunId: '46284942532',
  failedRuntimeSha: 'e4a435f81adbc80c685850be587fd684e1082372',
});
export const LIMIT = Object.freeze({objects: 4, totalMs: 120_000, requestMs: 30_000,
  bindingBytes: 256 * 1024, indexBytes: 256 * 1024 * 1024, editorialBytes: 8 * 1024 * 1024,
  modules: 192, moduleBytes: 2 * 1024 * 1024, sourceBytes: 8 * 1024 * 1024,
  bundleBytes: 2 * 1024 * 1024, compileMs: 5000, sqlBytes: 16 * 1024, outputBytes: 32 * 1024,
  bodyReads: 65_536});
export const OBJECTS = Object.freeze([
  Object.freeze({role: 'binding', key: `knowledge/encyclopedia/calculation-releases/${PROFILE.bindingReleaseSha}.json`, maxBytes: LIMIT.bindingBytes}),
  Object.freeze({role: 'index', key: `knowledge/encyclopedia/calculation-indexes/${PROFILE.indexDigest}.json`, maxBytes: LIMIT.indexBytes}),
  Object.freeze({role: 'editorial', key: 'catalog-editorial/current.json', maxBytes: LIMIT.editorialBytes}),
  Object.freeze({role: 'directory', key: 'catalog/partner-cache/ajes/queries/directories/completed-models-5.json', maxBytes: 256 * 1024}),
]);
const ERRORS = new Set(['arguments', 'runtime_pin_mismatch', 'runtime_source_changed', 'module_scope', 'module_limit',
  'bundle_unavailable', 'configuration_unavailable', 'deadline', 'transport_unavailable', 'input_missing',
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
import {ajesText,ajesCatalogQuery,ajesQuery,AjesInputError} from './apps/web/lib/catalog/ajes-query.ts';
import {buildJapanPowerCandidatePlan,resolveJapanLocalSourceSelection,resolveJapanSourceSelection} from './apps/web/lib/catalog/japan-source-selection.ts';
import {buildJapanBodyCandidatePlan} from './apps/web/lib/catalog/japan-body-selection.ts';
import {japanLiteralSourceSelectionSql,japanBodyPrioritySql,JapanSourceSelectionTooLarge} from './apps/web/lib/catalog/japan-source-selection-sql.ts';
const hash=value=>createHash('sha256').update(value).digest('hex');
const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>record(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const timestamp=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)?Date.parse(value):NaN;
const encoded=value=>new URLSearchParams({sql:value}).toString().length;
const wherePart=(sql,kind='list')=>{const start=sql.indexOf(' where ')+7,end=kind==='count'?-1:sql.lastIndexOf(' order by ');return sql.slice(start,end>=start?end:sql.length);};
function bodyPriorityScenarios(input,query,power,rows){
 const body=buildJapanBodyCandidatePlan({selection:'suv',index:input.index,editorial:input.editorial,observedSourceFields:undefined,yearFrom:query.yearFrom,yearTo:query.yearTo});
 const combined=resolveJapanSourceSelection({power,body,sourceModels:rows,directoryComplete:true});
 const years=[...new Set(body.models.map(row=>row.year))].sort((a,b)=>a-b);
 const report={bodyType:'suv',observedSourceFieldsRead:false,sourceSchemaAssumption:'undefined',
  historicalInputSnapshotVerified:false,bodyPlanComplete:body.complete,bodyCohorts:body.models.length,
  bodyEditorialIds:body.ids.length,bodyAnnualYearCount:years.length,
  bodyAnnualYearMinimum:years.length?years[0]:null,bodyAnnualYearMaximum:years.length?years.at(-1):null,
  combinedSelectionPresent:!!combined.selection,combinedSourcePlanComplete:combined.complete,
  priorityOnly:true,membershipBodyNarrowing:false,wholeQueryEncodedLimit:6000};
 const allowed=new Set(['body_encyclopedia_unavailable','body_evidence_unproven','body_evidence_identity_invalid',
  'body_editorial_invalid','body_editorial_identity_invalid','body_source_schema_unobserved','body_reference_registry_invalid',
  'body_plan_incomplete','source_model_identity_invalid','source_model_spelling_unsupported',
  'source_model_directory_incomplete','source_selection_empty','model_cohort_invalid']);
 report.unresolved=[...new Set(combined.unresolved)].map(value=>allowed.has(value)?value:'other').sort();
 if(!combined.selection?.body||body.complete)return {...report,status:'body_priority_branch_unavailable'};
 const priority={version:1,models:[...new Set(combined.selection.body.models.map(row=>row.model))].sort(),
  ids:[...new Set(combined.selection.body.ids)].sort()};
 const selection={...combined.selection};delete selection.body;
 Object.assign(report,{priorityModelNames:priority.models.length,priorityEditorialIds:priority.ids.length,
  membershipDescriptorSha256:hash(JSON.stringify(selection)),priorityDescriptorSha256:hash(JSON.stringify(priority))});
 try{report.priorityPredicateEncodedValueBytes=encoded(japanBodyPrioritySql(priority))-4;}
 catch{return {...report,status:'priority_compile_failed'};}
 const cases=[];
 for(const phase of ['k','u']){
  const base={...query,sourceSelection:selection,sourceSelectionMode:'literal',sourcePhase:phase};
  let baseWhereSha256;
  try{baseWhereSha256=hash(wherePart(ajesQuery(base,input.index).sql));}catch{return {...report,status:'baseline_compile_failed'};}
  for(const spec of [
   {name:'default_list',options:{},priority:true},
   {name:'default_count_identity',options:{aggregate:'count',countIdentity:true},priority:true},
   {name:'default_maximum_continuation',options:{page:1000000,pageSize:48},priority:true},
   {name:'price_ascending_control',options:{sort:'totalRub'},priority:false},
   {name:'price_descending_control',options:{sort:'totalRubDesc'},priority:false},
  ]){
   const row={phase,case:spec.name,priorityRequested:spec.priority};
   try{
    const compiled=ajesQuery({...base,...spec.options,...(spec.priority?{sourceBodyPriority:priority}:{})},input.index);
    const bytes=encoded(compiled.sql),whereSha256=hash(wherePart(compiled.sql,compiled.kind));
    const priorityOrderPresent=compiled.sql.includes(' order by case when ');
    Object.assign(row,{status:'compiled',containsConstantTruePredicate:compiled.sql.includes('(1=1)'),kind:compiled.kind,
     priorityOrderPresent,priorityExpectationMatched:compiled.kind==='count'?!priorityOrderPresent:priorityOrderPresent===spec.priority,
     sqlSha256:hash(compiled.sql),sqlBytes:Buffer.byteLength(compiled.sql),encodedComponentBytes:bytes,
     encodedValueBytes:bytes-4,remainingEncodedBytes:6000-bytes,fitsWholeQueryLimit:bytes<=6000,
     whereSha256,whereUnchangedVersusPowerBaseline:whereSha256===baseWhereSha256});
   }catch(error){row.status=error instanceof JapanSourceSelectionTooLarge?'literal_budget_exceeded':error instanceof AjesInputError?'compiled_query_invalid':'compiler_failed';}
   cases.push(row);
  }
 }
 const allCasesCompiledWithinBudget=cases.every(row=>row.status==='compiled'&&row.fitsWholeQueryLimit&&row.priorityExpectationMatched);
 const membershipWhereUnchanged=cases.every(row=>row.whereUnchangedVersusPowerBaseline===true);
 return {...report,status:!allCasesCompiledWithinBudget?'case_not_compiled_within_budget':!membershipWhereUnchanged?'membership_mismatch':'compiled',
  allCasesCompiledWithinBudget,membershipWhereUnchanged,cases};
}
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
 report.bodyPriority=bodyPriorityScenarios(input,query,power,rows);
 try{
  const predicate=japanLiteralSourceSelectionSql(plan.selection,'k',1000000);
  report.literalEncodedBytes=new URLSearchParams({sql:predicate}).toString().length-4;
  report.literalBudgetEncodedBytes=4010;
 }catch(error){report.literalError=error instanceof JapanSourceSelectionTooLarge?'too_large':error instanceof AjesInputError?'invalid_query':'invalid_descriptor';}
 try{
  const compiled=ajesQuery({...query,sourceSelection:plan.selection,sourceSelectionMode:'literal',sourcePhase:'k'},input.index);
  return {...report,status:compiled.sql.includes('(1=1)')?'unbounded_predicate':report.bodyPriority.status==='compiled'?'compiled':'body_priority_unresolved',sqlSha256:hash(compiled.sql),
   sqlBytes:Buffer.byteLength(compiled.sql),encodedBytes:new URLSearchParams({sql:compiled.sql}).toString().length};
 }catch(error){return {...report,status:error instanceof JapanSourceSelectionTooLarge?'literal_budget_exceeded':error instanceof AjesInputError?'compiled_query_invalid':'compiler_failed'};}
}
`;
const ioStub = 'const denied=()=>{throw Error("readonly_io_denied")}; export const getDataRoot=denied; export default new Proxy({}, {get:()=>denied});';

/** Pure compiler seam: readSource returns immutable source text, never code from
 * JSON inputs. Relative imports stay within the pinned web-lib namespace. */
export async function bundlePower61Compiler({readSource, files, deadline = Date.now() + LIMIT.totalMs, now = Date.now}) {
  need(typeof readSource === 'function' && files instanceof Set, 'module_scope');
  let modules = 0, bytes = 0;
  const cache = new Map();
  try {
    const compiled = await build({stdin: {contents: ENTRY, sourcefile: 'power61-entry.ts', loader: 'ts'},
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
    const context = vm.createContext({module, exports: module.exports, Buffer, URL, URLSearchParams, TextDecoder, TextEncoder,
      require: name => { need(name === 'node:crypto', 'module_scope'); return crypto; }},
    {codeGeneration: {strings: false, wasm: false}});
    new vm.Script(source, {filename: 'pinned-power61-compiler'}).runInContext(context, {timeout: LIMIT.compileMs});
    need(typeof module.exports.reconstruct === 'function', 'bundle_unavailable');
    return {compile(input) {
      checkTime(deadline, now); context.power61Input = input;
      try {
        return new vm.Script('module.exports.reconstruct(power61Input)').runInContext(context,
          {timeout: Math.max(1, Math.min(LIMIT.compileMs, deadline - now()))});
      } catch (error) { throw new ReconstructionError('compile_unavailable', error); }
      finally { delete context.power61Input; }
    }};
  } catch (error) {
    if (error instanceof ReconstructionError) throw error;
    throw new ReconstructionError('bundle_unavailable', error);
  }
}

/** Actual source authority comes from git objects at the fixed commit. Neither
 * working-tree files, node_modules, tsconfig nor user-provided modules are loaded. */
export async function preparePower61Runtime(runtimeRoot, {deadline = Date.now() + LIMIT.totalMs, now = Date.now} = {}) {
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
  const compiler = await bundlePower61Compiler({files, deadline, now,
    readSource: file => git(['show', `${PROFILE.runtimeSha}:${file}`])});
  await verify();
  return compiler;
}

export function validatePower61Inputs(inputs, profile = PROFILE) {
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
/** Exactly four fixed GET capabilities. No caller-supplied URL/key, retries,
 * redirects, HEAD/listing, writes, provider or host transport is exposed. */
export function createPower61Reader({environment, fetcher = globalThis.fetch, now = Date.now, deadline, counters}) {
  const access = environment?.REGCLOUD_S3_ACCESS_KEY_ID, secret = environment?.REGCLOUD_S3_SECRET_ACCESS_KEY;
  need(typeof access === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(access)
    && typeof secret === 'string' && secret.length >= 16 && secret.length <= 256, 'configuration_unavailable');
  let position = 0;
  return async role => {
    const object = OBJECTS[position];
    need(object && role === object.role, 'object_limit'); position++;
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
      live(); need(response.status !== 404, 'input_missing'); need(response.status === 200, 'transport_unavailable');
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
}

export async function collectPower61Reconstruction({readObject, compiler, deadline, now = Date.now}, profile = PROFILE) {
  const inputs = {};
  for (const {role} of OBJECTS) { checkTime(deadline, now); inputs[role] = await readObject(role); }
  const input = validatePower61Inputs(inputs, profile); checkTime(deadline, now);
  const result = compiler.compile({...input,now:now()}); checkTime(deadline,now);
  need(result?.directorySqlSha256===profile.directorySqlSha256 && result?.directoryCacheHash===profile.directoryCacheHash,'sql_binding_mismatch');
  const statuses=new Set(['directory_invalid','local_plan_unresolved','resolved_plan_unresolved','literal_budget_exceeded',
    'compiled_query_invalid','compiler_failed','compiled','unbounded_predicate','body_priority_unresolved']);
  need(statuses.has(result.status),'compile_unavailable');
  // The sandboxed compiler itself constructs this fixed scalar/count projection.
  // No source names, SQL, editorial fields or private input objects are returned.
  return {...result,completed:!['directory_invalid','compiler_failed'].includes(result.status)};
}

/** Remove the only two granted secrets before git/esbuild subprocesses exist.
 * An injected environment cannot leave a real process credential behind. */
export function takePower61Credentials(environment) {
  const captured = {REGCLOUD_S3_ACCESS_KEY_ID: environment?.REGCLOUD_S3_ACCESS_KEY_ID,
    REGCLOUD_S3_SECRET_ACCESS_KEY: environment?.REGCLOUD_S3_SECRET_ACCESS_KEY};
  delete process.env.REGCLOUD_S3_ACCESS_KEY_ID; delete process.env.REGCLOUD_S3_SECRET_ACCESS_KEY;
  return captured;
}

export async function reconstructJapanPower61(runtimeRoot, {environment = process.env, fetcher = globalThis.fetch, now = Date.now} = {}) {
  const report = {version: 1, kind: 'japan-power61-reconstruction-v1', runtimeSha: PROFILE.runtimeSha,
    runtimeTree: PROFILE.runtimeTree, failedRunId:PROFILE.failedRunId, failedRuntimeSha:PROFILE.failedRuntimeSha,
    expectedDirectorySqlSha256:PROFILE.directorySqlSha256,
    completed: false, status: 'unavailable',
    attribution: 'current_saved_inputs_for_candidate_body_priority', historicalInputSnapshotVerified: false, supplierRootCauseEstablished: false,
    originalRequestInputsAttested: false, observedAt:new Date(now()).toISOString(),
    queryScenario:{body:'suv',powerTo:160,sourceSchemaAssumption:'undefined',observedSourceFieldsRead:false},
    queryYearRange: {from: 2008, to: 2027, attribution: 'fixed_2026_defaults_not_original_url_attestation'},
    sourceVerified: false, objectGets: 0, acceptedResponseBytes: 0, decodedBytes: 0,
    supplierRequests: 0, hostRequests: 0, storageWrites: 0, bucketListings: 0, historyReads: 0};
  const deadline = now() + LIMIT.totalMs;
  try {
    const credentials = takePower61Credentials(environment);
    const compiler = await preparePower61Runtime(runtimeRoot, {deadline, now}); report.sourceVerified = true;
    const readObject = createPower61Reader({environment: credentials, fetcher, now, deadline, counters: report});
    Object.assign(report, await collectPower61Reconstruction({readObject, compiler, deadline, now}, PROFILE));
  } catch (error) { report.status = safeCode(error); }
  if (Buffer.byteLength(JSON.stringify(report) + '\n') > LIMIT.outputBytes)
    return {...report, completed: false, status: 'output_limit', structure: undefined};
  return report;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    need(process.argv.length === 3, 'arguments');
    const report = await reconstructJapanPower61(path.resolve(process.argv[2]));
    process.stdout.write(JSON.stringify(report) + '\n');
    if (!report.completed) process.exitCode = 1;
  } catch (error) { process.stdout.write(JSON.stringify({version: 1, kind: 'japan-power61-reconstruction-v1', completed: false,
    status: safeCode(error), supplierRequests: 0, hostRequests: 0, storageWrites: 0}) + '\n'); process.exitCode = 1; }
}
