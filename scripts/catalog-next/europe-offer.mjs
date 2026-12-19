import {createHash} from 'node:crypto';
import {canonicalizeSemanticSourceFields} from '../../apps/web/lib/catalog/powertrain-safety.ts';

const text = value => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
const positive = value => /^\d+(?:\.\d+)?$/.test(text(value)) && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : undefined;
const need = (value, code) => { if (!value) throw Error('europe_offer_' + code); };
const evidence = (field, value) => ({source:'auto_api_mobilede:' + field,status:value === undefined ? 'missing' : 'exact',value});
export const EUROPE_SOURCE_ID = 'mobile_de_open';

/** Preserve the pre-migration mobile.de identity used by saved selections and edits. */
export function europeOfferId(value) {
  const id = text(value); need(/^\d{1,32}$/.test(id),'identity');
  return createHash('sha256').update(EUROPE_SOURCE_ID + ':' + id).digest('hex').slice(0,24);
}

function listingUrl(value,id) {
  const canonical = 'https://suchen.mobile.de/fahrzeuge/details.html?id=' + id;
  if (!text(value)) return canonical;
  let url;
  try { url = new URL(text(value)); } catch { need(false,'source_url'); }
  need(url.protocol === 'https:' && url.hostname === 'suchen.mobile.de' && !url.username && !url.password
    && !url.port && !url.hash,'source_url');
  if (url.pathname.startsWith('/auto-inserat/') && url.pathname.endsWith('/' + id + '.html')
    || url.pathname === '/fahrzeuge/details.html' && url.searchParams.get('id') === id) return url.href;
  // The verified supplier snapshot also includes other mobile.de sections.
  // Their literal listing ID can confirm identity without treating a section
  // name as an admission filter. Keep only our fixed, same-ID details route;
  // never render/fetch an unrecognized supplied route or its query parameters.
  need(url.pathname.endsWith('/' + id + '.html') && !url.searchParams.has('id'),'source_url');
  return canonical;
}

function europeDrive(data) {
  let options = data.options;
  if (typeof options === 'string') {
    try { options = JSON.parse(options); } catch { options = [options]; }
  }
  // A generic two-wheel designation cannot distinguish front from rear.
  // Reconcile the two structured supplier fields before considering a badge.
  const labels = new Map([
    ['four wheel drive','awd'],['all wheel drive','awd'],['front wheel drive','fwd'],['rear wheel drive','rwd'],
    ['передний','fwd'],['задний','rwd'],['полный','awd'],['передний привод','fwd'],['задний привод','rwd'],['полный привод','awd'],
    ['awd','awd'],['4wd','awd'],['4x4','awd'],['fwd','fwd'],['rwd','rwd'],
    ['四驱','awd'],['前驱','fwd'],['后驱','rwd'],['전륜','fwd'],['후륜','rwd'],['사륜','awd'],['4륜','awd']
  ]);
  const key=value=>text(value).toLowerCase().replace(/×/g,'x').replace(/[ -]+/g,' ');
  const stated=key(data.drive_type);
  const alternatives=stated.split(/\s*[/,;|+]\s*/).filter(Boolean);
  // Options can include steering or equipment descriptions. Match entire
  // option labels only. Parse qualifiers separately in the drive field.
  const choices=[...alternatives,...(Array.isArray(options)?options:[]).flatMap(option=>key(option).split(/\s*[/,;|+]\s*/))];
  const drives=new Set(choices.map(value=>labels.get(value)).filter(Boolean));
  if(/\b(?:awd|4wd|4x4|(?:four|all) ?wheel drive)\b|四驱|полный привод/u.test(stated))drives.add('awd');
  if(/\b(?:fwd|front ?wheel drive)\b|前驱|передний привод/u.test(stated))drives.add('fwd');
  if(/\b(?:rwd|rear ?wheel drive)\b|后驱|задний привод/u.test(stated))drives.add('rwd');
  const twoWheel=/\b(?:2 ?wd|two wheel drive|4x2)\b|两驱/u.test(stated)
    ||choices.some(value=>['2wd','2 wd','two wheel drive','4x2','两驱'].includes(value));
  if(drives.size>1||twoWheel&&drives.has('awd'))
    return {source:'auto_api_mobilede:drive',status:'conflict',value:null};
  if(drives.size)return evidence('drive',drives.values().next().value);
  if(twoWheel)return {source:'auto_api_mobilede:drive_type',status:'ambiguous',value:null};
  if(alternatives.length>1)return {source:'auto_api_mobilede:drive_type',status:'ambiguous',value:null};
  const fallback=canonicalizeSemanticSourceFields({drive:text(data.drive_type)}).drive;
  if(fallback)return evidence('drive_type',fallback);
  const title = [data.title,data.model,data.sub_title].map(text).join(' ');
  return /\b(?:4x4|quattro|xdrive(?:\d{2}[ide]?)?|4matic|4motion)\b/i.test(title)
    ?{source:'auto_api_mobilede:badge',status:'inferred',value:'awd'}:evidence('drive',undefined);
}

