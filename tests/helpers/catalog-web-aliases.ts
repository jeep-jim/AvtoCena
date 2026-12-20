// Use the web app's @/* mapping in the two isolated Node price-trend
// fixtures. Load real components, without substituting implementations.
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
const root=new URL('../../apps/web/',import.meta.url);
registerHooks({resolve(specifier,context,next){
  if(specifier.startsWith('@/')){
    const relative=specifier.slice(2);
    for(const suffix of ['.ts','.tsx','/index.ts','/index.tsx']){
      const url=new URL(relative+suffix,root);
      if(url.href.startsWith(root.href)&&existsSync(fileURLToPath(url)))return next(url.href,context);
    }
  }
  return next(specifier,context);
}});
