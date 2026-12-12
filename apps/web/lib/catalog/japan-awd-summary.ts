import 'server-only';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash} from './ajes-census';
import {ajesClient} from './ajes-runtime';
import {ajesPowerEvidenceEpoch} from './ajes-filtered-page';
import {readAjesPublicEvidenceSnapshot,type AjesPublicEvidenceSnapshot} from './ajes-public';
import {AJES_CENSUS_REQUIRED_FIELDS,ajesQuery} from './ajes-query';
import {collectAwdGroups} from './japan-awd-engine';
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
 async observe(epoch,snapshot,ip){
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
  for(const size of [48,24]){
   const fields=await ajesClient.readSavedSourceFields({table:'stats',drive:'awd',page:1,pageSize:size});
   if(!fields)continue;
   if(['BODY_TYPE','VEHICLE_CATEGORY','FUEL'].some(k=>fields.includes(k)))return null;
   if(['ID','FINISH','AUCTION_TYPE',...AJES_CENSUS_REQUIRED_FIELDS].every(k=>fields.includes(k)))known=true;
  }
  if(!known)return null;
  return collectAwdGroups({query:{table:'stats',drive:'awd'},snapshot,assertCurrent,
   read:program=>ajesClient.readGroupedCount(program,ip)});
 },
});
const shared=globalThis as typeof globalThis & {__acJapanAwdV1?:ReturnType<typeof createNational>};
const national=shared.__acJapanAwdV1??=createNational();
export const getJapanAwdSummary=national.get;
// The SSR stream may subscribe to the same operation already in flight.
// A count-only caller still returns immediately without waiting for it.
export function scheduleJapanAwdSummary(...args:Parameters<typeof national.schedule>){
 national.schedule(...args);
 return national.settled();
}
