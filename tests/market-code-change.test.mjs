import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,mkdirSync,readFileSync,writeFileSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareMarketChange,handlers} from '../scripts/catalog-next/market-code-change.mjs';
import {readSiteRuntimePlans} from '../scripts/catalog-next/code-entry.mjs';
import {readChinaDailyPlans} from '../scripts/catalog-next/daily-entry.mjs';
const repo=fileURLToPath(new URL('../',import.meta.url));
function temp(t){
  const root=mkdtempSync(path.join(tmpdir(),'market-change-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return root;
}
test('site and China can validate their runtime history when the other plan is invalid',async t=>{
  const root=temp(t),dir='.github/operations/catalog-next';
  cpSync(path.join(repo,dir),path.join(root,dir),{recursive:true});
  for(const [file,owner,other] of [['data-serving/china.json',readChinaDailyPlans,readSiteRuntimePlans],
    ['china-code-serving-plan.json',readSiteRuntimePlans,readChinaDailyPlans]]){
    const name=path.join(root,dir,file),bytes=readFileSync(name),baseline=await other(root);
    writeFileSync(name,'{');
    await assert.rejects(owner(root));
    assert.deepEqual(await other(root),baseline);
    writeFileSync(name,bytes);
  }
});
for(const market of Object.keys(handlers))test(market+' handler can be released and rolled back over later changes',t=>{
  const root=temp(t),git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  git('init','-q','-b','main');
  const save=()=>{git('add','--all');git('-c','user.name=Local','-c','user.email=test@example.invalid','commit','-qm','fixture');return git('rev-parse','HEAD');};
  const file=id=>'scripts/catalog-next/'+handlers[id]+'.mjs';
  const put=(name,body)=>writeFileSync(path.join(root,name),body);
  mkdirSync(path.join(root,'scripts/catalog-next'),{recursive:true});
  for(const id of Object.keys(handlers))put(file(id),readFileSync(path.join(repo,file(id))));
  const base=save(),original=readFileSync(path.join(root,file(market)),'utf8');
  put(file(market),original+'\n// tested market change\n');
  const change=save(),other=market==='green'?'japan':'green';
  const prepare=(mode,main,revision=change)=>prepareMarketChange({root,market,mode,main,change:revision});
  assert.equal(prepare('apply',base).after,git('rev-parse',change+':'+file(market)));
  put(file(other),'export const later=true;');put('website','later version');
  const main=save(),plan=prepare('rollback',main);
  assert.equal(plan.baseTree,git('rev-parse',main+'^{tree}'));
  assert.equal(plan.treeElement.sha,git('rev-parse',base+':'+file(market)));
  assert.equal(plan.treeElement.path,file(market));
  assert.equal(git('status','--porcelain'),'');
  git('update-index','--cacheinfo','100644',plan.after,plan.file);
  const tree=git('write-tree');
  assert.equal(git('diff','--name-only',main,tree),file(market));
  assert.equal(git('show',tree+':website'),'later version');
  assert.equal(git('show',tree+':'+file(other)),'export const later=true;');
  put(file(market),'export const newer=true;');
  const newer=save();
  assert.throws(()=>prepare('rollback',newer),/handler_changed/);
  put(file(market),'export const unsafe=true;');put('website','foreign');
  const mixed=save();
  assert.throws(()=>prepare('rollback',mixed,mixed),/mixed_or_foreign_change/);
});
