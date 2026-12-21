import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {affected} from './check-web-domains.mjs';
import {createHash} from 'node:crypto';
const groups={
 interface:/^apps\/web\/components\/(?:home|layout|ui|site|account)\//,
 crm:/^apps\/web\/(?:app\/\(crm\)\/(?:api\/)?crm\/|(?:components|lib)\/crm\/)/,
 dealers:/^apps\/web\/(?:app\/\(public\)\/(?:dealer-cabinet|dealers)\/|(?:components|lib)\/dealers\/)/,
 catalog:/^apps\/web\/(?:app\/\(public\)\/cars\/|components\/catalog\/|lib\/catalog\/(?:filter|search|model-discovery))/,
 pricing:/^apps\/web\/(?:lib\/(?:autocalc\/|catalog\/(?:customs-pricing|live-business-pricing|rates)\.ts$)|components\/autocalc\/)/,
 encyclopedia:/^apps\/web\/(?:lib|components)\/encyclopedia\//
};
function check(ok){if(!ok)throw Error('invalid isolated application release');}
export function verify(m,domain,history,paths) {
 check(Object.hasOwn(groups,domain)&&m.domain===domain&&Object.keys(m).sort().join()==='base,domain,files,revision');
 check([m.revision,m.base].every(v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v))&&m.base!==m.revision&&history===m.revision+' '+m.base);
 check(paths.length>0&&JSON.stringify(paths)===JSON.stringify(m.files)&&paths.some(p=>groups[domain].test(p)));
 check(paths.every(p=>typeof p==='string'&&!p.includes('..')&&!/[\\\0\r\n]/.test(p)&&
  ((groups[domain].test(p)&&/\.(?:ts|tsx|css)$/.test(p))||/^tests\/[\w-]+\.test\.(?:ts|mjs)$/.test(p))));
 return affected(paths);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const key=process.argv[2];check(Object.hasOwn(groups,key));
 const m=JSON.parse(readFileSync('web-releases/domains/'+key+'.json'));
 const git=(...args)=>execFileSync('git',['-C','runtime',...args],{maxBuffer:16*1024*1024});
 const files=git('diff','--no-renames','--name-only','-z','HEAD^','HEAD').toString().split('\0').slice(0,-1);
 const readers=verify(m,key,git('rev-list','--parents','-1','HEAD').toString().trim(),files);
 for(const p of files)check(/^100644 blob /.test(git('ls-tree','HEAD','--',p).toString()));
 const diff=git('diff','--no-ext-diff','--binary','--full-index','--no-renames','HEAD^','HEAD');
 console.log(JSON.stringify({...m,readers,tree:git('rev-parse','HEAD^{tree}').toString().trim(),diffSha256:createHash('sha256').update(diff).digest('hex')}));
}
