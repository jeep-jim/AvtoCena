import {inventorySpellings} from './model-discovery-spelling';
import {isMercedesGFamily,isMercedesGBadge} from './mercedes-g-discovery';
import {seriesMatcher,shortCodeMatch} from './model-discovery-series';
import {matchesCatalogModel} from './model-filter';
import {suggestionKey} from './model-suggestion-search';

const spellings=new Map<string,string[]>();
function inventoryAliasMatches(model:string,query:string){
 let keys=spellings.get(model);
 if(!keys){
  keys=inventorySpellings(model).map(suggestionKey).filter(Boolean);
  if(spellings.size>=8192)spellings.clear();
  spellings.set(model,keys);
 }
 return keys.some(key=>key===query||key.startsWith(query+' ')||key.replace(/\s/g,'')===query.replace(/\s/g,''));
}
export type DiscoveryModelPair = {make:string;model:string};
export type DiscoveryDirectoryModel = DiscoveryModelPair & {aliases?:readonly string[];makeAliases?:readonly string[]};
const clean=(value:unknown)=>String(value??'').replace(/\s+/g,' ').trim();
const lower=(value:unknown)=>clean(value).toLocaleLowerCase('ru-RU');
const makeKey=(value:unknown)=>lower(value).replace(/ё/g,'е').replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,'');
const selections=(query:unknown)=>[...new Set(String(query??'').split('|').map(clean).filter(Boolean))];

/** Public discovery only: never use these spelling/fragment matches to copy
 * technical facts, merge identities or change the source's stored model name.
 * This shares the picker's Cyrillic/Latin fold, but not its fuzzy suggestions.
 * Cross also finds Aircross; numeric tokens never turn A2 into A20/X5 into X50.
 */
export function matchesCatalogDiscoveryModel(value:unknown,query:unknown,make?:unknown):boolean {
  const name=suggestionKey(clean(value)),words=name.split(' ');
  if(!name)return false;
  return selections(query).some(selection=>{
    if(selection.endsWith('+')&&!clean(value).includes('+'))return false;
    const family=seriesMatcher(clean(make),selection);
    if(family)return family(clean(value));
    if(/^\p{L}$/u.test(selection)&&clean(value).normalize('NFKC').toLowerCase().startsWith(selection.toLowerCase()))return true;
    if(matchesCatalogModel(value,selection,make))return true;
    const requested=suggestionKey(selection);
    if(!requested)return false;
    if((/[а-яё]/i.test(selection)||/[^\x00-\x7f]|[+#]/.test(clean(value)))&&inventoryAliasMatches(clean(value),requested))return true;
    const short=shortCodeMatch(name,requested);
    if(short!==undefined)return short;
    if(name.replace(/\s/g,'')===requested.replace(/\s/g,''))return true;
    if(!/\d/.test(requested)&&name.includes(requested))return true;
    return requested.split(' ').every(token=>words.some(word=>word.startsWith(token)
      &&(!/\d/.test(token)||/^[a-z]*$/.test(word.slice(token.length)))));
  });
}

/** Explicit directory aliases refer to a complete family name, not another
 * free fragment. Preserve the existing base-model/trim relation and source
 * spelling while allowing a Russian spelling of that same family.
 */
export function matchesCatalogDiscoveryFamily(value:unknown,family:unknown,make?:unknown):boolean {
  return matchesCatalogModel(value,family,make)
    ||matchesCatalogModel(suggestionKey(clean(value)),suggestionKey(clean(family)),make);
}

/** A captured directory supplies aliases, never inventory membership or a
 * result limit. An exact Cross/Yaris entry must not hide other matching names.
 */
export function catalogDiscoveryCandidates(models:readonly DiscoveryDirectoryModel[],query:unknown,makes:readonly string[]=[]):DiscoveryModelPair[] {
  const requestedMakes=new Set(makes.map(makeKey)),result=new Map<string,DiscoveryModelPair>();
  const parts=selections(query);
  for(const row of models){
    if(requestedMakes.size&&![row.make,...(row.makeAliases||[])].some(make=>requestedMakes.has(makeKey(make))))continue;
    const names=[row.model,...(row.aliases||[])];
    // Match class queries directly against inventory, never through sibling aliases.
    const terms=parts.filter(value=>!seriesMatcher(row.make,value)
      && !(/\d/.test(value)&&!matchesCatalogDiscoveryModel(row.model,value,row.make)
        && /^[a-z]{1,3}[ -]*\d{2,3}(?:[a-z]+)?(?:\s|$)/i.test(value)&&/class|klasse/i.test(row.model)));
    // A shared directory entry is a family, not an equivalence between badges.
    // Exclude only the badge terms for this entry, preserving other selections.
    const term=isMercedesGFamily(row.make,row.model)
      ?terms.filter(value=>!isMercedesGBadge(value)).join('|'):terms.join('|');
    if(!term||!names.some(name=>matchesCatalogDiscoveryModel(name,term,row.make)))continue;
    for(const model of names)result.set(JSON.stringify([lower(row.make),model]),{make:row.make,model});
  }
  return [...result.values()];
}

/** Evaluate the complete saved pair directory; callers map the selected pairs
 * to their unchanged stored SQL terms. No feed/storage/price reader is called.
 */
export function matchingCatalogModelPairs<T extends DiscoveryModelPair>(pairs:readonly T[],models:readonly DiscoveryDirectoryModel[],query:unknown,makes:readonly string[]=[]):T[] {
  const requestedMakes=new Set(makes.map(lower));
  const scoped=pairs.filter(pair=>!requestedMakes.size||requestedMakes.has(lower(pair.make)));
  const found=new Set<T>();
  // A directory groups trims and translations together. Only fall back to it
  // where a make has no direct hit for this term. Never expand a direct badge
  // into every sibling listed under its parent. Preserve order and multi-select.
  for(const term of selections(query)){
    const directMakes=new Set<string>();
    for(const pair of scoped){
      if(!matchesCatalogDiscoveryModel(pair.model,term,pair.make))continue;
      found.add(pair);
      directMakes.add(lower(pair.make));
    }
    const missing=[...new Set(scoped.map(pair=>lower(pair.make)).filter(make=>!directMakes.has(make)))];
    if(!missing.length)continue;
    const candidatesByMake=new Map<string,string[]>();
    for(const row of catalogDiscoveryCandidates(models,term,missing)){
      const key=lower(row.make),names=candidatesByMake.get(key)||[];
      names.push(row.model);candidatesByMake.set(key,names);
    }
    for(const pair of scoped){
      if((candidatesByMake.get(lower(pair.make))||[]).some(model=>matchesCatalogDiscoveryFamily(pair.model,model,pair.make)))found.add(pair);
    }
  }
  return scoped.filter(pair=>found.has(pair));
}
