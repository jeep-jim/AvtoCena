import {cityParam} from '../location/city-url';
import {catalogOfferTitle} from './presentation';
import {catalogBrandSlug} from './brands';
import {japanMiniPresentation} from './japan-mini-presentation';
/** Stable identity is a separate path segment; legacy slug--id links remain resolvable. */
export type OfferUrlData = {id: unknown; make?: unknown; model?: unknown; trim?: unknown; year?: unknown; title?: unknown; market?: unknown};
const cyrillic: Record<string,string> = Object.fromEntries('а:a б:b в:v г:g д:d е:e ё:yo ж:zh з:z и:i й:y к:k л:l м:m н:n о:o п:p р:r с:s т:t у:u ф:f х:kh ц:ts ч:ch ш:sh щ:shch ъ: ы:y ь: э:e ю:yu я:ya'.split(' ').map(pair=>pair.split(':')));
export function offerRouteId(value: string) {
  // AJ opaque IDs may themselves contain "--". Recognize the complete
  // identity before interpreting the legacy title separator.
  const ajes = value.match(/^(ajes-stats-[A-Za-z0-9_-]{1,64})$/)
    || value.match(/--(ajes-stats-[A-Za-z0-9_-]{1,64})$/);
  if (ajes) return ajes[1];
  const split=value.lastIndexOf('--');
  return split<0 ? value : value.slice(split+2);
}
export function offerPath(offer: OfferUrlData) {
  const id=String(offer.id||'').trim();
  // Display-only make corrections must not redirect existing saved/share URLs.
  const name=[catalogOfferTitle(offer,{sourceIdentity:true}),offer.year].filter(Boolean).join(' ');
  const slug=name.toLowerCase().normalize('NFKD').replace(/[а-яё]/g,c=>cyrillic[c]??c).replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,160).replace(/-$/,'');
  if(id.startsWith('special_'))return `/cars/offer/${encodeURIComponent(id)}`;
  return `/cars/offer/${encodeURIComponent(id)}${slug ? `/${encodeURIComponent(slug)}` : ''}`;
}

/** A corrected MINI label still selects the supplier's exact BMW / MINI pair.
 * Treating MINI as a supplier make would lose these existing Japanese rows. */
export function offerBrandPath(offer: OfferUrlData & {sourceId?: unknown}) {
  const mini = japanMiniPresentation(offer);
  return mini ? '/cars?' + new URLSearchParams({market: 'japan', make: mini.sourceMake, model: mini.sourceModel})
    : `/cars/brand/${catalogBrandSlug(String(offer.make || ''))}`;
}

