import {acceptsInvoiceWebReader} from './catalog-search-readers.mjs';
import {isManagementPreparationPlan,isManagementPreparationRuntime} from './management-preparation-runtime.mjs';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {validateUaeGenerationReference} from './uae-state.mjs';
import {readUaeSourceJson,validateUaeSourceRecord,validateUaeSourceIdentity,uaeSourceRoot} from './uae-contract.mjs';
import {checkedUaeSourceArchiveReceipt} from './uae-source-archive.mjs';
import {validateUaeCompleteSourceReference} from './uae-source-reuse.mjs';

const need = (ok,code) => { if (!ok) throw Error('uae_freight_' + code); };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const file = 'apps/web/lib/catalog/market-logistics.ts';
export const UAE_FREIGHT_BASE = '1d5bb7455c162a65bf06e1b20f392122badfad66';
export const UAE_FREIGHT_PRICING = '782f8ad661f1f2ba383231acf6600a404f5340f8';
export const UAE_FREIGHT_TREE = '70288738b33335f8b4bf94f39580b06f24aa116a';
export const UAE_FREIGHT_SERVING = 'd6829545060101a69b6fa49aa456016ce28e9026';
const previousServing = '54ae09a7a3a28375d9c8b2afee478f041974799b';
export const UAE_MANAGEMENT_REPAIR_MARKER = '.github/market-runs/uae-management-pricing-52146659834.json';
export const UAE_MANAGEMENT_REPAIR_OPERATION = 'reprice-uae-management-52146659834';
const restoredManagementRuntime = '6721b3804bb3d0d5d5668678f90fc0f8b518bab3';
const damaged = {generationId:'gen_uae_52146659834_1',
  manifestSha256:'28819fca79f4fb3af59c7f9de1437054d32fe42fa77d2e930623ab59899e0cea',runtimeSha:UAE_FREIGHT_PRICING};
const retained = {generationId:'gen_uae_51815805664_1',
  manifestSha256:'83ee22a2a65431c58b45ced9886aaf026d7253196624cc2e3355b828eb03b6b4',runtimeSha:restoredManagementRuntime};
const matchesReference = (value,expected) => Object.entries(expected).every(([key,expectedValue])=>value?.[key]===expectedValue);
export const isUaeManagementRepairSource = current => matchesReference(current,damaged);

export function verifyUaeManagementRepair({plan,accepted,decision}) {
  need(isManagementPreparationPlan(plan) && plan.runtimeSha===restoredManagementRuntime,'management_runtime');
  need(isUaeManagementRepairSource(accepted?.current) && matchesReference(accepted?.rollback,retained),'management_pair');
  need(decision.due===false && decision.reason==='not_due','management_source_age');
  return true;
}

export function verifyUaeManagementRepairPrices({before,after,manifest}) {
  const price="CAST(json_extract(projection_json,'$.totalRub') AS REAL)>0";
  const rows=db=>db.prepare('SELECT count(*) AS count FROM offers').get().count;
  const previous=before.prepare(`SELECT id FROM offers WHERE ${price}`).all();
  const priced=after.prepare(`SELECT count(*) AS count FROM offers WHERE ${price}`).get().count;
  const stillPriced=after.prepare(`SELECT 1 FROM offers WHERE id=? AND ${price}`);
  need(rows(before)===28169 && rows(after)===rows(before) && manifest.rows===rows(after),'management_rows');
  need(previous.length===6 && manifest.reconciliation?.pricedRows===priced && priced>previous.length
    && previous.every(({id})=>stillPriced.get(id)),'management_coverage');
  return {rows:manifest.rows,before:previous.length,after:priced,retained:previous.length};
}

// A separate one-file child of the accepted UAE producer. The site has a
// different revision, but its exact reviewed tariff must agree byte for byte.
export async function verifyUaeFreightCheckout(git) {
  const text = async args => String(await git(args));
  need((await text(['rev-list','--parents','-1',UAE_FREIGHT_PRICING])).trim() ===
    UAE_FREIGHT_PRICING + ' ' + UAE_FREIGHT_BASE,'parent');
  need((await text(['rev-parse',UAE_FREIGHT_PRICING + '^{tree}'])).trim() === UAE_FREIGHT_TREE,'tree');
  need((await text(['diff','--name-only','--no-renames',UAE_FREIGHT_BASE,UAE_FREIGHT_PRICING,'--'])).trim() === file,'scope');
  const old = await text(['show',UAE_FREIGHT_BASE + ':' + file]);
  const next = await text(['show',UAE_FREIGHT_PRICING + ':' + file]);
  need(old.split('  uae: 3_000,').length === 2 && next === old.replace('  uae: 3_000,','  uae: 4_000,')
    && next === await text(['show',UAE_FREIGHT_SERVING + ':' + file]),'amount');
}

