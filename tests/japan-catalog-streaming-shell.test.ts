import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const require=createRequire(import.meta.url);

test('Japan page streams the same-filter exact count before the bounded LIST settles',async()=>{
 const source=readFileSync('apps/web/app/(public)/cars/page.tsx','utf8');
 assert.match(source,/japan\?<Suspense fallback=\{<JapanCatalogLoading params=\{params\}\/>(?:\s*)\}/);
 assert.match(source,/:<CatalogContent params=\{params\} dealer=\{dealer\}\/>/);
 const bundle=await build({entryPoints:['apps/web/components/catalog/JapanCatalogLoading.tsx'],bundle:true,platform:'node',format:'cjs',write:false,jsx:'automatic',
  plugins:[{name:'stubs',setup(b){
   b.onResolve({filter:/.*/},args=>args.importer.endsWith('JapanCatalogLoading.tsx')
    ?args.path==='react/jsx-runtime'?{path:args.path,external:true}:{path:args.path,namespace:'dependency'}:undefined);
   b.onLoad({filter:/.*/,namespace:'dependency'},args=>{
    if(args.path.endsWith('catalog-filter-query'))return {contents:'export const normalizeJapanCatalogParams=x=>x;'};
    if(args.path.endsWith('catalog-routes'))return {contents:'export const catalogSearchHeading=()=>"Каталог автомобилей";'};
    const entries=[['PublicHeader','PublicHeader'],['CatalogMarketFlag','CatalogMarketFlag'],['CatalogLoading','CatalogSectionLoading'],
     ['JapanCatalogCount','JapanCatalogCount'],['JapanSectionTabs','JapanSectionTabs']] as const;
    const name=entries.find(([path])=>args.path.endsWith(path))?.[1];
    assert.ok(name,`unexpected dependency ${args.path}`);
    return {contents:`export const ${name}=props=>({type:${JSON.stringify(name)},props});`};
   });
  }}]});
 const mod:any={exports:{}};new Function('module','exports','require',bundle.outputFiles[0].text)(mod,mod.exports,require);
 const tree=mod.exports.JapanCatalogLoading({params:{market:'japan',drive:'awd',powerTo:'160',hideSanctioned:'1',city:'Новокузнецк'}});
 const walk=(value:any,out:any[]=[]):any[]=>{if(!value||typeof value!=='object')return out;if(value.type)out.push(value);for(const child of Object.values(value.props||{}))Array.isArray(child)?child.forEach(item=>walk(item,out)):walk(child,out);return out;};
 const nodes=walk(tree),named=(node:any,name:string)=>node.type===name||node.type?.name===name;
 const count=nodes.find(node=>named(node,'JapanCatalogCount'));
 assert.deepEqual(count.props.request,{market:'japan',drive:'awd',powerTo:'160',hideSanctioned:'1',city:'Новокузнецк'});
 assert.equal(count.props.queryKey,JSON.stringify(count.props.request));
 assert.ok(nodes.some(node=>named(node,'CatalogSectionLoading')&&node.props.active===true));
});
