import {managementSavedDraft,readManagementKnowledge,type ManagementKnowledge} from './management-knowledge';
import {scenarioPath} from './saved-calculation-input';
import { createHash, randomUUID } from "node:crypto";
import { cache } from "react";
import { mutateDataJson, readDataJson } from "../data";
import type { VehicleOffer } from "./types";
import { validateCustomerParameters } from "./customer-parameters";
import type { calculateOfferWithCustomerParametersDetailed } from "./customs-pricing";
import {cleanPartialSavedDraft} from './partial-saved-calculation-input';

export type SavedCalculationResult = Extract<Awaited<ReturnType<typeof calculateOfferWithCustomerParametersDetailed>>, {ok:true}>["calculation"];
export type SavedOfferCalculation = {
  version: string; offerId: string; identity: string; savedAt: string; savedBy: string; savedByName?: string;
  draft: Record<string,string>; calculation: SavedCalculationResult;
  quoteContext?:SavedCalculationContext;
  editRevision?:number;
};
/** An editorial draft is useful before a vehicle has enough evidence for a
 * quote. Priced consumers keep using SavedOfferCalculation and its matcher. */
export type SavedOfferEdit = Omit<SavedOfferCalculation,'calculation'> & {calculation:SavedCalculationResult|null};
export type SavedCalculationContext = {
  version:1; generationId:string; calculationVersion:string; sourcePrice:number; sourceCurrency:string; editorialBodyType?:string;
};
/** A saved edit can outlive a feed refresh. Its quote belongs only to the
 * prepared source/pricing generation that was current at the explicit save. */
