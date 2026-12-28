import {alternateLayout} from '../search-input';
import {inventorySpellings} from './model-discovery-spelling';
import {seriesMatcher,shortCodeMatch} from './model-discovery-series';
import {canonicalCatalogBrand} from './brands';
/** Suggestion ranking only. Never changes stored identities or applied filters. */
export type ModelSearchData = {version:1;allowSingleLetter?:boolean;models:[string,string,string[],number][];brands:[string,string[]][]};
export type ModelSuggestion = {id?:string;make:string;model:string;aliases:string[];related?:boolean};
const letters:Record<string,string>={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'i',ь:'',э:'e',ю:'yu',я:'ya'};
export function suggestionKey(value:string){return value.normalize('NFKC').toLowerCase().replace(/х(?=[\s-]*\d)/g,'x').replace(/(^|[^\p{L}\p{N}])([a-zа-яё]{1,3})[\s-]+(?=\d)/gu,'$1$2').replace(/[а-яё]/g,c=>letters[c]).replace(/y/g,'i').replace(/c(?=[aourl])/g,'k').replace(/([lrs])\1+/g,'$1').replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
// Bounded typo suggestions for alphabetic names only; never rewrite a selection.
function nearModelWord(query:string, word:string){
 if(!/^[a-z]{4,}$/.test(query)||!/^[a-z]+$/.test(word))return false;
 const max=query.length>=5?2:1;
 if(Math.abs(query.length-word.length)>max)return false;
 let previous=Array.from({length:word.length+1},(_,i)=>i);
 for(let i=1;i<=query.length;i++){
  const next=[i];
  for(let j=1;j<=word.length;j++)next[j]=Math.min(next[j-1]+1,previous[j]+1,previous[j-1]+(query[i-1]===word[j-1]?0:1));
  if(Math.min(...next)>max)return false;
  previous=next;
 }
 return previous[word.length]<=max;
}
const brandKey=(make:string)=>suggestionKey(canonicalCatalogBrand(make));
// Explicit owner spelling examples are discovery aliases, never identities for
// specification matching. Rank the intended Corolla ahead of nearby Corsa.
function discoveryAliases(brand:string,model:string):string[]{
 return brand==='toiota'&&suggestionKey(model)==='korola'?['колрла']:[];
}
// Fold separators before phonetic normalization, preserving actual badge symbols.
const joinedName=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[\s–—-]+/gu,'');
function* compileSearch(data:ModelSearchData){
 const brandAliases=new Map<string,string>();
 const makeKeys=new Map<string,string>();
 for(const [make] of data.models)if(!makeKeys.has(make)){
  const key=brandKey(make);makeKeys.set(make,key);brandAliases.set(suggestionKey(make),key);
 }
 for(const [make,aliases] of data.brands)for(const alias of [make,...aliases])brandAliases.set(suggestionKey(alias),brandKey(make));
 const joinedRows=new Map<string,number[]>();
 const fragmentRows=new Map<string,number[]>(),makeRows=new Map<string,number[]>();
 const rows:{make:string;model:string;aliases:string[];canonical:number;brand:string;names:string[]}[]=[];
 for(let i=0;i<data.models.length;i++){
  const [make,model,aliases,canonical]=data.models[i];
  // Source-master contains unreviewed document headings as well as model names.
  // Localized observations remain in knowledge storage; live inventory (canonical=1)
  // is always searchable and is not subject to this directory-only display guard.
  if(!suggestionKey(model)||(!canonical&&/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u.test(model)))continue;
  const index=rows.length;
  const brand=makeKeys.get(make)!;
  const row={make,model,aliases,canonical,brand,names:[...new Set([model,...aliases,...discoveryAliases(brand,model)].map(suggestionKey).filter(Boolean))]};rows.push(row);
  const joined=joinedName(model);
  if(joined){const bucket=joinedRows.get(joined)||[];bucket.push(index);joinedRows.set(joined,bucket);}
  if(canonical||data.allowSingleLetter){
   for(const alias of inventorySpellings(model)){
    if(!/[а-яё]/i.test(alias))continue;
    const folded=joinedName(alias);
    const bucket=joinedRows.get(folded)||[];
    bucket.push(index);joinedRows.set(folded,bucket);
   }
  }
  const keys=new Set<string>();for(const name of row.names)for(let n=0;n<name.length-1;n++)keys.add(name.slice(n,n+2));
  for(const key of keys){const list=fragmentRows.get(key)||[];list.push(index);fragmentRows.set(key,list);}
  const list=makeRows.get(row.brand)||[];list.push(index);makeRows.set(row.brand,list);
  if(i%200===199)yield;
 }
 const brandEntries=[...brandAliases].sort((a,b)=>b[0].length-a[0].length);
 const search=(query:string,make='',limit=Number.POSITIVE_INFINITY):ModelSuggestion[]=>{
  const raw=suggestionKey(query.slice(0,180));
  const initial=query.normalize('NFKC').trim().toLowerCase();
  const letter=/^\p{L}$/u.test(initial);
  const brands=new Set(make.split(',').map(brandKey).filter(Boolean).map(k=>brandAliases.get(k)||k));
  let q=raw;
  // A complete leading make is optional; the selected make always wins.
  for(const [alias,brand] of brandEntries)if(raw.startsWith(alias+' ')){if(!brands.size)brands.add(brand);q=raw.slice(alias.length+1);break;}
  if(!letter&&brandAliases.has(raw)&&!brands.size){brands.add(brandAliases.get(raw)!);q='';}
  if(q.length<2&&q&&!brands.size&&!data.allowSingleLetter)return [];
  const tokens=q.split(' ').filter(Boolean),significant=tokens.filter(t=>t.length>=4);
  let results:{row:typeof rows[number];score:number;related:boolean}[]=[];
  const typoQuery=tokens.length===1&&/^[a-z]{4,}$/.test(q);
  const fragmentCandidates=typoQuery?[...new Set(Array.from({length:q.length-1},(_,i)=>fragmentRows.get(q.slice(i,i+2))||[]).flat())]:fragmentRows.get(tokens[0]?.slice(0,2))||[];
  const candidates=brands.size?[...brands].flatMap(brand=>makeRows.get(brand)||[]):letter?rows.map((_,i)=>i):q?(tokens[0].length>=2?fragmentCandidates:rows.flatMap((row,index)=>row.names.some(name=>name.includes(tokens[0]))?[index]:[])):rows.map((_,index)=>index);
  const joined=new Set(joinedRows.get(joinedName(query.slice(0,180)))||[]);
  // A word can be both a make and a model, e.g. Hyundai Genesis.
  // Keep complete inventory matches alongside optional make-prefix matches.
  const byName=new Set<number>();
  if(!make&&raw!==q){
   for(const index of fragmentRows.get(raw.slice(0,2))||[]){
    if(rows[index].names.includes(raw))byName.add(index);
   }
   for(const index of joined)byName.add(index);
  }
  for(const index of (!make&&(joined.size||byName.size)?new Set([...byName,...joined,...candidates]):candidates)){const row=rows[index];
   if(byName.has(index)){results.push({row,score:1050,related:false});continue;}
   if(brands.size&&!brands.has(row.brand))continue;
   if(joined.has(index)&&/[а-яё]/i.test(query)){results.push({row,score:1040,related:false});continue;}
   const family=seriesMatcher(row.make,raw===q?query:q);
   if(family){
    if(family(row.model))results.push({row,score:1000,related:false});
    else if(letter&&row.model.normalize('NFKC').trim().toLowerCase().startsWith(initial))results.push({row,score:650,related:false});
    continue;
   }
   const startsLiteral=letter&&row.model.normalize('NFKC').trim().toLowerCase().startsWith(initial);
   let score=startsLiteral?950:joined.has(index)?1000:q?0:100,related=false;
   for(const name of row.names){
    if(shortCodeMatch(name,q)===false)continue;
    let rank=0;
    if(name===q||(q&&name.replace(/\s/g,'')===q.replace(/\s/g,'')))rank=1000;
    else if(q&&name.startsWith(q))rank=900;
    else if(q&&name.includes(q))rank=800;
    else if(tokens.length>1&&tokens.every(t=>name.split(' ').some(n=>n.startsWith(t))))rank=700;
    // Missing middle words / trim suffix: Corolla Z may suggest Corolla Cross.
    // Require a substantial shared word; never broaden short numeric identities.
    else if(tokens.length>1&&significant.length&&significant.every(t=>name.split(' ').includes(t)))rank=300;
    else if(typoQuery&&name.split(' ').some(word=>nearModelWord(q,word)))rank=200;
    if(rank>score){score=rank;related=rank===300||rank===200;}
   }
   if(score)results.push({row,score:score+(row.canonical?20:0),related});
  }
  // Keep incremental input (e.g. 32 → 320) useful until a real code
  // matches. Then use the same numeric boundaries as the inventory filter.
  if(make&&/\d/.test(q)&&results.some(({row})=>row.names.includes(q)||row.names.includes(raw))){
   const target=results.some(({row})=>row.names.includes(raw))?raw:q;
   const parts=target.split(' ');
   const bounded=results.filter(({row,score})=>score===1040||joinedName(row.model)===joinedName(query)||seriesMatcher(row.make,query)?.(row.model)||row.names.some(name=>
    name.replace(/\s/g,'')===target.replace(/\s/g,'')||
    parts.every(token=>name.split(' ').some(word=>word.startsWith(token)&&
      (!/\d/.test(token)||/^[a-z]*$/.test(word.slice(token.length)))))));
   if(bounded.length)results=bounded;
  }
  results.sort((a,b)=>b.score-a.score||a.row.model.length-b.row.model.length||a.row.model.localeCompare(b.row.model,'ru'));
  return results.slice(0,Math.max(1,limit)).map(({row,related})=>({make:row.make,model:row.model,aliases:row.aliases,...(related?{related:true}:{})}));
 };
 return (query:string,make='',limit=Number.POSITIVE_INFINITY)=>{
  const direct=search(query,make,limit);
  if(query.trim().length<2||/\d/.test(query)||direct.some(row=>!row.related))return direct;
  const alternate=alternateLayout(query);
  if(alternate===query.toLowerCase())return direct;
  const other=search(alternate,make,limit);
  return other.length?other:direct;
 };
}

