import {catalogSearchMetadata} from '@/lib/catalog/search-metadata';
import {CatalogContent} from '@/components/catalog/CatalogContent';
import {JapanCatalogLoading} from '@/components/catalog/JapanCatalogLoading';
import {DealerBrowsingProvider} from '@/components/dealers/DealerBrowsingContext';
import {resolveDealerBrowsingContext} from '@/lib/dealers/resolve-browsing-context';
import {Suspense} from 'react';
export async function generateMetadata({searchParams}:{searchParams?:Promise<Record<string,string|string[]|undefined>>}){return catalogSearchMetadata(await searchParams||{});}
export const dynamic='force-dynamic';
export const revalidate=0;
function first(value?:string|string[]){return Array.isArray(value)?value[0]:value||'';}
export default async function CarsPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
 const params=(await searchParams)||{};
 const dealer=await resolveDealerBrowsingContext(first(params.dealer),first(params.preview)==='1');
 const japan=first(params.market)==='japan'&&first(params.stock)!=='green';
 return <DealerBrowsingProvider dealer={dealer}>{japan?<Suspense fallback={<JapanCatalogLoading params={params}/> }>
  <CatalogContent params={params} dealer={dealer}/>
 </Suspense>:<CatalogContent params={params} dealer={dealer}/>}</DealerBrowsingProvider>;
}