export function savedCalculationContext(offer:VehicleOffer):SavedCalculationContext|undefined {
  const lane=offer.market==='japan'&&offer.sourceId==='akebono_green_japan_open'?'green':offer.market;
  if(!['china','korea','uae','europe','green','georgia'].includes(lane))return;
  const key='prepared'+lane[0].toUpperCase()+lane.slice(1)+'Selection';
  const selection=(offer as any)[key];
  if(selection?.version!==1||!new RegExp('^gen_'+lane+'_[1-9]\\d*_[1-9]\\d*$').test(selection.generationId)||
    !Number.isFinite(offer.sourcePrice)||offer.sourcePrice<=0||typeof offer.sourceCurrency!=='string'||!offer.sourceCurrency)return;
  // Same pure release selection as shared-budget-prices.calculationCacheVersion;
  // importing the mutable budget pipeline would add unrelated read dependencies.
  const pinned=process.env.AVTOCENA_CALCULATION_VERSION;
  const calculationVersion=pinned&&/^[a-f0-9]{64}$/.test(pinned)?pinned:process.env.AVTOCENA_RELEASE_SHA||'budget-replay-20261009-v1';
  return {version:1,generationId:selection.generationId,calculationVersion,sourcePrice:offer.sourcePrice,sourceCurrency:offer.sourceCurrency,
    ...(offer.editorialSpecifications?.bodyType?{editorialBodyType:String(offer.bodyType||'')}: {})};
}
const fields = ["year","productionMonth","productionDay","customsCalculationDate","fuel","engineCc","powerHp","powerKw","hybridKind","power30MinKw","icePowerKw","vehicleCategory","grossVehicleWeightKg","n1IceFuel","transportToBorderRub","deliveryCity"];
/** Restore editable values without turning an unknown measurement into a fact. */
export function savedCalculationDraft(input:unknown) {
  const source = input as Record<string,unknown>;
  return Object.fromEntries(fields.map(key=>[key, typeof source?.[key] === "string" || typeof source?.[key] === "number" ? String(source[key]).trim() : ""]));
}
export function cleanSavedDraft(input: unknown) {
  const draft=savedCalculationDraft(input);
  const validated = validateCustomerParameters(draft);
  draft.deliveryCity = validated.deliveryCity || "";
  return draft;
}
export function savedOfferIdentity(offer: VehicleOffer) {
  return createHash("sha256").update(JSON.stringify([offer.id,offer.market,offer.sourceId,offer.sourceOfferId])).digest("hex");
}
function storagePath(id: string) {
  return `offer-calculations/${createHash("sha256").update(id).digest("hex")}.json`;
}
export function matchingSavedEdit(record:SavedOfferEdit|null,offer:VehicleOffer|null){
  if(!record||!offer||record.offerId!==offer.id||record.identity!==savedOfferIdentity(offer))return null;
  savedEditRevision(record);return record;
}
export function savedEditRevision(record:SavedOfferEdit|null){
 if(!record||!Object.hasOwn(record,'editRevision'))return 0;
 if(!Number.isSafeInteger(record.editRevision)||record.editRevision<1)throw Error('saved_edit_revision');
 return record.editRevision;
}
function nextEditRevision(previous:SavedOfferEdit|null){
 const revision=savedEditRevision(previous)+1;if(!Number.isSafeInteger(revision))throw Error('saved_edit_revision');return revision;
}
export function matchingSavedCalculation(record: SavedOfferEdit | null, offer: VehicleOffer | null):SavedOfferCalculation|null {
  return matchingSavedEdit(record,offer)&&record&&Number(record.calculation?.totalRub)>0 ? record as SavedOfferCalculation : null;
}
// Request-only cache: a save is visible on the very next request, never waits for a web deploy.
const readRecord = (id:string)=>readDataJson<SavedOfferEdit|null>(storagePath(id),null);
const readSavedRecord = typeof cache === "function" ? cache(readRecord) : readRecord;
export async function getSavedOfferEdit(offer:VehicleOffer){return matchingSavedEdit(await readSavedRecord(offer.id),offer);}
export async function getSavedOfferEditFresh(offer:VehicleOffer){return matchingSavedEdit(await readRecord(offer.id),offer);}
export async function getSavedOfferEditForEditor(offer:VehicleOffer){
 const record=await getSavedOfferEdit(offer);if(!record)return null;
 const priced=matchingSavedCalculation(record,offer);
 return priced?(await currentSavedCalculation(offer,priced)||{...record,calculation:null}):{...record,calculation:null};
}
export async function saveClientCalculation(offer:VehicleOffer,draft:Record<string,string>,calculation:SavedCalculationResult,userId:string,savedByName?:string) {
  const record:SavedOfferCalculation={offerId:offer.id,identity:savedOfferIdentity(offer),version:randomUUID(),savedAt:new Date().toISOString(),savedBy:userId,savedByName,draft:cleanSavedDraft(draft),calculation};
  await mutateDataJson<SavedOfferCalculation|null>(scenarioPath(offer.id,record.version),null,current=>current || record);
  return record;
}
async function currentSavedCalculation(offer:VehicleOffer,record:SavedOfferCalculation|null,keepCity=false,knowledge?:ManagementKnowledge) {
 if(!record)return null;
 const draft=keepCity?record.draft:managementSavedDraft(offer,{...record.draft,deliveryCity:""},record.savedAt,knowledge||await readManagementKnowledge(true));
 const {calculateOfferWithCustomerParametersDetailed}=await import("./customs-pricing");
 let parameters;try{parameters=validateCustomerParameters(draft);}catch{return null;}
 const fresh=await calculateOfferWithCustomerParametersDetailed(offer,parameters);
 return fresh.ok?{...record,draft,calculation:fresh.calculation}:null;
}
export async function getSavedOfferCalculation(offer: VehicleOffer, version?:string,knowledge?:ManagementKnowledge) {
  if(version){
    if(!/^[a-f0-9-]{36}$/i.test(version))return null;
    const archived=matchingSavedCalculation(await readDataJson<SavedOfferCalculation|null>(scenarioPath(offer.id,version),null),offer);
    if(archived)return currentSavedCalculation(offer,archived,true);
    const latest=matchingSavedCalculation(await readSavedRecord(offer.id),offer);
    return latest?.version===version?currentSavedCalculation(offer,latest,true):null;
  }
  const record = matchingSavedCalculation(await readSavedRecord(offer.id), offer);
  // Stored versions preserve the chosen vehicle inputs and city. Public links
  // replay those inputs with current rates/costs, without rewriting the archive.
  return currentSavedCalculation(offer,record,false,knowledge);
}
export class SavedCalculationConflict extends Error {}
export async function saveOfferDraft(offer:VehicleOffer,draft:Record<string,string>,userId:string,expectedVersion:string|null,savedByName?:string){
 const previous=matchingSavedEdit(await readRecord(offer.id),offer);
 if((previous?.version||null)!==expectedVersion)throw new SavedCalculationConflict('Карточка уже изменена другим сотрудником. Обновите страницу перед сохранением.');
 const record:SavedOfferEdit={offerId:offer.id,identity:savedOfferIdentity(offer),version:randomUUID(),editRevision:nextEditRevision(previous),savedAt:new Date().toISOString(),savedBy:userId,savedByName,draft:cleanPartialSavedDraft(draft),calculation:null};
 // Keep every issued edit addressable, including the last priced version.
 await mutateDataJson<SavedOfferEdit|null>(scenarioPath(offer.id,record.version),null,()=>record);
 if(previous&&previous.version===expectedVersion)await mutateDataJson<SavedOfferEdit|null>(scenarioPath(offer.id,previous.version),null,current=>current||previous);
 await mutateDataJson<SavedOfferEdit|null>(storagePath(offer.id),null,current=>{
  if((matchingSavedEdit(current,offer)?.version||null)!==expectedVersion)throw new SavedCalculationConflict('Карточка уже изменена другим сотрудником. Обновите страницу перед сохранением.');
  return record;
 });
 const {invalidateSavedCalculationPreview}=await import('./saved-calculation-previews');
 await invalidateSavedCalculationPreview(record,offer);
 return record;
}
export async function saveOfferCalculation(offer:VehicleOffer, draft:Record<string,string>, calculation:SavedCalculationResult, userId:string, expectedVersion:string|null, savedByName?:string) {
  const previous=matchingSavedEdit(await readRecord(offer.id),offer);
  if((previous?.version||null)!==expectedVersion)throw new SavedCalculationConflict('Карточка уже изменена другим сотрудником. Обновите страницу перед сохранением.');
  const quoteContext=savedCalculationContext(offer);
  const record:SavedOfferCalculation={offerId:offer.id,identity:savedOfferIdentity(offer),version:randomUUID(),editRevision:nextEditRevision(previous),savedAt:new Date().toISOString(),savedBy:userId,savedByName,draft:cleanSavedDraft(draft),calculation,...(quoteContext?{quoteContext}:{})};
  const {calculateOfferWithCustomerParametersDetailed} = await import("./customs-pricing");
  const publicDraft={...record.draft,deliveryCity:""};
  const publicResult=record.draft.deliveryCity ? await calculateOfferWithCustomerParametersDetailed(offer,validateCustomerParameters(publicDraft)) : {ok:true as const,calculation};
  if(!publicResult.ok)throw Error(publicResult.error);
  // Archive before publishing: every issued link has an immutable destination.
  await mutateDataJson<SavedOfferCalculation|null>(scenarioPath(offer.id,record.version),null,()=>record);
  const publicRecord={...record,draft:publicDraft,calculation:publicResult.calculation};
  if(previous && previous.version===expectedVersion)await mutateDataJson<SavedOfferEdit|null>(scenarioPath(offer.id,previous.version),null,current=>current || previous);
  await mutateDataJson<SavedOfferEdit|null>(storagePath(offer.id),null,current=>{
    if ((matchingSavedEdit(current,offer)?.version || null) !== expectedVersion) throw new SavedCalculationConflict("Карточка уже изменена другим сотрудником. Обновите страницу перед сохранением.");
    return publicRecord;
  });
  const {publishSavedCalculationPreview}=await import("./saved-calculation-previews");
  await publishSavedCalculationPreview(publicRecord,offer);
  return record;
}
