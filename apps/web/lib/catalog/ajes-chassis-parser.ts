import {createHash} from 'node:crypto';
import {ajesChassisGroupKey,validAjesChassisCode,type AjesChassisCode,type AjesChassisFailure} from './ajes-chassis-protocol';

/** The message and optional diagnostic never contain the offending value.
 * processedRows describes only the validated prefix before the failed row. */
export class AjesChassisParseError extends Error {
 readonly diagnostic:AjesChassisFailure;
 constructor(code:AjesChassisFailure['code'],rawRows:number,processedRows:number){
  super('invalid_chassis_directory');
  this.diagnostic=Object.freeze({version:1,code,rawRows,processedRows});
 }
}

function unknownIdentity(value:string|number|boolean):string {
 // Hash the typed ORIGINAL scalar, before display trimming. JSON escaping
 // preserves even unmatched UTF-16 surrogates; number -0 remains distinct.
 const representation=typeof value==='number'?(Object.is(value,-0)?'-0':String(value)):value;
 return createHash('sha256').update(JSON.stringify(['ajes-chassis-unknown-scalar-v1',typeof value,representation])).digest('hex');
}

/** Server-only parsing; the shared browser protocol has no crypto dependency.
 * Keep every raw group and its count, including nonselectable scalar values.
 * This does not assert that every source spelling has a recognized meaning. */
export function parseAjesChassisCodes(rows:unknown[]):AjesChassisCode[] {
 // The actual client rejects >500 rows earlier with page_shape evidence.
 if(!Array.isArray(rows)||rows.length>500)throw Error('invalid_chassis_directory');
 const parsed:AjesChassisCode[]=[],seen=new Set<string>();
 const fail=(code:AjesChassisFailure['code']):never=>{throw new AjesChassisParseError(code,rows.length,parsed.length);};
 for(const row of rows){
  if(!row||typeof row!=='object'||Array.isArray(row))fail('row_shape');
  const entries=Object.entries(row as Record<string,unknown>);
  const codeField=entries.find(([key])=>['kuzov','tag0'].includes(key.toLowerCase()));
  const countField=entries.find(([key])=>['total','count(*)','count','tag1'].includes(key.toLowerCase().replace(/\s/g,'')));
  if(!codeField)fail('code_missing');
  const source=codeField![1];
  if(source!==null&&!['string','number','boolean'].includes(typeof source))fail('code_type');
  if(typeof source==='number'&&!Number.isFinite(source))fail('code_nonfinite');
  if(!countField)fail('count_missing');
  const count=countField![1];
  if(typeof count!=='number'&&typeof count!=='string')fail('count_type');
  if(!/^\d+$/.test(String(count))||!Number.isSafeInteger(Number(count)))fail('count_invalid');
  const total=Number(count);
  let value:AjesChassisCode;
  if(source===null)value={code:'',total,sourceCode:null};
  else if(typeof source==='string'&&validAjesChassisCode(source.trim())){
   const code=source.trim();value={code,total,...(source!==code?{sourceCode:source}:{})};
  }else value={code:'',total,sourceCodeSha256:unknownIdentity(source as string|number|boolean)};
  const key=ajesChassisGroupKey(value);
  if(seen.has(key))fail('group_repeated');
  seen.add(key);parsed.push(value);
 }
 return parsed;
}
