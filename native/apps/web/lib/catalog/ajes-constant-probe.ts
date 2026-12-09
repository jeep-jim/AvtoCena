/** Isolated owner diagnostic only. No caller SQL, source table, endpoint or IP override. */
import {createHash} from 'node:crypto';
export const AJES_CONSTANT_PROBE_ID='japan-drive-constant-capability-v1' as const;
export const AJES_CONSTANT_PROBE_SHA256='31fd34a2565a445610a6e950d9e0a8bf1c0dd357aea1c07a7d42f88e3cb44cd2' as const;
const SQL="select count(*) s,count(case when d=1 then 1 end) m,count(case when d is null then 1 end) u,min(sha2(j,256)) h,min(hex(from_base64(replace(replace('-_8=','-','+'),'_','/')))) b,min(json_unquote(json_extract('{\"0\":{\"A.B\":7}}',concat('$.\"',0,'\".',json_quote('A.B'))))) q,min(length(j)) l,min(hex(concat_ws('','A',null,'B'))) c,min(locate(',GE9,',',GE8,GE9,')) lm,min(locate(',GE7,',',GE8,GE9,')) lz,min(case when 'DBA-GE9' regexp '^[A-Z0-9]{1,3}-' then substr('DBA-GE9',locate('-','DBA-GE9')+1) else 'DBA-GE9' end) ps,min(case when 'LONG-GE9' regexp '^[A-Z0-9]{1,3}-' then substr('LONG-GE9',locate('-','LONG-GE9')+1) else 'LONG-GE9' end) pk,count(distinct case when i is not null then binary i end) di from (select case when n='' then null when regexp_replace(n,'[^A-Z0-9]','') regexp json_unquote(json_extract(j,'$.r')) then 1 else 0 end d,i,j from (select upper(trim(ifnull(v,''))) n,i,j from (select ' a-wd ' v,'A' i union all select 'fwd','a' union all select null,null)s cross join (select uncompress(from_base64(replace(replace('DQAAAHjaq1YqUrJSinMMd1FRqgUAGUADiw==','-','+'),'_','/'))) j)p)n)t";
const QUERY=Object.freeze({table:'stats' as const,kind:'count' as const,empty:false,sql:SQL,page:1,pageSize:1});
export function ajesConstantProbeQuery(){
 if(createHash('sha256').update(SQL).digest('hex')!==AJES_CONSTANT_PROBE_SHA256)throw Error('constant_probe_binding');
 return QUERY;
}
export const isAjesConstantProbeQuery=(query:unknown)=>query===QUERY;
const NAMES=['s','m','u','h','b','q','l','c','lm','lz','ps','pk','di'] as const;
export type AjesConstantProbeResult={version:1;kind:typeof AJES_CONSTANT_PROBE_ID;querySha256:typeof AJES_CONSTANT_PROBE_SHA256;
 observedAt:string;passed:boolean;checks:Record<typeof NAMES[number],boolean>;syntheticRows:3;physicalTableReferences:0;sourceRowsRead:0};
/** Decode only the known constant aggregate. Unknown values never enter the result. */
export function parseAjesConstantProbeRows(value:unknown,observedAt:string):AjesConstantProbeResult {
 if(!Array.isArray(value)||value.length!==1||!value[0]||typeof value[0]!=='object'||Array.isArray(value[0]))throw Error('constant_probe_shape');
 const row:Record<string,unknown>={};
 const descriptors=Object.entries(Object.getOwnPropertyDescriptors(value[0]));
 const named=descriptors.length===NAMES.length&&descriptors.every(([name])=>(NAMES as readonly string[]).includes(name.toLowerCase()));
 const positional=descriptors.length===NAMES.length&&descriptors.every(([name])=>/^tag(?:0|[1-9][0-9]*)$/i.test(name)&&Number(name.slice(3))<NAMES.length);
 if(!named&&!positional)throw Error('constant_probe_shape');
 for(const [name,descriptor]of descriptors){
  const key=named?name.toLowerCase():NAMES[Number(name.slice(3))];
  if(Object.hasOwn(row,key)||!Object.hasOwn(descriptor,'value'))throw Error('constant_probe_shape');
  const item=descriptor.value;
  if(!(item===null||typeof item==='number'&&Number.isFinite(item)||typeof item==='string'&&item.length<=256))throw Error('constant_probe_shape');
  row[key]=item;
 }
 if(Object.keys(row).length!==NAMES.length||!Number.isFinite(Date.parse(observedAt)))throw Error('constant_probe_shape');
 const number=(key:string,want:number)=>(typeof row[key]==='number'||typeof row[key]==='string'&&/^\d+$/.test(row[key] as string))&&Number(row[key])===want;
 const hex=(key:string,want:string)=>typeof row[key]==='string'&&(row[key] as string).toLowerCase()===want.toLowerCase();
 const checks={s:number('s',3),m:number('m',1),u:number('u',1),h:hex('h','cbbe95a9e18d2f995a0289d76caea0f1125a91c75ebfe2e8ebd7214c41e5b668'),
  b:hex('b','FBFF'),q:row.q===7||row.q==='7',l:number('l',13),c:hex('c','4142'),
  lm:number('lm',5),lz:number('lz',0),ps:row.ps==='GE9',pk:row.pk==='LONG-GE9',di:number('di',2)};
 return {version:1,kind:AJES_CONSTANT_PROBE_ID,querySha256:AJES_CONSTANT_PROBE_SHA256,observedAt,
  passed:Object.values(checks).every(Boolean),checks,syntheticRows:3,physicalTableReferences:0,sourceRowsRead:0};
}