function gallery(value) {
  let rows = value;
  if (typeof rows === 'string') {
    try { rows = JSON.parse(rows); } catch { rows = []; }
  }
  const urls = (Array.isArray(rows) ? rows : []).map(row => typeof row === 'string' ? row : row?.url)
    .filter(value => {
      if (typeof value !== 'string') return false;
      try {
        const url = new URL(value);
        return ['https:','http:'].includes(url.protocol) && url.hostname === 'img.classistatic.de'
          && !url.port && !url.username && !url.password && !url.hash && url.pathname !== '/';
      } catch { return false; }
    });
  // Preserve every supplier image, including its exact size/query. No gallery cap.
  return [...new Set(urls)].map(url => ({id:'',url,objectKey:'',checksum:'',size:0,mimeType:'image/jpeg'}));
}

/** No admission limits: the account already contains the supplier's selection.
 * A missing specification remains missing. Registration never becomes a
 * production month/date, and horsepower never becomes certified electric power. */
export function normalizeSavedEuropeOffer(row, observedAt) {
  const data = row?.data, id = text(row?.inner_id);
  need(data && typeof data === 'object' && !Array.isArray(data) && text(data.inner_id) === id,'identity');
  const offerId = europeOfferId(id), sourceUrl = listingUrl(data.url,id);
  need(Number.isFinite(Date.parse(observedAt)),'observed_at');
  need(data.currency == null || data.currency === '' || data.currency === 'EUR','currency');
  const suppliedYear = positive(data.year);
  const year = Number.isSafeInteger(suppliedYear) && suppliedYear >= 1886
    && suppliedYear <= new Date(observedAt).getUTCFullYear() + 1 ? suppliedYear : undefined;
  const drive=europeDrive(data);
  const fields = canonicalizeSemanticSourceFields({fuel:text(data.full_fuel_type) || text(data.engine_type),
    bodyType:text(data.body_type),transmission:text(data.transmission),drive:drive.value});
  const powertrainKind = fields.fuel === 'electric' ? 'electric' : fields.fuel === 'hybrid' ? 'other_hybrid' : fields.fuel ? 'combustion' : 'unknown';
  const originalCc = positive(data.displacement_orig), litres = positive(data.displacement);
  const statedCc = Number.isSafeInteger(originalCc) ? originalCc : !text(data.displacement_orig) && litres !== undefined
    && Number.isSafeInteger(Math.round(litres * 1000)) && Math.abs(litres * 1000 - Math.round(litres * 1000)) < 1e-6
    ? Math.round(litres * 1000) : undefined;
  const engineCc = fields.fuel === 'electric' ? undefined : statedCc, powerHp = positive(data.horse_power);
  const images = gallery(data.image_urls), title = text(data.title) || [text(data.mark),text(data.model),text(data.sub_title)].filter(Boolean).join(' ');
  const sourcePublishedAt = text(data.mobilede_created_at);
  const publication = sourcePublishedAt && Number.isFinite(Date.parse(sourcePublishedAt)) ? {sourcePublishedAt} : {};
  return {id:offerId,sourceId:EUROPE_SOURCE_ID,sourceOfferId:id,market:'europe',offerType:'fixed',status:'active',catalogKind:'listing',
    make:text(data.mark),model:text(data.model),trim:text(data.sub_title) || undefined,
    sourceTitle:title,year:year ?? 0,...fields,powertrainKind,engineCc,powerHp,color:text(data.color) || undefined,
    powerDataConfidence:powerHp === undefined ? undefined : 'source_exact',
    powerDataSource:powerHp === undefined ? undefined : 'auto-api.com mobile.de horse_power',
    mileageKm:/^\d+$/.test(text(data.km_age)) && Number.isSafeInteger(Number(data.km_age)) ? Number(data.km_age) : undefined,
    sourcePrice:positive(data.price_eur),sourceCurrency:'EUR',priceMode:'fixed',images,totalRub:null,calculationStatus:'needs_data',
    firstSeenAt:observedAt,updatedAt:observedAt,
    ...publication,
    operational:{sourceUrl,sourceVenueName:'mobile.de',sourceTitle:title,provider:'auto_api_mobilede',
      ...publication,
      sourceDescription:text(data.description) || undefined,yearBasis:'supplier_year',firstRegistration:text(data.first_registration) || undefined,
      exactDetail:true,detailIdentityVerified:true,fieldIdentityVerified:true,photoIdentityVerified:images.length > 0,
      exactPhotos:images.length > 0,galleryVerified:images.length > 0,galleryImageCount:images.length,
      galleryStoredAs:'json_urls',lastSeenAt:observedAt,
      semanticEvidence:{drive,year:evidence('year',year),fuel:evidence('full_fuel_type',fields.fuel),
        engineCc:evidence(text(data.displacement_orig) ? 'displacement_orig' : 'displacement_litres',engineCc),
        powerHp:evidence('horse_power',powerHp),certifiedPower:evidence('certified_30min_power',undefined)}}};
}
