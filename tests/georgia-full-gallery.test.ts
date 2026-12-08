import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {createElement,isValidElement} from 'react';
import {renderToString} from 'react-dom/server';
import {georgiaFixtureInputs,georgiaFixtureId,acceptGeorgiaFixture} from './helpers/georgia-local-reader-fixture.mjs';
import {buildGeorgiaGeneration} from '../scripts/catalog-next/georgia-generation.mjs';
import {readLocalGeorgiaOffer,searchLocalGeorgia,resetLocalGeorgiaReaderForTests} from '../apps/web/lib/catalog/georgia-local-reader';
import {publicOffer,resetCatalogReadCachesForTests} from '../apps/web/lib/catalog/storage';
import {getJsonStorage} from '../apps/web/lib/data';
import {rankedCatalogImageUrls} from '../apps/web/lib/catalog/image-quality';
import {offerImages} from '../apps/web/lib/catalog/offer-images';
import {offerCardPath} from '../apps/web/lib/catalog/offer-url';

const sha=(value:any)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const photos=(count:number)=>Array.from({length:count},(_,index)=>({id:'photo-'+index,
 url:'https://autopapa.ge/system/car/photos/009/111/'+String(index+1).padStart(3,'0')+'/original.jpg',
 width:1280,height:853,size:0,mimeType:'image/jpeg'}));
function elements(value:any):any[]{
 if(Array.isArray(value))return value.flatMap(elements);
 if(!isValidElement(value))return [];
 return [value,...Object.values((value as any).props).flatMap(elements)];
}
async function fullGeneration(root:string,count:number,generationId:string){
 const args=georgiaFixtureInputs(4),id=georgiaFixtureId(3),images=photos(count);
 args.normalizedSnapshot.items.find((row:any)=>row.id===id).images=structuredClone(images);
 args.preparedBatch.offers.find((row:any)=>row.id===id).images=structuredClone(images);
 args.context.receipt.sourceSnapshotSha256=sha(args.normalizedSnapshot);
 args.context.receiptSha256=sha(args.context.receipt);
 args.preparedBatch.contextReceiptSha256=args.context.receiptSha256;
 const outputDirectory=path.join(root,'generations',generationId);
 return {...args,...await buildGeorgiaGeneration({...args,generationId,outputDirectory}),root,outputDirectory};
}
async function actualPage(t:any){
 const require=createRequire(import.meta.url);require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;
 await fs.mkdir('artifacts',{recursive:true});
 const temporary=await fs.mkdtemp(path.resolve('artifacts/georgia-full-gallery-page-'));t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
 const entry=path.resolve('apps/web/app/(public)/cars/offer/[id]/page.tsx'),outfile=path.join(temporary,'page.cjs');
 const mocks:Record<string,string>={
  'next/link':`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`,
  'next/navigation':`export const useRouter=()=>({prefetch(){}}),usePathname=()=>'/cars',useSearchParams=()=>new URLSearchParams();export const redirect=()=>{throw Error('unexpected_redirect')},permanentRedirect=redirect,notFound=()=>{throw Error('unexpected_not_found')};`,
  '@/lib/auth':'export const getCurrentUser=async()=>null,isCrmRole=()=>false;',
  '@/lib/dealers/resolve-browsing-context':'export const resolveDealerBrowsingContext=async()=>null,browsingContextFromShowcase=()=>null;',
  '@/lib/catalog/specification-translation-storage':'export const translatedSpecificationGroups=async groups=>groups;',
 };
 await build({entryPoints:[entry],outfile,platform:'node',format:'cjs',bundle:true,packages:'external',jsx:'automatic',
  tsconfig:'apps/web/tsconfig.json',loader:{'.css':'empty'},logLevel:'silent',plugins:[{name:'gallery-page-transport',setup(b){
   b.onResolve({filter:/.*/},args=>mocks[args.path]?{path:args.path,namespace:'gallery-page-fixture'}:undefined);
   b.onLoad({filter:/.*/,namespace:'gallery-page-fixture'},args=>({contents:mocks[args.path],loader:'tsx',resolveDir:process.cwd()}));
   b.onLoad({filter:/\.tsx$/},async args=>args.path===entry?{contents:await fs.readFile(entry,'utf8')+'\nexport {OfferPageContent as testOfferPageContent};',loader:'tsx',resolveDir:path.dirname(entry)}:undefined);
  }}]});
 return require(outfile);
}

