import 'server-only';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash,AJES_CENSUS_PREDICATE_VERSION} from './ajes-census';
import {ajesClient} from './ajes-runtime';
import {ajesPowerEvidenceEpoch} from './ajes-filtered-page';
import type {AjesPublicEvidenceSnapshot} from './ajes-public';
import {AJES_CENSUS_REQUIRED_FIELDS,ajesCatalogQuery,ajesQuery,type AjesQuery} from './ajes-query';
import {collectAwdGroups} from './japan-awd-engine';
import {createFilteredDriveObservation} from './japan-awd-filtered';
import {createNationalDriveObservation} from './japan-awd-observation';
import {createJapanAwdRenewal} from './japan-awd-renewal';
import {readCatalogEditorialFresh} from './editorial';
import {readCalculationIndex} from '../encyclopedia/calculation-index';
import {withAjesPageSettings} from './ajes-settings';
import {createHash} from 'node:crypto';
import {getJsonStorage} from '../data';
import {createJapanAwdPersistence} from './japan-awd-persistence';
import {AJES_DRIVE_DICTIONARY_VERSION} from './ajes-drive-dictionary';
import {AJES_SOURCE_COUNT_PREDICATE_VERSION} from './ajes-source-count';
import {additionalChassisRisks} from '../encyclopedia/shared-chassis-drive';
import chassisRevision from '../encyclopedia/shared-chassis-revision.json';
export type {AjesDriveSummary} from './japan-awd-observation';

const renewalHost=globalThis as typeof globalThis&{__acJapanAwdRenewalV1?:ReturnType<typeof createJapanAwdRenewal>};
const renewal=renewalHost.__acJapanAwdRenewalV1??=createJapanAwdRenewal();
async function currentEpoch(){
 const editorial=await readCatalogEditorialFresh();
 return ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,
  editorialRevision:editorial.revision,calculationDigest:readCalculationIndex()?.digest??null});
}
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const policyHash=hash([AJES_DRIVE_DICTIONARY_VERSION,AJES_CENSUS_PREDICATE_VERSION,AJES_SOURCE_COUNT_PREDICATE_VERSION]);
const chassisHashes=new WeakMap<NonNullable<AjesPublicEvidenceSnapshot['calculationIndex']>,string>();
const persistence=createJapanAwdPersistence<AjesPublicEvidenceSnapshot>({
 storage:getJsonStorage,
 authority(snapshot){
  const index=snapshot.calculationIndex;
  if(!index||!/^([a-f0-9]{64})$/.test(index.digest)||!/^([a-f0-9]{64})$/.test(index.manifestDigest)
   ||!/^([a-f0-9]{64})$/.test(chassisRevision.sha256))return null;
  // Prepared chassis conflicts live outside models.digest. Bind the actual
  // loaded risks as well as the reviewed manifest and bundled revision.
  let chassisHash=chassisHashes.get(index);
  if(!chassisHash){
   const risks=additionalChassisRisks(index).map(row=>[row.make,row.model,row.year,row.chassis,row.drive??null])
    .sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
   chassisHash=hash([index.manifestDigest,chassisRevision.sha256,risks]);chassisHashes.set(index,chassisHash);
  }
  return {policyHash,chassisHash};
 },
 async isCurrent(epoch){
  if(!renewal.current(epoch))return false;
  const checked=await currentEpoch();if(!renewal.current(epoch))return false;
  if(checked!==epoch){renewal.useEpoch(checked);return false;}return true;
 },
});

