import {execFileSync} from 'node:child_process';
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const approved = new Map([
  ['9eaee7c0d85c2e6ef2d9124d3ab872158d6f2171',['3df7156d0b2bd37156ea0eeed786e98054b8871b','0dfbb7078c2bc3a9689801d3b51c9a1233533209','139d272b3a74b15fbf4fd2331e40411ea269ca96ce9116e515fdb632c040ef9d']],
  ['64c6338e0db23c8999096bceefbf113c0136fe15',['cb680ece6716a118961abb28eee3b2100435a164','4f2900282f1e7432ae45b4baa4ec416ee5a9a464','5d32a4a6ed485991dc38fb351cb00dcc85830b4ba98e886b3757b74491aa455d']],
  ['d507e2cf1b5821d47497023e79150a45ea57a8af',['0be39c2179355590b97462c4e3f1686a140e06fb','cd0becba997a31c2274ff5ff875e1ff3caf204ef','f7329e90cc47a2cdbd55c7a45b1845a67648b0fdeae1d76b3448934e4dadb657']],
  ['a2305966a5144be2aa3410a3826520bc63b785d4',['637bd4e33023fe500acd36de4620021cec2460f6','e2da1aa02fe0ed204ae6e4fe20f7bc6be628539a','7e6c613326c0068bab4170f5ac7a6fc73695588e9b84bf1aeef77dae57cf723e']],
  ['1d5bb7455c162a65bf06e1b20f392122badfad66',['934d52876b62905188f1f25c3b3980e680789850','27ee20e86b832812f897959dccc162e64fbfc02e','af68cdf6a1b4dd65726a2c027af16bca06eea83356e282107a80ffb1daf404c1']],
  ['782f8ad661f1f2ba383231acf6600a404f5340f8',['c0e16106e2ac8d3b30476ed8006980a82a34e227','14c5b0ea063603f704962c147e4a565c78b12798','950d55c1b1ea23a42e149200629fb65ad583c03b5f04afbc28808e6d4c682850']],
  ['6721b3804bb3d0d5d5668678f90fc0f8b518bab3',['242f4fc3f27c05551a595c0b3f2eec73e28589e9','f7d81e2ec74162dfd481d4e777006112cddc923e','a8b448905301c06aec2ee7c6198f8c070a84e00119cdc7e0608fa1f47bd3e1d8']],
  ['c867fbba0115baa8b4013ad40999cc782713e62e',['e6d6e786206b830521cffbe623e986fcb8810a95','c3f0a6552670d5a9ee07395f35627fdd8dad5446','b9f3771f03a71404028ff866db6b352efdb094c4fcf9ff9aa44151a21e3d64ce']],
]);

// Source and management receipts retain their original revision. The calculator
// has its own independently verified tree, version and input digest.
export function m1Binding(source) {
  const pin=approved.get(source);
  if(!pin) throw Error('m1_unreviewed_source');
  const [revision,tree,calculationVersion]=pin;
  return {source,revision,tree,calculationVersion};
}

// Build a private index, never modify the original checkout or its index.
// The approved tree covers every file, including data and delivery policies.
export function stageM1(root,source,parent){
  const proof=m1Binding(source);
  const dir=fs.mkdtempSync(path.join(parent,'m1-price-'));
  const env={...process.env,GIT_INDEX_FILE:path.join(dir,'index')};
  const git=(args,input)=>execFileSync('git',['--no-replace-objects',...args],
    {cwd:root,env,input,maxBuffer:32*1024**2,stdio:['pipe','pipe','pipe']});
  try{
    assert.equal(git(['rev-parse','HEAD']).toString().trim(),source);
    git(['read-tree',source]);
    for(const name of ['russiaCustoms','russiaCustomsV2']){
      const file='packages/engine/src/calculation/'+name+'.ts';
      const body=fs.readFileSync(new URL('../../'+file,import.meta.url));
      const blob=git(['hash-object','-w','--stdin'],body).toString().trim();
      git(['update-index','--cacheinfo','100644,'+blob+','+file]);
    }
    const pricingFile='apps/web/lib/catalog/customs-pricing.ts';
    const original=git(['show',source+':'+pricingFile]).toString();
    const updated=original.replace('  const customsInput = {','  const customsInput = {\n    catalogYearEstimate: !commercial,')
      .replace('  const youngImportFreight = youngImportIncludesLogistics(offer.market, ageInput);',"  const yearOnly = !ageInput.productionDate || /^\\d{4}$/.test(String(ageInput.productionDate).trim());\n  const estimateYear = Number(ageInput.year || ageInput.productionDate);\n  const estimateDate = ageInput.importedAt || new Date();\n  const pricingYear = estimateDate.getTime() >= Date.UTC(2026, 11, 30)\n    ? Math.max(2027, estimateDate.getUTCFullYear()) : estimateDate.getUTCFullYear();\n  const youngImportFreight = !commercial && yearOnly && estimateYear >= 1900 && (offer.market === \"china\" || offer.market === \"korea\")\n    ? pricingYear - estimateYear < 3\n    : youngImportIncludesLogistics(offer.market, ageInput);");
    assert.ok(updated.includes('catalogYearEstimate: !commercial,') && updated.includes('pricingYear - estimateYear < 3'));
    const priceBlob=git(['hash-object','-w','--stdin'],updated).toString().trim();
    git(['update-index','--cacheinfo','100644,'+priceBlob+','+pricingFile]);
    assert.equal(git(['write-tree']).toString().trim(),proof.tree,'m1_tree');
    const target=path.join(dir,'calculator');
    fs.mkdirSync(target);
    const files=git(['ls-files','-z','--','apps','packages','scripts','tests/helpers','package.json','tsconfig.json']);
    git(['checkout-index','--prefix='+target+'/','-z','--stdin'],files);
    for(const key of ['data','node_modules']){
      fs.symlinkSync(fs.realpathSync(path.join(root,key)),path.join(target,key),'dir');
    }
    process.once('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
    return {target,proof};
  }catch(error){fs.rmSync(dir,{recursive:true,force:true});throw error}
}

// An explicitly approved marker-only push may request a single early refresh.
// Scheduled runs, unrelated marker changes and pending publications keep normal cadence.
export function m1Requested(market,invocation,environment){
  if(invocation?.event!=='push'||invocation.markerPath!=='.github/market-runs/catalog-next-'+market+'-cycle.json'
    || !environment.GITHUB_EVENT_PATH) return false;
  const {head_commit:head}=JSON.parse(fs.readFileSync(environment.GITHUB_EVENT_PATH,'utf8'));
  return head?.id===invocation.sourceSha && head?.message==='Refresh M1 2027 '+market;
}
