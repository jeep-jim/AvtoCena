import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {catalogTypedModelSelection} from '../apps/web/lib/catalog/catalog-model-text-selection';
import {createModelSuggestionSearch,typedModelSelection,typedModelMake} from '../apps/web/lib/catalog/model-suggestion-search';
import {groupFilterModels} from '../apps/web/lib/catalog/model-filter-options';

const options=[
  {make:'Aixam',model:'Cross',aliases:[]},
  {make:'Toyota',model:'Yaris Cross',aliases:['Ярис Кросс']},
  {make:'Toyota',model:'Yaris',aliases:[]},{make:'Toyota',model:'Yaris L',aliases:[]},
  {make:'Toyota',model:'Corolla Cross',aliases:[]},
  {make:'Volkswagen',model:'T-Cross',aliases:[]},
  {make:'Audi',model:'A2',aliases:[]},{make:'Audi',model:'A20',aliases:[]},
  {make:'BMW',model:'X5',aliases:[]},{make:'BMW',model:'X50',aliases:[]},
];
const search=createModelSuggestionSearch({version:1,brands:[],models:options.map(row=>[row.make,row.model,row.aliases,1])});
const pickerRows=(query:string)=>groupFilterModels(search(query));

test('catalog Apply preserves broad Cross text despite an exact Cross option from another make',()=>{
  for(const query of ['Cross','cross','кросс','КРОСС']){
    const rows=pickerRows(query);
    assert.ok(rows.some(row=>row.make==='Aixam'&&row.model==='Cross'));
    assert.ok(rows.some(row=>row.make==='Toyota'&&row.model==='Yaris Cross'));
    assert.deepEqual(catalogTypedModelSelection(query,rows,true),{model:query,make:''});
  }
  const existing=typedModelSelection('кросс',pickerRows('кросс'),true,true);
  assert.equal(existing,'Cross');
  assert.equal(typedModelMake(existing,pickerRows('кросс')),'Aixam','the reproduced old exact-match path explains the wrong make');
});

test('typed Yaris remains the whole family when the exact base and Cross/L variants exist',()=>{
  for(const query of ['Yaris','ярис']){
    const rows=search(query);
    assert.ok(rows.some(row=>row.model==='Yaris'));
    assert.ok(rows.some(row=>row.model==='Yaris Cross'));
    assert.ok(rows.some(row=>row.model==='Yaris L'));
    assert.deepEqual(catalogTypedModelSelection(query,rows,true),{model:query,make:''});
  }
});

test('an already selected literal model cannot become its grouped parent alias on Apply',()=>{
  const grouped=[{make:'Toyota',model:'Yaris',aliases:['Yaris','Yaris Cross','Yaris L']}];
  assert.deepEqual(catalogTypedModelSelection('Yaris Cross, ',grouped,true,true,['Yaris Cross']),{model:'Yaris Cross',make:''});
});

test('a unique full model or exact alias remains selectable without a checkbox',()=>{
  for(const query of ['Yaris Cross','ярис кросс','ЯРИС КРОСС','YarisCross']){
    assert.deepEqual(catalogTypedModelSelection(query,pickerRows(query),true),{model:'Yaris Cross',make:'Toyota'});
  }
  assert.deepEqual(catalogTypedModelSelection('Лумен',[{make:'Fixture',model:'Street Light',aliases:['Лумен']}],true),{model:'Street Light',make:'Fixture'});
});

test('partial names, unknown names and numeric families never silently become another model',()=>{
  assert.deepEqual(catalogTypedModelSelection('Cross',[{make:'Toyota',model:'Yaris Cross'}],true),{model:'Cross',make:''});
  for(const query of ['A2','X5'])assert.deepEqual(catalogTypedModelSelection(query,pickerRows(query),true),{model:query,make:''});
  assert.deepEqual(catalogTypedModelSelection('Несохранённая модель',[],true),{model:'Несохранённая модель',make:''});
  assert.deepEqual(catalogTypedModelSelection('未翻訳モデル',[{make:'Fixture',model:'未翻訳モデル'}],true),{model:'未翻訳モデル',make:'Fixture'});
});

test('an ambiguous alias shared by makes cannot supply a hidden make',()=>{
  const rows=[{make:'One',model:'First',aliases:['Exact']},{make:'Two',model:'Second',aliases:['Exact']}];
  assert.deepEqual(catalogTypedModelSelection('Exact',rows,true),{model:'Exact',make:''});
});

