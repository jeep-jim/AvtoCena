import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createCipheriv,createHash,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {build,stop} from 'esbuild';

const root=fileURLToPath(new URL('..',import.meta.url));
const requireRoot=createRequire(path.join(root,'package.json'));
type Config={encryptedPassword:string}|null;
type Store={reads:number;writes:number;config:Config;readDataJson:(key:string)=>Promise<Config>;writeDataJson:(key:string,value:Config)=>Promise<void>};
type Settings={ajesPassword:()=>Promise<string|undefined>;saveAjesPassword:(value:string)=>Promise<void>;readCriticalAjesSetting:<T>(read:()=>Promise<T>)=>Promise<T>};
function deferred<T=void>(){let resolve!:(value:T)=>void,reject!:(error:Error)=>void;const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));

// Select the installed server React exactly at this test entry. The renderer,
// AsyncLocalStorage request lifecycle and React.cache are never replaced.
function serverRuntime(){
 const React=requireRoot('next/dist/compiled/react/cjs/react.react-server.production.js');
 const evaluate=(file:string,reactDom?:unknown)=>{
  const module={exports:{} as any},nativeRequire=createRequire(file);
  const requireServer=(id:string)=>id==='react'||id==='next/dist/compiled/react'?React
   :id==='react-dom'?reactDom:nativeRequire(id);
  new Function('require','module','exports','__filename','__dirname',fs.readFileSync(file,'utf8'))(requireServer,module,module.exports,file,path.dirname(file));
  return module.exports;
 };
 const ReactDOM=evaluate(requireRoot.resolve('next/dist/compiled/react-dom/cjs/react-dom.react-server.production.js'));
 const Flight=evaluate(requireRoot.resolve('next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-server.node.production.js'),ReactDOM);
 return {React,Flight};
}

