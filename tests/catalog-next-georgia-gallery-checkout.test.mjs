import {checkoutManagementPreparation} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {isJapanDriveCountProfile} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {isJapanDrivePageFillProfile} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {isGeorgiaGalleryProfile,georgiaGalleryBindingReady,GEORGIA_GALLERY_RETAINED_SERVING_PLAN,GEORGIA_GALLERY_EXACT_SOURCE_PROOF as exact,
 GEORGIA_GALLERY_CODE_PATHS} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {isJapanDriveProfile} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {isGeorgiaLocalProfile} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {verifyGeorgiaRecommendationsReviewedSource,isGeorgiaRecommendationsProfile} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const retained=GEORGIA_GALLERY_RETAINED_SERVING_PLAN,recommendations=retained;
const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
 retainedRuntime:exact.retainedRuntime,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...GEORGIA_GALLERY_CODE_PATHS]};
const sourceUrl='https://github.com/jeep-jim/AvtoCena.git';
const command=(cwd,args)=>execFileSync('/usr/bin/git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});

async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-gallery-checkout-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=path.join(root,'origin');await fs.mkdir(origin);
 command(origin,['init','--quiet']);command(origin,['config','user.name','Fixture']);
 command(origin,['config','user.email','fixture@example.invalid']);
 const commit=async(file,body)=>{await fs.writeFile(path.join(origin,file),body);command(origin,['add',file]);
  command(origin,['commit','--quiet','-m',file]);return command(origin,['rev-parse','HEAD']).trim();};
 const pricing=await commit('pricing.txt','immutable pricing fixture\n');
 const pricingTree=command(origin,['rev-parse',pricing+'^{tree}']).trim();
 const shared=await commit('shared.txt','accepted shared links fixture\n');
 const recommendations=await commit('recommendations.txt','accepted recommendations fixture\n');
 const gallery=await commit('gallery.txt','Georgia complete gallery fixture\n');
 return {root,origin,pricing,pricingTree,shared,recommendations,gallery};
}