test('a still-loading or unavailable inventory cannot establish a unique typed make',()=>{
  assert.deepEqual(catalogTypedModelSelection('кросс',[options[0]],true,false),{model:'кросс',make:''});
  assert.deepEqual(catalogTypedModelSelection('ярис кросс',[options[1]],true,false),{model:'ярис кросс',make:''});
});

test('multi-model input preserves unresolved text and infers a make only when every name is unique',()=>{
  assert.deepEqual(catalogTypedModelSelection('Yaris Cross, кросс, Yaris Cross',options,true),{model:'Yaris Cross|кросс',make:''});
  assert.deepEqual(catalogTypedModelSelection('Yaris Cross, Corolla Cross',options,true),{model:'Yaris Cross|Corolla Cross',make:'Toyota'});
  assert.deepEqual(catalogTypedModelSelection('',options,true),{model:'',make:''});
});

test('inventory-only options stay searchable beyond the rendered first sixty and old hundred candidates',()=>{
  const names=Array.from({length:125},(_,i)=>({make:'Fixture',model:`Archive Cross ${String(i).padStart(3,'0')}`,aliases:[]}));
  const find=createModelSuggestionSearch({version:1,brands:[],models:[...options,...names].map(row=>[row.make,row.model,row.aliases,1])});
  const cross=groupFilterModels(find('кросс'));
  assert.equal(cross.filter(row=>row.make==='Fixture').length,125);
  assert.ok(cross.some(row=>row.model==='Archive Cross 124'));
  assert.deepEqual(catalogTypedModelSelection('кросс',cross,true),{model:'кросс',make:''});
  assert.deepEqual(catalogTypedModelSelection('Archive Cross 124',groupFilterModels(find('Archive Cross 124')),true),{model:'Archive Cross 124',make:'Fixture'});
});

test('actual catalog controls preserve broad input across markets and keep explicit model choices',async()=>{
  const hooks={slots:[] as any[],cursor:0};
  (globalThis as any).__catalogModelHooks=hooks;
  try{
    const stubs:Record<string,string>={react:"export const useMemo=fn=>fn();export const useEffect=()=>{};export const useLayoutEffect=()=>{};export const useRef=value=>({current:value});export const useState=initial=>{const s=globalThis.__catalogModelHooks,i=s.cursor++;if(!(i in s.slots))s.slots[i]=typeof initial==='function'?initial():initial;return [s.slots[i],value=>{s.slots[i]=typeof value==='function'?value(s.slots[i]):value;}];};"};
    const built=await build({entryPoints:['apps/web/components/catalog/VehicleModelSearch.tsx'],bundle:true,platform:'node',format:'cjs',jsx:'automatic',write:false,packages:'external',tsconfig:'apps/web/tsconfig.json',plugins:[{name:'catalog-model-hooks',setup(b){
      b.onResolve({filter:/.*/},args=>args.path in stubs?{path:args.path,namespace:'fixture'}:undefined);
      b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],resolveDir:process.cwd()}));
    }}]});
    const mod={exports:{} as any};new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
    const nodes=(node:any):any[]=>!node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(nodes):[node,...nodes(node.props?.children)];
    for(const market of ['europe','china','korea','uae','georgia','green','japan',''])for(const explicit of [false,true]){
      hooks.slots=[];
      const state={make:'',model:''};
      const props={multiple:true,make:'',value:'',contextQuery:market==='green'?'market=japan&stock=green':`market=${market}`,sourceItems:options,
        onMakeChange:(value:string)=>{state.make=value;props.make=value;},onValueChange:(value:string)=>{state.model=value;props.value=value;}};
      const render=()=>{hooks.cursor=0;return mod.exports.VehicleModelSearch(props);};
      const input=()=>nodes(render()).find(node=>node.type==='input'&&node.props['aria-label']==='Модель автомобиля');
      input().props.onChange({target:{value:'кросс'}});
      if(explicit)nodes(render()).find(node=>node.type==='button'&&node.props['data-model-value']?.toLowerCase()==='cross'&&node.props['data-model-make']==='Aixam').props.onClick();
      nodes(render()).find(node=>node.type==='button'&&node.props.children==='Применить').props.onClick();
      assert.deepEqual(state,explicit?{make:'Aixam',model:market==='japan'?'CROSS':'Cross'}:{make:'',model:'кросс'},`${market}, explicit=${explicit}`);
    }
  }finally{delete (globalThis as any).__catalogModelHooks;}
});
