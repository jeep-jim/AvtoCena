import {createDeniedFilesystem} from './filesystem-guard.mjs';
/** In-memory readonly program; the host supplies its peer and deadline. */
export function savedFailureRuntimeProgram(bundle){
 if(typeof bundle!=='string'||Buffer.byteLength(bundle)>2*1024*1024)throw Error('saved_failure_bundle');
 return `'use strict';
const __realRequire=require,__out=process.stdout.write.bind(process.stdout),__originalFetch=globalThis.fetch;let __finished=false;
const __fatal=reason=>{if(__finished)return;__finished=true;__out(JSON.stringify({version:1,kind:'japan-saved-failure-fatal-v1',reason,providerRequests:0,usageWritesMayHaveOccurred:false})+'\\n');process.exit(1);};
process.on('uncaughtException',()=>__fatal('process_failed'));process.on('unhandledRejection',()=>__fatal('process_failed'));
for(const name of ['log','info','warn','error','debug'])console[name]=()=>{};
globalThis.fetch=()=>{throw Error('saved_failure_unbound_network');};
if(!Number.isInteger(__savedFailureProcessBudgetMs)||__savedFailureProcessBudgetMs<1000||__savedFailureProcessBudgetMs>50000)__fatal('process_failed');
const __watchdog=setTimeout(()=>__fatal('process_deadline'),Math.min(15000,__savedFailureProcessBudgetMs));
const __guard=(${createDeniedFilesystem.toString()})(__realRequire('node:fs'));
const __allowed=new Set(['node:crypto','node:net','node:zlib','node:path','node:timers/promises']);
const __require=name=>{if(name==='node:fs')return __guard.fs;if(name==='server-only')return Object.freeze({});
 if(__allowed.has(name))return __realRequire(name);throw Error('saved_failure_module');};
const __module={exports:{}};
(function(require,module,exports){${bundle}\n})(__require,__module,__module.exports);
Promise.resolve().then(()=>__module.exports.runSavedFailureObservation(__savedFailureSshPeer,__guard,__originalFetch))
 .then(value=>{if(__finished)return;const raw=JSON.stringify(value);if(Buffer.byteLength(raw)>8192)__fatal('process_output');else{__finished=true;clearTimeout(__watchdog);__out(raw+'\\n');process.exit(value.completed?0:1);}})
 .catch(()=>__fatal('process_failed'));
`;
}