async function runCheckout(t,market,{legacyDepth=false}={}){
 const f=await fixture(t),title=market==='korea'?'Korea':'Uae',name='checkout'+title+'Runtime';
 const raw=await fs.readFile(path.join(ROOT,'scripts/catalog-next/'+market+'-prepare.mjs'),'utf8');
 const start=raw.indexOf('export async function '+name+'(');
 const end=raw.indexOf('\nexport async function seal'+title+'File',start);
 assert.ok(start>=0&&end>start,'actual checkout function is present');
 let body=raw.slice(start,end).replace('export async function ','async function ');
 if(legacyDepth){
  const current="isGeorgiaGalleryProfile(servingCodePlan)?'--depth=4'";
  assert.equal(body.split(current).length,2,'the regression removes only the serving-history fix');
  body=body.replace(current,"isGeorgiaGalleryProfile(servingCodePlan)?'--depth=2'");
 }
 const serving=plan;
 assert.equal(isGeorgiaGalleryProfile(plan),true,'the exact reviewed gallery profile is bound');
 assert.equal(isGeorgiaRecommendationsProfile(retained),true,'the retained accepted recommendations profile is preserved');
 assert.equal(isJapanDriveProfile(retained),false,'standalone gallery does not inherit the unaccepted drive source');
 const aliases=new Map([[plan.runtimeSha,f.gallery],[retained.runtimeSha,f.recommendations],[recommendations.retainedRuntime,f.shared]]);
 const fetches=[];let retainedParentVerified=false;
 const pricingPlan={runtimeSha:f.pricing,runtimeTree:f.pricingTree};
 const directory=path.join(f.root,market+'-runtime-'+f.pricing);
 const checkPricing=()=>{
  assert.equal(command(directory,['rev-parse','HEAD']).trim(),f.pricing);
  assert.equal(command(directory,['status','--porcelain']),'');
 };
 const execute=async(bin,args,options)=>{
  assert.equal(bin,'/usr/bin/git','install=false cannot invoke npm or a host operation');
  let actual=args;
  if(args.includes('fetch')){
   const urlIndex=args.indexOf(sourceUrl);assert.ok(urlIndex>=0);
   const ref=args.at(-1),depth=args.find(value=>value.startsWith('--depth='));
   fetches.push({ref,depth});
   assert.ok([f.pricing,serving.runtimeSha].includes(ref),'only the pricing and exact serving revisions are fetched');
   actual=args.map(value=>value===sourceUrl?'file://'+f.origin:aliases.get(value)??value);
  }
  return {stdout:command(options.cwd,actual)};
 };
 const verifyServing=async({git,plan:received})=>{
  assert.equal(received,serving);checkPricing();
  assert.equal((await git(['rev-list','--parents','-n','1',f.gallery])).trim(),f.gallery+' '+f.recommendations);
  // Exercise the frozen production f0 parent guard against a genuine shallow
  // Git fetch. Stop at its next check; the complete source/pricing proof is a
  // separate mandatory native gate, not replaced by this small Git fixture.
  const reachedTree=Error('fixture_parent_verified');
  try{
   await verifyGeorgiaRecommendationsReviewedSource({plan:recommendations,git:async args=>{
    if(args[0]==='rev-parse')throw reachedTree;
    assert.deepEqual(args,['rev-list','--parents','-n','1',recommendations.runtimeSha]);
    const actual=await git(['rev-list','--parents','-n','1',f.recommendations]);
    return actual.replaceAll(f.recommendations,recommendations.runtimeSha).replaceAll(f.shared,recommendations.retainedRuntime);
   }});
   assert.fail('the retained verifier must reach its tree check');
  }catch(error){if(error!==reachedTree)throw error;retainedParentVerified=true;}
 };
 const context={fs,path,execute,
  checkoutManagementPreparation:async options=>{const value=await checkoutManagementPreparation(options);assert.equal(value,null,'historical checkout must not activate a new producer');return value;},systemPath:process.env.PATH,isJapanDriveCountProfile,isJapanDrivePageFillProfile,isJapanDriveProfile,isGeorgiaGalleryProfile,isGeorgiaLocalProfile,
  isGreenLocalProfile:()=>false,verifyGeorgiaLocalPricingProjection:verifyServing,
  need:(value,code)=>{if(!value)throw Error(market+'_prepare_'+code);},
  ['read'+title+'Plans']:async()=>({plan:pricingPlan,codePlan:pricingPlan,servingCodePlan:serving,greenServingPlan:null}),
  ['verify'+title+'LocalReviewedSource']:async()=>checkPricing(),
  ['verify'+title+'LocalPricingProjection']:async()=>checkPricing()};
 const run=vm.runInNewContext(body+'\n'+name,context);
 if(legacyDepth){
  await assert.rejects(run({root:ROOT,runnerTemp:f.root,install:false}),/georgia_recommendations_direct_parent/);
  assert.equal(retainedParentVerified,false);
 }else{
  const result=await run({root:ROOT,runnerTemp:f.root,install:false});
  assert.equal(result.directory,directory);assert.equal(retainedParentVerified,true);
 }
 checkPricing();
 assert.equal(await fs.readFile(path.join(directory,'pricing.txt'),'utf8'),'immutable pricing fixture\n');
 assert.equal(fetches.length,2);
 assert.deepEqual(fetches[0],{ref:f.pricing,depth:'--depth=2'});
 assert.deepEqual(fetches[1],{ref:serving.runtimeSha,depth:legacyDepth?'--depth=2':'--depth=4'});
}

for(const market of ['korea','uae']){
 test(market+' gallery checkout preserves retained recommendation ancestry with the reviewed four-commit fetch',
  {skip:!georgiaGalleryBindingReady()},t=>runCheckout(t,market));
 test(market+' two-commit gallery fetch cannot satisfy the exact inherited parent guard',
  {skip:!georgiaGalleryBindingReady()},t=>runCheckout(t,market,{legacyDepth:true}));
}
