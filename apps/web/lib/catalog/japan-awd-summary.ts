import 'server-only';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash} from './ajes-census';
import {ajesClient} from './ajes-runtime';
import {ajesPowerEvidenceEpoch} from './ajes-filtered-page';
import type {AjesPublicEvidenceSnapshot} from './ajes-public';
import {AJES_CENSUS_REQUIRED_FIELDS,ajesQuery,type AjesQuery} from './ajes-query';
import {collectAwdGroups} from './japan-awd-engine';
import {createFilteredDriveObservation} from './japan-awd-filtered';
import {createNationalDriveObservation} from './japan-awd-observation';
import {createJapanAwdRenewal} from './japan-awd-renewal';
import {readCatalogEditorialFresh} from './editorial';
import {readCalculationIndex} from '../encyclopedia/calculation-index';
import {withAjesPageSettings} from './ajes-settings';
export type {AjesDriveSummary} from './japan-awd-observation';

const renewalHost=globalThis as typeof globalThis&{__acJapanAwdRenewalV1?:ReturnType<typeof createJapanAwdRenewal>};
const renewal=renewalHost.__acJapanAwdRenewalV1??=createJapanAwdRenewal();
async function currentEpoch(){
 const editorial=await readCatalogEditorialFresh();
 return ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,
  editorialRevision:editorial.revision,calculationDigest:readCalculationIndex()?.digest??null});
}

// Next builds page and JSON handlers in separate bundles. Their count,
// cooldown and in-flight work must be shared inside this serving process.
// Each read still checks the current release, editorial and index epoch.
const createNational=()=>createNationalDriveObservation<AjesPublicEvidenceSnapshot>({
 renewal,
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
 observe,renewal,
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
// A count-only caller never enters this path. A second page or a different
// power threshold can subscribe to the same in-flight verified grouping.
export async function scheduleJapanAwdSummary(params:Params,epoch:string,snapshot:AjesPublicEvidenceSnapshot,ip:string,resolved?:AjesQuery){
 if(!renewal.current(epoch)){
  const previous=renewal.epoch(),checked=await currentEpoch();
  // A stale request may finish after a new authority check. It cannot reset
  // the shared epoch or discard the newer observation's retained timers.
  if(renewal.epoch()===previous)renewal.useEpoch(checked);
  if(checked!==epoch||!renewal.current(epoch))return;
 }
 const p=ajesRequestedCountQuery(params);
 if(p.drive==='awd'&&Object.keys(p).every(k=>['market','drive','city'].includes(k))){
  national.schedule(params,epoch,snapshot,ip);
  return national.settled();
 }
 if(resolved)return filtered.schedule(params,epoch,snapshot,ip,resolved);
}
