import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';

const exec = promisify(execFile), SHA = /^[a-f0-9]{64}$/, REV = /^[a-f0-9]{40}$/;
const RECEIPT = 'EUROPE_PRICING_CONTEXT.json';
const systemPath = path.dirname(process.execPath) + ':/usr/local/bin:/usr/bin:/bin';
const runtimePaths = ['apps/web/lib', 'packages', 'scripts', 'data', 'package.json', 'package-lock.json',
  'tsconfig.json', 'apps/web/package.json', 'apps/web/tsconfig.json'];
// Explicitly compare the imported calculation boundary with Git blobs as well
// as git diff: sparse checkouts can hide modified skip-worktree files from diff.
const runtimeInputs = [
  'apps/web/lib/data.ts', 'apps/web/lib/business-settings.ts', 'apps/web/lib/effective-market-settings.ts',
  'apps/web/lib/catalog/customs-pricing.ts', 'apps/web/lib/catalog/knowledge-core.ts',
  'apps/web/lib/catalog/encyclopedia-identity-data.ts', 'apps/web/lib/catalog/power-reference.ts',
  'apps/web/lib/catalog/power-knowledge.ts', 'apps/web/lib/catalog/explicit-engine-displacement.ts',
  'apps/web/lib/catalog/modification-contract.ts', 'apps/web/lib/catalog/modification-matching.ts',
  'apps/web/lib/catalog/rates.ts', 'apps/web/lib/catalog/editorial.ts',
  'apps/web/lib/catalog/live-business-pricing.ts', 'apps/web/lib/catalog/market-logistics.ts',
  'apps/web/lib/catalog/spec-normalization.ts', 'apps/web/lib/catalog/powertrain-safety.ts',
  'apps/web/lib/catalog/combustion-power-consistency.ts', 'apps/web/lib/encyclopedia/calculation-index.ts',
  'packages/engine/src/calculation/calculateAvtocena.ts', 'packages/engine/src/calculation/russiaCustomsV2.ts',
  'data/catalog/refresh-policy-v1.json', 'data/catalog/power-reference/reported-power30-precedents.json',
  'data/catalog/research/public-quote-quarantine-20260916.json',
];
const sha = value => createHash('sha256').update(value).digest('hex');
const jsonBytes = value => Buffer.from(JSON.stringify(value));
const need = (value, code) => { if (!value) throw Error('europe_context_' + code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const natural = value => Number.isSafeInteger(value) && value >= 0;
const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fixed = new Set(['markets/markets.json', 'catalog-editorial/current.json', 'knowledge/encyclopedia/calculation-v1.json']);
const collections = ['catalog/power-reference/30-minute-power', 'catalog/power-knowledge/vehicles'];

function allowed(name) {
  return fixed.has(name) || /^catalog\/vehicle-encyclopedia-v2\/(?:manifest\.json|chunks\/(?:brands|models|variants)-\d+\.json)$/.test(name)
    || /^catalog\/knowledge-core\/(?:manifest\.json|chunks\/(?:models|variants)-\d+\.json)$/.test(name)
    || collections.some(base => name === base + '.json' || name === base + '-index.json'
      || new RegExp('^' + base + '-\\d{4}(?:-[a-f0-9-]{36})?\\.json$').test(name));
}
async function exactDirectory(directory) {
  need(path.isAbsolute(directory) && path.normalize(directory) === directory && await fs.realpath(directory) === directory, 'directory');
  const info = await fs.lstat(directory); need(info.isDirectory() && !info.isSymbolicLink(), 'directory');
}
async function readStable(filename) {
  const before = await fs.lstat(filename);
  need(before.isFile() && !before.isSymbolicLink() && before.nlink === 1, 'file_type');
  const bytes = await fs.readFile(filename), after = await fs.lstat(filename);
  need(before.dev === after.dev && before.ino === after.ino && before.size === bytes.length && after.size === bytes.length
    && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs, 'file_changed');
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes)); }
  catch { throw Error('europe_context_json'); }
  return {bytes, value};
}
async function inventory(dataRoot) {
  await exactDirectory(dataRoot);
  const files = [], values = new Map();
  async function walk(directory, prefix = '') {
    const names = await fs.readdir(directory); names.sort();
    for (const name of names) {
      need(name !== '.' && name !== '..' && !name.includes('\\'), 'file_path');
      const relative = prefix + name, filename = path.join(directory, name), info = await fs.lstat(filename);
      need(!info.isSymbolicLink(), 'file_type');
      if (info.isDirectory()) await walk(filename, relative + '/');
      else {
        need(allowed(relative), 'file_scope');
        const {bytes, value} = await readStable(filename);
        files.push({file:relative, bytes:bytes.length, sha256:sha(bytes)}); values.set(relative, value);
      }
    }
  }
  await walk(dataRoot);
  return {files:files.sort((a,b) => a.file < b.file ? -1 : 1), values};
}
function valueAt(values, name) { need(values.has(name), 'required_input'); return values.get(name); }
function countChunks(values, prefix, names, schemaVersion, entityType) {
  const selected = [...values.keys()].filter(name => name.startsWith(prefix) && names.test(name.slice(prefix.length))).sort();
  need(selected.length > 0, 'knowledge_chunks');
  let count = 0;
  for (const name of selected) {
    const value = values.get(name);
    need(value?.schemaVersion === schemaVersion && value.entityType === entityType && Array.isArray(value.records), 'knowledge_chunk');
    count += value.records.length;
  }
  return count;
}
function collection(values, base) {
  const indexName = base + '-index.json', index = values.get(indexName), directory = path.posix.dirname(base);
  if (!values.has(indexName)) {
    need(Array.isArray(valueAt(values, base + '.json')), 'reference_collection');
    return {count:values.get(base + '.json').length, absent:[indexName]};
  }
  need(index?.version === 1 && index.collection === path.posix.basename(base) && natural(index.total)
    && Number.isSafeInteger(index.maxRecordsPerChunk) && index.maxRecordsPerChunk > 0 && Array.isArray(index.chunks), 'reference_index');
  let count = 0; const seen = new Set();
  for (const item of index.chunks) {
    need(object(item) && typeof item.file === 'string' && path.posix.basename(item.file) === item.file
      && !item.file.includes('\\') && natural(item.count) && !seen.has(item.file), 'reference_chunk_path');
    const name = directory + '/' + item.file;
    need(allowed(name) && (name === base + '.json' || name.startsWith(base + '-')), 'reference_chunk_path');
    const rows = valueAt(values, name); need(Array.isArray(rows) && rows.length === item.count, 'reference_chunk_count');
    seen.add(item.file); count += rows.length;
  }
  need(count === index.total, 'reference_total');
  return {count, absent:values.has(base + '.json') ? [] : [base + '.json']};
}

