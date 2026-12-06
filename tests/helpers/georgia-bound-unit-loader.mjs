// Isolated unit-test substitution for an intentionally unbound successor.
// Production files, plans, and image receipts are never written by this loader.
import {registerHooks} from 'node:module';
import path from 'node:path';
const target=new URL('../../scripts/catalog-next/georgia-local-code-scope.mjs',import.meta.url).href;
const allowed=new Set(['catalog-next-georgia-code-release.test.mjs','catalog-next-georgia-code-state.test.mjs',
  'catalog-next-georgia-serving-successor.test.mjs','catalog-next-green-cycle-entry.test.mjs','catalog-next-green-retention-entry.test.mjs']);
registerHooks({load(url,context,nextLoad){
 const result=nextLoad(url,context);
 if(url!==target)return result;
 if(process.env.AVTOCENA_GEORGIA_UNIT_BINDING!=='synthetic-unbound-profile-v1'
  ||!allowed.has(path.basename(process.argv[1]||'')))throw Error('georgia_unit_loader_test_process_required');
 const source=typeof result.source==='string'?result.source:Buffer.from(result.source).toString('utf8');
 const binding='export const GEORGIA_LOCAL_RETAINED_IMAGE = null;';
 if(source.split(binding).length!==2)throw Error('georgia_unit_loader_unbound_source_required');
 return {...result,source:source.replace(binding,"export const GEORGIA_LOCAL_RETAINED_IMAGE = 'sha256:"+'a'.repeat(64)+"';")};
}});
