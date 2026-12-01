import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='artifacts/japan-mini-related-count';fs.mkdirSync(out,{recursive:true});
fs.rmSync(out+'/results.json',{force:true});
const startedAt=new Date().toISOString();
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const runtimeSha=git('rev-parse','HEAD'),runtimeTree=git('rev-parse','HEAD^{tree}');
// Earlier browser fixtures generate artifacts; tracked changes and other untracked files remain forbidden.
const workingTreeClean=git('status','--porcelain','--untracked-files=no')===''
 && git('ls-files','--others','--exclude-standard','--','.',':(top,exclude)artifacts/**')==='';
const built=await build({entryPoints:['tests/browser/japan-mini-related-count-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',write:false,tsconfig:'apps/web/tsconfig.json',
 define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[{name:'local-recommendation-fixture',setup(builder){
  builder.onResolve({filter:/\/DealerBrowsingContext$|\/CatalogCard$/},args=>({path:args.path,namespace:'fixture'}));
  builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'jsx',resolveDir:process.cwd(),contents:args.path.endsWith('/DealerBrowsingContext')
   ?'import React from "react";export const useDealerBrowsing=()=>null;export const DealerLink=({children,...props})=><a {...props}>{children}</a>;'
   :'import React from "react";export const CatalogCard=({offer})=><article data-offer-id={offer.id}>{offer.make} {offer.model}</article>;'}));
 }}]});
const server=http.createServer((req,res)=>{
 res.setHeader('Content-Type',req.url==='/fixture.js'?'text/javascript':'text/html; charset=utf-8');
 res.end(req.url==='/fixture.js'?built.outputFiles[0].text:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#1b202b;color:#f0f2f6;font-family:Arial,sans-serif}main{max-width:1100px;margin:auto;padding:20px}a{color:inherit}h1{font-size:36px}h2{display:flex;gap:8px;align-items:center}h2 svg{width:30px;height:22px}.fixture-modes{display:flex;gap:6px;flex-wrap:wrap;margin:24px 0}button{padding:9px;border:1px solid #758195;border-radius:5px}.ac-result-rail{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}article{min-height:100px;padding:12px;background:#283344;border-radius:14px}.ac-market-result-count{font-size:14px;font-weight:400}[data-source-preserved],[data-bmw-title],[data-bmw-brand],[data-china-title]{display:none}@media(max-width:600px){.ac-result-rail{grid-template-columns:repeat(2,minmax(0,1fr))}}</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
let browser;
const cases=[],screenshots=[],externalRequests=[],pageErrors=[];
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:850}}),page=await context.newPage();
  const errors=[],external=[];page.on('pageerror',error=>errors.push(String(error)));
  await context.route('**/*',route=>{
   if(new URL(route.request().url()).origin===origin)return route.continue();
   external.push(route.request().url());return route.abort();
  });
  await page.goto(origin);await page.waitForFunction(()=>document.documentElement.dataset.ready==='true');
  assert.equal(await page.locator('[data-mini-title]').textContent(),'MINI');
  assert.equal(await page.locator('[data-mini-brand]').textContent(),'MINI');
  assert.equal(await page.locator('[data-mini-model]').count(),0,'unknown model stays unnamed');
  assert.equal(await page.locator('[data-mini-offer]').getAttribute('href'),'/cars/offer/ajes-stats-mini_fixture/bmw-mini-2013');
  assert.equal(await page.locator('[data-mini-brand]').getAttribute('href'),'/cars?market=japan&make=BMW&model=MINI');
  assert.equal(await page.locator('[data-source-preserved]').textContent(),'true');
  assert.match(await page.locator('[data-bmw-title]').textContent(),/^BMW /);
  assert.equal(await page.locator('[data-bmw-brand]').getAttribute('href'),'/cars/brand/bmw');
  assert.equal(await page.locator('[data-china-title]').textContent(),'BMW MINI');
  const market=page.locator('[data-related-section="market"]'),label=market.locator('[data-japan-count-label]');
  assert.equal(await label.textContent(),'639\u00a0017');
  assert.equal(await market.locator('[data-japan-count-status]').getAttribute('data-japan-count-status'),'bounded');
  assert.equal(await market.locator('[data-japan-source-total]').getAttribute('data-japan-source-total'),'639014');
  assert.equal(await market.locator('[data-related-stock-total]').getAttribute('data-related-stock-total'),'3');
  assert.equal(await market.locator('[data-catalog-market-count]').count(),0,'source evidence is not marked exact');
  assert.equal(await market.locator('[data-offer-id]').count(),4,'four preview cards do not become the total');
  assert.equal(await market.getByRole('link',{name:'Все →'}).getAttribute('href'),'/cars?market=japan&stock=all');
  await page.screenshot({path:`${out}/${width}-source.png`,fullPage:false});
  screenshots.push({width,height:850,path:`${width}-source.png`,sha256:createHash('sha256').update(fs.readFileSync(`${out}/${width}-source.png`)).digest('hex')});
  for(const mode of ['stale','unknown','unproven','stock-unavailable','zero']){
   await page.locator(`[data-count-mode="${mode}"]`).click();
   await page.waitForFunction(mode=>document.querySelector(`[data-count-mode="${mode}"]`)?.getAttribute('aria-pressed')==='true',mode);
   assert.equal(await label.textContent(),mode==='stale'?'639\u00a0017':mode==='zero'?'0':'',mode);
   assert.equal(await market.locator('[data-catalog-market-count]').count(),mode==='zero'?1:0,mode);
   if(mode==='zero')assert.equal(await market.locator('[data-catalog-market-count]').getAttribute('data-catalog-market-count'),'0');
   if(mode==='stale')assert.equal(await market.locator('[data-japan-count-status]').getAttribute('data-japan-count-status'),'stale');
   assert.doesNotMatch(await market.locator('h2').textContent(),/—|Найдено|Показано|По последним|сохранён|данные на/);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[],'fixture never requests external data or photos');
  externalRequests.push(...external);pageErrors.push(...errors);
  cases.push({viewport:{width,height:850},passed:true,checks:{miniLabel:true,sourceIdentityAndUrlPreserved:true,ordinaryBmwAndChinaPreserved:true,sourceCountPlusStock:true,precisionMetadata:true,stale:true,unknown:true,unproven:true,stockUnavailable:true,zero:true,duplicateCountAbsent:true,stockAllLink:true}});
  await context.close();
 }
 const report={version:1,kind:'japan-mini-related-count-browser-v1',mode:'local-fixture',runtimeSha,runtimeTree,workingTreeClean,startedAt,finishedAt:new Date().toISOString(),passed:true,browserVerified:true,externalRequests,pageErrors,cases,screenshots};
 fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