/** Inspect an already materialized, private local snapshot. No supplier or
 * object-storage client exists here. Missing knowledge cannot silently become
 * an empty fallback; an intentionally empty captured collection is explicit. */
export async function inspectEuropePricingInputs(directory) {
  await exactDirectory(directory);
  const {files, values} = await inventory(path.join(directory, 'data'));
  for (const name of fixed) valueAt(values, name);
  const markets = values.get('markets/markets.json'), editorial = values.get('catalog-editorial/current.json');
  need(Array.isArray(markets) && markets.length === 1 && markets[0]?.id === 'europe'
    && Array.isArray(markets[0].versions) && markets[0].versions.every(object), 'market_scope');
  need(object(editorial) && typeof editorial.revision === 'string' && object(editorial.entries)
    && Object.values(editorial.entries).every(row => object(row) && row.market === 'europe' && row.sourceId === 'mobile_de_open'), 'editorial_scope');
  const index = values.get('knowledge/encyclopedia/calculation-v1.json');
  need(index?.version === 1 && object(index.models) && SHA.test(index.digest ?? '') && sha(jsonBytes(index.models)) === index.digest, 'encyclopedia_digest');
  const root = 'catalog/vehicle-encyclopedia-v2/', manifest = valueAt(values, root + 'manifest.json');
  need(manifest?.schemaVersion === 2 && manifest.workspace === 'vehicle-encyclopedia-v2', 'identity_manifest');
  const brands = countChunks(values, root + 'chunks/', /^brands-\d+\.json$/, 2, 'brand');
  const models = countChunks(values, root + 'chunks/', /^models-\d+\.json$/, 2, 'model');
  const variants = countChunks(values, root + 'chunks/', /^variants-\d+\.json$/, 2, 'variant');
  need(manifest.collections?.brand?.records === brands && manifest.collections?.model?.records === models
    && manifest.collections?.variant?.records === variants, 'identity_counts');
  const core = valueAt(values, 'catalog/knowledge-core/manifest.json');
  need(core?.schemaVersion === 1 && core.status === 'ready' && object(core.runtimeContract) && core.runtimeContract.power30Min !== undefined, 'core_manifest');
  const compiledModels = countChunks(values, 'catalog/knowledge-core/chunks/', /^models-\d+\.json$/, 1, 'compiled_model');
  const compiledVariants = countChunks(values, 'catalog/knowledge-core/chunks/', /^variants-\d+\.json$/, 1, 'compiled_variant');
  need(core.counts?.compiledCanonicalModels === compiledModels && core.counts?.compiledSourceVariants === compiledVariants, 'core_counts');
  const certified = collection(values, collections[0]), powerKnowledge = collection(values, collections[1]);
  return {files, absentPaths:[...certified.absent, ...powerKnowledge.absent].sort(), inputsSha256:sha(jsonBytes(files)),
    encyclopediaDigest:index.digest, counts:{brands, models, variants, compiledModels, compiledVariants,
      certifiedPowerReferences:certified.count, powerKnowledge:powerKnowledge.count}};
}