test('real RSC credential reads stay request-scoped and preserve retry, save and standalone callers',{timeout:30000},async t=>{
 const previous={AUTH_SECRET:process.env.AUTH_SECRET,AJES_API_PASSWORD:process.env.AJES_API_PASSWORD};
 process.env.AUTH_SECRET='rsc-settings-fixture-secret';delete process.env.AJES_API_PASSWORD;
 t.after(()=>{for(const [key,value] of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value;stop();});
 let networkAttempts=0;
 const forbidden=()=>{networkAttempts++;throw Error('rsc_settings_fixture_network_forbidden');};
 t.mock.method(globalThis,'fetch',forbidden);
 for(const id of ['node:http','node:https']){const transport=requireRoot(id);t.mock.method(transport,'request',forbidden);t.mock.method(transport,'get',forbidden);}
 for(const method of ['connect','createConnection'])t.mock.method(requireRoot('node:net'),method,forbidden);
 t.mock.method(requireRoot('node:tls'),'connect',forbidden);
 const {React,Flight}=serverRuntime(),bridge:{current?:Store}={};
 const entry=`export {ajesPassword,saveAjesPassword} from './apps/web/lib/catalog/ajes-settings';export {readCriticalAjesSetting} from './apps/web/lib/catalog/ajes-critical-read';`;
 const compiled=await build({stdin:{contents:entry,resolveDir:root,sourcefile:'ajes-settings-rsc-fixture.ts'},bundle:true,write:false,platform:'node',format:'cjs',external:['react'],logLevel:'silent',plugins:[{name:'storage-boundary-only',setup(builder){
  builder.onResolve({filter:/^server-only$/},()=>({path:'marker',namespace:'fixture'}));
  builder.onResolve({filter:/^\.\.\/data$/},args=>{assert.ok(args.importer.endsWith('/ajes-settings.ts'));return {path:'data',namespace:'fixture'};});
  builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='marker'?'':`export const readDataJson=(...args)=>__ajesRequestFixture.current.readDataJson(...args);export const writeDataJson=(...args)=>__ajesRequestFixture.current.writeDataJson(...args);`,loader:'js'}));
 }}]});
 const settings=(react:unknown):Settings=>{
  const module={exports:{} as Settings};
  new Function('require','module','exports','__ajesRequestFixture',compiled.outputFiles[0].text)((id:string)=>id==='react'?react:requireRoot(id),module,module.exports,bridge);
  return module.exports;
 };
 const api=settings(React);
 const encrypted=(password:string):Config=>{
  const key=createHash('sha256').update('ajes:'+process.env.AUTH_SECRET).digest(),iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,iv),body=Buffer.concat([cipher.update(password,'utf8'),cipher.final()]);
  return {encryptedPassword:[iv,cipher.getAuthTag(),body].map(value=>value.toString('base64')).join('.')};
 };
 function storage(options:{read?:(state:Store)=>Config|Promise<Config>;write?:(state:Store,value:Config)=>void|Promise<void>}={}){
  const state:Store={reads:0,writes:0,config:encrypted('FixturePasswordA'),
   async readDataJson(key){assert.equal(key,'integrations/ajes/config.json');state.reads++;return options.read?options.read(state):state.config;},
   async writeDataJson(key,value){assert.equal(key,'integrations/ajes/config.json');state.writes++;if(options.write)return options.write(state,value);state.config=value;},
  };
  bridge.current=state;return state;
 }
 async function render(task:()=>Promise<unknown>){
  const failures:Error[]=[],controller=new AbortController(),timer=setTimeout(()=>controller.abort(Error('rsc_fixture_deadline')),5000);
  async function Probe(){return await task()??React.createElement('span',null,'complete');}
  try{
   const stream=await Flight.renderToReadableStream(React.createElement(Probe),{}, {signal:controller.signal,onError:(error:Error)=>{failures.push(error);return 'fixture-error';}});
   const body=await new Response(stream).text();if(failures.length)throw failures[0];assert.ok(body.length>0);
  }finally{clearTimeout(timer);}
 }
 await t.test('one request coalesces concurrent reads and reuses success after await',async()=>{
  const gate=deferred(),entered=deferred(),state=storage({read:async state=>{entered.resolve();await gate.promise;return state.config;}});
  const rendered=render(async()=>{assert.deepEqual(await Promise.all([api.ajesPassword(),api.ajesPassword(),api.ajesPassword()]),Array(3).fill('FixturePasswordA'));assert.equal(await api.ajesPassword(),'FixturePasswordA');});
  await entered.promise;await tick();assert.equal(state.reads,1);gate.resolve();await rendered;assert.equal(state.reads,1);
 });
 await t.test('a later async child shares its parent RSC request',async()=>{
  const state=storage();async function Rail(){assert.equal(await api.ajesPassword(),'FixturePasswordA');return React.createElement('span',null,'rail');}
  await render(async()=>{assert.equal(await api.ajesPassword(),'FixturePasswordA');return React.createElement(Rail);});assert.equal(state.reads,1);
 });
 await t.test('simultaneous RSC requests do not share credentials or pending reads',async()=>{
  const reads:ReturnType<typeof deferred<Config>>[]=[],both=deferred();
  const state=storage({read:()=>{const gate=deferred<Config>();reads.push(gate);if(reads.length===2)both.resolve();return gate.promise;}}),results:string[]=[];
  const task=async()=>{const first=await api.ajesPassword();assert.equal(await api.ajesPassword(),first);results.push(first!);};
  const first=render(task),second=render(task);await both.promise;await tick();assert.equal(state.reads,2);
  reads[0].resolve(encrypted('FixturePasswordA'));reads[1].resolve(encrypted('FixturePasswordB'));await Promise.all([first,second]);
  assert.deepEqual(results.sort(),['FixturePasswordA','FixturePasswordB']);assert.equal(state.reads,2);
 });
 await t.test('a new RSC request observes changed configuration',async()=>{
  const state=storage();await render(async()=>{assert.equal(await api.ajesPassword(),'FixturePasswordA');});
  state.config=encrypted('FixturePasswordB');await render(async()=>{assert.equal(await api.ajesPassword(),'FixturePasswordB');});assert.equal(state.reads,2);
 });
 await t.test('a new request cannot retain credentials after configuration disappears',async()=>{
  const state=storage();await render(async()=>{assert.equal(await api.ajesPassword(),'FixturePasswordA');});state.config=null;
  await render(async()=>{assert.equal(await api.ajesPassword(),undefined);assert.equal(await api.ajesPassword(),undefined);});assert.equal(state.reads,2);
 });
 await t.test('the unchanged critical timeout retry performs one new shared storage read',async()=>{
  const state=storage({read:state=>{if(state.reads===1)throw Error('object_storage_GET_unreachable:object_storage_response_timeout');return state.config;}});
  await render(async()=>{assert.deepEqual(await Promise.all([api.readCriticalAjesSetting(api.ajesPassword),api.readCriticalAjesSetting(api.ajesPassword)]),['FixturePasswordA','FixturePasswordA']);});assert.equal(state.reads,2);
 });
 await t.test('corrupt configuration fails without automatic retry and remains recoverable',async()=>{
  const state=storage();state.config={encryptedPassword:'fixture-corrupt'};
  await render(async()=>{await assert.rejects(api.readCriticalAjesSetting(api.ajesPassword),/ajes_configuration_unavailable/);assert.equal(state.reads,1);state.config=encrypted('FixturePasswordB');assert.equal(await api.ajesPassword(),'FixturePasswordB');});assert.equal(state.reads,2);
 });
 await t.test('successful save invalidates the current request read',async()=>{
  const state=storage();await render(async()=>{assert.equal(await api.ajesPassword(),'FixturePasswordA');await api.saveAjesPassword('FixturePasswordB');assert.equal(await api.ajesPassword(),'FixturePasswordB');assert.equal(await api.ajesPassword(),'FixturePasswordB');});assert.equal(state.reads,2);assert.equal(state.writes,1);
 });
 await t.test('failed save does not discard the existing successful read',async()=>{
  const state=storage({write:()=>{throw Error('fixture_write_failed');}});
  await render(async()=>{assert.equal(await api.ajesPassword(),'FixturePasswordA');await assert.rejects(api.saveAjesPassword('FixturePasswordB'),/fixture_write_failed/);assert.equal(await api.ajesPassword(),'FixturePasswordA');});assert.equal(state.reads,1);assert.equal(state.writes,1);
 });
 await t.test('an old failed read cannot clear a new read started after save',async()=>{
  const old=deferred<Config>(),fresh=deferred<Config>(),state=storage({read:state=>state.reads===1?old.promise:fresh.promise});
  await render(async()=>{const previous=api.ajesPassword().catch(error=>error);await api.saveAjesPassword('FixturePasswordB');const next=api.ajesPassword();
   old.reject(Error('fixture_old_read_failed'));assert.match((await previous).message,/fixture_old_read_failed/);assert.strictEqual(api.ajesPassword(),next);assert.equal(state.reads,2);fresh.resolve(state.config);assert.equal(await next,'FixturePasswordB');});assert.equal(state.reads,2);
 });
 await t.test('server React outside an RSC request keeps independent reads',async()=>{
  const state=storage();assert.deepEqual(await Promise.all([api.ajesPassword(),api.ajesPassword()]),['FixturePasswordA','FixturePasswordA']);assert.equal(state.reads,2);
 });
 await t.test('installed standalone React retains uncached CLI behavior',async()=>{
  const standalone=settings(requireRoot('react')),state=storage();
  assert.deepEqual(await Promise.all([standalone.ajesPassword(),standalone.ajesPassword()]),['FixturePasswordA','FixturePasswordA']);assert.equal(state.reads,2);
 });
 assert.equal(networkAttempts,0);
});
