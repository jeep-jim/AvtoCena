import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

assert.equal(Boolean(process.env.LIVE_ORIGIN),false,'offline fixture only');
const out='artifacts/japan-sanctions-filter';fs.mkdirSync(out,{recursive:true});
const files=['apps/web/components/catalog/CatalogFilters.tsx','apps/web/components/catalog/JapanSanctionsCheckbox.tsx','apps/web/components/catalog/JapanSanctionsGuide.tsx','apps/web/lib/catalog/ajes-result-filter.ts','apps/web/lib/dealers/selection-share.ts','tests/browser/japan-sanctions-filter-fixture.tsx','tests/browser/japan-sanctions-filter.mjs'];
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report={mode:'offline-fixture',sourceSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceHashes:Object.fromEntries(files.map(file=>[file,digest(file)])),passed:false,browserVerified:false,cases:[],pageErrors:[],externalRequests:[]};
const save=()=>fs.writeFileSync(`${out}/results.json`,JSON.stringify(report,null,2)+'\n');
const next={name:'fixture-navigation',setup(b){
  b.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'fixture-next'}));
  b.onLoad({filter:/.*/,namespace:'fixture-next'},args=>({loader:'js',resolveDir:process.cwd(),contents:args.path.endsWith('navigation')?`
    import {useSyncExternalStore} from 'react';
    const subscribe=callback=>{window.addEventListener('fixture:commit',callback);window.addEventListener('popstate',callback);return()=>{window.removeEventListener('fixture:commit',callback);window.removeEventListener('popstate',callback);};};
    const route=()=>location.pathname+location.search;const useRoute=()=>useSyncExternalStore(subscribe,route,route);
    const navigate=(url,replace=false)=>{history[replace?'replaceState':'pushState']({},'',url);window.dispatchEvent(new Event('fixture:commit'));};
    const router={push:url=>navigate(url),replace:url=>navigate(url,true),prefetch(){},refresh:()=>window.dispatchEvent(new Event('fixture:commit'))};
    export const useRouter=()=>router,usePathname=()=>{useRoute();return location.pathname;},useSearchParams=()=>{useRoute();return new URLSearchParams(location.search);};
  `:`import React from 'react';export default function Link({children,prefetch,scroll,replace,...props}){return React.createElement('a',props,children);}`}));
}};
await build({entryPoints:['tests/browser/japan-sanctions-filter-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:`${out}/fixture.js`,tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[next]});
const sources=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx'].map(file=>({file,text:fs.readFileSync(file,'utf8')}));
const imports=sources.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(m=>path.resolve(path.dirname(file),m[1])));
const inline=sources.flatMap(({text})=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes) = `([\s\S]*?)`;/g)].map(m=>m[1])).join('\n');
const css=await postcss([tailwindcss({content:['apps/web/components/home/**/*.tsx','apps/web/components/catalog/**/*.{ts,tsx}','apps/web/components/ui/**/*.tsx','apps/web/components/dealers/**/*.tsx','apps/web/components/layout/RoutePreloader.tsx','tests/browser/japan-sanctions-filter-fixture.tsx']}),autoprefixer]).process(imports.map(file=>fs.readFileSync(file,'utf8')).join('\n')+'\n'+inline,{from:'apps/web/app/globals.css'});
fs.writeFileSync(`${out}/app.css`,css.css);save();
if(process.argv.includes('--build-only')){console.log('Bundled sanctions filter fixture; browser not run.');process.exit(0);}
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
let server,browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
  server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://fixture');
    const file=path.join(out,path.basename(url.pathname));
    if(['fixture.js','fixture.css','app.css'].includes(path.basename(url.pathname))&&fs.existsSync(file)){
      res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/css');res.end(fs.readFileSync(file));return;
    }
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<!doctype html><html lang="ru" data-theme="${url.searchParams.get('theme')==='dark'?'dark':'light'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script>document.documentElement.dataset.theme=new URLSearchParams(location.search).get("theme")||sessionStorage.getItem("fixture-theme")||"light";sessionStorage.setItem("fixture-theme",document.documentElement.dataset.theme)</script><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>`);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
  for(const width of [390,1440])for(const theme of ['light','dark']){
    const context=await browser.newContext({viewport:{width,height:960},hasTouch:width<1024,serviceWorkers:'block'});
    const errors=[],external=[],api=[];
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin){external.push(url.origin+url.pathname);return route.abort();}
      if(url.pathname.startsWith('/api/')){api.push(url.pathname);return route.fulfill({json:url.pathname.includes('brand-counts')?{counts:{Toyota:24},modelCounts:{Toyota:1}}:{items:[],total:0}});}
      if(/\.(svg|png|jpg|webp|woff2?)$/.test(url.pathname))return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="gray"/></svg>'});
      return route.continue();
    });
    const page=await context.newPage();page.on('pageerror',error=>errors.push(String(error)));
    const row={width,theme,checks:[],passed:false};report.cases.push(row);save();
    const panel=page.locator(width===390?'.ac-mobile-filter-sheet':'.ac-catalog-filter-panel');
    const control=()=>panel.locator('[data-japan-sanctions-filter]');
    const checkbox=()=>control().getByRole('checkbox',{name:'Скрыть санкционные',exact:true});
    const ready=async()=>page.waitForFunction(()=>{const button=document.querySelector('button[aria-label="Открыть фильтры"]');return button&&!button.disabled;});
    const open=async()=>{await ready();if(width===390&&!await panel.isVisible())await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();await panel.waitFor({state:'visible'});};
    const waitQuery=async expected=>page.waitForFunction(expected=>new URLSearchParams(location.search).get('hideSanctioned')===expected&&new URLSearchParams(document.querySelector('[data-result-query]')?.getAttribute('data-result-query')).get('hideSanctioned')===expected,expected);
    try{
      await page.goto(`${origin}/cars/japan?drive=awd&city=${encodeURIComponent('Новокузнецк')}&theme=${theme}`);await open();
      assert.equal(await checkbox().isChecked(),false);
      const geometry=await control().evaluate(element=>{const box=element.getBoundingClientRect(),previous=element.previousElementSibling?.getBoundingClientRect();return {x:box.x,width:box.width,y:box.y,previousX:previous?.x,previousWidth:previous?.width,previousBottom:previous?.bottom};});
      assert.ok(Math.abs(geometry.x-geometry.previousX)<1&&Math.abs(geometry.width-geometry.previousWidth)<1,'same width and alignment as power filter');assert.ok(geometry.y>=geometry.previousBottom,'below power filter');
      row.checks.push('aligned-beneath-power-filter');
      await control().getByRole('button',{name:'Санкции: условия и исключения',exact:true}).click();
      const dialog=page.getByRole('dialog',{name:'Санкции и исключения',exact:true});await dialog.waitFor({state:'visible'});
      assert.equal(await dialog.locator('[data-sanctions-reference] tbody tr').count(),36);
      assert.equal(await checkbox().isChecked(),false,'question opens guide without selecting filter');
      assert.equal(new URL(page.url()).searchParams.get('hideSanctioned'),null);
      const guideRows=await dialog.locator('[data-sanctions-reference]').innerText();
      await page.screenshot({path:`${out}/${width}-${theme}-guide.png`,fullPage:false});
      await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(await panel.isVisible(),true,'closing guide preserves outer mobile filters');
      row.checks.push('same-36-row-guide-escape-preserves-filter-sheet');
      await checkbox().check();await waitQuery('1');assert.equal(await panel.isVisible(),true);assert.equal(await checkbox().isChecked(),true);
      assert.equal(new URL(page.url()).searchParams.get('drive'),'awd');assert.equal(new URL(page.url()).searchParams.get('city'),'Новокузнецк');
      row.checks.push('checkbox-applies-keeps-drive-city-and-mobile-open');
      await page.reload();await open();assert.equal(await checkbox().isChecked(),true);row.checks.push('reload-restores-checkbox');
      const chip=width===390?panel.getByRole('button',{name:'Убрать Скрыть санкционные',exact:true}):page.locator('.ac-catalog-selection').getByRole('button',{name:'Убрать Скрыть санкционные',exact:true});
      await chip.click();await waitQuery(null);assert.equal(await checkbox().isChecked(),false);row.checks.push('chip-reset-clears-flag');
      if(width===390){await panel.getByRole('button',{name:'Свернуть фильтры',exact:true}).click();await panel.waitFor({state:'hidden'});}
      // Start with a known route entry. On mobile, Back first closes the open
      // sheet and retains its applied query; only the next Back restores the
      // preceding route. This is the shared OverlayBackHistory contract.
      await page.goto(`${origin}/cars/japan?drive=awd&hideSanctioned=1&city=${encodeURIComponent('Новокузнецк')}&theme=${theme}`);await open();
      if(width===390)await page.waitForFunction(()=>Boolean(history.state?.acOverlayStep));
      await checkbox().uncheck();await waitQuery(null);
      assert.equal(new URL(page.url()).pathname,'/cars/japan','dealerBrowsingHref canonicalizes public navigation before the router push');
      if(width===390){
        const applied=page.url();await page.goBack();await panel.waitFor({state:'hidden'});await waitQuery(null);
        assert.equal(page.url(),applied,'Back closes the mobile sheet without undoing its applied query');row.checks.push('mobile-back-closes-sheet-keeps-applied-filter');
      }
      await page.goBack();await waitQuery('1');await open();assert.equal(await checkbox().isChecked(),true);row.checks.push('back-restores-selected-filter');
      if(width===390){await panel.getByRole('button',{name:'Свернуть фильтры',exact:true}).click();await panel.waitFor({state:'hidden'});}
      await page.locator('[data-fixture-badge]').getByRole('button',{name:'Санкции: условия и исключения',exact:true}).click();await dialog.waitFor({state:'visible'});
      assert.equal(await dialog.locator('[data-sanctions-reference]').innerText(),guideRows,'badge and question reuse identical reference');
      await dialog.getByRole('button',{name:'Закрыть санкции и исключения',exact:true}).click();row.checks.push('badge-and-question-share-reference');
      await open();await control().scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/${width}-${theme}-filter.png`,fullPage:false});
      await page.goto(`${origin}/cars/europe?theme=${theme}`);await open();assert.equal(await panel.locator('[data-japan-sanctions-filter]').count(),0);row.checks.push('other-market-has-no-japan-control');
      assert.deepEqual(errors,[]);assert.deepEqual(external,[]);row.apiRequestCount=api.length;row.passed=true;save();
    }catch(error){row.error=String(error);await page.screenshot({path:`${out}/${width}-${theme}-failure.png`,fullPage:false});throw error;}
    finally{report.pageErrors.push(...errors);report.externalRequests.push(...external);save();await context.close();}
  }
  report.passed=true;report.browserVerified=true;save();console.log(JSON.stringify({passed:true,mode:report.mode,cases:report.cases.length}));
}finally{save();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
