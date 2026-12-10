import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {europeFixture,europeRow} from './helpers/europe-local-reader-fixture.mjs';
import {koreaFixture,koreaRow} from './helpers/korea-local-reader-fixture.mjs';

test('Europe keeps other models of the make even for a plentiful model and useful other markets for an unknown identity',async t=>{
 const models=['Yaris Cross','Corolla','RAV4','Camry','Prius','Corolla','Auris','Avensis','C-HR',...Array(5).fill('Yaris Cross')];
 const europe=await europeFixture(t,{offers:[...models.map((model,i)=>europeRow(String(45196000+i),{make:'Toyota',model,year:2023})),
  ...Array.from({length:2},(_,i)=>europeRow(String(45196100+i),{make:'Volkswagen',model:'Golf',year:2023})),
  europeRow('45196201',{make:'Toyota',model:'Other',year:2023}),
  europeRow('45196200',{make:'Other',model:'Other',year:2023})]});
 const korea=await koreaFixture(t,{offers:Array.from({length:5},(_,i)=>koreaRow(String(46196000+i),{make:'Toyota',model:'Yaris Cross',year:2023}))});
 const keys=['CATALOG_EUROPE_LOCAL_ROOT','CATALOG_KOREA_LOCAL_ROOT','AVTOCENA_CALCULATION_VERSION'];
 const old=keys.map(key=>process.env[key]);
 process.env.CATALOG_EUROPE_LOCAL_ROOT=europe.root;process.env.CATALOG_KOREA_LOCAL_ROOT=korea.root;process.env.AVTOCENA_CALCULATION_VERSION='a'.repeat(64);
 t.after(()=>keys.forEach((key,i)=>{if(old[i]===undefined)delete process.env[key];else process.env[key]=old[i];}));
 let network=0;t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('external_request_forbidden');});
 await fs.mkdir('artifacts',{recursive:true});const directory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/europe-related-fallback-'));
 t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const outfile=path.join(directory,'route.cjs');
 await build({stdin:{contents:`export {GET} from './apps/web/app/api/catalog/recommendations/route';
  export {resetLocalEuropeReaderForTests} from './apps/web/lib/catalog/europe-local-reader';
  export {resetLocalKoreaReaderForTests} from './apps/web/lib/catalog/korea-local-reader';`,resolveDir:process.cwd(),loader:'ts'},
  outfile,bundle:true,platform:'node',format:'cjs',packages:'external',tsconfig:'apps/web/tsconfig.json',logLevel:'silent'});
 const require=createRequire(import.meta.url);require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;
 const route=require(outfile);t.after(async()=>{await route.resetLocalEuropeReaderForTests();await route.resetLocalKoreaReaderForTests();delete require.cache[outfile];});
 const query=new URLSearchParams({kind:'related',id:europe.offers[0].id,markets:'korea',city:'Новокузнецк',preparedCut:europe.manifest.generationId});
 const response=await route.GET(new Request('https://avtocena.com/api/catalog/recommendations?'+query));assert.equal(response.status,200);
 const result=await response.json();assert.equal(result.partial,false);assert.equal(result.sameModelScope,'make');assert.equal(result.sameModelTitle,'Toyota');
 assert.equal(result.sameModel.length,4);assert.equal(new Set(result.sameModel.map((row:any)=>row.model)).size,4);
 assert(result.sameModel.every((row:any)=>row.make==='Toyota'&&row.model!=='Yaris Cross'));
 assert.deepEqual(result.crossMarketGroups.map((group:any)=>[group.market,group.items.length]),[['korea',4]]);
 assert(result.crossMarketGroups[0].items.every((row:any)=>row.make==='Toyota'&&row.model==='Yaris Cross'));
 assert.equal(result.marketTotal,18);assert.equal(result.marketRows.length,4);
 const all=[...result.sameModel,...result.marketRows,...result.crossMarketGroups[0].items];
 assert.equal(new Set(all.map((row:any)=>row.id)).size,all.length);assert(!all.some((row:any)=>row.id===europe.offers[0].id));
 for(const row of [...result.sameModel,...result.marketRows]){assert.equal(row.preparedEuropeSelection.generationId,europe.manifest.generationId);assert.equal(row.preparedEuropeSelection.city,'Новокузнецк');assert.equal(row.operational,undefined);}
 assert.equal(network,0);

 // Render the real section/navigation component; card internals are separate
 // coverage. A make rail must not link back to the sparse original model.
 const view=path.join(directory,'view.cjs');
 await build({stdin:{contents:`import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
  import {RelatedOffersView} from './apps/web/components/catalog/RelatedOffersView';export const render=props=>renderToStaticMarkup(React.createElement(RelatedOffersView,props));`,resolveDir:process.cwd(),loader:'tsx'},
  outfile:view,bundle:true,platform:'node',format:'cjs',packages:'external',jsx:'automatic',tsconfig:'apps/web/tsconfig.json',logLevel:'silent',plugins:[{name:'related-view-boundaries',setup(b){
   b.onResolve({filter:/DealerBrowsingContext$|\.\/CatalogCard$/},args=>({path:args.path,namespace:'fixture'}));
   b.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'tsx',resolveDir:process.cwd(),contents:args.path.endsWith('CatalogCard')?
    `import React from 'react';export const CatalogCard=({offer})=><article data-card-id={offer.id}/>;`:
    `import React from 'react';export const useDealerBrowsing=()=>({});export const DealerLink=({children,...props})=><a {...props}>{children}</a>;`}));
  }}]});
 const html=require(view).render({data:result,city:'Новокузнецк',preparedCut:europe.manifest.generationId});
 assert.match(html,/Ещё Toyota ·/);assert.match(html,/Toyota Yaris Cross на других рынках/);
 const modelSection=html.split('data-related-section="market-model"')[1].split('</section>')[0];
 const ownLink=new URL(modelSection.match(/href="([^"]+)"/)![1].replace(/&amp;/g,'&'),'https://avtocena.com');
 assert.equal(ownLink.searchParams.get('make'),'Toyota');assert.equal(ownLink.searchParams.has('model'),false);
 assert.equal(ownLink.searchParams.get('preparedCut'),europe.manifest.generationId);assert.equal(ownLink.searchParams.get('city'),'Новокузнецк');
 const crossSection=html.split('data-related-market="korea"')[1].split('</section>')[0];
 const crossLink=new URL(crossSection.match(/href="([^"]+)"/)![1].replace(/&amp;/g,'&'),'https://avtocena.com');
 assert.equal(crossLink.searchParams.get('model'),'Yaris Cross');assert.equal(crossLink.searchParams.get('city'),'Новокузнецк');assert.equal(crossLink.searchParams.has('preparedCut'),false);
 const unknownQuery=new URLSearchParams(query);unknownQuery.set('id',europe.offers.at(-1)!.id);
 const unknownResponse=await route.GET(new Request('https://avtocena.com/api/catalog/recommendations?'+unknownQuery));assert.equal(unknownResponse.status,200);
 const unknown=await unknownResponse.json();assert.equal(unknown.make,'Other');assert.equal(unknown.familyModel,'Other');assert.equal(unknown.partial,false);
 assert.equal(unknown.sameModel.length,0);assert.equal(unknown.marketRows.length,4);assert.equal(unknown.crossMarketScope,'market');
 assert.deepEqual(unknown.crossMarketGroups.map((group:any)=>[group.market,group.items.length]),[['korea',4]]);
 const unknownHtml=require(view).render({data:unknown,city:'Новокузнецк',preparedCut:europe.manifest.generationId});
 assert.match(unknownHtml,/Предложения на других рынках/);assert.doesNotMatch(unknownHtml,/Other Other на других рынках/);
 const unknownCross=unknownHtml.split('data-related-market="korea"')[1].split('</section>')[0];
 const unknownLink=new URL(unknownCross.match(/href="([^"]+)"/)![1].replace(/&amp;/g,'&'),'https://avtocena.com');
 assert.equal(unknownLink.searchParams.has('make'),false);assert.equal(unknownLink.searchParams.has('model'),false);
 assert.equal(unknownLink.searchParams.get('city'),'Новокузнецк');assert.equal(unknownLink.searchParams.has('preparedCut'),false);
 const unknownModelQuery=new URLSearchParams(query);unknownModelQuery.set('id',europe.offers.at(-2)!.id);
 const unknownModel=await (await route.GET(new Request('https://avtocena.com/api/catalog/recommendations?'+unknownModelQuery))).json();
 assert.equal(unknownModel.crossMarketScope,'make');assert.equal(unknownModel.sameModelScope,'make');
 assert(unknownModel.sameModel.every((row:any)=>row.make==='Toyota'&&row.model!=='Other'));
 assert.equal(unknownModel.crossMarketGroups[0].items.length,4);
 const unknownModelHtml=require(view).render({data:unknownModel,city:'Новокузнецк',preparedCut:europe.manifest.generationId});
 assert.match(unknownModelHtml,/Toyota на других рынках/);assert.doesNotMatch(unknownModelHtml,/Toyota Other на других рынках/);
 const makeCross=unknownModelHtml.split('data-related-market="korea"')[1].split('</section>')[0];
 const makeLink=new URL(makeCross.match(/href="([^"]+)"/)![1].replace(/&amp;/g,'&'),'https://avtocena.com');
 assert.equal(makeLink.searchParams.get('make'),'Toyota');assert.equal(makeLink.searchParams.has('model'),false);
 assert.equal(network,0,'all recommendation scopes read saved cars without guessing identities or requesting a source');
});
