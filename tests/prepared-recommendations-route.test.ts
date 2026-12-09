import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {europeFixture,europeRow} from './helpers/europe-local-reader-fixture.mjs';
import {koreaFixture,koreaRow} from './helpers/korea-local-reader-fixture.mjs';

test('the actual recommendations route serves the pinned Europe cut and a saved neighboring market',async t=>{
  const europe=await europeFixture(t,{offers:Array.from({length:10},(_,i)=>europeRow(String(42196000+i),
    {make:'Toyota',model:i<6?'Yaris Cross':'Corolla',year:2024}))});
  const korea=await koreaFixture(t,{offers:Array.from({length:5},(_,i)=>koreaRow(String(43196000+i),
    {make:'Toyota',model:'Yaris Cross',year:2024}))});
  const keys=['CATALOG_EUROPE_LOCAL_ROOT','CATALOG_KOREA_LOCAL_ROOT','AVTOCENA_CALCULATION_VERSION'];
  const original=keys.map(key=>process.env[key]);
  process.env.CATALOG_EUROPE_LOCAL_ROOT=europe.root;
  process.env.CATALOG_KOREA_LOCAL_ROOT=korea.root;
  process.env.AVTOCENA_CALCULATION_VERSION='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
  t.after(()=>keys.forEach((key,i)=>{if(original[i]===undefined)delete process.env[key];else process.env[key]=original[i];}));
  let network=0;
  t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('supplier_and_fx_forbidden');});
  await fs.mkdir('artifacts',{recursive:true});
  const directory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/prepared-recommendations-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const outfile=path.join(directory,'route.cjs');
  await build({stdin:{contents:`export {GET} from './apps/web/app/api/catalog/recommendations/route';
    export {resetLocalEuropeReaderForTests} from './apps/web/lib/catalog/europe-local-reader';
    export {resetLocalKoreaReaderForTests} from './apps/web/lib/catalog/korea-local-reader';`,
    resolveDir:process.cwd(),loader:'ts'},outfile,bundle:true,platform:'node',format:'cjs',packages:'external',
    tsconfig:'apps/web/tsconfig.json',logLevel:'silent'});
  const require=createRequire(import.meta.url);
  require('react').cache=(fn:any)=>fn;
  require('next/cache').unstable_cache=(fn:any)=>fn;
  const route=require(outfile);
  t.after(async()=>{await route.resetLocalEuropeReaderForTests();await route.resetLocalKoreaReaderForTests();delete require.cache[outfile];});
  const query=new URLSearchParams({kind:'related',id:europe.offers[0].id,markets:'korea',city:'Москва',preparedCut:europe.manifest.generationId});
  const response=await route.GET(new Request('https://avtocena.com/api/catalog/recommendations?'+query));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  const result=await response.json();
  assert.equal(result.kind,'related');assert.equal(result.partial,false);
  assert.equal(result.sameModel.length,4);assert.equal(result.marketRows.length,4);
  assert.equal(result.marketTotal,10);
  assert.deepEqual(result.crossMarketGroups.map((group:any)=>[group.market,group.items.length]),[['korea',4]]);
  const rows=[...result.sameModel,...result.marketRows,...result.crossMarketGroups.flatMap((group:any)=>group.items)];
  assert.equal(new Set(rows.map((row:any)=>row.id)).size,rows.length);
  assert.equal(rows.some((row:any)=>row.id===europe.offers[0].id),false);
  for(const row of [...result.sameModel,...result.marketRows]){
    assert.equal(row.preparedEuropeSelection.generationId,europe.manifest.generationId);
    assert.equal(row.preparedEuropeSelection.city,'Москва');assert.equal(row.operational,undefined);
  }
  for(const row of result.crossMarketGroups[0].items){
    assert.equal(row.preparedKoreaSelection.generationId,korea.manifest.generationId);
    assert.equal(row.preparedKoreaSelection.city,'Москва');assert.equal(row.paidEncar,true);
    assert.equal(row.operational,undefined);
  }
  assert.equal(network,0);
});
