/** Restore the paid v3 `photos` field after technical normalization, exactly
 * as catalog-restore-encar-snapshot.mjs does. These are saved supplier URLs;
 * no gallery is guessed, fetched or copied from another vehicle/source. */
export function attachKoreaSavedPhotos(offer,data) {
  const id=String(data?.inner_id??'');
  if(!/^\d{1,20}$/.test(id)||offer?.market!=='korea'||offer.sourceId!=='encar_direct'
    ||offer.sourceOfferId!==id||offer.operational?.provider!=='auto_api_encar')throw Error('korea_generation_photo_identity');
  offer.images=[...new Set(Array.isArray(data.photos)?data.photos:[])].filter(value=>{
    if(typeof value!=='string')return false;
    try{
      const url=new URL(value);
      return url.origin==='https://ci.encar.com'&&!url.username&&!url.password
        &&url.pathname.split('/').pop().startsWith(id+'_');
    }catch{return false;}
  }).map(url=>({id:'',url,objectKey:'',checksum:'',size:0,mimeType:'image/jpeg'}));
  Object.assign(offer.operational,{exactPhotos:offer.images.length>0,photoIdentityVerified:offer.images.length>0,
    galleryImageCount:offer.images.length});
  return offer;
}
