import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CatalogBrandMultiSelect} from '../../apps/web/components/catalog/CatalogBrandMultiSelect';
import {VehicleModelSearch} from '../../apps/web/components/catalog/VehicleModelSearch';
function App(){const params=new URLSearchParams(location.search),korea=params.get('source')==='korea',market=params.get('market')||(korea?'korea':''),emptyFacets=params.get('facets')==='empty';
 const available:Record<string,string[][]>={china:[['Haval','H6']],korea:[['Kia','Seltos'],['Hyundai','ix35']],uae:[['BMW','X5']],europe:[['Audi','A6']],georgia:[['Toyota','Camry']],green:[['Toyota','Yaris']]};
 const inventory=market?(emptyFacets?[]:[...(available[market]||[]),['Hyundai','Kona']]).map(([make,model])=>({make,model,aliases:[]})):undefined;
 const [make,setMake]=useState(''),[model,setModel]=useState('');return <main style={{padding:20,maxWidth:700,margin:'auto'}}><h1>Поиск модели</h1><VehicleModelSearch multiple sourceItems={inventory} contextQuery={market?`market=${market}&source=ajes`:""} value={model} make={make} onMakeChange={setMake} onValueChange={setModel}/><CatalogBrandMultiSelect value={make} options={[...new Set(inventory?.map(row=>row.make)||[])].map(value=>({value,label:value}))} contextQuery={market?`market=${market}`:""} onChange={value=>{setMake(value);setModel("");}}/><output aria-label="Выбрано">{make} / {model}</output><button onClick={()=>{setMake("Hyundai");setModel("");}}>Hyundai</button><button onClick={()=>{setMake('');setModel('');}}>Сбросить</button></main>;}
createRoot(document.getElementById('root')!).render(<App/>);
