import {latinName,swapKeys,nearPrefix} from '../search-layout';
import cities from './russian-cities.json';
export type CitySuggestion = typeof cities[number];
export function normalizeCitySearch(value: string) {
  return value.trim().toLocaleLowerCase('ru-RU').replace(/^г(?:\.\s*|\s+)/, '').replace(/ё/g, 'е').replace(/[\s-]+/g, ' ');
}

const index=cities.map(row=>({row,full:normalizeCitySearch(row.value),name:normalizeCitySearch(row.city),slug:latinName(row.value)}));
const bySlug=new Map<string,string>();
for(const {slug,row} of index)bySlug.set(slug,bySlug.has(slug)?'':row.value);
export function cityParam(value:string){
 const key=latinName(value);
 return bySlug.get(key)===value?key:value;
}
export function readCityParam(value:string){return bySlug.get(value.toLowerCase())||value}
export function searchRussianCities(query:string,limit=30):CitySuggestion[]{
 const q=normalizeCitySearch(query);
 if(!q)return [];
 const variants=[q,swapKeys(q)].map(s=>({s,k:latinName(s)})).filter(v=>v.k);
 return index.map(item=>{
  let score=99;
  variants.forEach(({s,k},i)=>{
   const rank=item.name===s||item.slug===k?0:item.name.startsWith(s)||item.slug.startsWith(k)?2:
    item.full.includes(s)||item.slug.includes(k)?4:nearPrefix(item.name,s)||nearPrefix(item.slug,k)?6:99;
   score=Math.min(score,rank+i);
  });
  return {row:item.row,score};
 }).filter(x=>x.score<99).sort((a,b)=>a.score-b.score||a.row.city.localeCompare(b.row.city,'ru')).slice(0,limit).map(x=>x.row);
}
