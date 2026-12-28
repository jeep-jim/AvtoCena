// Search/display only. Supplier records and specification keys stay unchanged.
export function filterName(make:string,name:string){
 const clean=name.normalize('NFKC').trim().replace(/\s+/g,' ');
 if((!make||/^(honda|хонда|ホンダ)$/i.test(make.trim()))&&/^(step(wgn|wagon)|ст[еэ]пвагон)(spada|спада|шпада)?$/i.test(compactName(clean)))return 'STEPWGN';
 return clean;
}
export function compactName(s:string){return s.toLowerCase().replace(/[\s–—-]+/g,'')}
export function filterSelection(make:string,value:string){
 const seen=new Map<string,string>();
 for(const part of value.split('|')){
  const name=filterName(make,part),key=compactName(name);
  if(key&&!seen.has(key))seen.set(key,name);
 }
 return [...seen.values()].join('|');
}
export function uniqueOptions<T extends {model:string,make:string,aliases?:string[]}>(rows:T[]){
 const seen=new Map<string,T>();
 for(const row of rows){
  const model=filterName(row.make,row.model);
  const key=row.make.trim().toUpperCase()+'|'+compactName(model);
  const prev=seen.get(key);
  seen.set(key,{...(prev||row),model,aliases:[...new Set([...(prev?.aliases||[]),...(row.aliases||[]),row.model])]});
 }
 return [...seen.values()];
}
export function spacedPrice(v:string){return v.replace(/\B(?=(\d{3})+(?!\d))/g,' ')}
