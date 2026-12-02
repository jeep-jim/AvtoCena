import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='artifacts/offer-share';fs.mkdirSync(out,{recursive:true});
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const report={version:1,kind:'offer-sharing-restoration-browser-v1',source:{runtimeSha:git('rev-parse','HEAD'),runtimeTreeSha:git('rev-parse','HEAD^{tree}')},workingTreeClean:git('status','--porcelain','--untracked-files=no')===''&&git('ls-files','--others','--exclude-standard','--','.',':(top,exclude)artifacts/**')==='',passed:false,startedAt:new Date().toISOString(),finishedAt:null,cases:[],screenshots:[],externalRequests:[],pageErrors:[],realMessengerDeliveryTested:false};
const writeReport=()=>fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2)+'\n');writeReport();
const built=await build({entryPoints:['tests/browser/offer-share-fixture.tsx'],bundle:true,format:'esm',platform:'browser',jsx:'automatic',write:false,tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'}});
const css=(await postcss([tailwindcss({content:['apps/web/components/catalog/ShareLinkButton.tsx','apps/web/components/ui/PublicSheet.tsx']})]).process('@tailwind base;@tailwind components;@tailwind utilities;:root{--ac-surface:#242d3b;--ac-surface-2:#303b4c;--ac-text:#f0f2f6;--ac-border:#394351}body{margin:0;background:#1b202b;color:var(--ac-text);font-family:Arial,sans-serif}main{padding:24px}input{color:var(--ac-text)}',{from:undefined})).css;
const targets=new Map();const requests=[];let count=0,shareGate=null,shareStarted=null;
const server=http.createServer(async(req,res)=>{
 if(req.url==='/api/share'){
  let body='';for await(const chunk of req)body+=chunk;const record=JSON.parse(body);const path='/s/'+String(++count).padStart(16,'0');targets.set(path,record);requests.push({path,record});const gate=shareGate;shareStarted?.();if(gate)await gate;
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({path}));return;
 }
 if(req.url.startsWith('/app.js')){res.setHeader('Content-Type','text/javascript');res.end(built.outputFiles[0].text);return;}
 if(req.url==='/app.css'){res.setHeader('Content-Type','text/css');res.end(css);return;}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Old title</title><link rel="canonical" href="/cars/offer/chevrolet-trax-2024--car"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`;
let browser;
const check=(width,scenario,checks)=>report.cases.push({width,scenario,passed:true,checks:Object.fromEntries(checks.map(key=>[key,true]))});
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:850},isMobile:width===390,hasTouch:width===390});
  const page=await context.newPage();const calculationRequests=[];
  page.on('pageerror',e=>report.pageErrors.push(String(e)));
  await context.route('**/*',r=>{const url=new URL(r.request().url());if(url.origin!==origin){report.externalRequests.push({origin:url.origin,method:r.request().method()});return r.abort();}if(url.pathname.includes('/calculate'))calculationRequests.push(url.pathname);return r.continue();});
  await page.addInitScript(()=>{
   window.copied=[];window.clipboardAttempts=[];window.nativeCalls=[];window.nativeCopyAttempts=[];window.clipboardMode='works';window.nativeMode='works';window.copyMode='denied';window.forceTouch=false;
   const realExec=document.execCommand.bind(document);
   document.execCommand=(command,...args)=>{if(command!=='copy')return realExec(command,...args);const field=document.activeElement;const attempt={value:field?.value,eventType:window.event?.type||null,trusted:window.event?.isTrusted===true,active:navigator.userActivation?.isActive===true,result:false};window.nativeCopyAttempts.push(attempt);if(window.copyMode==='native')attempt.result=realExec(command,...args);return attempt.result;};
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.clipboardAttempts.push(text);if(window.clipboardMode==='denied')throw new DOMException('denied','NotAllowedError');window.copied.push(text);}}});
   Object.defineProperty(navigator,'share',{configurable:true,get(){if(window.nativeMode==='unavailable')return undefined;return async value=>{window.nativeCalls.push(value);if(window.nativeMode==='cancel')throw new DOMException('cancel','AbortError');if(window.nativeMode==='not-allowed')throw new DOMException('denied','NotAllowedError');};}});
   const matchMedia=window.matchMedia.bind(window);window.matchMedia=query=>window.forceTouch&&query==='(hover: hover) and (pointer: fine)'?{matches:false}:matchMedia(query);
  });
  const field=()=>page.getByRole('textbox',{name:'Ссылка на автомобиль',exact:true});
  const ready=async()=>{await field().waitFor();await page.getByRole('button',{name:'Копировать',exact:true}).waitFor();await page.waitForFunction(()=>!document.querySelector('[role="dialog"] button[disabled]'));return field().inputValue();};
  const start=async(query='')=>{await page.goto(origin+'/cars/offer/old--car?utm_source=test&city='+encodeURIComponent('Новокузнецк')+'&dealer=dealer_topavto'+query);await page.locator('[data-offer-id]').waitFor();};
  const send=()=>page.getByRole('button',{name:'Поделиться ссылкой',exact:true}).click();
  const resultTarget=url=>{assert.equal(new URL(url).origin,origin);assert.match(new URL(url).pathname,/^\/s\/[A-Za-z0-9_-]{16}$/);return new URL(targets.get(new URL(url).pathname).path,origin);};
  const lastMessage=()=>page.evaluate(()=>window.copied.at(-1)||window.nativeCalls.at(-1)?.text);
  try{
   await start();await send();let url=await ready();let target=resultTarget(url);
   assert.equal(target.searchParams.get('calculation'),'11111111-1111-1111-1111-111111111111');assert.equal(target.searchParams.get('city'),'Новокузнецк');assert.equal(target.searchParams.get('dealer'),'dealer_topavto');assert.equal(target.searchParams.has('utm_source'),false);
   assert.equal(await lastMessage(),`Chevrolet Trax Turbo 1.2 — 2023, 1,5 л — 1 800 000 ₽\n${url}`);
   if(width===390)assert.deepEqual(await page.evaluate(()=>window.nativeCalls.at(-1)),{title:'Chevrolet Trax Turbo 1.2 — 2023, 1,5 л — 1 800 000 ₽',text:`Chevrolet Trax Turbo 1.2 — 2023, 1,5 л — 1 800 000 ₽\n${url}`});
   for(const mode of ['default','estimate','mini','native-failure']){
    await start();await page.evaluate(mode=>{if(['default','estimate'].includes(mode))delete document.querySelector('[data-offer-id]').dataset.offerSavedVersion;if(mode==='estimate')document.querySelector('.ac-inline-parameters').dataset.shareEstimate='eyJ5ZWFyIjoiMjAyMyJ9';if(mode==='mini')document.documentElement.dataset.miniapp='true';if(mode==='native-failure')window.nativeMode='not-allowed';},mode);await send();url=await ready();target=resultTarget(url);
    assert.equal(await lastMessage(),`Chevrolet Trax Turbo 1.2 — 2023, 1,5 л — 1 800 000 ₽\n${url}`);
    if(mode==='default')assert.equal(target.searchParams.has('calculation'),false);
    if(mode==='estimate'){assert.equal(target.searchParams.get('estimate'),'eyJ5ZWFyIjoiMjAyMyJ9');assert.equal(target.searchParams.has('calculation'),false);}
    if(mode==='mini'){assert.equal(targets.get(new URL(url).pathname).mini,true);assert.equal((await page.evaluate(()=>window.copied)).length,1);}
   }
   for(const mini of [false,true]){
    await start();if(mini)await page.evaluate(()=>document.documentElement.dataset.miniapp='true');await send();url=await ready();
    const beforeSend=await page.evaluate(()=>({native:window.nativeCalls.length,clipboard:window.clipboardAttempts.length,commands:window.nativeCopyAttempts.length}));
    await page.getByRole('button',{name:'Отправить',exact:true}).click();await ready();
    const afterSend=await page.evaluate(()=>({native:window.nativeCalls.length,clipboard:window.clipboardAttempts.length,commands:window.nativeCopyAttempts.length}));
    assert.deepEqual(afterSend,{...beforeSend,native:beforeSend.native+1});assert.equal(await page.evaluate(()=>window.nativeCalls.at(-1).text),`Chevrolet Trax Turbo 1.2 — 2023, 1,5 л — 1 800 000 ₽\n${url}`);
    assert.equal(resultTarget(url).searchParams.get('calculation'),'11111111-1111-1111-1111-111111111111');
   }
   await start('&gallery=1');
   const gallery=page.getByRole('dialog',{name:'Просмотр фотографий',exact:true});await gallery.waitFor();
   assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
   await gallery.getByRole('button',{name:'Поделиться автомобилем',exact:true}).click();url=await ready();
   assert.equal(await gallery.getByRole('textbox',{name:'Ссылка на автомобиль',exact:true}).inputValue(),url);
   assert.equal(await page.locator('.ac-public-sheet-backdrop').count(),0);
   await field().focus();assert.equal(await field().evaluate(el=>document.activeElement===el&&el.closest('dialog')?.open),true);
   assert.deepEqual(await field().evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,url.length]);
   const beforeGalleryCopy=await page.evaluate(()=>window.clipboardAttempts.length);
   await gallery.getByRole('button',{name:'Копировать',exact:true}).click();await page.getByRole('status').filter({hasText:'Ссылка скопирована'}).waitFor();
   assert.equal((await page.evaluate(()=>window.clipboardAttempts)).length,beforeGalleryCopy+1);assert.equal(await lastMessage(),`Chevrolet Trax Turbo 1.2 — 2023, 1,5 л — 1 800 000 ₽\n${url}`);
   await gallery.getByRole('button',{name:'Закрыть просмотр',exact:true}).click();await gallery.waitFor({state:'detached'});
   assert.equal(await field().count(),0);assert.deepEqual(await page.evaluate(()=>[document.body.style.overflow,document.documentElement.style.overflow]),['','']);
   check(width,'legacy-message',['captionAndUrl','savedCalculationPreserved','cityPreserved','dealerPreserved','defaultAndEstimatePreserved','miniPreserved','readyUrlVisible','explicitSendUsesNative','nativeDialogShareAccessible']);

   for(const pending of [false,true]){
    await start('&calculation=old&powerHp=200&estimate=eyJ5ZWFyIjoiMjAyMyJ9');
    await page.evaluate(pending=>{const main=document.querySelector('[data-offer-id]');main.dataset.offerShareYear='2020';main.dataset.offerShareEngineCc='4496';main.dataset.offerShareFuel='electric';const parameters=document.querySelector('.ac-inline-parameters');parameters.dataset.shareCity='Казань';parameters.dataset.shareYear='9999';parameters.dataset.shareEngineCc='9999';parameters.dataset.shareFuel='electric';parameters.dataset.shareEstimate='eyJ5ZWFyIjoiOTk5OSJ9';if(pending)parameters.dataset.sharePending='true';else parameters.dataset.shareError='Для расчёта под ключ заполните мощность в разделе «Мощность».';},pending);
    await send();url=await ready();target=resultTarget(url);
    for(const key of ['estimate','calculation','powerHp','direct'])assert.equal(target.searchParams.has(key),false);
    assert.equal(target.searchParams.get('city'),'Казань');assert.equal(await lastMessage(),`Chevrolet Trax Turbo 1.2 — Цена уточняется\n${url}`);
    assert.equal(await page.locator('.ac-inline-parameters').getAttribute(pending?'data-share-pending':'data-share-error'),pending?'true':'Для расчёта под ключ заполните мощность в разделе «Мощность».');
   }
   assert.deepEqual(calculationRequests,[]);check(width,'unfinished-calculation',['missingPowerShareAllowed','pendingShareAllowed','invalidEstimateOmitted','staleTotalOmitted','unsafeSpecsOmitted','noCalculationRequests','currentDraftCityPreserved']);

   await start();await page.evaluate(()=>{window.clipboardMode='denied';window.nativeMode='not-allowed';});await send();url=await ready();
   assert.deepEqual(await page.evaluate(()=>window.copied),[]);assert.doesNotMatch(await page.getByRole('status').innerText(),/скопирована|Clipboard|denied/);
   const preparedCount=requests.length;await field().click();assert.deepEqual(await field().evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,url.length]);
   await page.evaluate(()=>window.copyMode='native');await page.getByRole('button',{name:'Копировать',exact:true}).click();await page.getByRole('status').filter({hasText:'Ссылка скопирована'}).waitFor();
   assert.equal(await field().inputValue(),url);assert.equal(requests.length,preparedCount);
   const copyAttempt=await page.evaluate(()=>window.nativeCopyAttempts.at(-1));assert.equal(copyAttempt.result,true);assert.equal(copyAttempt.trusted,true);assert.equal(copyAttempt.eventType,'click');assert.equal(copyAttempt.active,true);
   const expected=`Chevrolet Trax Turbo 1.2 — 2023, 1,5 л — 1 800 000 ₽\n${url}`;assert.equal(copyAttempt.value,expected);
   await page.evaluate(()=>{const textarea=document.createElement('textarea');textarea.setAttribute('aria-label','Проверка вставки');document.querySelector('[role="dialog"]').append(textarea);textarea.focus();});
   const paste=page.getByRole('textbox',{name:'Проверка вставки',exact:true});await paste.press('Control+V');await page.waitForFunction(expected=>document.querySelector('textarea[aria-label="Проверка вставки"]').value===expected,expected);assert.equal(await paste.inputValue(),expected);await paste.evaluate(el=>el.remove());
   await page.screenshot({path:`${out}/${width}-offer-ready.png`});report.screenshots.push({width,height:850,path:`${width}-offer-ready.png`,sha256:createHash('sha256').update(fs.readFileSync(`${out}/${width}-offer-ready.png`)).digest('hex')});
   check(width,'clipboard-recovery',['realCopyPaste','urlVisibleAfterSuccess','noFalseSuccess','trustedClick','noExtraShortenerCall','fullMessageCopied']);

   await start();await page.evaluate(()=>{window.forceTouch=true;window.nativeMode='cancel';window.clipboardMode='denied';});await send();url=await ready();assert.equal((await page.evaluate(()=>window.nativeCalls)).length,1);assert.deepEqual(await page.evaluate(()=>window.clipboardAttempts),[]);assert.deepEqual(await page.evaluate(()=>window.nativeCopyAttempts),[]);
   await page.evaluate(()=>document.querySelector('.ac-inline-parameters').dataset.shareEstimate='eyJ5ZWFyIjoiMjAyNCJ9');
   // A saved version wins over an unused estimate, so invalidate using an actual scenario change.
   await page.evaluate(()=>{delete document.querySelector('[data-offer-id]').dataset.offerSavedVersion;document.querySelector('.ac-inline-parameters').dataset.shareYear='2024';});await field().waitFor({state:'detached'});
   let release;shareGate=new Promise(r=>release=r);const started=new Promise(r=>shareStarted=r);await send();await started;shareStarted=null;
   const beforeStale=await page.evaluate(()=>window.nativeCalls.length);await page.evaluate(()=>{document.querySelector('.ac-inline-parameters').dataset.shareYear='2025';document.querySelector('.ac-inline-parameters').dataset.shareEstimate='eyJ5ZWFyIjoiMjAyNSJ9';});release();shareGate=null;
   await page.getByRole('button',{name:'Параметры изменились. Поделитесь ещё раз',exact:true}).waitFor();assert.equal(await field().count(),0);assert.equal((await page.evaluate(()=>window.nativeCalls)).length,beforeStale);assert.deepEqual(await page.evaluate(()=>window.clipboardAttempts),[]);
   await page.evaluate(()=>window.nativeMode='works');await page.getByRole('button',{name:'Параметры изменились. Поделитесь ещё раз',exact:true}).click();const newUrl=await ready();assert.notEqual(newUrl,url);assert.equal(resultTarget(newUrl).searchParams.get('estimate'),'eyJ5ZWFyIjoiMjAyNSJ9');assert.match(await lastMessage(),/2025/);
   check(width,'cancel-and-stale',['nativeCancelNoCopy','staleResponseSuppressed','readyUrlInvalidatedOnChange','newParametersProduceNewTarget']);
  }finally{await context.close();}
 }
 assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.pageErrors,[]);assert.equal(report.cases.length,8);assert.equal(report.screenshots.length,2);report.passed=true;
}catch(error){report.error=String(error?.stack||error);throw error;}
finally{report.finishedAt=new Date().toISOString();writeReport();await browser?.close();await new Promise(r=>server.close(r));}
console.log(JSON.stringify({kind:report.kind,passed:report.passed,cases:report.cases.length,screenshots:report.screenshots.length,externalRequests:report.externalRequests.length,pageErrors:report.pageErrors.length}));
