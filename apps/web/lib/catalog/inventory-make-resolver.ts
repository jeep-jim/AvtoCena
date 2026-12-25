import {canonicalCatalogBrand,isCatalogBrandPlaceholder} from './brands';

function identity(raw:string){
 return canonicalCatalogBrand(raw).normalize('NFKC').toLocaleLowerCase('ru-RU');
}
// Index only names present in this immutable market generation. A request for
// an absent make retains its restriction and therefore cannot show every car.
export function inventoryMakeResolver(pairs:readonly {make:string}[]){
 const names=new Map<string,Set<string>>();
 for(const make of new Set(pairs.map(pair=>pair.make))){
  const key=identity(make);
  if(!names.has(key))names.set(key,new Set());
  names.get(key)!.add(make);
 }
 return (input:string)=>{
  const result=new Set<string>();
  for(const part of input.split(',')){
   const make=part.trim();
   if(!make)continue;
   const found=names.get(identity(make));
   if(found)for(const value of found)result.add(value);
   else result.add(make);
  }
  return [...result].join(',');
 };
}

export function presentMakes(makes:readonly string[],counts:Record<string,number>){
 return makes.filter(make=>!isCatalogBrandPlaceholder(make)&&counts[make]>0);
}
