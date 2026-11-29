import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';

const params = new URLSearchParams(location.search);
const layout = params.get('layout') || 'ordinary';
const initial = params.get('content') || 'error';

function Fixture() {
  const [content, setContent] = useState(initial);
  const singleRail = layout === 'rail';
  const header = <div data-layout-header>
    <nav className="mb-4 text-xs">Главная / Каталог / Япония</nav>
    <h1 className="text-4xl font-black leading-none">Audi из Японии</h1>
  </div>;
  // The sidebar's actual production scroll/height rules apply. Static controls
  // isolate layout from directory reads and from any particular provider data.
  const filters = <div className="ac-catalog-filter-panel">
    <div className="hidden lg:block" data-layout-filter-fields style={{height: 1300}}>
      {Array.from({length: 18}, (_, i) => <div key={i} style={{height: 54, marginBottom: 14}}>
        <label>Условие {i + 1}<input aria-label={'Условие ' + (i + 1)} className="block w-full" /></label>
      </div>)}
    </div>
    <button type="button" className="lg:hidden">Открыть фильтры</button>
  </div>;
  return <main className="ac-page-copy ac-catalog-page" style={{padding: '88px 24px 24px'}}>
    <div style={{position: 'fixed', right: 8, top: 8, zIndex: 50}}>
      <button type="button" onClick={() => setContent('error')}>Сбой подборки</button>
    </div>
    <CatalogSidebar header={header} filters={filters} dealerLayout={layout === 'dealer'}
      resultScope="local-layout-fixture" resultError={content === 'error' ? 'Не удалось обновить автомобили.' : undefined}
      {...(singleRail ? {brandRail: <section className="ac-brand-rail" style={{height: 44}}>Audi</section>,
        headerAfterBrands: <p style={{margin: '8px 0'}}>Количество уточняется</p>} : {})}>
      {content === 'long' ? <div data-catalog-batch="1" className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {Array.from({length: 18}, (_, i) => <article key={i} data-layout-card style={{height: 280}}>Автомобиль {i + 1}</article>)}
      </div> : content === 'short' ? <section data-layout-short style={{height: 120}}>По выбранным условиям автомобили не найдены.</section> : null}
    </CatalogSidebar>
  </main>;
}

createRoot(document.getElementById('root')!).render(<Fixture/>);
