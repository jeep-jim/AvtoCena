import {AjesUnavailable} from './ajes-access-policy';
import {ajesQuery,type AjesQuery} from './ajes-query';
import {ajesChassisGroupKey,checkedAjesChassisCodes} from './ajes-chassis-protocol';

/** The visitor has selected both make and model. At most ten 500-name pages;
 * no LIST, detail, model-wide vehicle walk or source-wide chassis directory. */
export async function readAjesChassisDirectory(
 client:{read:(input:AjesQuery,ip:string)=>Promise<any>},input:AjesQuery,ip:string,
){
 ajesQuery({...input,aggregate:'chassis',page:1});
 const codes=new Set<string>(),seen=new Set<string>();
 let observedAt='',oldest=Infinity;
 for(let page=1;page<=10;page++){
  const result=await client.read({...input,aggregate:'chassis',page},ip);
  const at=Date.parse(result?.observedAt||'');
  if(!result||result.page!==page||result.pageSize!==500||!checkedAjesChassisCodes(result.chassis,result.received)
   ||!Number.isFinite(at)||at>Date.now())throw new AjesUnavailable('invalid_response');
  if(at<oldest){oldest=at;observedAt=result.observedAt;}
  for(const row of result.chassis){
   const key=ajesChassisGroupKey(row);
   if(seen.has(key))throw new AjesUnavailable('directory_page_repeated');
   seen.add(key);
   if(row.code&&row.total>0)codes.add(row.code);
  }
  const stale=Boolean(result.stale||result.partial);
  if(stale||result.received<500)return {codes:[...codes].sort((a,b)=>a.localeCompare(b,'en',{numeric:true})),observedAt,stale,complete:!stale};
 }
 throw new AjesUnavailable('directory_too_large');
}
