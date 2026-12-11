import {attachCatalogSavedPreviews} from '@/lib/catalog/catalog-saved-previews';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {georgiaLocalRuntimeConfigured,searchLocalGeorgia,PreparedGeorgiaUnavailable} from '@/lib/catalog/georgia-local-reader';
import {publicOffer} from '@/lib/catalog/storage';
import type {DealerBrowsingContext} from '@/lib/dealers/browsing-context';
import {CatalogCard} from './CatalogCard';
import {GeorgiaCatalogView} from './GeorgiaCatalogView';
import {PublicHeader} from '@/components/layout/PublicHeader';

/** A Georgia page reads one complete, immutable local generation. */
export async function GeorgiaCatalog({params:input,dealer=null,embedded=false}:{params:Record<string,string|undefined>;dealer?:DealerBrowsingContext|null;embedded?:boolean}){
 if(!georgiaLocalRuntimeConfigured())throw new PreparedGeorgiaUnavailable();
 if(dealer&&!dealer.markets.includes('georgia'))redirect(dealer.href);
 const params:Record<string,string|undefined>={...input,market:'georgia'};
 if(params.city===undefined){const value=(await cookies()).get('avtocena_city')?.value||'';try{params.city=decodeURIComponent(value);}catch{params.city='';}}
 const result=await searchLocalGeorgia(params,{marketPage:true,navigationFacets:true});
 if(!result?.facets)throw new PreparedGeorgiaUnavailable();
 const initial=Object.fromEntries(Object.entries({...params,preparedCut:result.preparedGeorgia.generationId})
  .filter((entry):entry is [string,string]=>typeof entry[1]==='string'));
 const items=await attachCatalogSavedPreviews(result.items.map(publicOffer)),Container=embedded?'div':'main';
 return <Container data-georgia-generation={result.preparedGeorgia.generationId} data-georgia-manifest={result.preparedGeorgia.manifestSha256}
  className={`ac-catalog-page ac-page-copy ${embedded?'dealer-shared-catalog':'min-h-screen bg-[#07080d] text-white'}`}>
  {!embedded&&<PublicHeader backHref="/cars" backLabel="Каталог"/>}
  <div className={embedded?'ac-catalog-shell w-full py-5':'ac-catalog-shell mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8 md:py-10'}>
   <GeorgiaCatalogView initial={initial} facets={result.facets} total={result.total} page={result.page} embedded={embedded}
    resultScope={JSON.stringify([dealer?.id||'public','georgia'])}
    cards={items.map(offer=><CatalogCard key={offer.id} offer={offer} compact dense/>)}/>
  </div>
 </Container>;
}
