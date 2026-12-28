import cities from './russian-cities.json';
export type CitySuggestion = typeof cities[number];
export function normalizeCitySearch(value: string) {
  return value.trim().toLocaleLowerCase('ru-RU').replace(/^г(?:\.\s*|\s+)/, '').replace(/ё/g, 'е').replace(/[\s-]+/g, ' ');
}
import {cityLatin} from './city-url';
import {alternateLayout,nearWord} from '../search-input';
const aliases:Record<string,string[]>={'Москва':['moscow'],'Санкт-Петербург':['saint petersburg','st petersburg','спб'],'Новокузнецк':['novokuzneck','novokuznetsk']};
const index=cities.map(city=>({city,keys:[city.city,city.value,cityLatin(city.city),cityLatin(city.value),...(aliases[city.city]||[])].map(normalizeCitySearch)}));
export function searchRussianCities(query:string,limit=30):CitySuggestion[]{
 const raw=normalizeCitySearch(query);
 if(!raw)return [];
 const variants=[raw,normalizeCitySearch(alternateLayout(query))].filter(Boolean);
 const matches:{city:CitySuggestion;score:number}[]=[];
 for(const {city,keys} of index){
  let score=100;
  for(const [i,q] of variants.entries())for(const k of new Set(keys)){
   const rank=k===q?0:k.startsWith(q)?2:k.includes(q)?4:score>5&&nearWord(q,k.slice(0,q.length),true)?6:score>7&&nearWord(q,k.slice(0,q.length))?8:100;
   score=Math.min(score,rank+i);
  }
  if(score<100)matches.push({city,score});
 }
 return matches.sort((a,b)=>a.score-b.score||a.city.city.localeCompare(b.city.city,'ru')).slice(0,limit).map(m=>m.city);
}
