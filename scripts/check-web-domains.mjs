import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const suites = {
  interface: ['account-appearance', 'catalog-filter-layout-regression','catalog-filter-ui'],
  crm: ['crm-market-settings-route','crm-permissions-activity','crm-private-access','dealer-shared-crm'],
  dealers: ['dealer-access','dealer-market-settings','dealer-program','dealer-shared-crm','dealer-platform-membership-read'],
  catalog: ['catalog-filter-search','catalog-filter-facets-wire','catalog-list-detail-pricing'],
  pricing: ['catalog-full-market-pricing','market-defaults-and-live-pricing','catalog-list-detail-pricing','crm-market-settings-route'],
  encyclopedia: ['encyclopedia-saved-observations','encyclopedia-calculation-index','encyclopedia-spec-consensus','encyclopedia-technical-match','encyclopedia-observation-identity']
};
const all=Object.keys(suites);
const candidateOnly={dealers:new Set(['dealer-platform-membership-read'])};
export function suiteFiles(key,exists=existsSync){
  if(!Object.hasOwn(suites,key)) throw Error('unknown domain');
  return suites[key].flatMap(id=>{
    const path='tests/'+id+'.test.ts';
    if(exists(path)) return [path];
    if(candidateOnly[key]?.has(id)) return [];
    throw Error('missing required domain test: '+path);
  });
}
export function affected(paths) {
  const selected=new Set();
  for(const path of paths){
    if(!/^(?:apps\/web\/|packages\/|web-releases\/|scripts\/check-web-domains|tests\/check-web-domains|\.github\/workflows\/web-domain-contracts)/.test(path)) continue;
    let groups;
    if(/\/(?:encyclopedia|autocalc|power30)\/|(?:pricing|calculation|market-settings|rates|commission)/i.test(path)) groups=all;
    else if(/\/(?:dealers?|dealer-cabinet|partners?)\//.test(path)) groups=['dealers','crm','interface','pricing','catalog'];
    else if(/\/(?:crm|\(crm\))\//.test(path)) groups=['crm','dealers','pricing'];
    else if(/\/(?:catalog|cars)\//.test(path)) groups=['catalog','pricing','encyclopedia','interface','dealers'];
    else if(/^apps\/web\/components\/(?:layout|ui|home)\/.*\.css$/.test(path)) groups=['interface'];
    else groups=all;
    for(const group of groups) selected.add(group);
  }
  return all.filter(group=>selected.has(group));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const key=process.argv[2];
  if(!key){
    const paths=execFileSync('git',['diff','--no-renames','--name-only','-z','HEAD^1','HEAD'],{encoding:'utf8'}).split('\0');
    const domains=affected(paths);
    console.log(JSON.stringify(domains.length?domains:all));
  }else{
    const files=suiteFiles(key);
    execFileSync(process.execPath,['--import','tsx','--import','./tests/helpers/offline-fetch.mjs','--test','--test-concurrency=1',...files],{stdio:'inherit'});
  }
}