export function preparedChinaCardContext(offer:{market?:unknown;preparedChinaSelection?:unknown}){
 const marker=offer.preparedChinaSelection as {version?:number;generationId?:unknown;city?:unknown}|undefined;
 if(offer.market!=='china'||marker?.version!==1||typeof marker.generationId!=='string'||
    !/^(?:gen_\d{13}_[a-z0-9]{1,64}|gen_china_[1-9]\d{0,19}_[1-9]\d{0,9})$/.test(marker.generationId)||
    (marker.city!==undefined&&(typeof marker.city!=='string'||!marker.city||marker.city.length>100)))return null;
 return {generationId:marker.generationId,city:marker.city as string|undefined};
}
export function preparedKoreaCardContext(offer:{market?:unknown;preparedKoreaSelection?:unknown}) {
 const marker=offer.preparedKoreaSelection as {version?:number;generationId?:unknown;city?:unknown}|undefined;
 if(offer.market!=='korea'||marker?.version!==1||typeof marker.generationId!=='string'
   ||!/^gen_korea_[1-9]\d*_[1-9]\d*$/.test(marker.generationId)
   ||(marker.city!==undefined&&(typeof marker.city!=='string'||!marker.city||marker.city.length>100)))return null;
 return {generationId:marker.generationId,city:marker.city as string|undefined};
}
export function preparedEuropeCardContext(offer:{market?:unknown;preparedEuropeSelection?:unknown}) {
 const marker=offer.preparedEuropeSelection as {version?:number;generationId?:unknown;city?:unknown}|undefined;
 if(offer.market!=='europe'||marker?.version!==1||typeof marker.generationId!=='string'
   ||!/^gen_europe_[1-9]\d*_[1-9]\d*$/.test(marker.generationId)
   ||(marker.city!==undefined&&(typeof marker.city!=='string'||!marker.city||marker.city.length>100)))return null;
 return {generationId:marker.generationId,city:marker.city as string|undefined};
}
export function preparedUaeCardContext(offer:{market?:unknown;preparedUaeSelection?:unknown}) {
 const marker=offer.preparedUaeSelection as {version?:number;generationId?:unknown;city?:unknown}|undefined;
 if(offer.market!=='uae'||marker?.version!==1||typeof marker.generationId!=='string'
   ||!/^gen_uae_[1-9]\d*_[1-9]\d*$/.test(marker.generationId)
   ||(marker.city!==undefined&&(typeof marker.city!=='string'||!marker.city||marker.city.length>100)))return null;
 return {generationId:marker.generationId,city:marker.city as string|undefined};
}
export function preparedGreenCardContext(offer:{id?:unknown;sourceId?:unknown;market?:unknown;preparedGreenSelection?:unknown}) {
 const marker=offer.preparedGreenSelection as {version?:number;generationId?:unknown;city?:unknown}|undefined;
 if(offer.market!=='japan'||offer.sourceId!=='akebono_green_japan_open'||!/^green-\d+$/.test(String(offer.id))||marker?.version!==1||typeof marker.generationId!=='string'
   ||!/^gen_green_[1-9]\d*_[1-9]\d*$/.test(marker.generationId)
   ||(marker.city!==undefined&&(typeof marker.city!=='string'||!marker.city||marker.city.length>100)))return null;
 return {generationId:marker.generationId,city:marker.city as string|undefined};
}
export function preparedGeorgiaCardContext(offer:{id?:unknown;market?:unknown;preparedGeorgiaSelection?:unknown}) {
 const marker=offer.preparedGeorgiaSelection as {version?:number;generationId?:unknown;city?:unknown}|undefined;
 if(offer.market!=='georgia'||!/^[a-f0-9]{24}$/.test(String(offer.id))||marker?.version!==1||typeof marker.generationId!=='string'
   ||!/^gen_georgia_[1-9]\d*_[1-9]\d*$/.test(marker.generationId)
   ||(marker.city!==undefined&&(typeof marker.city!=='string'||!marker.city||marker.city.length>100)))return null;
 return {generationId:marker.generationId,city:marker.city as string|undefined};
}
export function offerCardPath(offer:OfferUrlData&{preparedChinaSelection?:unknown;preparedKoreaSelection?:unknown;preparedUaeSelection?:unknown;preparedEuropeSelection?:unknown;preparedGreenSelection?:unknown;preparedGeorgiaSelection?:unknown;sourceId?:unknown}){
 const path=offerPath(offer),europe=preparedEuropeCardContext(offer),georgia=preparedGeorgiaCardContext(offer),green=preparedGreenCardContext(offer),uae=preparedUaeCardContext(offer),korea=preparedKoreaCardContext(offer),prepared=europe||georgia||green||uae||korea||preparedChinaCardContext(offer);
 if(!prepared)return path;
 const query=new URLSearchParams({market:europe?'europe':georgia?'georgia':green?'green':uae?'uae':korea?'korea':'china',preparedCut:prepared.generationId});
 if(prepared.city)query.set('city',cityParam(prepared.city));
 return path+'?'+query;
}

export function offerIdFromPath(value:string):string {
 try {
  const pathname=new URL(value,'https://avtocena.com').pathname;
  const match=pathname.match(/^\/cars\/offer\/([^/]+)(?:\/[^/]+)?\/?$/);
  if(!match)return '';
  const id=offerRouteId(decodeURIComponent(match[1]));
  return !id || id==='.' || id==='..' || /[\/\\\u0000-\u001f]/.test(id) ? '' : id;
 } catch {return '';}
}
