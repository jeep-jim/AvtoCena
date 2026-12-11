import {checkoutManagementPreparation} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {isJapanDriveCountProfile} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {isJapanDrivePageFillProfile,japanDrivePageFillBindingReady,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF as pageFillExact,
 JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN,JAPAN_DRIVE_PAGE_FILL_CODE_PATHS} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {isGeorgiaGalleryProfile} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {isJapanDriveProfile,JAPAN_DRIVE_RETAINED_SERVING_PLAN,JAPAN_DRIVE_EXACT_SOURCE_PROOF as exact,
 JAPAN_DRIVE_CODE_PATHS} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {isGeorgiaLocalProfile} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {verifyGeorgiaRecommendationsReviewedSource} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const retained=JAPAN_DRIVE_RETAINED_SERVING_PLAN;
const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
 retainedRuntime:exact.retainedRuntime,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...JAPAN_DRIVE_CODE_PATHS]};
const pageFillPlan={...JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN,runtimeSha:pageFillExact.runtimeSha,runtimeTree:pageFillExact.runtimeTree,
 retainedRuntime:pageFillExact.retainedRuntime,runtimeDiffSha256:pageFillExact.runtimeDiffSha256,runtimeFiles:[...JAPAN_DRIVE_PAGE_FILL_CODE_PATHS]};
const sourceUrl='https://github.com/jeep-jim/AvtoCena.git';
const command=(cwd,args)=>execFileSync('/usr/bin/git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});

async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'japan-drive-checkout-'));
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
 const drive=await commit('drive.txt','Japan drive fixture\n');
 const count=await commit('count.txt','accepted Japan count fixture\n');
 const pageFill=await commit('page-fill.txt','Japan page-fill fixture\n');
 return {root,origin,pricing,pricingTree,shared,recommendations,drive,count,pageFill};
}

async function runCheckout(t,market,{historical=false,legacyDepth=false,pageFill=false}={}){
 const f=await fixture(t),title=market==='korea'?'Korea':'Uae',name='checkout'+title+'Runtime';
 const raw=await fs.readFile(path.join(ROOT,'scripts/catalog-next/'+market+'-prepare.mjs'),'utf8');
 const start=raw.indexOf('export async function '+name+'(');
 const end=raw.indexOf('\nexport async function seal'+title+'File',start);
 assert.ok(start>=0&&end>start,'actual checkout function is present');
 let body=raw.slice(start,end).replace('export async function ','async function ');
 if(legacyDepth){
  const current=pageFill?"isJapanDrivePageFillProfile(servingCodePlan)?'--depth=5'"
   :"isJapanDriveProfile(servingCodePlan)?'--depth=3':'--depth=2'";
  assert.equal(body.split(current).length,2,'the regression removes only the serving-history fix');
  body=body.replace(current,pageFill?"isJapanDrivePageFillProfile(servingCodePlan)?'--depth=4'":"'--depth=2'");
 }
 const serving=historical?retained:pageFill?pageFillPlan:plan;
 assert.equal(isJapanDriveProfile(plan),true,'the exact reviewed AWD profile is bound');
 assert.equal(isJapanDriveProfile(retained),false,'the retained profile is still historical');
 if(pageFill){
  assert.equal(japanDrivePageFillBindingReady(),true,'the page-fill checkout requires frozen source pins');
  assert.equal(isJapanDrivePageFillProfile(serving),true);
  assert.equal(isJapanDriveCountProfile(JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN),true,'accepted count ancestry stays bound');
 }
 const aliases=new Map([[plan.runtimeSha,f.drive],[retained.runtimeSha,f.recommendations],[retained.retainedRuntime,f.shared],
  [JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN.runtimeSha,f.count],[pageFillPlan.runtimeSha,f.pageFill]]);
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
  if(isJapanDrivePageFillProfile(received)){
   assert.equal((await git(['rev-list','--parents','-n','1',f.pageFill])).trim(),f.pageFill+' '+f.count);
   assert.equal((await git(['rev-list','--parents','-n','1',f.count])).trim(),f.count+' '+f.drive);
  }
  if(isJapanDriveProfile(received)||isJapanDrivePageFillProfile(received))
   assert.equal((await git(['rev-list','--parents','-n','1',f.drive])).trim(),f.drive+' '+f.recommendations);
  // Exercise the frozen production f0 parent guard against a genuine shallow
  // Git fetch. Stop at its next check; the complete source/pricing proof is a
  // separate mandatory native gate, not replaced by this small Git fixture.
  const reachedTree=Error('fixture_parent_verified');
  try{
   await verifyGeorgiaRecommendationsReviewedSource({plan:retained,git:async args=>{
    if(args[0]==='rev-parse')throw reachedTree;
    assert.deepEqual(args,['rev-list','--parents','-n','1',retained.runtimeSha]);
    const actual=await git(['rev-list','--parents','-n','1',f.recommendations]);
    return actual.replaceAll(f.recommendations,retained.runtimeSha).replaceAll(f.shared,retained.retainedRuntime);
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
 assert.deepEqual(fetches[1],{ref:serving.runtimeSha,depth:pageFill?(legacyDepth?'--depth=4':'--depth=5'):historical||legacyDepth?'--depth=2':'--depth=3'});
}

for(const market of ['korea','uae']){
 test(market+' actual AWD checkout verifies retained f0 ancestry without changing the pricing worktree',t=>runCheckout(t,market));
 test(market+' historical f0 checkout retains its two-commit fetch and exact parent guard',t=>runCheckout(t,market,{historical:true}));
 test(market+' former two-commit AWD fetch reproduces the real retained-parent refusal',t=>runCheckout(t,market,{legacyDepth:true}));
 test(market+' page-fill checkout proves the accepted count and drive ancestry without changing pricing',t=>runCheckout(t,market,{pageFill:true}));
 test(market+' four-commit page-fill fetch cannot prove the inherited source parent',t=>runCheckout(t,market,{pageFill:true,legacyDepth:true}));
}
