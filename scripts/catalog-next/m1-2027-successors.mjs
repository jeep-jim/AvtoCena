import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {pathToFileURL} from 'node:url';

const approved = new Map([
  ['64c6338e0db23c8999096bceefbf113c0136fe15',['1e56c39fa21d96c340129b37626d75cd82abace1','14d6ef5b38fe8d8f2b4524dcfade78b9e5abeea0']],
  ['d507e2cf1b5821d47497023e79150a45ea57a8af',['2f3ce8a8a6a0051beeef66619e723f168bfb9efc','9f87fdc2eeba3b8cb8ef829ffea37857a2f4c49c']],
  ['a2305966a5144be2aa3410a3826520bc63b785d4',['c391fd958da6b8b1383c6c5324ac0ed48379faad','13d556d136391a65d3654c2692be5931266a52e8']],
  ['1d5bb7455c162a65bf06e1b20f392122badfad66',['0097d84eb5001424b9a7f3efc4d08d612d45233e','cd61c7977972012bdab257b734fc015c99a38634']],
  ['782f8ad661f1f2ba383231acf6600a404f5340f8',['42e5de91871aa715f054674bea5b91583aa110d3','58563e78393f8bdd28131ddf97c406c7969eb380']],
  ['6721b3804bb3d0d5d5668678f90fc0f8b518bab3',['b3022094333ca1392e92095bb9f264197b786edf','820bd932c4b6eff70ff2093795970713145e38a7']],
  ['c867fbba0115baa8b4013ad40999cc782713e62e',['2d639fd3af44c95c545a646b92963b70364c36e2','dd092d55fee9d8a75fd48a7e382d3fcf1867a3ea']],
]);
const paths=['russiaCustoms','russiaCustomsV2'].map(x=>'packages/engine/src/calculation/'+x+'.ts');

// Validate the successor separately. Never rewrite the origin of retained prices.
export function verifyM1Successor(parent,cwd=process.cwd()){
  const target=approved.get(parent);
  assert.ok(target,'unreviewed M1 source');
  const [sha,tree]=target;
  const git=(...args)=>execFileSync('git',['--no-replace-objects',...args],{cwd,encoding:'utf8'});
  assert.equal(git('show','-s','--format=%P %T',sha).trim(),parent+' '+tree);
  assert.deepEqual(git('diff','--no-renames','--name-only',parent,sha).trim().split('\n'),paths);
  for(const p of paths)assert.equal(git('rev-parse',sha+':'+p),git('rev-parse','HEAD:'+p));
  const diff=git('diff','--no-ext-diff','--no-textconv','--full-index','--binary',parent,sha);
  return {parent,sha,tree,diffSha256:createHash('sha256').update(diff).digest('hex')};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(Array.from(approved.keys(),parent=>verifyM1Successor(parent))));
}
