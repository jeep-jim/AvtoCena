/** A names-only projection of the supplier's KUZOV column, never vehicle rows. */
export type AjesChassisCode = {code:string;total:number;sourceCode?:string|null;sourceCodeSha256?:string};

export const ajesChassisFailureCodes=['row_shape','code_missing','code_type','code_nonfinite','count_missing','count_type','count_invalid','group_repeated'] as const;
export type AjesChassisFailure=Readonly<{version:1;code:typeof ajesChassisFailureCodes[number];rawRows:number;processedRows:number}>;

/** SQL groups retain their original identity even when their displayed codes
 * trim to the same value. Older cached rows represent their literal code. */
export function ajesChassisGroupKey(row:AjesChassisCode):string {
 return Object.hasOwn(row,'sourceCodeSha256')?'opaque:'+row.sourceCodeSha256
  :'literal:'+JSON.stringify(Object.hasOwn(row,'sourceCode')?row.sourceCode:row.code);
}

export function validAjesChassisCode(value:unknown):value is string {
 return typeof value==='string'&&value===value.trim()&&(value===''||/^[\p{L}\p{N} .+()&/-]{1,80}$/u.test(value));
}

export function checkedAjesChassisCodes(value:unknown,received:unknown):value is AjesChassisCode[] {
 if(!Array.isArray(value)||!Number.isSafeInteger(received)||Number(received)<0||Number(received)>500||value.length!==received)return false;
 const seen=new Set<string>();
 for(const row of value){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(key=>key!=='code'&&key!=='total'&&key!=='sourceCode'&&key!=='sourceCodeSha256')
   ||!validAjesChassisCode(row.code)||!Number.isSafeInteger(row.total)||row.total<0)return false;
  // An unselectable scalar retains only its opaque original identity. It
  // cannot acquire a selectable spelling or coexist with literal provenance.
  if(Object.hasOwn(row,'sourceCodeSha256')&&(row.code!==''||Object.hasOwn(row,'sourceCode')
   ||typeof row.sourceCodeSha256!=='string'||! /^[a-f0-9]{64}$/.test(row.sourceCodeSha256)))return false;
  if(Object.hasOwn(row,'sourceCode')&&(row.sourceCode!==null&&typeof row.sourceCode!=='string'
   ||String(row.sourceCode??'').trim()!==row.code))return false;
  const key=ajesChassisGroupKey(row);
  if(seen.has(key))return false;
  seen.add(key);
 }
 return true;
}