export function createModelSuggestionSearch(data:ModelSearchData){const compiler=compileSearch(data);let step=compiler.next();while(!step.done)step=compiler.next();return step.value;}
export async function prepareModelSuggestionSearch(data:ModelSearchData){
 const compiler=compileSearch(data);let sliceStarted=performance.now(),step=compiler.next();
 while(!step.done){
  // Yield by elapsed work, not every 200 rows: nested browser timers otherwise
  // add hundreds of milliseconds even on a fast device. Keep input responsive.
  if(performance.now()-sliceStarted>=8){await new Promise<void>(resolve=>setTimeout(resolve,0));sliceStarted=performance.now();}
  step=compiler.next();
 }
 return step.value;
}

/** Exact live inventory names must remain selectable even when absent from knowledge. */
export function mergeModelSuggestions(inventory:ModelSuggestion[], directory:ModelSuggestion[], query:string):ModelSuggestion[]{
 const merged=new Map<string,ModelSuggestion>();
 for(const row of [...directory,...inventory]){
  if(!suggestionKey(row.model))continue;
  const key=`${suggestionKey(row.make)}:${suggestionKey(row.model)}:${row.model.includes("+")?"+":""}`;
  const previous=merged.get(key);
  const preferred=previous?.model===query.trim()?previous:row;
  merged.set(key,{...preferred,aliases:[...new Set([...(previous?.aliases||[]),...row.aliases])]});
 }
 const q=suggestionKey(query);
 const literal=query.trim().toLowerCase();
 const rank=(row:ModelSuggestion)=>row.model===query.trim()?-3:row.model.toLowerCase()===literal?-2:suggestionKey(row.model)===q?-1:
  row.aliases.some(name=>suggestionKey(name)===q)?0:row.related?2:1;
 const familyRank=(row:ModelSuggestion)=>{
  const matches=seriesMatcher(row.make,query);
  if(!matches?.(row.model))return 2;
  return /^[a-z]{1,3}[ -]class$/i.test(row.model)?0:1;
 };
 return [...merged.values()].sort((a,b)=>familyRank(a)-familyRank(b)||rank(a)-rank(b)||a.model.length-b.model.length||a.model.localeCompare(b.model,'ru'));
}

