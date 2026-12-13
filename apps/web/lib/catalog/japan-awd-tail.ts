import {createHash} from 'node:crypto';

type Proof={total:number;sourceTotal:number;coverageHash:string;observedAt:string};
type Window<T>={items:T[];received:number;observedAt:string;page:number;pageSize:number;partial?:boolean;stale?:boolean;
 sourceReceipt?:{kind:string;outcome:string;page:number;pageSize:number}};
type VisiblePage={items:unknown[];partial:boolean;stale:boolean;interrupted:boolean;scanLimited:boolean;
 hasMore:boolean;nextCursor:string|null;observedAt?:string};
type Boundary={pos:number;skip:number;member:string};
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const format=/^(j[15])\.([1-9]\d{0,6})\.(0|[1-9]\d?)\.([1-9]\d{0,6})\.([a-f0-9]{64})\.([a-f0-9]{64}|-)(?:\.([a-f0-9]{64}))?$/;
const full=(pos:number):Boundary=>({pos,skip:0,member:'-'});

// Caller must first verify this is the exact, current proof for the same AWD
// selection, admission rules, evidence epoch and raw LIST source population.
// A j5 boundary ends BEFORE a j1 boundary. Read the same ordered LIST backwards
// by window, keeping the original order and membership within each window.
export function createJapanAwdTail(options:{
 proof?:Proof|null;cursorKey:string;page:number;pageSize:number;sourcePageSize:number;after?:unknown;
 refresh:()=>Error;now?:()=>number;
}){
 const {cursorKey,proof,page,pageSize,sourcePageSize:width,after,refresh,now=Date.now}=options;
 const reverse=typeof after==='string'&&after.startsWith('j5.');
 function unavailable():undefined{if(reverse)throw refresh();return undefined;}
 const fresh=(at?:string)=>{const age=now()-Date.parse(at??'');return age>=0&&age<30*60000;};
 if(!proof||!cursorKey||pageSize!==24||width!==48||!fresh(proof.observedAt)
  ||!/^[a-f0-9]{64}$/.test(proof.coverageHash)||!Number.isSafeInteger(proof.total)||proof.total<=pageSize
  ||!Number.isSafeInteger(proof.sourceTotal)||proof.sourceTotal<proof.total)return unavailable();
 const {total,sourceTotal,coverageHash,observedAt}=proof;
 const last=Math.ceil(sourceTotal/width),pageCount=Math.ceil(total/pageSize);
 if(last>1_000_000||pageCount>1_000_000||!Number.isSafeInteger(page)||page<1||page>pageCount)return unavailable();
 const queryHash=digest([pageSize,cursorKey,width]),before=(page-1)*pageSize,want=Math.min(pageSize,total-before);
 const forward=({pos,skip,member}:Boundary,target:number)=>['j1',pos,skip,target,queryHash,member].join('.');
 function backward({pos,skip,member}:Boundary,target:number){
  const fields=['j5',pos,skip,target,queryHash,member];
  return [...fields,digest([fields,total,sourceTotal,coverageHash,observedAt])].join('.');
 }
 function parse(token:unknown,target:number,back:boolean){
  const parts=typeof token==='string'?format.exec(token):null;
  if(!parts||Number(parts[4])!==target)return;
  const b={pos:Number(parts[2]),skip:Number(parts[3]),member:parts[6]};
  if(b.pos>last||b.skip>=width||(b.skip===0)!==(b.member==='-')
   ||token!==(back?backward:forward)(b,target))return;
  const prefix=back?Math.min(total,target*pageSize):(target-1)*pageSize;
  const prior=(b.pos-1)*width;
  const boundary=(b.skip||!back)?prior+b.skip:Math.min(sourceTotal,prior+width);
  if(prefix>boundary||prefix<b.skip||total-prefix>sourceTotal-boundary)return;
  return b;
 }
 const start=page===1?full(1):parse(after,page,reverse);
 if(!start||page===1&&after||reverse&&page===pageCount&&after!==backward(full(last),page))return unavailable();

 function links(prev:Boundary,nextCursor:string|null){
  const cursors:Record<string,string>={};
  if(page>2)cursors[page-1]=backward(prev,page-1);
  if(page>1)cursors[page]=String(after);
  if(page<pageCount&&nextCursor)cursors[page+1]=nextCursor;
  if(page+1<pageCount)cursors[pageCount]=backward(full(last),pageCount);
  return {total,pageCount,cursors};
 }
 function navigation(result:VisiblePage){
  if(reverse||!fresh(observedAt)||!fresh(result.observedAt)||result.partial||result.stale||result.interrupted
   ||result.scanLimited||result.items.length!==want)return;
  if(page<pageCount&&(!result.hasMore||!parse(result.nextCursor,page+1,false)))return;
  // A partly consumed final window proves there are more accepted cars.
  // Never let a previous observation hide them.
  if(page===pageCount&&result.hasMore){
   const parts=result.nextCursor&&format.exec(result.nextCursor);
   if(!parts||parts[1]!=='j1'||parts[3]!=='0'||parts[5]!==queryHash||parts[6]!=='-'
    ||Number(parts[4])!==page+1||Number(parts[2])>last+1||parts[7])return;
  }
  return links(start!.skip?start!:full(start!.pos-1),result.nextCursor);
 }

 async function read<T>({read:load,itemKey}:{read:(page:number)=>Promise<Window<T>>;itemKey:(item:T)=>string}){
  if(!reverse||!start)throw refresh();
  const items:T[]=[],seen=new Set<string>();
  let earliest=Infinity;
  for(let reads=1,pos=start.pos;reads<=8&&pos>=1;reads++,pos--){
   if(!fresh(observedAt))throw refresh();
   const batch=await load(pos),receipt=batch.sourceReceipt;
   if(batch.partial||batch.stale||batch.page!==pos||batch.pageSize!==width||!fresh(batch.observedAt)
    ||receipt?.outcome!=='fresh'||receipt.kind!=='list'||receipt.page!==pos||receipt.pageSize!==width
    ||batch.received!==Math.min(width,sourceTotal-(pos-1)*width)||batch.items.length>batch.received)throw refresh();
   earliest=Math.min(earliest,Date.parse(batch.observedAt));
   const ids=batch.items.map(itemKey);
   for(const id of ids){if(!id||seen.has(id))throw refresh();seen.add(id);}
   const member=digest([batch.received,ids]);
   const end=reads===1?start.skip:0;
   if(end&&(end>=ids.length||member!==start.member))throw refresh();
   const right=end||ids.length,left=Math.max(0,right-(want-items.length));
   items.unshift(...batch.items.slice(left,right));
   if(items.length!==want)continue;
   const at=new Date(earliest).toISOString();
   if(!fresh(observedAt)||!fresh(at)||left>before||(pos-1)*width+left<before)throw refresh();
   const prev=left?{pos,skip:left,member}:full(pos-1);
   const nextCursor=page<pageCount?forward(start.skip?start:full(start.pos+1),page+1):null;
   if(nextCursor&&!parse(nextCursor,page+1,false))throw refresh();
   return {items,observedAt:at,partial:false,stale:false,interrupted:false,scanLimited:false,reads,
    hasMore:!!nextCursor,nextCursor,japanNavigation:links(prev,nextCursor)};
  }
  throw refresh();
 }
 return {reverse,read,navigation};
}
