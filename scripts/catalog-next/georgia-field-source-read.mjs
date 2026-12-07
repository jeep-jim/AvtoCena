import {types} from 'node:util';
import {parserMarketScope} from './parser-market-scope.mjs';
import {safeParserStorageDiagnostic} from './parser-market-immutable-write.mjs';

export const GEORGIA_FIELD_SOURCE_READ_MS=240000;
export const GEORGIA_FIELD_SOURCE_READ_ATTEMPTS=3;
const delays=Object.freeze([1000,4000]),scope=parserMarketScope('georgia');
const need=(value,code)=>{if(!value)throw Error('georgia_field_source_read_'+code);};
const own=(value,key)=>{
 if(!value||typeof value!=='object'||types.isProxy(value))return undefined;
 const descriptor=Object.getOwnPropertyDescriptor(value,key);
 return descriptor&&Object.hasOwn(descriptor,'value')?descriptor.value:undefined;
};
function exhaustedSourceTimeout(error){
 const code=own(error,'message');
 if(!['parser_storage_transport','parser_storage_incomplete'].includes(code))return false;
 const value=own(error,'storageDiagnostic');
 if(types.isProxy(value))return false;
 const diagnostic=safeParserStorageDiagnostic(value);
 return diagnostic?.method==='GET'&&diagnostic.area==='source'&&diagnostic.attempts===3
  &&diagnostic.transportCode==='TIMEOUT';
}

/** Continuation of an exhausted private immutable source GET only. Each new
 * batch repeats the original reader's ACL and body observations. No bytes are
 * cached across the independently verified replay passes. The accepted roots
 * and fresh authority callback come only from the field preparation entry.
 * Authority remains awaited under its existing bounds; elapsed authority time
 * consumes this source deadline and can never authorize a later dispatch. */
export function createGeorgiaFieldSourceRecovery({sourceRoots,read,assertAuthority,
 clock=Date.now,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),onProgress=async()=>{}}={}){
 need(Array.isArray(sourceRoots)&&sourceRoots.length===2&&new Set(sourceRoots).size===2,'roots');
 const [aggregate,provider]=sourceRoots;
 need(typeof aggregate==='string'&&/^catalog\/market-rebuild\/v1\/georgia\/runs\/[1-9]\d*\/[1-9]\d*\/source\/$/.test(aggregate)
  &&typeof provider==='string'&&/^catalog\/market-rebuild\/v1\/georgia\/runs\/[1-9]\d*\/[1-9]\d*\/source\/providers\/autopapa_georgia_open\/$/.test(provider),'roots');
 scope.prefix(aggregate);scope.prefix(provider);
 need([read,assertAuthority,clock,pause,onProgress].every(value=>typeof value==='function'),'capabilities');
 let sourceReadRetries=0,sourceReadsRecovered=0;
 const getCounters=()=>Object.freeze({sourceReadRetries,sourceReadsRecovered});
 const observe=async value=>{
  try{await onProgress(Object.freeze({...value,...getCounters()}));}catch{}
 };
 async function sourceRead(key,{deadlineAt}={}){
  scope.immutable(key);
  // An aggregate prefix must not grant a nested, unselected provider read.
  need(key.startsWith(provider)||key.startsWith(aggregate)&&!key.slice(aggregate.length).startsWith('providers/'),'scope');
  const started=clock();need(Number.isFinite(started),'clock');
  need(deadlineAt===undefined||Number.isFinite(deadlineAt),'deadline');
  const deadline=Math.min(started+GEORGIA_FIELD_SOURCE_READ_MS,deadlineAt??Infinity);
  let lastError;
  const budget=()=>{
   const now=clock();need(Number.isFinite(now)&&now>=started,'clock');
   if(now>=deadline){if(lastError)throw lastError;throw Error('georgia_field_source_read_deadline');}
   return deadline-now;
  };
  for(let attempt=1;attempt<=GEORGIA_FIELD_SOURCE_READ_ATTEMPTS;attempt++){
   budget();
   if(attempt>1){
    const delay=delays[attempt-2];if(budget()<=delay)throw lastError;
    await pause(delay);budget();
    await observe({phase:'georgia_field_source_read_retry',readAttempt:attempt});budget();
    need(await assertAuthority()!==false,'authority');budget();
    sourceReadRetries++;
   }
   let result;
   try{result=await read(key,{deadlineAt:deadline});}
   catch(error){
    lastError=error;
    if(!exhaustedSourceTimeout(error)||attempt===GEORGIA_FIELD_SOURCE_READ_ATTEMPTS)throw error;
    budget();continue;
   }
   budget();
   if(attempt>1&&result?.found===true&&result.data instanceof Uint8Array){
    sourceReadsRecovered++;
    await observe({phase:'georgia_field_source_read_recovered',readAttempt:attempt});
   }
   return result;
  }
  throw lastError;
 }
 return Object.freeze({read:sourceRead,getCounters});
}
