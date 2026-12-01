import {dealerStaticSocialImage} from '../dealers/social-preview-assets';
/** Separate JPEG rendition for link previews; gallery URLs remain unchanged. */
export function socialImageUrl(value:string){
 const url=new URL(value,'https://avtocena.com');
 const staticDealerImage=url.origin==='https://avtocena.com'?dealerStaticSocialImage(url.pathname):null;
 if(staticDealerImage)return new URL(staticDealerImage,'https://avtocena.com').toString();
 if(url.origin==='https://avtocena.com'&&(/^\/api\/catalog\/photo\//.test(url.pathname)||/^\/api\/dealers\/[^/]+\/media\//.test(url.pathname)))url.searchParams.set('format','jpeg');
 return url.toString();
}
