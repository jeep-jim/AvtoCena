import {dealerStaticSocialAsset,dealerStaticSocialImage} from '../dealers/social-preview-assets';
const publicOrigin='https://avtocena.com';
const photoRenditionPath=(pathname:string)=>/^\/api\/catalog\/photo\//.test(pathname)||/^\/api\/dealers\/[^/]+\/media\//.test(pathname);
/** Separate JPEG rendition for link previews; gallery URLs remain unchanged. */
export function socialImageUrl(value:string){
 const url=new URL(value,publicOrigin);
 const staticDealerImage=url.origin===publicOrigin?dealerStaticSocialImage(url.pathname):null;
 if(staticDealerImage)return new URL(staticDealerImage,publicOrigin).toString();
 if(url.origin===publicOrigin&&photoRenditionPath(url.pathname))url.searchParams.set('format','jpeg');
 return url.toString();
}

/** Declare the MIME type only for renditions whose server response is known. */
export function socialImageMetadata(value:string,alt:string){
 const url=socialImageUrl(value),parsed=new URL(url);
 const staticAsset=/^\/api\/dealers\/social-image\/([^/]+)$/.exec(parsed.pathname)?.[1];
 const jpeg=parsed.origin===publicOrigin&&(Boolean(staticAsset&&dealerStaticSocialAsset(staticAsset))||(photoRenditionPath(parsed.pathname)&&parsed.searchParams.get('format')==='jpeg'));
 return {url,...(parsed.protocol==='https:'?{secureUrl:url}:{}),...(jpeg?{type:'image/jpeg'}:{}),alt};
}