// Next builds page and JSON handlers in separate bundles. Their count,
// cooldown and in-flight work must be shared inside this serving process.
// Each read still checks the current release, editorial and index epoch.
const createNational=()=>createNationalDriveObservation<AjesPublicEvidenceSnapshot>({
 renewal,persistence:persistence.national,
 normalize:ajesRequestedCountQuery,requestedHash:ajesRequestedCountQueryHash,
 source(){
  const q=ajesQuery({table:'stats',aggregate:'count'});
  const recent=ajesClient.peekScalar(q.sql);
  return recent&&!recent.partial&&!recent.stale&&!recent.upperBound?recent.total:undefined;
 },
 observe:(epoch,snapshot,ip,automatic)=>observe(epoch,snapshot,ip,{table:'stats',drive:'awd'},undefined,automatic),
});
type Params=Record<string,unknown>;
async function observe(epoch:string,snapshot:AjesPublicEvidenceSnapshot,ip:string,query:AjesQuery,filters?:Params,automatic=false){
 const run=async()=>{
  if(!snapshot.calculationIndex?.digest)return null;
  const assertCurrent=async()=>{
   if(!renewal.current(epoch))throw Error('japan_drive_revision');
   // Detached timers can inherit a request's editorial context. Renewal must
   // fence against current authority, never that captured context or its date.
   const check=await currentEpoch();
   if(!renewal.current(epoch))throw Error('japan_drive_revision');
   if(check!==epoch){renewal.useEpoch(check);throw Error('japan_drive_revision');}
  };
  await assertCurrent();
  // Ordinary LIST schema only. Aggregate queries never warm or enumerate lots.
  let known=false;
  const checks:AjesQuery[]=[48,24].map(pageSize=>({table:'stats',drive:'awd',page:1,pageSize}));
  if(filters)checks.push({...query,page:1,pageSize:query.drive?48:24});
  for(const schemaQuery of checks){
   const fields=await ajesClient.readSavedSourceFields(schemaQuery);
   if(!fields)continue;
   if(['BODY_TYPE','VEHICLE_CATEGORY','FUEL'].some(k=>fields.includes(k)))return null;
   if(['ID','FINISH','AUCTION_TYPE',...AJES_CENSUS_REQUIRED_FIELDS].every(k=>fields.includes(k)))known=true;
  }
  if(!known)return null;
  return collectAwdGroups({query,filters,snapshot,assertCurrent,
   read:program=>{
    if(!renewal.current(epoch))throw Error('japan_drive_revision');
    return ajesClient.readGroupedCount(program,ip);
   }});
 };
 // A pass re-reads credentials in its own bounded scope and releases them on
 // completion. The original request IP and all native supplier guards remain.
 return automatic?withAjesPageSettings(run):run();
}
const createFiltered=()=>createFilteredDriveObservation<AjesPublicEvidenceSnapshot>({
 observe,renewal,persistence:persistence.filtered,
 source(sql){
  const r=ajesClient.peekScalar(sql);
  return r&&!r.partial&&!r.stale&&!r.upperBound?r.total:undefined;
 },
});
const shared=globalThis as typeof globalThis & {__acJapanAwdV2?:ReturnType<typeof createNational>;
 __acJapanAwdFiltersV2?:ReturnType<typeof createFiltered>};
const national=shared.__acJapanAwdV2??=createNational();
const filtered=shared.__acJapanAwdFiltersV2??=createFiltered();
export function getJapanAwdSummary(params:Params,epoch:string,resolved?:AjesQuery){
 if(!renewal.current(epoch))return null;
 return national.get(params,epoch)??filtered.get(params,epoch,resolved);
}
async function useCurrentEpoch(epoch:string){
 if(!renewal.current(epoch)){
  const previous=renewal.epoch(),checked=await currentEpoch();
  if(renewal.epoch()===previous)renewal.useEpoch(checked);
  if(checked!==epoch||!renewal.current(epoch))return false;
 }
 return true;
}
/** Cold reads restore only derived evidence. No visitor, supplier call or
 * automatic renewal is created by a count-only caller. */
export async function restoreJapanAwdSummary(params:Params,epoch:string,snapshot:AjesPublicEvidenceSnapshot,resolved?:AjesQuery){
 if(!await useCurrentEpoch(epoch))return false;
 const p=ajesRequestedCountQuery(params);
 if(p.drive==='awd'&&Object.keys(p).every(k=>['market','drive','city'].includes(k))){
  await national.restore(params,epoch,snapshot);
  if(national.get(params,epoch))return national.needsRenewal(params,epoch);
  // The combined filters already own exact broad AWD membership bins.
  // Their restored base must not require another national supplier pass.
  const query=resolved??ajesCatalogQuery(p);
  await filtered.restore(params,epoch,snapshot,query);
  return filtered.needsRenewal(params,epoch,query);
 }
 await filtered.restore(params,epoch,snapshot,resolved);
 return filtered.needsRenewal(params,epoch,resolved);
}
// A count-only caller never enters this path. A second page or a different
// power threshold can subscribe to the same in-flight verified grouping.
export async function scheduleJapanAwdSummary(params:Params,epoch:string,snapshot:AjesPublicEvidenceSnapshot,ip:string,resolved?:AjesQuery){
 await restoreJapanAwdSummary(params,epoch,snapshot,resolved);
 if(!renewal.current(epoch))return;
 const p=ajesRequestedCountQuery(params);
 if(p.drive==='awd'&&Object.keys(p).every(k=>['market','drive','city'].includes(k))){
  const query=resolved??ajesCatalogQuery(p);
  if(!national.get(params,epoch)&&filtered.get(params,epoch,query))
   return filtered.scheduleForList(params,epoch,snapshot,ip,query);
  national.schedule(params,epoch,snapshot,ip);
  return national.settled();
 }
 if(resolved)return filtered.scheduleForList(params,epoch,snapshot,ip,resolved);
}
