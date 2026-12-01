import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';

async function main(){
const runtimeRoot=fs.realpathSync(process.env.PHOTO_RUNTIME_ROOT),runnerTemp=fs.realpathSync(process.env.RUNNER_TEMP);
const out=path.resolve(process.env.SELECTION_CLIPBOARD_DIAGNOSTIC_OUT||path.join(runnerTemp,'selection-clipboard-diagnostic'));
const outputRelative=path.relative(runnerTemp,out);
assert.ok(outputRelative&&!outputRelative.startsWith('..')&&!path.isAbsolute(outputRelative),'output must remain in RUNNER_TEMP');
const runtimeRequire=createRequire(path.join(runtimeRoot,'package.json'));
const {build}=runtimeRequire('esbuild');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||runtimeRequire.resolve('playwright'));
const git=(...args)=>execFileSync('git',['--no-optional-locks','--no-replace-objects','-C',runtimeRoot,...args],{encoding:'utf8'}).trim();
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const runtimeSha=git('rev-parse','HEAD'),runtimeTree=git('rev-parse','HEAD^{tree}');
assert.equal(runtimeSha,'105b9c2e0d1d8e9af509a67f545587b3fd57a382');
assert.equal(runtimeTree,'05f068932b9d1f05f4a1b416b4e134b854fc0acf');
assert.equal(git('status','--porcelain'),'');
const componentPath='apps/web/components/dealers/DealerSelectionShare.tsx';
const componentSha256=sha(fs.readFileSync(path.join(runtimeRoot,componentPath)));
assert.equal(componentSha256,'630ea34552172010d4e4345813a4dcdad487c379706eb913d7b8cb638b3cbb70');
assert.ok(out!==runtimeRoot&&!out.startsWith(runtimeRoot+path.sep),'diagnostics must not modify the frozen runtime');
fs.mkdirSync(out,{recursive:true});
assert.equal(fs.realpathSync(out),out,'output must not follow a symbolic link');
const report={version:1,kind:'selection-clipboard-selection-diagnostic-v1',runtimeSha,runtimeTree,componentSha256,startedAt:new Date().toISOString(),finishedAt:null,diagnosticOnly:true,networkScope:'localhost-only',externalRequests:[],pageErrors:[],cases:[],realMessengerDeliveryTested:false};
const save=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');
save();
const built=await build({absWorkingDir:runtimeRoot,entryPoints:['tests/browser/dealer-selection-share-fallback-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',write:false,tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'}});
let shares=0;
const server=http.createServer(async(req,res)=>{
 if(req.url==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(built.outputFiles[0].text);return;}
 if(req.url==='/api/share'){
  let body='';for await(const chunk of req){body+=chunk;assert.ok(body.length<8192);}
  const input=JSON.parse(body);assert.equal(input.mini,false);assert.equal(input.title,'Подборка для Николая — автомобили из Китая');
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({path:'/s/'+String(++shares).padStart(16,'0')}));return;
 }
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--ac-border:#394351;--ac-text:#f0f2f6;--ac-surface:#242d3b;--ac-surface-2:#303b4c}*{box-sizing:border-box}body{margin:0;background:#1b202b;color:var(--ac-text);font-family:Arial,sans-serif}main{max-width:1100px;margin:auto;padding:28px 20px}h1{font-size:30px}button,input{font:inherit}button{border:0;color:inherit;cursor:pointer}.sr-only{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
let browser,failure;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 report.browserVersion=browser.version();
 for(const width of [390,1440]) for(const variant of ['control','original','css-text','explicit-range','deferred-select']){
  const context=await browser.newContext({viewport:{width,height:850},isMobile:width===390,hasTouch:width===390});
  const page=await context.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',()=>{if(report.pageErrors.length<10)report.pageErrors.push({width,variant,code:'fixture_page_error'});});
  await context.route('**/*',route=>{
   const target=new URL(route.request().url());if(target.origin===origin)return route.continue();
   if(report.externalRequests.length<10)report.externalRequests.push({width,variant,blocked:true});return route.abort();
  });
  await page.addInitScript(({traceEnabled})=>{
   window.selectionTrace=[];
   const isLink=el=>el instanceof HTMLInputElement&&el.getAttribute('aria-label')==='Ссылка на подборку';
   const snap=()=>{
    const el=document.querySelector('input[aria-label="Ссылка на подборку"]'),selection=window.getSelection();
    return el?{range:[el.selectionStart,el.selectionEnd],valueLength:el.value.length,focused:document.activeElement===el,userSelect:getComputedStyle(el).userSelect,documentSelectionLength:selection?.toString().length??0,readOnly:el.readOnly}:{absent:true};
   };
   window.selectionSnapshot=snap;
   const record=(kind,extra={})=>{if(traceEnabled&&window.selectionTrace.length<100)window.selectionTrace.push({kind,...extra,...snap()});};
   window.selectionRecord=record;
   if(traceEnabled)for(const type of ['pointerdown','mousedown','pointerup','mouseup','click','focus','focusin','blur','focusout','select','selectionchange']){
    for(const capture of [true,false])document.addEventListener(type,event=>{
     if(isLink(event.target)||event.type==='selectionchange')record(type,{capture,trusted:event.isTrusted,detail:event.detail??null,pointerType:event.pointerType??null});
    },capture);
   }
   if(traceEnabled){
   const select=HTMLInputElement.prototype.select;
   HTMLInputElement.prototype.select=function(...args){if(isLink(this))record('select-method-before');const result=select.apply(this,args);if(isLink(this))record('select-method-after');return result;};
   const range=HTMLInputElement.prototype.setSelectionRange;
   HTMLInputElement.prototype.setSelectionRange=function(...args){if(isLink(this))record('set-range-before',{args});const result=range.apply(this,args);if(isLink(this))record('set-range-after');return result;};
   }
   Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Native sharing permission denied','NotAllowedError');}});
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new DOMException('Clipboard denied','NotAllowedError');}}});
  },{traceEnabled:variant!=='control'});
  const row={width,variant,baselineSourceUnchanged:true,observations:{},trace:[],screenshots:[]};
  report.cases.push(row);
  try{
   await page.goto(origin+'/fixture?selection=1');
   const send=page.getByRole('button',{name:'Поделиться подборкой',exact:true});await send.waitFor();
   await page.getByRole('button',{name:'Текст подборки',exact:true}).click();
   await page.getByRole('textbox',{name:'Название подборки',exact:true}).fill('Подборка для Николая — автомобили из Китая');
   await page.evaluate(()=>{window.selectionTrace=[];});
   await send.click();
   const field=page.getByRole('textbox',{name:'Ссылка на подборку',exact:true});await field.waitFor();
   await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   const first=await field.inputValue();assert.match(first,/^http:\/\/127\.0\.0\.1:\d+\/s\/[A-Za-z0-9_-]{16}$/);
   assert.equal(await field.getAttribute('readonly'),'');
   if(variant!=='control'){
   row.observations.beforeClick=await page.evaluate(()=>window.selectionSnapshot());
   await field.evaluate((el,variant)=>{
    if(variant==='css-text')el.style.userSelect='text';
    if(variant==='explicit-range')document.addEventListener('click',event=>{if(event.target===el)el.setSelectionRange(0,el.value.length);},{once:true});
    if(variant==='deferred-select')document.addEventListener('click',event=>{if(event.target===el)requestAnimationFrame(()=>{if(document.activeElement===el)el.select();});},{once:true});
   },variant);
   }
   await field.click();
   row.observations.afterClick=await page.evaluate(()=>window.selectionSnapshot());
   row.observations.afterTask=await page.evaluate(()=>new Promise(resolve=>setTimeout(()=>resolve(window.selectionSnapshot()),0)));
   row.observations.afterFrame=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(window.selectionSnapshot()))));
   // Keep the screenshot of the settled click before direct API probes can
   // change its range. Diagnostic probes never count as release acceptance.
   const file=`${width}-${variant}.png`;await page.screenshot({path:path.join(out,file),fullPage:false});
   row.screenshots.push({path:file,phase:'after-click-task-frame',sha256:sha(fs.readFileSync(path.join(out,file)))});
   row.observations.directSelect=await field.evaluate(el=>{window.selectionRecord('direct-select-probe');el.select();return window.selectionSnapshot();});
   row.observations.directRange=await field.evaluate(el=>{window.selectionRecord('direct-range-probe');el.setSelectionRange(0,el.value.length);return window.selectionSnapshot();});
   row.trace=await page.evaluate(()=>window.selectionTrace);
  }catch(error){row.errorCode='diagnostic_case_failed';throw error;}
  finally{save();await context.close();}
 }
 assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.pageErrors,[]);
}catch(error){failure=error;report.errorCode='diagnostic_execution_failed';}
finally{
 try{
  assert.equal(git('rev-parse','HEAD'),runtimeSha);assert.equal(git('rev-parse','HEAD^{tree}'),runtimeTree);
  assert.equal(git('status','--porcelain'),'');
  assert.equal(sha(fs.readFileSync(path.join(runtimeRoot,componentPath))),componentSha256);
  report.sourceUnchangedAfter=true;
 }catch(error){report.sourceUnchangedAfter=false;report.sourceErrorCode='diagnostic_source_changed';failure??=error;}
 report.finishedAt=new Date().toISOString();save();await browser?.close();await new Promise(resolve=>server.close(resolve));
}
if(failure)throw failure;
console.log(JSON.stringify({kind:report.kind,runtimeSha,diagnosticOnly:true,cases:report.cases.map(({width,variant,observations})=>({width,variant,observations})),externalRequests:report.externalRequests.length,pageErrors:report.pageErrors.length}));

}
main().catch(()=>{console.log(JSON.stringify({kind:'selection-clipboard-selection-diagnostic-v1',diagnosticOnly:true,errorCode:'selection_clipboard_diagnostic_failed'}));process.exitCode=1;});
