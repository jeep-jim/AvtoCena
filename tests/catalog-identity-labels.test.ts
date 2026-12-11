import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {displaySpecificationGroups} from '../apps/web/lib/catalog/specification-display';
import {translateSpecificationValue,translateKnownSpecification} from '../apps/web/lib/catalog/specification-vocabulary';

test('identity placeholders are neutral before and after specification translation; equipment Other keeps its meaning',()=>{
  for(const label of ['Make','Марка','Model','Модель','Manufacturer'])for(const value of ['Other','Others','Unknown','Прочее оснащение'])
    assert.equal(translateSpecificationValue(label,value),'Не указано',label+':'+value);
  const groups=[{name:'Other',items:[{name:'Марка',value:'Other'},{name:'Модель',value:'Others'},{name:'Примечание',value:'Other'}]}];
  const translated=displaySpecificationGroups(groups);
  assert.deepEqual(translated,[{name:'Прочее оснащение',items:[{name:'Марка',value:'Не указано'},{name:'Модель',value:'Не указано'},{name:'Примечание',value:'Прочее оснащение'}]}]);
  assert.equal(groups[0].items[0].value,'Other');
  assert.equal(translateKnownSpecification('Other'),'Прочее оснащение');
  assert.equal(translateSpecificationValue('Марка','Fiat'),'Fiat');
  assert.equal(translateSpecificationValue('Модель','500X'),'500X');
});

test('actual specifications component renders unknown identity and equipment headings with distinct labels',async t=>{
  await fs.mkdir('artifacts',{recursive:true});const directory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/identity-labels-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));const filename=path.join(directory,'specifications.cjs');
  await build({entryPoints:['apps/web/components/catalog/OfferAllSpecifications.tsx'],outfile:filename,bundle:true,
    platform:'node',format:'cjs',packages:'external',jsx:'automatic',loader:{'.css':'empty'},logLevel:'silent',tsconfig:'apps/web/tsconfig.json'});
  const {OfferAllSpecifications}=createRequire(import.meta.url)(filename);
  for(const groups of [[{name:'Other',items:[{name:'Марка',value:'Other'},{name:'Модель',value:'Others'}]}],
    displaySpecificationGroups([{name:'Other',items:[{name:'Марка',value:'Other'},{name:'Модель',value:'Others'}]}])]){
    const html=renderToStaticMarkup(createElement(OfferAllSpecifications,{groups}));
    assert.match(html,/Прочее оснащение/);
    assert.equal((html.match(/<dd>Не указано<\/dd>/g)||[]).length,2);
    assert.doesNotMatch(html,/<dd>(?:Other|Others|Прочее оснащение)<\/dd>/);
  }
});
