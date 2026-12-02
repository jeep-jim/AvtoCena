/** A names-only projection of the supplier's KUZOV column, never vehicle rows. */
export type AjesChassisCode = {code:string;total:number};

export function validAjesChassisCode(value:unknown):value is string {
 return typeof value==='string'&&value===value.trim()&&(value===''||/^[\p{L}\p{N} .+()&/-]{1,80}$/u.test(value));
}

export function checkedAjesChassisCodes(value:unknown,received:unknown):value is AjesChassisCode[] {
 if(!Array.isArray(value)||!Number.isSafeInteger(received)||Number(received)<0||Number(received)>500||value.length!==received)return false;
 const seen=new Set<string>();
 for(const row of value){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(key=>key!=='code'&&key!=='total')
   ||!validAjesChassisCode(row.code)||!Number.isSafeInteger(row.total)||row.total<0||seen.has(row.code))return false;
  seen.add(row.code);
 }
 return true;
}

export function parseAjesChassisCodes(rows:unknown[]):AjesChassisCode[] {
 const parsed=rows.map((row:any)=>{
  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('invalid_chassis_directory');
  const codeField=Object.entries(row).find(([key])=>['kuzov','tag0'].includes(key.toLowerCase()));
  const totalField=Object.entries(row).find(([key])=>['total','count(*)','count','tag1'].includes(key.toLowerCase().replace(/\s/g,'')));
  // Null/blank codes are an observed unknown group. Keep it in the page proof,
  // but never turn it into an offered code or a made-up chassis value.
  if(!codeField||codeField[1]!==null&&typeof codeField[1]!=='string'||!/^\d+$/.test(String(totalField?.[1])))throw Error('invalid_chassis_directory');
  return {code:String(codeField[1]??'').trim(),total:Number(totalField![1])};
 });
 if(!checkedAjesChassisCodes(parsed,rows.length))throw Error('invalid_chassis_directory');
 return parsed;
}
