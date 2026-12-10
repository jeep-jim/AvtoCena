import {canonicalCatalogBrand} from './brands';

const rioPrideNames = Object.freeze(['Rio', 'Рио', 'Pride', 'Прайд']);

/** Search names for the accepted Korean inventory (2015+), never technical identity.
 * Kia identifies Rio as Pride in Korea in its 2019-01-02 sales release:
 * https://press.kia.com/es/es/home/notas-de-prensa/press-releases/2019/kia-motors-cierra-el-2018-con-un-incremento-en-sus-ventas-mundia.html
 * This is not an alias for historical Pride generations or another market.
 */
export function koreaModelDiscoveryAliases(market: unknown, make: unknown, model: unknown): readonly string[] {
  if (market !== 'korea' || canonicalCatalogBrand(String(make ?? '')) !== 'Kia') return [];
  const name = String(model ?? '').normalize('NFKC').trim();
  return /^(?:Rio|Рио|Pride|Прайд)$/i.test(name) ? rioPrideNames : [];
}
