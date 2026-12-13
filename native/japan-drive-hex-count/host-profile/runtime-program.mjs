import {createCurrentSnapshotFs} from './current-snapshot-fs.mjs';

/** In-memory execution only. The host supplies its own peer and time budget. */
export function groupedRuntimeProgram(bundle){
 if(typeof bundle!=='string'||Buffer.byteLength(bundle)>2*1024*1024)throw Error('group_observation_bundle');
 return `'use strict';
const __realRequire=require,__out=process.stdout.write.bind(process.stdout);let __finished=false;
const __fatal=reason=>{if(__finished)return;__finished=true;__out(JSON.stringify({version:1,kind:'japan-drive-group-count-fatal-v1',reason,providerRequests:null,usageWritesMayHaveOccurred:true})+'\\n');process.exit(1);};
process.on('uncaughtException',()=>__fatal('process_failed'));process.on('unhandledRejection',()=>__fatal('process_failed'));
for(const name of ['log','info','warn','error','debug'])console[name]=()=>{};
if(!Number.isInteger(__groupCountProcessBudgetMs)||__groupCountProcessBudgetMs<1000||__groupCountProcessBudgetMs>1185000)__fatal('process_failed');
const __watchdog=setTimeout(()=>__fatal('process_deadline'),__groupCountProcessBudgetMs);
const __guard=(${createCurrentSnapshotFs.toString()})(__realRequire('node:fs'),__realRequire('node:path'),__realRequire('node:crypto'),process.cwd());
const __allowed=new Set(['node:crypto','node:net','node:zlib','node:util','node:path','node:timers/promises','node:async_hooks','node:assert/strict']);
const __require=name=>{if(name==='node:fs')return __guard.fs;if(name==='server-only')return Object.freeze({});
 if(name==='geoip-country'){const pkg=__realRequire('geoip-country/package.json');if(pkg.version!=='5.0.202610170130')throw Error('group_observation_dependency');return __realRequire(name);}
 if(name==='react'){const pkg=__realRequire('react/package.json');if(pkg.version!=='18.3.1')throw Error('group_observation_dependency');return __realRequire(name);}
 if(__allowed.has(name))return __realRequire(name);throw Error('group_observation_module');};
const __module={exports:{}};
(function(require,module,exports){${bundle}\n})(__require,__module,__module.exports);
Promise.resolve().then(()=>__module.exports.runFixedGroupedObservation(__groupCountSshPeer,__guard))
 .then(value=>{if(__finished)return;const raw=JSON.stringify(value);if(Buffer.byteLength(raw)>8192)__fatal('process_output');else{__finished=true;clearTimeout(__watchdog);__out(raw+'\\n');process.exit(value.completed?0:1);}})
 .catch(()=>__fatal('process_failed'));
`;
}
