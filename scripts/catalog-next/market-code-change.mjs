// Prepare a reviewed market handler change on top of the supplied current main.
// No checkout, ref update, activation, remote access, or working tree mutation.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

export const handlers=Object.freeze({
  china:'daily-entry',japan:'japan-cached-detail-refresh-entry',korea:'korea-cycle-entry',
  uae:'uae-cycle-entry',europe:'europe-cycle-entry',georgia:'georgia-cycle-entry',green:'green-cycle-entry'
});
const requireThat=(ok,reason)=>{if(!ok)throw Error(reason);};
export function prepareMarketChange({root,market,mode,main,change}){
  requireThat(Object.hasOwn(handlers,market)&&['apply','rollback'].includes(mode),'unsupported_scope');
  const git=(...args)=>execFileSync('git',['--no-replace-objects','--no-optional-locks',...args],
    {cwd:root,encoding:'utf8',maxBuffer:4*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'}});
  for(const id of [main,change]){
    requireThat(/^[0-9a-f]{40}$/.test(id)&&git('cat-file','-t',id).trim()==='commit','expected_commit');
  }
  const parents=git('show','-s','--format=%P',change).trim().split(' ');
  requireThat(parents.length===1&&parents[0],'single_parent_required');
  const parent=parents[0],file='scripts/catalog-next/'+handlers[market]+'.mjs';
  git('merge-base','--is-ancestor',mode==='rollback'?change:parent,main);
  const diff=git('diff','--no-ext-diff','--no-textconv','--no-renames','--name-only','-z',parent,change);
  requireThat(diff===file+'\0','mixed_or_foreign_change');
  const blob=ref=>{
    const row=git('ls-tree',ref,'--',file).trim();
    requireThat(row.startsWith('100644 blob ')&&row.endsWith('\t'+file),'regular_existing_handler_required');
    return row.slice(12,52);
  };
  const [from,to]=mode==='rollback'?[change,parent]:[parent,change];
  const before=blob(from),after=blob(to);
  requireThat(before===blob(main)&&before!==after,'handler_changed_since_review');
  // Use the latest tree as the base, never the old market commit's whole tree.
  const content=git('cat-file','blob',after);
  requireThat(!content.includes('\0')&&!content.includes('\uFFFD'),'non_text_handler');
  execFileSync(process.execPath,['--input-type=module','--check'],{input:content,stdio:['pipe','ignore','pipe']});
  return {market,mode,main,change,file,before,after,baseTree:git('rev-parse',main+'^{tree}').trim(),
    treeElement:{path:file,mode:'100644',type:'blob',sha:after}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [mode,market,main,change,...extra]=process.argv.slice(2);
  requireThat(extra.length===0,'unexpected_argument');
  console.log(JSON.stringify(prepareMarketChange({root:process.cwd(),mode,market,main,change})));
}
