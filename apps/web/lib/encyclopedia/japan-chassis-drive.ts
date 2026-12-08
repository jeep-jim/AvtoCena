import rows from './japan-chassis-drive/manifest';
export type ChassisDriveRow={make:string;chassisCode:string;drive?:string;drives:string[];complete?:boolean};
export const japanChassisDriveMakeKey=(s:unknown)=>{
 const key=String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
 return ({HONDAOFTHAILAND:'HONDA',NISSANMT:'NISSAN'} as Record<string,string>)[key]||key;
};
export const japanChassisCode=(s:unknown)=>String(s||'').normalize('NFKC').trim().toUpperCase().replace(/^[A-Z0-9]{1,3}-/,'');
const key=(make:unknown,code:unknown)=>japanChassisDriveMakeKey(make)+'\0'+japanChassisCode(code);
function compile(table:ChassisDriveRow[]){
 const grouped=new Map<string,{values:Set<string>;complete:boolean}>();
 for(const row of table){
  const id=key(row.make,row.chassisCode),group=grouped.get(id)||{values:new Set<string>(),complete:true};
  for(const value of row.drives)group.values.add(value);
  group.complete &&= row.complete!==false;
  grouped.set(id,group);
 }
 return new Map([...grouped].map(([id,{values,complete}])=>[id,complete&&values.size===1?[...values][0]:undefined]));
}
const reviewed=compile(rows);
/** Only reviewed, brand-qualified official type relationships. Shared codes stay unresolved. */
export function lookupJapanChassisDrive(make:unknown,code:unknown,table:ChassisDriveRow[]=rows){
 return (table===rows?reviewed:compile(table)).get(key(make,code));
}
export function japanChassisDriveRows():ChassisDriveRow[]{return rows;}
