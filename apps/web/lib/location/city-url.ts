import cities from './russian-cities.json';
const latin:Record<string,string>=Object.fromEntries(Array.from('абвгдеёжзийклмнопрстуфхцчшщъыьэюя').map((c,i)=>[c,'a b v g d e e zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya'.split(' ')[i]]));
export function cityLatin(s:string){
 return Array.from(s.toLowerCase(),c=>latin[c]??c).join('').replace(/_/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
const names=new Map<string,string>(),slugs=new Map<string,string>();
for(const {value} of cities){
 const slug=cityLatin(value);
 if(!slug)continue;
 slugs.set(slug,slugs.has(slug)&&slugs.get(slug)!==value?'':value);
 names.set(value.toLowerCase(),slug);
}
export function cityParam(value:string){
 const slug=names.get(value.trim().toLowerCase());
 return slug&&slugs.get(slug)?slug:value;
}
export function cityName(value:string){return slugs.get(value.trim().toLowerCase())||value}
