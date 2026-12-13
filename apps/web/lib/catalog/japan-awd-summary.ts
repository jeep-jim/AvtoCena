import 'server-only';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash} from './ajes-census';
import {ajesClient} from './ajes-runtime';
import {ajesPowerEvidenceEpoch} from './ajes-filtered-page';
import {readAjesPublicEvidenceSnapshot,type AjesPublicEvidenceSnapshot} from './ajes-public';
import {AJES_CENSUS_REQUIRED_FIELDS,ajesQuery,type AjesQuery} from './ajes-query';
import {collectAwdGroups} from './japan-awd-engine';
import {createFilteredDriveObservation} from './japan-awd-filtered';
import {createNationalDriveObservation} from './japan-awd-observation';
export type {AjesDriveSummary} from './japan-awd-observation';

// Next builds page and JSON handlers in separate bundles. Their count,
// cooldown and in-flight work must be shared inside this serving process.
// Each read still checks the current release, editorial and index epoch.
const createNational=()=>createNationalDriveObservation<AjesPublicEvidenceSnapshot>({
 normalize:ajesRequestedCountQuery,requestedHash:ajesRequestedCountQueryHash,
 source(){
  const q=ajesQuery({table:'stats',aggregate:'count'});
  const recent=ajesClient.peekScalar(q.sql);
  return recent&&!recent.partial&&!recent.stale&&!recent.upperBound?recent.total:undefined;
 },
 observe:(epoch,snapshot,ip)=>observe(epoch,snapshot,ip,{table:'stats',drive:'awd'}),
});
type Params=Record<string,unknown>;
async function observe(epoch:string,snapshot:AjesPublicEvidenceSnapshot,ip:string,query:AjesQuery,filters?:Params){
  if(!snapshot.calculationIndex?.digest)return null;
  const assertCurrent=async()=>{
   const current=await readAjesPublicEvidenceSnapshot();
   const check=ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,
    editorialRevision:current.editorial.revision,calculationDigest:current.calculationIndex?.digest??null});
   if(check!==epoch)throw Error('japan_drive_revision');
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
   read:program=>ajesClient.readGroupedCount(program,ip)});
}
const createFiltered=()=>createFilteredDriveObservation<AjesPublicEvidenceSnapshot>({
 observe,
 source(sql){
  const r=ajesClient.peekScalar(sql);
  return r&&!r.partial&&!r.stale&&!r.upperBound?r.total:undefined;
 },
});
const shared=globalThis as typeof globalThis & {__acJapanAwdV1?:ReturnType<typeof createNational>;
 __acJapanAwdFiltersV1?:ReturnType<typeof createFiltered>};
const national=shared.__acJapanAwdV1??=createNational();
const filtered=shared.__acJapanAwdFiltersV1??=createFiltered();
export function getJapanAwdSummary(params:Params,epoch:string,resolved?:AjesQuery){
 return national.get(params,epoch)??filtered.get(params,epoch,resolved);
}
// A count-only caller never enters this path. A second page or a different
// power threshold can subscribe to the same in-flight verified grouping.
export function scheduleJapanAwdSummary(params:Params,epoch:string,snapshot:AjesPublicEvidenceSnapshot,ip:string,resolved?:AjesQuery){
 const p=ajesRequestedCountQuery(params);
 if(p.drive==='awd'&&Object.keys(p).every(k=>['market','drive','city'].includes(k))){
  national.schedule(params,epoch,snapshot,ip);
  return national.settled();
 }
 if(resolved)return filtered.schedule(params,epoch,snapshot,ip,resolved);
}