/** A fragment must start at a word boundary; digit codes keep their full number.
 * Used only to resolve an unambiguous catalog choice, never technical identity.
 */
function modelFragmentMatches(value:string, query:string):boolean {
 const words=suggestionKey(value).split(' '), q=suggestionKey(query);
 if(q.length<2)return false;
 return words.some((_,index)=>{
  const tail=words.slice(index).join(' ');
  if(!tail.startsWith(q))return false;
  const rest=tail.slice(q.length);
  return !/\d$/.test(q)||!rest||/^\s/.test(rest)||/^[a-z]+(?:\s|$)/.test(rest);
 });
}
/** Never substitute a fuzzy or ambiguous result. Catalog controls may resolve
 * a unique word prefix/suffix to the actual selectable model before submission.
 */
export function typedModelSelection(query:string, items:{model:string;aliases?:string[]}[], multiple:boolean, resolveFragments=false){
 const names=(multiple?query.split(","):[query]).map(value=>value.replace(/\s+/g," ").trim()).filter(Boolean);
 return [...new Set(names.map(name=>{
  const exact=items.find(item=>[item.model,...(item.aliases||[])].some(alias=>suggestionKey(alias).replace(/\s/g,'')===suggestionKey(name).replace(/\s/g,'')));
  if(exact)return exact.model;
  if(resolveFragments){
   const matches=[...new Set(items.filter(item=>[item.model,...(item.aliases||[])].some(alias=>modelFragmentMatches(alias,name))).map(item=>item.model))];
   if(matches.length===1)return matches[0];
  }
  return name;
 }))].join(multiple?"|":"");
}

