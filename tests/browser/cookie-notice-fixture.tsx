import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {createPortal} from 'react-dom';
import {CookieNotice} from '../../apps/web/components/legal/CookieNotice';
import {StickyCatalogControls} from '../../apps/web/components/catalog/StickyCatalogControls';
import {LocalDirectory} from '../../apps/web/components/encyclopedia/LocalDirectory';
import '@fontsource-variable/onest/wght.css';
import '../../apps/web/app/public-typography.css';
import '../../apps/web/app/(public)/cars/autocatalog/encyclopedia.css';
import {PUBLIC_HEADER_LAYOUT_EVENT} from '../../apps/web/components/layout/public-header-layout';

(window as any).__cookieNoticeFixture = {ready: false, layoutEvents: 0, applied: 0};
window.addEventListener(PUBLIC_HEADER_LAYOUT_EVENT, () => { (window as any).__cookieNoticeFixture.layoutEvents++; });

function Fixture() {
  const [revision, setRevision] = useState(0);
  const [sort, setSort] = useState('totalRub');
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => {
    (window as any).__cookieNoticeFixture.remount = () => {
      history.pushState(null, '', '/cars/japan' + location.search);
      flushSync(() => setRevision(value => value + 1));
    };
    (window as any).__cookieNoticeFixture.ready = true;
  }, []);
  return <>
    <span data-public-typography="onest" hidden aria-hidden="true"/>
    <CookieNotice key={revision}/>
    <header className="ac-public-header"><span className="font-black" data-cookie-typography-probe>АвтоЦена · Каталог автомобилей</span></header>
    <main className="ac-page-copy">
      <h1>Автомобили</h1>
      <p>Локальная проверка плашки и настоящих закреплённых элементов каталога.</p>
      <div style={{height: 220}}/>
      <StickyCatalogControls chips={[]} onRemove={() => {}} sort={sort} onSort={setSort} onOpenFilters={() => setFiltersOpen(true)}/>
      <section className="ac-ency-page">
        <div className="ac-ency-filter-dock">Фильтры справочника</div>
        <aside className="ac-brand-sidebar" data-cookie-legacy-sidebar>Разделы справочника</aside>
        <LocalDirectory data={{models:[],specs:[]}} canEdit={false}/>
        <div style={{height: 1900}}/>
      </section>
    </main>
    {filtersOpen && createPortal(<div className="fixture-filter-overlay">
      <section className="ac-mobile-filter-sheet" role="dialog" aria-label="Фильтры каталога" aria-modal="true">
        <button type="button" onClick={() => setFiltersOpen(false)}>Закрыть фильтры</button>
        <p>Условия поиска автомобиля</p>
        <button type="button" onClick={() => {
          (window as any).__cookieNoticeFixture.applied++;
          setFiltersOpen(false);
        }}>Показать автомобили</button>
      </section>
    </div>, document.body)}
  </>;
}

createRoot(document.getElementById('root')!).render(<Fixture/>);
