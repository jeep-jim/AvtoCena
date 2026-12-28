import {filterSelection} from './filter-display';
import {cityParam} from '../location/city-url';
import {catalogBrandSelections} from './brands';
import {normalizeCatalogFilterValue} from './catalog-filter-query';
/** Public catalog URL parsing/presentation; never changes vehicle or calculation facts. */
export const CATALOG_COUNTRIES: Record<string, string> = {
 china: 'Китая', japan: 'Японии', korea: 'Кореи', uae: 'ОАЭ', europe: 'Европы', georgia: 'Грузии',
};
export type CatalogRouteParams = {market: string; make?: string; model?: string};
/** Next's App Router passes encoded path values to pages. Decode exactly once
 * at that boundary; query-string values have already been decoded separately.
 * A literal "%20" in a name must remain "%20", not become a second space.
 */
export function decodeCatalogPathParams(params: CatalogRouteParams): CatalogRouteParams | null {
 if (!Object.hasOwn(CATALOG_COUNTRIES, params.market)) return null;
 try {
  const make = params.make ? decodeURIComponent(params.make) : undefined;
  const model = params.model ? decodeURIComponent(params.model) : undefined;
  if ([make, model].some(v => v !== undefined && (!v || /[\/\\\u0000-\u001f]/.test(v)))) return null;
  return {market: params.market, ...(make ? {make} : {}), ...(model ? {model} : {})};
 } catch {return null;}
}
export function catalogRouteParams(pathname: string): CatalogRouteParams | null {
 const parts = pathname.replace(/\/$/, '').split('/');
 if (parts[1] !== 'cars' || parts.length < 3 || parts.length > 5) return null;
 return decodeCatalogPathParams({market: parts[2], make: parts[3], model: parts[4]});
}
export function isCatalogSearchPath(pathname: string): boolean {
 return pathname === '/cars' || pathname === '/cars/green' || catalogRouteParams(pathname) !== null;
}
/** Keep all non-path parameters (including duplicate values), city, dealer, cursor and fragment. */
export function canonicalCatalogHref(href: string): string {
 if (!href.startsWith('/') || href.startsWith('//')) return href;
 const url = new URL(href, 'https://avtocena.com');
 if(url.pathname.startsWith('/cars')&&url.searchParams.getAll('city').length===1){
  const city=url.searchParams.get('city')!,slug=cityParam(city);
  if(city!==slug){url.searchParams.set('city',slug);href=url.pathname+url.search+url.hash;}
 }
 const path = catalogRouteParams(url.pathname);
 if (url.pathname !== '/cars' && !path) return href;
 const market = path?.market || url.searchParams.get('market') || '';
 if (!Object.hasOwn(CATALOG_COUNTRIES, market) || (!path && url.searchParams.getAll('market').length !== 1)) return href;
 if (url.searchParams.get('stock') === 'green') return href;
 // Older shared links can contain an encoded list inside the query value.
 // Restore its separators before URLSearchParams performs the one URL encoding.
 // Keep repeated parameters and unrelated values (including city/cursor) intact.
 if (market === 'japan') {
  const entries = [...url.searchParams];
  const normalized = entries.map(([key,value]) => [key,normalizeCatalogFilterValue(key,value)] as [string,string]);
  if (normalized.some(([,value],index) => value !== entries[index][1])) url.search = new URLSearchParams(normalized).toString();
 }
 const rawMake = path?.make || url.searchParams.get('make') || url.searchParams.get('brand') || '';
 const make = catalogBrandSelections(rawMake).join(',');
 const model = path?.model || url.searchParams.get('model') || '';
 const singleMakeParameter = url.searchParams.getAll('make').length === 1
  || !url.searchParams.has('make') && url.searchParams.getAll('brand').length === 1;
 if (!path?.make && singleMakeParameter) {
  if (make) url.searchParams.set('make', make); else url.searchParams.delete('make');
  url.searchParams.delete('brand');
 }
 const single = (value: string) => Boolean(value) && !/[|,\/\\\u0000-\u001f]/.test(value) && value !== '.' && value !== '..';
 url.pathname = '/cars/' + market;
 url.searchParams.delete('market');
 if (single(make) && (path?.make || singleMakeParameter)) {
  url.pathname += '/' + encodeURIComponent(make);
  url.searchParams.delete('make');
  if (single(model) && (path?.model || url.searchParams.getAll('model').length === 1)) {
   url.pathname += '/' + encodeURIComponent(model);
   url.searchParams.delete('model');
  }
 }
 return url.pathname + url.search + url.hash;
}
export function catalogSearchHeading(params: Record<string, string | string[] | undefined> = {}): string {
 const first = (v?: string | string[]) => Array.isArray(v) ? v[0] || '' : v || '';
 const market = first(params.market);
 const country = Object.hasOwn(CATALOG_COUNTRIES, market) ? CATALOG_COUNTRIES[market] : '';
 const name = [catalogBrandSelections(first(params.make) || first(params.brand)).join(', '), filterSelection(first(params.make)||first(params.brand),first(params.model)).split('|').join(', ')].filter(Boolean).join(' ').replace(/[<>"\u0000-\u001f]/g, '').slice(0, 160).trim();
 return name ? `${name}${country ? ` из ${country}` : ''}` : country ? `Авто из ${country} под заказ` : 'Каталог автомобилей';
}
