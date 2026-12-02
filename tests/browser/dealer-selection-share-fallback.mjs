import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='artifacts/dealer-selection-share-fallback';
fs.mkdirSync(out,{recursive:true});
fs.rmSync(out+'/results.json',{force:true});
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const runtimeSha=git('rev-parse','HEAD'),runtimeTreeSha=git('rev-parse','HEAD^{tree}');
const workingTreeClean=git('status','--porcelain','--untracked-files=no')===''
 &&git('ls-files','--others','--exclude-standard','--','.',':(top,exclude)artifacts/**')==='';
const report={version:1,kind:'dealer-selection-clipboard-browser-v1',passed:false,source:{runtimeSha,runtimeTreeSha},workingTreeClean,startedAt:new Date().toISOString(),finishedAt:null,cases:[],screenshots:[],externalRequests:[],pageErrors:[],realMessengerDeliveryTested:false};
const writeReport=()=>fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2)+'\n');
writeReport();
const built=await build({entryPoints:['tests/browser/dealer-selection-share-fallback-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',write:false,tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'}});
const shares=[];let shareGate=null,onShare=null;
const server=http.createServer(async(req,res)=>{
 if(req.url==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(built.outputFiles[0].text);return;}
 if(req.url==='/api/share'){
  let body='';for await(const chunk of req)body+=chunk;
  const index=shares.push(JSON.parse(body));const gate=shareGate;onShare?.();if(gate)await gate;
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({path:'/s/'+String(index).padStart(16,'0')}));return;
 }
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--ac-border:#394351;--ac-text:#f0f2f6;--ac-surface:#242d3b;--ac-surface-2:#303b4c}*{box-sizing:border-box}body{margin:0;background:#1b202b;color:var(--ac-text);font-family:Arial,sans-serif}main{max-width:1100px;margin:auto;padding:28px 20px}h1{font-size:30px}button,input{font:inherit}button{border:0;color:inherit;cursor:pointer}.sr-only{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const expectUrlOnly=value=>{assert.equal(typeof value,'string');assert.match(value,/^http:\/\/127\.0\.0\.1:\d+\/s\/[A-Za-z0-9_-]{16}$/);assert.equal(new URL(value).origin,origin);return value;};
const selectionText=(url,caption='Новая подпись подборки')=>`${caption}\n${url}`;
const expectSelectionText=value=>{assert.equal(typeof value,'string');const lines=value.split('\n');assert.equal(lines.length,2);assert.ok(lines[0]);expectUrlOnly(lines[1]);return value;};
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:850},isMobile:width===390,hasTouch:width===390});
  const page=await context.newPage();
  page.on('pageerror',error=>report.pageErrors.push(String(error)));
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());if(url.origin===origin)return route.continue();
   report.externalRequests.push({method:route.request().method(),origin:url.origin});return route.abort();
  });
  await page.addInitScript(()=>{
   window.clipboardMode='denied';window.nativeShareMode='not-allowed';window.forceTouch=false;
   window.clipboardAttempts=[];window.nativeShareAttempts=[];window.copied=[];
   window.nativeCopyMode='denied';window.nativeCopyAttempts=[];
   const realExecCommand=document.execCommand.bind(document);
   document.execCommand=(command,...args)=>{
    if(command!=='copy')return realExecCommand(command,...args);
    const field=document.activeElement;
    const attempt={value:field?.value,selectionStart:field?.selectionStart,selectionEnd:field?.selectionEnd,
     eventType:window.event?.type||null,eventTrusted:window.event?.isTrusted===true,userActive:navigator.userActivation?.isActive===true,
     native:window.nativeCopyMode==='native',result:false};
    window.nativeCopyAttempts.push(attempt);
    if(window.nativeCopyMode==='throws')throw new DOMException('Command not allowed','NotAllowedError');
    if(window.nativeCopyMode==='native')attempt.result=realExecCommand(command,...args);
    return attempt.result;
   };
   const originalMatchMedia=window.matchMedia.bind(window);
   window.matchMedia=query=>window.forceTouch&&query==='(hover: hover) and (pointer: fine)'?{matches:false}:originalMatchMedia(query);
   Object.defineProperty(navigator,'share',{configurable:true,get(){
    if(window.nativeShareMode==='unavailable')return undefined;
    return async value=>{window.nativeShareAttempts.push(value);if(window.nativeShareMode==='not-allowed')throw new DOMException('Native sharing permission denied','NotAllowedError');if(window.nativeShareMode==='cancelled')throw new DOMException('Cancelled','AbortError');};
   }});
   Object.defineProperty(navigator,'clipboard',{configurable:true,get(){
    if(window.clipboardMode==='unavailable')return undefined;
    return {writeText:async value=>{window.clipboardAttempts.push(value);if(window.clipboardMode==='pending-denied')await new Promise((_resolve,reject)=>window.rejectClipboard=()=>reject(new DOMException('Delayed denial','NotAllowedError')));if(window.clipboardMode==='denied')throw new DOMException("Failed to execute 'writeText' on 'Clipboard': Write permission denied.",'NotAllowedError');window.copied.push(value);}};
   }});
  });
  try{
   await page.goto(origin+'/fixture?selection=1');
   const send=page.getByRole('button',{name:'Поделиться подборкой',exact:true});await send.waitFor();
   await page.getByRole('button',{name:'Текст подборки',exact:true}).click();
   const title=page.getByRole('textbox',{name:'Название подборки',exact:true});
   const custom='Подборка для Николая — автомобили из Китая';await title.fill(custom);
   await send.click();
   const field=page.getByRole('textbox',{name:'Ссылка на подборку',exact:true}),copy=page.getByRole('button',{name:'Копировать',exact:true});
   await field.waitFor();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   const first=expectUrlOnly(await field.inputValue());
   assert.equal(shares.at(-1).title,custom);assert.equal(shares.at(-1).mini,false);
   const query=new URL(shares.at(-1).path,origin);
   assert.equal(query.searchParams.get('make'),'Audi');assert.equal(query.searchParams.get('city'),'Новокузнецк');assert.equal(query.searchParams.get('budget'),'2500000');assert.equal(query.searchParams.get('selection'),'1');assert.equal(query.hash,'#catalog');
   assert.equal(await field.getAttribute('readonly'),'');
   await field.click();
   await page.waitForFunction(expected=>{
    const el=document.querySelector('input[aria-label="Ссылка на подборку"]');
    return el?.value===expected&&document.activeElement===el&&el.selectionStart===0&&el.selectionEnd===expected.length;
   },first,{timeout:2000});
   assert.deepEqual(await field.evaluate(el=>new Promise(resolve=>requestAnimationFrame(()=>resolve([el.selectionStart,el.selectionEnd])))),[0,first.length]);
   assert.deepEqual(await page.evaluate(()=>window.copied),[]);
   assert.doesNotMatch(await page.getByRole('status').innerText(),/writeText|Clipboard|permission|Ссылка скопирована/);
   const nativeAttempts=await page.evaluate(()=>window.nativeShareAttempts);
   assert.equal(nativeAttempts.length,width===390?1:0);
   for(const value of nativeAttempts)assert.deepEqual(value,{title:custom,text:selectionText(first,custom)});
   assert.deepEqual(await page.evaluate(()=>window.clipboardAttempts),[selectionText(first,custom)]);
   const bounds=await page.locator('[data-selection-dock]').boundingBox();assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width+1&&bounds.y>=0&&bounds.y+bounds.height<=851);
   const inputBounds=await field.boundingBox(),copyBounds=await copy.boundingBox();assert.ok(inputBounds&&copyBounds&&inputBounds.width>100&&inputBounds.x+inputBounds.width<=copyBounds.x);
   await page.screenshot({path:`${out}/${width}-clipboard-denied.png`,fullPage:false});
   report.screenshots.push({width,height:850,path:`${width}-clipboard-denied.png`,sha256:createHash('sha256').update(fs.readFileSync(`${out}/${width}-clipboard-denied.png`)).digest('hex')});

   const preparedCount=shares.length;
   await copy.click();await page.waitForFunction(()=>window.clipboardAttempts.length===2);await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   assert.equal(await field.inputValue(),first);assert.equal(shares.length,preparedCount);assert.equal((await page.evaluate(()=>window.nativeShareAttempts)).length,nativeAttempts.length);
   await page.evaluate(()=>window.clipboardMode='unavailable');await copy.click();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   assert.equal(await field.inputValue(),first);assert.equal(shares.length,preparedCount);assert.deepEqual(await page.evaluate(()=>window.copied),[]);

   await title.fill('Новая подпись подборки');await field.waitFor({state:'detached'});
   await send.click();await field.waitFor();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   const titled=expectUrlOnly(await field.inputValue());assert.notEqual(titled,first);assert.equal(shares.at(-1).title,'Новая подпись подборки');
   await page.evaluate(()=>window.dispatchEvent(new CustomEvent('avtocena:dealer-selection',{detail:{dealerId:'dealer_topavto',query:'make=Toyota&city=Томск&budget=3000000',pending:false,filtersOpen:false}})));
   await field.waitFor({state:'detached'});assert.equal(await title.inputValue(),'Новая подпись подборки');
   await send.click();await field.waitFor();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   const filtered=expectUrlOnly(await field.inputValue());assert.notEqual(filtered,titled);
   const filteredQuery=new URL(shares.at(-1).path,origin);assert.equal(filteredQuery.searchParams.get('make'),'Toyota');assert.equal(filteredQuery.searchParams.get('city'),'Томск');assert.equal(filteredQuery.searchParams.get('budget'),'3000000');assert.equal(shares.at(-1).title,'Новая подпись подборки');
   await page.getByRole('button',{name:'Скрыть панель подборки',exact:true}).click();await field.waitFor({state:'detached'});
   await page.evaluate(()=>window.dispatchEvent(new CustomEvent('avtocena:dealer-selection-open',{detail:{dealerId:'dealer_topavto'}})));
   await field.waitFor();assert.equal(await field.inputValue(),filtered);assert.equal(await title.inputValue(),'Новая подпись подборки');

   await page.evaluate(()=>{window.forceTouch=true;window.nativeShareMode='cancelled';window.clipboardMode='denied';});
   const beforeCancel=await page.evaluate(()=>window.clipboardAttempts.length),beforeCancelRequests=shares.length;
   const nativeCopyBeforeCancel=await page.evaluate(()=>window.nativeCopyAttempts.length);
   await send.click();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   assert.equal(await page.evaluate(()=>window.clipboardAttempts.length),beforeCancel);assert.equal(shares.length,beforeCancelRequests);assert.deepEqual(await page.evaluate(()=>window.copied),[]);
   assert.equal(await page.evaluate(()=>window.nativeCopyAttempts.length),nativeCopyBeforeCancel);
   await page.evaluate(()=>window.nativeShareMode='not-allowed');
   for(let attempt=0;attempt<2;attempt++){
    await send.click();await page.waitForFunction(expected=>window.clipboardAttempts.length===expected,beforeCancel+attempt+1);await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
    assert.equal(await field.inputValue(),filtered);assert.equal(shares.length,beforeCancelRequests);assert.doesNotMatch(await page.getByRole('status').innerText(),/NotAllowed|permission|Ссылка скопирована/);
   }
   const nativeBeforeCopy=await page.evaluate(()=>window.nativeShareAttempts.length);
   await page.evaluate(()=>window.clipboardMode='success');await copy.click();await page.waitForFunction(()=>window.copied.length===1);
   assert.equal(await field.inputValue(),filtered);assert.equal(await page.getByRole('status').innerText(),'Ссылка скопирована');assert.deepEqual(await page.evaluate(()=>window.copied),[selectionText(filtered)]);assert.equal(await page.evaluate(()=>window.nativeShareAttempts.length),nativeBeforeCopy);assert.equal(shares.length,beforeCancelRequests);

   await page.evaluate(()=>{window.nativeShareMode='unavailable';window.clipboardMode='denied';window.dispatchEvent(new CustomEvent('avtocena:dealer-selection',{detail:{dealerId:'dealer_topavto',query:'make=Honda&city=Омск',pending:false,filtersOpen:false}}));});
   const beforeStale=await page.evaluate(()=>window.clipboardAttempts.length);
   let release;shareGate=new Promise(resolve=>release=resolve);const received=new Promise(resolve=>onShare=resolve);
   await send.click();await received;
   await page.evaluate(async()=>{window.dispatchEvent(new CustomEvent('avtocena:dealer-selection',{detail:{dealerId:'dealer_topavto',query:'make=Honda&city=Красноярск',pending:false,filtersOpen:false}}));await new Promise(resolve=>requestAnimationFrame(resolve));});
   release();shareGate=null;onShare=null;
   await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   assert.equal(await field.count(),0);assert.equal(await page.evaluate(()=>window.clipboardAttempts.length),beforeStale);assert.deepEqual(await page.evaluate(()=>window.copied),[selectionText(filtered)]);
   for(const value of await page.evaluate(()=>window.clipboardAttempts))expectSelectionText(value);
   for(const value of await page.evaluate(()=>window.nativeShareAttempts)){assert.deepEqual(Object.keys(value),['title','text']);expectSelectionText(value.text);assert.equal(value.text.split('\n')[0],value.title);}

   // Verify the system clipboard with a trusted keyboard paste. Granting a read
   // permission can also broaden writing in Chromium and would mask this bug.
   const readNativeClipboard=async()=>{
    await page.evaluate(()=>{
     window.clipboardPasteObserved=null;window.clipboardPastePrevious=document.activeElement;
     const field=document.createElement('textarea');field.id='native-clipboard-paste-probe';
     field.setAttribute('aria-label','Native clipboard verification');
     field.style.cssText='position:fixed;top:0;left:0;width:200px;height:40px;font-size:16px;z-index:999';
     field.addEventListener('paste',event=>window.clipboardPasteObserved={trusted:event.isTrusted,text:event.clipboardData?.getData('text/plain')});
     document.body.appendChild(field);field.focus({preventScroll:true});
    });
    try{
     await page.keyboard.press(process.platform==='darwin'?'Meta+V':'Control+V');
     await page.waitForFunction(()=>window.clipboardPasteObserved!==null,null,{timeout:2000});
     const pasted=await page.evaluate(()=>({event:window.clipboardPasteObserved,value:document.getElementById('native-clipboard-paste-probe').value}));
     assert.equal(pasted.event.trusted,true);assert.equal(pasted.event.text,pasted.value);return pasted.value;
    }finally{
     await page.evaluate(()=>{document.getElementById('native-clipboard-paste-probe')?.remove();if(window.clipboardPastePrevious?.isConnected)window.clipboardPastePrevious.focus({preventScroll:true});delete window.clipboardPastePrevious;delete window.clipboardPasteObserved;});
    }
   };
   const changeQuery=async make=>page.evaluate(async make=>{
    window.dispatchEvent(new CustomEvent('avtocena:dealer-selection',{detail:{dealerId:'dealer_topavto',query:'make='+make+'&city=Новокузнецк',pending:false,filtersOpen:false}}));
    await new Promise(resolve=>requestAnimationFrame(resolve));
   },make);
   const assertRealCopy=async(expected,insideClick=true)=>{
    assert.equal(await readNativeClipboard(),expected);
    const attempt=await page.evaluate(()=>window.nativeCopyAttempts.at(-1));
    assert.equal(attempt.native,true);assert.equal(attempt.result,true);assert.equal(attempt.value,expected);
    assert.deepEqual([attempt.selectionStart,attempt.selectionEnd],[0,expected.length]);
    if(insideClick){assert.equal(attempt.eventType,'click');assert.equal(attempt.eventTrusted,true);}
    assert.equal(attempt.userActive,true);
    assert.equal(await page.locator('[data-selection-copy]').count(),0);
   };
   await page.evaluate(()=>{window.clipboardMode='denied';window.nativeCopyMode='denied';});
   await changeQuery('Volvo');await send.click();await field.waitFor();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   const nativeDeniedUrl=expectUrlOnly(await field.inputValue()),nativeDeniedRequestCount=shares.length;
   const asyncBeforeNativeRetry=await page.evaluate(()=>window.clipboardAttempts.length);
   await page.evaluate(()=>window.nativeCopyMode='native');await copy.click();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   assert.equal(await page.getByRole('status').innerText(),'Ссылка скопирована');assert.equal(await field.inputValue(),nativeDeniedUrl);await assertRealCopy(selectionText(nativeDeniedUrl));
   assert.equal(await page.evaluate(()=>window.clipboardAttempts.length),asyncBeforeNativeRetry);assert.equal(shares.length,nativeDeniedRequestCount);

   // The primary button must also copy after a normal fast preparation response
   // when the browser permits its native command and Async Clipboard is denied.
   await changeQuery('Subaru');const beforeFreshRequests=shares.length;
   const beforeFreshAsync=await page.evaluate(()=>window.clipboardAttempts.length);
   await send.click();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   assert.equal(shares.length,beforeFreshRequests+1);assert.equal(new URL(shares.at(-1).path,origin).searchParams.get('make'),'Subaru');
   const freshUrl=expectUrlOnly(origin+'/s/'+String(shares.length).padStart(16,'0'));
   assert.equal(await field.inputValue(),freshUrl);assert.equal(await page.getByRole('status').innerText(),'Ссылка скопирована');
   assert.equal(await page.evaluate(()=>window.clipboardAttempts.length),beforeFreshAsync+1);await assertRealCopy(selectionText(freshUrl),false);

   await page.evaluate(()=>{window.clipboardMode='unavailable';window.nativeCopyMode='denied';});
   await changeQuery('Kia');await send.click();await field.waitFor();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   const nativeMissingUrl=expectUrlOnly(await field.inputValue()),nativeMissingRequestCount=shares.length;
   assert.notEqual(nativeMissingUrl,nativeDeniedUrl);
   await page.evaluate(()=>window.nativeCopyMode='native');await copy.click();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   assert.equal(await page.getByRole('status').innerText(),'Ссылка скопирована');assert.equal(await field.inputValue(),nativeMissingUrl);await assertRealCopy(selectionText(nativeMissingUrl));assert.equal(shares.length,nativeMissingRequestCount);

   await page.evaluate(()=>{window.clipboardMode='pending-denied';window.nativeCopyMode='native';});
   await changeQuery('Mazda');const beforeStaleNative=await page.evaluate(()=>window.nativeCopyAttempts.length);
   await send.click();await page.waitForFunction(()=>typeof window.rejectClipboard==='function');
   await changeQuery('Lexus');await page.evaluate(()=>window.rejectClipboard());
   await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   assert.equal(await page.evaluate(()=>window.nativeCopyAttempts.length),beforeStaleNative);assert.equal(await field.count(),0);
   assert.equal(await readNativeClipboard(),selectionText(nativeMissingUrl));assert.notEqual(await page.getByRole('status').count()?await page.getByRole('status').innerText():'','Ссылка скопирована');

   await page.evaluate(()=>{window.clipboardMode='unavailable';window.nativeCopyMode='throws';});
   await send.click();await field.waitFor();await page.waitForFunction(()=>!document.querySelector('.dealer-selection-send').disabled);
   expectUrlOnly(await field.inputValue());assert.doesNotMatch(await page.getByRole('status').innerText(),/NotAllowed|permission|Ссылка скопирована/);
   assert.equal(await page.locator('[data-selection-copy]').count(),0);assert.equal(await readNativeClipboard(),selectionText(nativeMissingUrl));
   report.cases.push({id:`clipboard-fallback-${width}`,width,checks:{customTitleStored:true,filtersAndCityPreserved:true,captionAndUrl:true,linkRemainsVisible:true,deniedClipboardVisible:true,manualSelection:true,responsiveFallback:true,retryReusesLink:true,missingClipboardVisible:true,titleChangeInvalidates:true,filtersChangeInvalidates:true,closeReopenPreserves:true,nativeCancelDoesNotCopy:true,repeatedNativeDeniedFallsBack:true,successfulRetry:true,stalePreparationNotShared:true,noRawError:true,noFalseCopied:true,legacyRetryInsideClick:true,deniedAsyncNativeClipboard:true,missingAsyncNativeClipboard:true,actualClipboardTextMatches:true,nativeCopyFailureVisible:true,temporaryCopyFieldCleanup:true,staleAsyncFailureNotCopied:true}});
  }catch(error){await page.screenshot({path:`${out}/${width}-failure.png`,fullPage:true});throw error;}finally{writeReport();await context.close();}
 }
 assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.pageErrors,[]);assert.equal(report.cases.length,2);assert.equal(report.screenshots.length,2);
 report.passed=true;
}finally{report.finishedAt=new Date().toISOString();writeReport();await browser?.close();await new Promise(resolve=>server.close(resolve));}
