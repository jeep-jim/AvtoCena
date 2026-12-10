import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {VehicleModelSearch} from '../../apps/web/components/catalog/VehicleModelSearch';
import {canonicalCatalogHref} from '../../apps/web/lib/catalog/catalog-routes';

// The production picker and URL formatter, served with synthetic model names.
// This fixture is not a live-inventory or Next/RSC acceptance check.
function Fixture(){
  const params=new URLSearchParams(location.search),market=params.get('market')??'europe',single=params.get('single')==='1';
  const [make,setMake]=useState(params.get('make')||''),[model,setModel]=useState('');
  const [submitted,setSubmitted]=useState('');
  const submit=(selectedMake:string,selectedModel:string)=>{
    const query=new URLSearchParams({...(market?{market}:{}),city:'Новокузнецк'});
    if(selectedMake)query.set('make',selectedMake);if(selectedModel)query.set('model',selectedModel);
    setSubmitted(canonicalCatalogHref('/cars?'+query));
  };
  return <main className="ac-catalog-filter-panel mx-auto w-full max-w-xl p-4">
    <form onSubmit={event=>{
      event.preventDefault();
      submit(make,model);
    }}>
      <input type="hidden" name="make" value={make}/>
      <VehicleModelSearch multiple={!single} make={make} value={model} contextQuery={new URLSearchParams({market}).toString()} onMakeChange={setMake} onValueChange={setModel} onSubmit={single?selection=>submit(selection.make,selection.model):undefined}/>
      <button type="submit" className="mt-4 min-h-12 rounded-xl bg-red-500 px-4 text-white">Показать автомобили</button>
    </form>
    <output data-selected-make={make} data-selected-model={model} data-submitted-url={submitted} className="mt-4 block break-words">{submitted}</output>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
