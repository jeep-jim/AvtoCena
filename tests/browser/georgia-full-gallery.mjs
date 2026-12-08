import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import sharp from 'sharp';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=path.resolve(process.env.GEORGIA_FULL_GALLERY_OUT||'artifacts/georgia-full-gallery');
fs.mkdirSync(out,{recursive:true});
const fixture='tests/browser/georgia-full-gallery-fixture.tsx';
await build({entryPoints:[fixture],bundle:true,format:'esm',platform:'browser',jsx:'automatic',outdir:out,entryNames:'fixture',
 tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'next-transport',setup(b){
  b.onResolve({filter:/^next\/(link|navigation)$/},args=>({path:args.path,namespace:'mock'}));
  b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='next/link'
   ?`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`
   :`export const usePathname=()=>location.pathname,useSearchParams=()=>new URLSearchParams(location.search),useRouter=()=>({prefetch(){}});`,
   loader:'jsx',resolveDir:process.cwd()}));
 }}]});
const css=await postcss([tailwindcss({content:[fixture,'apps/web/components/catalog/{VehicleGallery,RecoverablePhoto,PhotoBrowser,ShareLinkButton,FavoriteToggle,AuctionSheetHelp,AuctionSheetAi}.tsx']})])
 .process('@tailwind base;@tailwind components;@tailwind utilities;html{background:#1b222c;color:white;font-family:Arial,sans-serif;--ac-surface:#1b222c;--ac-text:#fff;--ac-muted:#b8c0cd;--ac-surface-2:#303b4c;--ac-border:#465368}',{from:undefined});