// Only enable the new producer once the corresponding server is active. A
// later verified serving successor must keep the UAE pricing pin.
export function uaeFreightPlan(plan,verifiedChain,observed) {
  const transition = verifiedChain.indexOf(UAE_FREIGHT_SERVING);
  const active = acceptsInvoiceWebReader(verifiedChain,observed) && !verifiedChain.includes(observed)
    ? verifiedChain.length : verifiedChain.indexOf(observed);
  need(active >= 0 && plan.market === 'uae' && plan.runtimeSha === UAE_FREIGHT_BASE,'plan');
  if (transition < 0) return plan;
  need(transition > 0 && verifiedChain[transition-1] === previousServing,'chain');
  return active < transition ? plan : {...plan,runtimeSha:UAE_FREIGHT_PRICING,runtimeTree:UAE_FREIGHT_TREE};
}

export function uaeRepriceNeeded(plan,current,decision) {
  return plan.runtimeSha === UAE_FREIGHT_PRICING && current?.runtimeSha === UAE_FREIGHT_BASE
    && decision.due === false && decision.reason === 'not_due';
}

// Read only the exact source already referenced by the accepted generation.
// Its original owner may differ from the last pricing job. Its complete record
// binds the identity, time, total and page chain, including the source checksum.
export async function acceptedUaeArchive({current,storage,assertEnabled,deadlineAt,clock=Date.now}) {
  const ref = validateUaeGenerationReference(current);
  const deadline = typeof deadlineAt === 'string' ? Date.parse(deadlineAt) : deadlineAt;
  need((ref.runtimeSha === UAE_FREIGHT_BASE || isUaeManagementRepairSource(ref))
    && ref.sourceRoot && ref.sourceReceiptSha256,'accepted');
  const time = () => {
    const now = clock(), age = now - Date.parse(ref.sourceObservedAt);
    need(Number.isSafeInteger(deadline) && now < deadline && age >= 0 && age < 48*3600000,'age');
  };
  time(); need(await assertEnabled() !== false,'lease'); time();
  const raw = await storage.read(ref.sourceRoot + 'PACKED_COMPLETE.json',{deadlineAt:deadline});
  time(); need(raw instanceof Uint8Array && raw.length > 0,'archive');
  let value;
  try { value = JSON.parse(Buffer.from(raw)); } catch { throw Error('uae_freight_archive'); }
  const identity = validateUaeSourceIdentity(value?.identity);
  need(uaeSourceRoot(identity) === ref.sourceRoot,'source');
  const receipt = checkedUaeSourceArchiveReceipt(value,{identity,expectedSourceReceiptSha256:ref.sourceReceiptSha256});
  const complete = validateUaeSourceRecord(readUaeSourceJson(Buffer.from(receipt.completeJson)),identity,'complete');
  need(complete.completedAt === ref.sourceObservedAt,'time');
  return validateUaeCompleteSourceReference({version:1,kind:'uae-complete-source-reuse-v1',
    archiveReceiptSha256:sha(raw),identity,count:complete.count,pages:complete.pages});
}

// Inspect already priced rows without a second currency read. The city index
// uses the same ledger and changes only local delivery and its dependent lines.
export async function verifyUaeFreightLedger({files,manifest}) {
  const fx = JSON.parse(await readFile(files['FX_RECEIPT.json'],'utf8'));
  const usd = fx.receipt?.rates?.USD;
  need((manifest.pricingRuntimeSha === UAE_FREIGHT_PRICING || isManagementPreparationRuntime(manifest.pricingRuntimeSha))
    && fx.receipt?.market === 'uae'
    && fx.receiptSha256 === manifest.pricingReceiptSha256 && sha(JSON.stringify(fx.receipt)) === fx.receiptSha256
    && ['cbr','cbr_live'].includes(usd?.rateSource) && Number.isFinite(usd?.effectiveRate) && usd.effectiveRate > 0,'fx');
  const expectedRub = Math.round(4000 * usd.effectiveRate);
  let pricedRows = 0, customTransportRows = 0;
  const db = new DatabaseSync(files['details.sqlite'],{readOnly:true});
  try {
    for (const row of db.prepare("SELECT full_json, projection_json FROM offers WHERE json_extract(projection_json,'$.totalRub') > 0").iterate()) {
      const full = JSON.parse(row.full_json), card = JSON.parse(row.projection_json);
      const snapshot = full.calculationSnapshot, config = snapshot?.marketConfig;
      const lines = snapshot?.breakdown?.filter(line => line.id === 'logistics');
      const override = snapshot?.customsInput?.vehicleCategory === 'N1'
        && Number.isFinite(full.transportToBorderRub) && full.transportToBorderRub >= 0;
      const expected = override ? full.transportToBorderRub : expectedRub;
      need(full.totalRub === card.totalRub && config?.logisticsUsd === 4000
        && config.logisticsRub === expected && config.logisticsUsdRateRub === usd.effectiveRate
        && (lines?.length === 1 ? lines[0].amountRub === expected : expected === 0 && lines?.length === 0),'ledger');
      pricedRows++; if (override) customTransportRows++;
    }
    need(pricedRows === manifest.reconciliation.pricedRows,'rows');
  } finally { db.close(); }
  return {logisticsUsd:4000,logisticsRub:expectedRub,rateDate:usd.rateDate,rateRub:usd.effectiveRate,
    differenceAtSameRateRub:expectedRub - Math.round(3000 * usd.effectiveRate),
    pricedRows,customTransportRows,cityPriceRows:manifest.reconciliation.cityPriceRows};
}