function checkFx(batch, sourceObservedAt) {
  const r = batch?.receipt;
  need(object(r) && batch.receiptSha256 === sha(jsonBytes(r)) && SHA.test(batch.receiptSha256)
    && r.version === 1 && r.market === 'europe' && /^[a-f0-9-]{36}$/.test(r.runId ?? '')
    && iso(r.pricingAsOf) && iso(r.observedAt) && r.observedAt >= r.pricingAsOf
    && iso(sourceObservedAt) && sourceObservedAt <= r.pricingAsOf && object(r.rates)
    && ['EUR','USD','RUB'].every(code => Object.hasOwn(r.rates, code)), 'fx_binding');
  for (const [code, rate] of Object.entries(r.rates)) need(/^[A-Z]{3}$/.test(code) && rate?.currency === code
    && ['cbr','cbr_live'].includes(rate.rateSource) && /^\d{4}-\d{2}-\d{2}$/.test(rate.rateDate ?? '')
    && Number.isFinite(Date.parse(rate.rateDate))
    && [rate.cbrRate, rate.nominal, rate.effectiveRate].every(n => typeof n === 'number' && Number.isFinite(n) && n > 0)
    && rate.effectiveRate === rate.cbrRate / rate.nominal && (code !== 'RUB' || rate.effectiveRate === 1), 'fx_rate');
}
async function checkedRuntime(runtimeRoot, expectedSha, expectedTree) {
  await exactDirectory(runtimeRoot); need(REV.test(expectedSha ?? '') && REV.test(expectedTree ?? ''), 'runtime_binding');
  const git = async args => {
    try { return (await exec('/usr/bin/git', ['--no-optional-locks', ...args], {cwd:runtimeRoot,
      env:{PATH:systemPath, GIT_TERMINAL_PROMPT:'0'}, timeout:60000, maxBuffer:32*1024**2})).stdout; }
    catch { throw Error('europe_context_runtime_source'); }
  };
  need((await git(['rev-parse','HEAD'])).trim() === expectedSha && (await git(['rev-parse','HEAD^{tree}'])).trim() === expectedTree, 'runtime_binding');
  await git(['diff','--quiet','--no-ext-diff','HEAD','--', ...runtimePaths]);
  need((await git(['ls-files','--others','--exclude-standard','--', ...runtimePaths])).trim() === '', 'runtime_untracked');
  const inputs = [];
  for (const file of runtimeInputs) {
    const original = Buffer.from(await git(['show',expectedSha + ':' + file]));
    const filename = path.join(runtimeRoot,file), info = await fs.lstat(filename);
    need(info.isFile() && !info.isSymbolicLink() && await fs.realpath(filename) === filename, 'runtime_file');
    const actual = await fs.readFile(filename);
    need(actual.equals(original), 'runtime_file_changed');
    inputs.push({file,bytes:actual.length,sha256:sha(actual)});
  }
  return inputs;
}

/** Seal, without changing any captured input. Caller supplies the saved source
 * observation and an already captured official Europe FX receipt. Selection
 * years and the future release profile are deliberately outside this layer. */
export async function sealEuropePricingContext({directory, runtimeRoot, runtimeSha, runtimeTree, sourceObservedAt, fxBatch}) {
  need(directory !== runtimeRoot && !directory.startsWith(runtimeRoot + path.sep), 'workspace_scope');
  checkFx(fxBatch, sourceObservedAt);
  const importedFiles = await checkedRuntime(runtimeRoot, runtimeSha, runtimeTree);
  const first = await inspectEuropePricingInputs(directory), second = await inspectEuropePricingInputs(directory);
  need(same(first, second), 'inputs_changed');
  const receipt = {version:1, kind:'europe-pricing-context-v1', market:'europe', runtimeSha, runtimeTree,
    sourceObservedAt, pricingAsOf:fxBatch.receipt.pricingAsOf, fxBatch:structuredClone(fxBatch),
    calculationPath:'calculateOfferWithRussiaCustoms', knowledgePath:'knowledge-core+certified-power+power-knowledge',
    runtimeInputs:importedFiles, ...first};
  const bytes = jsonBytes(receipt);
  await fs.writeFile(path.join(directory, RECEIPT), bytes, {flag:'wx', mode:0o600});
  return {receipt, receiptSha256:sha(bytes)};
}

