import {isMercedesGFamily,isMercedesGBadge} from './mercedes-g-discovery';
import {canonicalCatalogBrand} from './brands';
import {suggestionKey} from './model-suggestion-search';

type ModelOption = {make:string;model:string;aliases?:string[]};

/** Typed catalog text is a discovery query. Only an unambiguous full model name
 * may supply a canonical spelling and make; an exact short name must not hide
 * other matching models. Explicit option clicks use their existing selection. */
export function catalogTypedModelSelection(query:string, items:ModelOption[], multiple:boolean, complete=true, selectedModels:readonly string[]=[]):{model:string;make:string} {
  const names=(multiple?query.split(','):[query]).map(value=>value.replace(/\s+/g,' ').trim()).filter(Boolean);
  if(!complete)return {model:[...new Set(names)].join(multiple?'|':''),make:''};
  const makes=new Set<string>();
  let allResolved=names.length>0;
  const models=names.map(name=>{
    if(selectedModels.includes(name)){allResolved=false;return name;}
    const key=suggestionKey(name),compact=key.replace(/\s/g,''),tokens=key.split(' ').filter(Boolean);
    const badge=isMercedesGBadge(name);
    const matches=items.filter(item=>!(badge&&isMercedesGFamily(item.make,item.model))
      &&[item.model,...(item.aliases||[])].some(value=>{
      const alias=suggestionKey(value);
      return key&&(alias.includes(key)||alias.replace(/\s/g,'')===compact
        ||tokens.length>1&&tokens.every(token=>alias.split(' ').some(word=>word.startsWith(token))));
    }));
    const only=matches.length===1?matches[0]:undefined;
    const exact=only&&[only.model,...(only.aliases||[])].some(value=>suggestionKey(value).replace(/\s/g,'')===compact);
    if(exact){makes.add(canonicalCatalogBrand(only.make));return only.model;}
    allResolved=false;
    return name;
  });
  return {model:[...new Set(models)].join(multiple?'|':''),make:allResolved&&makes.size===1?[...makes][0]:''};
}
