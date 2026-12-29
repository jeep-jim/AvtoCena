import {execFileSync} from 'node:child_process';
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const approved = new Map([
  ['9eaee7c0d85c2e6ef2d9124d3ab872158d6f2171',['25fe5ad2bb354044c027bd400a8deb985cecd442','201880124b0a4c818535ff40ee4bacd55a893d43','7d5fa3eea92278dbfc08cea2f21c3846a91139551e659e644f381bad27ae184e']],
  ['64c6338e0db23c8999096bceefbf113c0136fe15',['1e56c39fa21d96c340129b37626d75cd82abace1','14d6ef5b38fe8d8f2b4524dcfade78b9e5abeea0','0a78fb22f9c9fd84f03f4b6d0a7c7e8e1fb2023564bc608cf1f8c0f60c091e67']],
  ['d507e2cf1b5821d47497023e79150a45ea57a8af',['2f3ce8a8a6a0051beeef66619e723f168bfb9efc','9f87fdc2eeba3b8cb8ef829ffea37857a2f4c49c','73e71700cec22b39136a4c110cd1cb86e62da0a6b2ce0a7e43046d479a49a4a4']],
  ['a2305966a5144be2aa3410a3826520bc63b785d4',['c391fd958da6b8b1383c6c5324ac0ed48379faad','13d556d136391a65d3654c2692be5931266a52e8','b955669a14894f6b843237c2df3670485c51f531a68d34bcd562365a71286801']],
  ['1d5bb7455c162a65bf06e1b20f392122badfad66',['0097d84eb5001424b9a7f3efc4d08d612d45233e','cd61c7977972012bdab257b734fc015c99a38634','f7a7c2da43c6bea214a3dd2623859852e770b8f597b242b7ea2d63aa56d55317']],
  ['782f8ad661f1f2ba383231acf6600a404f5340f8',['42e5de91871aa715f054674bea5b91583aa110d3','58563e78393f8bdd28131ddf97c406c7969eb380','eb3577027b5a4c70f782e2fa34e446164a7dcde2d25cc9de916d095597956fc0']],
  ['6721b3804bb3d0d5d5668678f90fc0f8b518bab3',['b3022094333ca1392e92095bb9f264197b786edf','820bd932c4b6eff70ff2093795970713145e38a7','5c293ac8ed2251ee50f8bc20097455b973965dc464bf5c83ed3b979760b0fcec']],
  ['c867fbba0115baa8b4013ad40999cc782713e62e',['2d639fd3af44c95c545a646b92963b70364c36e2','dd092d55fee9d8a75fd48a7e382d3fcf1867a3ea','c7d4b53fda1a8d671c905036ea3db40a38ab676f4568a349e2c733b991fb026a']],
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