fs.writeFileSync(path.join(out,'app.css'),css.css);
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>';
const pictures=new Map();
for(let number=1;number<=41;number++){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="853"><rect width="1280" height="853" fill="hsl('+number*37%360+',45%,25%)"/><text x="640" y="440" fill="white" font-family="sans-serif" font-size="180" text-anchor="middle">'+number+'</text><text x="640" y="550" fill="white" font-family="sans-serif" font-size="35" text-anchor="middle">Controlled gallery fixture</text></svg>';
 pictures.set('/photos/'+number+'.jpg',await sharp(Buffer.from(svg)).jpeg({quality:85}).toBuffer());
}
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(pictures.has(url.pathname)){res.setHeader('Content-Type','image/jpeg');res.setHeader('Cache-Control','public, max-age=3600');res.end(pictures.get(url.pathname));return;}
 if(['/cars/georgia','/cars/offer/gallery-fixture/control'].includes(url.pathname)){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
 const file=path.resolve(out,'.'+url.pathname);
 if(!file.startsWith(out+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
const sourceFiles=['apps/web/lib/catalog/image-quality.ts','apps/web/lib/catalog/offer-images.ts',
 'apps/web/components/catalog/VehicleGallery.tsx','apps/web/components/catalog/PhotoBrowser.tsx',
 'apps/web/components/catalog/RecoverablePhoto.tsx','apps/web/app/(public)/cars/offer/[id]/page.tsx',
 'tests/georgia-full-gallery.test.ts',fixture,'tests/browser/georgia-full-gallery.mjs'];
const results=[],report={version:1,kind:'georgia-full-gallery-controlled-browser-v1',fixture:true,
 runtimeSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 runtimeTree:execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim(),
 runtimeDirty:execFileSync('git',['status','--porcelain','--untracked-files=all','--',...sourceFiles],{encoding:'utf8'}).trim()!=='',
 sourceHashes:Object.fromEntries(sourceFiles.map(file=>[file,createHash('sha256').update(fs.readFileSync(file)).digest('hex')])),
 passed:false,cases:results};
const expectedContext={city:'Владивосток',preparedCut:'gen_georgia_37_1'};
function contextOf(url){const query=new URL(url).searchParams;return {city:query.get('city'),preparedCut:query.get('preparedCut')};}
async function mainPhoto(page,number,count){
 const main=page.getByRole('button',{name:'Открыть фотографии автомобиля',exact:true});
 await page.waitForFunction(({number,count})=>document.querySelector('button[aria-label="Открыть фотографии автомобиля"] .ac-on-image')?.textContent?.trim()===number+' / '+count,{number,count});
 const image=main.locator('img[data-photo-primary]');
 assert.equal(new URL(await image.getAttribute('src'),origin).pathname,'/photos/'+number+'.jpg');
 await image.evaluate(image=>image.decode());
 assert.equal(await image.evaluate(image=>image.naturalWidth),1280);
}
async function screenshot(page,name){const file=path.join(out,name);await page.screenshot({path:file,fullPage:true});return {file:name,sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex')};}
async function zoomPhoto(page,dialog,number){
 await page.waitForFunction(number=>new URL(document.querySelector('dialog [data-zoom-image]')?.getAttribute('src')||'/',location.origin).pathname==='/photos/'+number+'.jpg',number);
 const image=dialog.locator('[data-zoom-image]');await image.evaluate(image=>image.decode());
 assert.equal(await image.evaluate(image=>image.naturalWidth),1280);
}
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width<500,hasTouch:width<500});
  const page=await context.newPage(),errors=[],external=[],requests=[],httpFailures=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('request',request=>requests.push(new URL(request.url()).pathname));
  page.on('response',response=>{if(response.status()>=400)httpFailures.push({path:new URL(response.url()).pathname,status:response.status()});});
  await page.route('**/*',route=>{if(new URL(route.request().url()).origin!==origin){external.push(new URL(route.request().url()).origin);return route.abort();}return route.continue();});
  const query=new URLSearchParams(expectedContext),catalog=origin+'/cars/georgia?'+query;
  await page.goto(catalog);await page.getByRole('link',{name:'Открыть автомобиль',exact:true}).click();
  await mainPhoto(page,1,37);const detailUrl=page.url();
  const rail=page.locator('[data-gallery-thumbnail-rail]').filter({visible:true});
  assert.equal(await rail.count(),1);assert.equal(await rail.locator('button').count(),37);
  for(const number of [31,37]){await rail.getByRole('button',{name:'Открыть фото '+number,exact:true}).click();await mainPhoto(page,number,37);}
  const galleryShot=await screenshot(page,'gallery-'+width+'.png');
  await page.getByRole('button',{name:'Открыть фотографии автомобиля',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Фотографии Контрольный автомобиль',exact:true});await dialog.waitFor();
  assert.equal(await dialog.locator('[data-photo-index]').count(),37);
  await dialog.getByRole('button',{name:'Увеличить фото 37',exact:true}).click();
  await zoomPhoto(page,dialog,37);
  await dialog.getByRole('button',{name:'Следующее фото',exact:true}).click();
  await zoomPhoto(page,dialog,1);
  await dialog.getByRole('button',{name:'Предыдущее фото',exact:true}).click();
  await zoomPhoto(page,dialog,37);
  const modalShot=await screenshot(page,'modal-'+width+'.png');
  await dialog.getByRole('button',{name:'Ко всем фотографиям',exact:true}).click();
  await dialog.getByRole('button',{name:'Закрыть галерею',exact:true}).click();await mainPhoto(page,37,37);
  assert.equal(page.url(),detailUrl);assert.deepEqual(contextOf(page.url()),expectedContext);
  await page.getByRole('button',{name:'Обновить до 41 фото',exact:true}).click();await mainPhoto(page,1,41);
  assert.equal(await rail.locator('button').count(),41);
  await rail.getByRole('button',{name:'Открыть фото 41',exact:true}).click();await mainPhoto(page,41,41);
  await page.goBack();assert.equal(page.url(),catalog);await page.getByRole('link',{name:'Открыть автомобиль',exact:true}).waitFor();
  await page.goForward();await mainPhoto(page,1,37);assert.deepEqual(contextOf(page.url()),expectedContext);
  await page.reload();await mainPhoto(page,1,37);assert.deepEqual(contextOf(page.url()),expectedContext);
  await page.goto(origin+'/cars/offer/gallery-fixture/control?'+new URLSearchParams({...expectedContext,market:'korea'}));
  await mainPhoto(page,1,30);assert.equal(await page.locator('[data-gallery-thumbnail-rail]').filter({visible:true}).locator('button').count(),30);
  await page.getByRole('button',{name:'Обновить до 41 фото',exact:true}).click();await mainPhoto(page,1,30);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(httpFailures,[]);
  assert.equal(requests.filter(url=>url.startsWith('/api/')).length,0);
  assert.equal(requests.filter(url=>url.includes('/banner/')||url.includes('promo')).length,0);
  results.push({width,passed:true,photos:37,updatedPhotos:41,openedPhotos:[31,37,41],modalTiles:37,
   nextAndPreviousWrap:true,cityAndCutPreserved:true,backForward:true,warmReload:true,otherMarketPhotos:30,
   pageErrors:errors.length,externalRequests:external.length,apiRequests:0,httpFailures:httpFailures.length,
   requestCount:requests.length,imageRequests:requests.filter(url=>url.startsWith('/photos/')).length,screenshots:[galleryShot,modalShot]});
  await context.close();
 }
 report.passed=true;
}finally{
 await browser?.close();await new Promise(resolve=>server.close(resolve));
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify(report,null,2));
