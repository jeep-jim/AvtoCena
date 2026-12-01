import React from 'react';
import {createRoot} from 'react-dom/client';
import {DealerSelectionShare} from '../../apps/web/components/dealers/DealerSelectionShare';

createRoot(document.getElementById('root')!).render(<>
 <main><h1>Подборка автомобилей</h1><p>Проверка отправки ссылки с собственным названием подборки.</p></main>
 <DealerSelectionShare dealerId="dealer_topavto" initialQuery="make=Audi&city=Новокузнецк&budget=2500000"/>
</>);