/** Infer a make only when every exact typed selection identifies the same brand. */
export function typedModelMake(selection:string,items:ModelSuggestion[]):string{
 const makes=new Set<string>();
 for(const model of selection.split('|').filter(Boolean)){
  const matches=items.filter(item=>[item.model,...item.aliases].some(name=>suggestionKey(name).replace(/\s/g,'')===suggestionKey(model).replace(/\s/g,'')));
  if(!matches.length)return '';
  for(const match of matches)makes.add(canonicalCatalogBrand(match.make));
 }
 return makes.size===1?[...makes][0]:'';
}

// A market list is already authoritative. Never collapse P7+ into P7 or
// substitute a directory heading for an actual version offered by this market.
export function marketModelChoices(rows:ModelSuggestion[],query:string){
 const literal=query.trim();
 const lower=literal.toLowerCase(),key=suggestionKey(literal);
 const rank=(row:ModelSuggestion)=>row.model===literal?0:row.model.toLowerCase()===lower?1:
   row.aliases.includes(lower)?2:suggestionKey(row.model)===key?3:
   row.aliases.some(alias=>suggestionKey(alias)===key)?4:row.related?6:5;
 const ranked=rows.map(row=>({row,order:rank(row)}));
 return ranked.sort((a,b)=>a.order-b.order).map(item=>item.row);
}
