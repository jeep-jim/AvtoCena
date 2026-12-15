import {offerIdFromPath} from '@/lib/catalog/offer-url';
import {readDealerSelection} from '@/lib/dealers/selection-share-server';
import {SELECTION_TITLE} from '@/lib/dealers/selection-share';
import type {Metadata} from 'next';
import {cache} from 'react';
import {readShortShare} from '@/lib/catalog/short-share';
import {generateOfferMetadata} from '@/lib/catalog/offer-metadata';
import {socialImageMetadata} from '@/lib/catalog/social-image';
export const read=cache(readShortShare);
export async function resolvePreview(token:string,record:NonNullable<Awaited<ReturnType<typeof readShortShare>>>):Promise<{path:string;metadata:Metadata}|null>{
 if(record.version===2){
  const selection=await readDealerSelection(record);if(!selection)return null;
  const url=`https://avtocena.com/s/${token}`,title=record.title||SELECTION_TITLE;
  return {path:selection.path,metadata:{title,description:selection.description,robots:{index:false,follow:true,'max-image-preview':'large'},alternates:{canonical:url},openGraph:{type:'website',siteName:selection.dealerName,locale:'ru_RU',title,description:selection.description,url,images:selection.images.map(image=>socialImageMetadata(image,selection.dealerName))},twitter:{card:selection.images.length?'summary_large_image':'summary',title,description:selection.description,images:selection.images}}};
 }
 const target=new URL(record.path,'https://avtocena.com');
 const metadata=await generateOfferMetadata({params:Promise.resolve({id:offerIdFromPath(target.pathname)}),searchParams:Promise.resolve(Object.fromEntries(target.searchParams))});
 const url=`https://avtocena.com/s/${token}`;
 return {path:record.path,metadata:{...metadata,alternates:{canonical:url},robots:{index:false,follow:true,'max-image-preview':'large'},openGraph:{...metadata.openGraph,url}}};
}
