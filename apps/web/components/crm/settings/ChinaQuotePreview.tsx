"use client";
import {useState} from 'react';
import {plusTable} from '@/lib/catalog/vtb-plus-table';

export function ChinaQuotePreview(){
  const [value,setValue]=useState('');
  const [message,setMessage]=useState('');
  return <details className="col-span-full rounded-xl bg-white/5 p-4 text-sm">
    <summary className="cursor-pointer font-bold">ВТБ Плюс · проверить инвойс</summary>
    <p className="my-2">Онлайн · продаёте RUB, покупаете CNY. Вставьте только таблицу от «Сумма» до последнего курса. Проверьте актуальность в банке. Ввод действует 5 минут только для контрольного расчёта.</p>
    <textarea aria-label="Таблица курсов ВТБ Плюс" className="w-full rounded-lg bg-black/20 p-2" placeholder="Вставить таблицу из ВТБ Онлайн" value="" onChange={e=>{
      setValue('');
      try{
        const rows=plusTable(e.target.value);
        setValue([Date.now(),...rows.map(x=>x.rubPerCny)].join('_'));
        setMessage(rows.map(x=>'от '+x.fromCny.toLocaleString('ru-RU')+' ¥ — '+x.rubPerCny+' ₽').join(' · '));
      }catch{setMessage('Таблица не распознана. Проверьте заголовок и четыре строки.')}
    }}/>
    <input type="hidden" name="calcVtbPlus" disabled={!message} value={value || "invalid"}/>
    <p role="status">{message}</p>
    {message && <button type="button" onClick={()=>{setValue('');setMessage('')}}>Удалить ввод</button>}
  </details>
}