export async function openEuropePricingContext({directory, runtimeRoot, expectedReceiptSha256}) {
  await exactDirectory(directory); need(SHA.test(expectedReceiptSha256 ?? ''), 'receipt_digest');
  const {bytes, value:receipt} = await readStable(path.join(directory, RECEIPT));
  need(sha(bytes) === expectedReceiptSha256 && receipt?.version === 1 && receipt.kind === 'europe-pricing-context-v1'
    && receipt.market === 'europe' && receipt.calculationPath === 'calculateOfferWithRussiaCustoms'
    && receipt.knowledgePath === 'knowledge-core+certified-power+power-knowledge', 'receipt_binding');
  checkFx(receipt.fxBatch, receipt.sourceObservedAt);
  need(receipt.pricingAsOf === receipt.fxBatch.receipt.pricingAsOf, 'fx_binding');
  need(same(await checkedRuntime(runtimeRoot, receipt.runtimeSha, receipt.runtimeTree), receipt.runtimeInputs), 'runtime_inputs');
  const inputs = await inspectEuropePricingInputs(directory);
  for (const key of Object.keys(inputs)) need(same(inputs[key], receipt[key]), 'inputs_changed');
  return {receipt, receiptSha256:expectedReceiptSha256};
}

/** One caller-sized batch in a fresh process. No inherited credentials, CWD or
 * data caches; no global inventory limit. The future generation worker can use
 * the same context once for its stream. This boundary does not capture data. */
export async function runEuropePricingContextBatch({directory, runtimeRoot, expectedReceiptSha256, offers, timeoutMs = 120000}) {
  need(Array.isArray(offers) && offers.length > 0 && Number.isSafeInteger(timeoutMs) && timeoutMs > 0, 'batch_arguments');
  const {receipt} = await openEuropePricingContext({directory, runtimeRoot, expectedReceiptSha256});
  const loader = createRequire(path.join(runtimeRoot, 'package.json')).resolve('tsx');
  const worker = fileURLToPath(new URL('./europe-pricing-context-worker.mjs', import.meta.url));
  const input = jsonBytes({version:1, directory, runtimeRoot, expectedReceiptSha256, offers});
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', pathToFileURL(loader).href, worker], {cwd:directory,
      env:{PATH:systemPath, JSON_STORAGE_DRIVER:'local', CATALOG_LIVE_RATE_DISABLED:'1', NODE_ENV:'production', TZ:'UTC'},
      stdio:['pipe','pipe','pipe']});
    const chunks = []; let timedOut = false, killTimer;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM');
      killTimer = setTimeout(() => child.kill('SIGKILL'), 1000); killTimer.unref(); }, timeoutMs);
    child.stdout.on('data', chunk => chunks.push(chunk)); child.stderr.resume();
    child.on('error', () => { clearTimeout(timer); clearTimeout(killTimer); reject(Error('europe_context_worker_start')); });
    child.stdin.on('error', () => {}); child.stdin.end(input);
    child.on('close', code => {
      clearTimeout(timer); clearTimeout(killTimer);
      if (timedOut) return reject(Error('europe_context_worker_timeout'));
      let output; try { output = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return reject(Error('europe_context_worker_protocol')); }
      if (code !== 0 || output?.completed !== true) {
        const safe = /^europe_context_[a-z_]{1,64}$/.test(output?.errorCode ?? '') ? output.errorCode : 'europe_context_worker_failed';
        return reject(Error(safe));
      }
      resolve(output);
    });
  });
  await openEuropePricingContext({directory, runtimeRoot, expectedReceiptSha256});
  need(result?.kind === 'europe-pricing-batch-v1' && result.market === 'europe' && result.contextReceiptSha256 === expectedReceiptSha256
    && result.runtimeSha === receipt.runtimeSha && result.sourceObservedAt === receipt.sourceObservedAt && result.pricingAsOf === receipt.pricingAsOf
    && result.networkAttempts === 0 && result.storageWrites === 0 && result.unsealedReads === 0
    && Array.isArray(result.offers) && result.offers.length === offers.length, 'worker_result');
  return result;
}