test('Georgia retains every supplied vehicle photo beyond thirty without changing order, deduplication or other markets',()=>{
 const original=photos(37),input=[...original.slice(0,5),{...original[1],url:original[1].url+'?width=400'},
  {id:'decoration',url:'https://autopapa.ge/banner/promo.jpg',width:1280,height:853,size:0,mimeType:'image/jpeg'},...original.slice(5)];
 const frozen=JSON.stringify(input),expected=original.map(image=>image.url);
 assert.deepEqual(rankedCatalogImageUrls({market:'georgia',images:input}),expected);
 assert.deepEqual(offerImages([...expected,expected[0]+'?width=400'],input.length),expected);
 for(const market of ['china','japan','korea','uae','europe','green',undefined]){
  assert.deepEqual(rankedCatalogImageUrls({market,images:input}),expected.slice(0,30),String(market));
 }
 assert.deepEqual(offerImages(expected),expected.slice(0,30));
 assert.equal(JSON.stringify(input),frozen,'display must not modify the saved gallery');
});

test('actual Georgia detail renders all 37 then 41 saved photos while catalog covers, city, cut and prices remain bound',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-full-gallery-'));
 await fs.mkdir(path.join(root,'generations'));
 const oldRoot=process.env.CATALOG_GEORGIA_LOCAL_ROOT;process.env.CATALOG_GEORGIA_LOCAL_ROOT=root;
 t.after(async()=>{await resetLocalGeorgiaReaderForTests();resetCatalogReadCachesForTests();
  if(oldRoot===undefined)delete process.env.CATALOG_GEORGIA_LOCAL_ROOT;else process.env.CATALOG_GEORGIA_LOCAL_ROOT=oldRoot;
  await fs.rm(root,{recursive:true,force:true});});
 let network=0,mutable=0;
 t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('gallery_network_forbidden');});
 t.mock.method(getJsonStorage(),'readJson',async()=>{mutable++;throw Error('gallery_mutable_read_forbidden');});
 const page=await actualPage(t),id=georgiaFixtureId(3),city='Владивосток';
 let previous:any=null,previousPrice:number|undefined;
 for(const [count,generationId] of [[37,'gen_georgia_37_1'],[41,'gen_georgia_41_1']] as const){
  const current=await fullGeneration(root,count,generationId);await acceptGeorgiaFixture(root,current,previous);
  const detail=(await readLocalGeorgiaOffer(id,city,generationId))!.offer!;
  assert.equal(detail.images.length,count);assert.equal(publicOffer(detail).images.length,count);
  const selected=(await searchLocalGeorgia({city,preparedCut:generationId}))!.items.find((row:any)=>row.id===id);
  assert.equal(selected.images.length,1,'the compact catalog remains one cover per card');
  assert.equal(selected.images[0].url,detail.images[0].url);
  const location=new URL(offerCardPath(detail),'https://avtocena.com');
  const content=await page.testOfferPageContent({params:Promise.resolve({id,slug:location.pathname.split('/')[4]}),
   searchParams:Promise.resolve(Object.fromEntries(location.searchParams))});
  const gallery=elements(content).find(node=>node.props.offerId===id&&Array.isArray(node.props.images));assert(gallery);
  assert.deepEqual(gallery.props.images,photos(count).map(row=>row.url));
  const html=renderToString(createElement(gallery.type,gallery.props)).replace(/<!--.*?-->/g,'');
  assert.match(html,new RegExp('1 / '+count));assert(html.includes('Открыть фото '+count+'"'));
  assert.equal(content.props['data-prepared-georgia-generation'],generationId);
  const price=detail.preparedGeorgiaCalculation.calculation.totalRub;
  assert.equal(content.props['data-offer-price-rub'],price);
  assert.equal(location.searchParams.get('city'),city);assert.equal(location.searchParams.get('preparedCut'),generationId);
  if(previous){assert.equal(price,previousPrice);assert.equal((await readLocalGeorgiaOffer(id,city,previous.manifest.generationId))!.offer!.images.length,37);}
  previous=current;previousPrice=price;
 }
 assert.deepEqual({network,mutable},{network:0,mutable:0});
});
