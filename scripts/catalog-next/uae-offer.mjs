import {createHash} from 'node:crypto';
import {canonicalizeSemanticSourceFields} from '../../apps/web/lib/catalog/powertrain-safety.ts';

const text = value => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
const positive = value => /^\d+(?:\.\d+)?$/.test(text(value)) && Number(value) > 0 ? Number(value) : undefined;
const need = (value, code) => { if (!value) throw Error('uae_offer_' + code); };
const evidence = (field, value) => ({source:'auto_api_dubicars:' + field,status:value === undefined ? 'missing' : 'exact',value});
export const UAE_SOURCE_ID = 'dubicars_uae_exact';
export function uaeOfferId(value) {
  const id = text(value); need(/^\d{1,32}$/.test(id),'identity');
  return createHash('sha256').update(UAE_SOURCE_ID + ':' + id).digest('hex').slice(0,24);
}

/** The existing paid DubiCars identity and field policy, with no intake year,
 * price, mileage, photo or specification cutoff. Unknown year is the existing
 * VehicleOffer zero sentinel; it never becomes a guessed model year. */
export function normalizeSavedUaeOffer(row, observedAt) {
  const data = row?.data, id = text(row?.inner_id);
  need(data && typeof data === 'object' && !Array.isArray(data) && text(data.inner_id) === id,'identity');
  const offerId = uaeOfferId(id);
  let source;
  try { source = new URL(text(data.url)); } catch { need(false,'source_url'); }
  need(source.origin === 'https://www.dubicars.com' && !source.username && !source.password
    && !source.port && source.pathname.endsWith('-' + id + '.html'),'source_url');
  need(Number.isFinite(Date.parse(observedAt)),'observed_at');
  need(data.currency == null || data.currency === '' || data.currency === 'AED','currency');
  const suppliedYear = positive(data.year);
  const year = Number.isSafeInteger(suppliedYear) && suppliedYear >= 1886
    && suppliedYear <= new Date(observedAt).getUTCFullYear() + 1 ? suppliedYear : undefined;
  let suppliedImages = data.images;
  if (typeof suppliedImages === 'string') { try { suppliedImages = JSON.parse(suppliedImages); } catch { suppliedImages = []; } }
  const images = [...new Set((Array.isArray(suppliedImages) ? suppliedImages : []).filter(value => {
    if (typeof value !== 'string') return false;
    try {
      const image = new URL(value);
      return image.protocol === 'https:' && image.hostname === 'www.dubicars.com'
        && !image.port && !image.username && !image.password && !image.search
        && image.pathname.startsWith('/images/') && /\.(?:jpe?g|png|webp|avif)$/i.test(image.pathname);
    } catch { return false; }
  }))].map(url => ({id:'',url,objectKey:'',checksum:'',size:0,mimeType:'image/jpeg'}));
  const fields = canonicalizeSemanticSourceFields({fuel:text(data.engine_type),bodyType:text(data.body_type),
    transmission:text(data.transmission_type),drive:text(data.drive_type)});
  const powertrainKind = fields.fuel === 'electric' ? 'electric' : fields.fuel === 'hybrid' ? 'other_hybrid' : fields.fuel ? 'combustion' : 'unknown';
  const title = [text(data.mark),text(data.model),text(data.configuration),text(data.complectation)].filter(Boolean).join(' ');
  return {id:offerId,sourceId:UAE_SOURCE_ID,sourceOfferId:id,market:'uae',offerType:'fixed',status:'active',catalogKind:'listing',
    make:text(data.mark),model:text(data.model),trim:text(data.configuration) || text(data.complectation) || undefined,
    sourceTitle:title,year:year ?? 0,...fields,powertrainKind,
    mileageKm:/^\d+$/.test(text(data.km_age)) && Number.isSafeInteger(Number(data.km_age)) ? Number(data.km_age) : undefined,
    sourcePrice:positive(data.price),sourceCurrency:'AED',priceMode:'fixed',images,totalRub:null,calculationStatus:'needs_data',
    firstSeenAt:observedAt,updatedAt:observedAt,
    operational:{sourceUrl:source.origin + source.pathname,sourceVenueName:'DubiCars',sourceTitle:title,provider:'auto-api.com',
      exactDetail:true,detailIdentityVerified:true,fieldIdentityVerified:true,photoIdentityVerified:images.length > 0,
      exactPhotos:images.length > 0,galleryVerified:images.length > 0,galleryImageCount:images.length,lastSeenAt:observedAt,
      semanticEvidence:{year:evidence('year',year),fuel:evidence('engine_type',fields.fuel),
        engineCc:evidence('manual_engine_cc',undefined),powerHp:evidence('manual_power_hp',undefined),
        certifiedPower:evidence('certified_30min_power',undefined)}}};
}
