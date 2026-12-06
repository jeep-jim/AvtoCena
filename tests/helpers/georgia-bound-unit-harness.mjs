import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const execute=promisify(execFile),root=fileURLToPath(new URL('../../',import.meta.url));
/** Positive schema/state tests may run before the accepted predecessor image
 * exists. This child has only a synthetic unit binding; the parent and every
 * production module retain the actual null fail-closed publication binding. */
export async function runGeorgiaBoundFixtureTests(fileUrl,{testNamePattern}={}){
 const filename=fileURLToPath(fileUrl),relative=path.relative(root,filename);
 assert(/^tests\/(?:catalog-next-georgia-(?:code-release|code-state|serving-successor)|catalog-next-green-(?:cycle-entry|retention-entry))\.test\.mjs$/.test(relative));
 const args=['--import','tsx','--import',path.join(root,'tests/helpers/offline-fetch.mjs'),
  '--import',path.join(root,'tests/helpers/georgia-bound-unit-loader.mjs'),'--test','--test-concurrency=1'];
 if(testNamePattern!==undefined){assert.equal(typeof testNamePattern,'string');args.push('--test-name-pattern='+testNamePattern);}
 args.push(filename);
 const env={...process.env,AVTOCENA_GEORGIA_UNIT_BINDING:'synthetic-unbound-profile-v1'};
 delete env.NODE_TEST_CONTEXT;
 const result=await execute(process.execPath,args,{cwd:root,env,timeout:120000,maxBuffer:2*1024**2});
 assert.doesNotMatch(result.stdout,/^.*(?:fail [1-9][0-9]*|not ok\b)/m);
 return {passed:true,mode:'synthetic-unbound-profile-unit-fixture',productionBindingUnchanged:true};
}
