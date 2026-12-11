import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
test('dealer directions show full counts and shared green stock only when Japan is enabled',async()=>{
 const state={previews:[] as string[],greenReads:0,fail:false,searches:[] as string[]};(globalThis as any).__dealerMarketsTest=state;
 const result=await build({stdin:{contents:"export {DealerOfferMarkets} from './apps/web/components/dealers/DealerOfferMarkets';",resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'node',format:'cjs',packages:'external',jsx:'automatic',write:false,plugins:[{name:'isolated-catalog',setup(b){
 b.onResolve({filter:/^@\/lib\/catalog\/(catalog-saved-previews|storage|ajes-catalog|green-corner|market-page|live-business-pricing|related-offer-selection)$/},a=>({path:a.path,namespace:'fixture'}));
 b.onResolve({filter:/CatalogCard$|CatalogMarketFlag$|GreenCornerRail$|DealerBrowsingContext$|AjesRail$/},a=>({path:a.path,namespace:'fixture'}));
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({loader:'js',contents:a.path.endsWith('AjesRail')?`export const AjesRail=({market})=>'PAID:'+market;`:a.path.endsWith('/ajes-catalog')?`export async function readAjesCatalogPage(){return {items:[{id:'korea'}],total:12345};}`:a.path.endsWith('/storage')?`export async function searchOffers(query){globalThis.__dealerMarketsTest.searches.push(query.market);if(globalThis.__dealerMarketsTest.fail)throw Error('unavailable');return {items:[{id:'one'}],total:12345};}`:a.path.endsWith('/catalog-saved-previews')?`export const attachCatalogPreviewGroups=async groups=>{globalThis.__dealerMarketsTest.previews=groups.flat().map(row=>row.id);return groups};`:a.path.endsWith('/green-corner')?`export async function readGreenCornerSelection(){globalThis.__dealerMarketsTest.greenReads++;return {items:[{id:'green'}],total:1};}export const publicGreenOffer=x=>x;`:a.path.endsWith('/market-page')?`export const balanceBusinessRows=x=>x;`:a.path.endsWith('/live-business-pricing')?`export const applyActiveBusinessPricingBatch=async x=>x;`:a.path.endsWith('/related-offer-selection')?`export const isRenderableRelatedOffer=()=>true;`:a.path.endsWith('DealerBrowsingContext')?`export const DealerLink=({children})=>children;`:a.path.endsWith('GreenCornerRail')?`export const GreenCornerRail=({total})=>'GREEN:'+total;`:`export const CatalogCard=()=>null;export const CatalogMarketFlag=()=>null;`}));
 }}]});
 const module={exports:{} as any};new Function('require','module','exports',result.outputFiles[0].text)(require,module,module.exports);
 let html=renderToStaticMarkup(await module.exports.DealerOfferMarkets({markets:['china']}));
 assert.deepEqual(state.previews,['one']);assert.ok(html.includes('12 345'));assert.equal(state.greenReads,0);assert.ok(!html.includes('GREEN:'));
 html=renderToStaticMarkup(await module.exports.DealerOfferMarkets({markets:['japan']}));assert.deepEqual(state.previews,['green']);assert.equal(state.greenReads,1);assert.ok(html.includes('GREEN:1'));assert.ok(html.includes('PAID:japan'));assert.ok(!html.includes('Китай'));
 html=renderToStaticMarkup(await module.exports.DealerOfferMarkets({markets:['korea']}));assert.ok(!html.includes('PAID:korea'));assert.ok(html.includes('Корея'));assert.deepEqual(state.previews,['one']);assert.ok(html.includes('12 345'));assert.deepEqual(state.searches,['china','korea']);
 html=renderToStaticMarkup(await module.exports.DealerOfferMarkets({markets:[]}));assert.equal(html,'');assert.equal(state.greenReads,1);
 delete (globalThis as any).__dealerMarketsTest;
});
