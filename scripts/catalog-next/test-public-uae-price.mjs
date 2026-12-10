import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {UAE_LOCAL_CODE_SCOPE,UAE_LOCAL_TIMING_POLICY,checkedUaeLocalTarget} from './uae-local-code-scope.mjs';
import {uaeLocalLiveAcceptancePassed} from './uae-local-code-browser.mjs';

const ORIGIN='https://avtocena.com',CITY='Новокузнецк',MAX_BYTES=4*1024**2;
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const need=(value,code)=>{if(!value)throw Error('uae_local_live_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digits=value=>String(value).replace(/[^0-9]/g,'');
const ERROR_CODES=new Set(['binding','oracle_size','oracle','search','items','generation_headers','budget','origin','http',
  'response_size','health','warm','pagination','priced_detail','filter','detail_url','detail_identity','same_city_price',
  'overflow','page_error','report_binding'].map(code=>'uae_local_live_'+code));

export function checkedUaeLiveSearch(value,target,{allowEmpty=false,allowZeroPriced=false}={}) {
  const observedAt=value?.preparedUae?.sourceObservedAt;
  need(typeof observedAt==='string'&&Number.isFinite(Date.parse(observedAt))&&value?.ok===true
    &&value.generationId===target.generationId&&value.preparedUae?.generationId===target.generationId
    &&value.preparedUae?.manifestSha256===target.manifestSha256&&Number.isSafeInteger(value.total)
    &&(value.total>0||allowZeroPriced&&value.total===0&&value.items?.length===0)
    &&Array.isArray(value.items)&&(allowEmpty||value.items.length>0)&&value.items.length<=24
    &&new Set(value.items.map(row=>row.id)).size===value.items.length
    &&!['partial','stale','interrupted','countIncomplete'].some(key=>value[key]===true),'search');
  // The paid UAE snapshot has no year floor or ceiling. An unknown year stays
  // unknown; it is neither invented nor treated as a reason to hide a vehicle.
  need(value.items.every(row=>/^[a-f0-9]{24}$/.test(row.id||'')&&row.market==='uae'&&row.paidDubicars===true
    &&(!Object.hasOwn(row,'sourceOfferId')||typeof row.sourceOfferId==='string'&&/^[0-9]{1,32}$/.test(row.sourceOfferId)
      &&hash('dubicars_uae_exact:'+row.sourceOfferId).slice(0,24)===row.id)
    &&(row.year===undefined||row.year===null||Number.isSafeInteger(row.year)&&row.year>=0)
    &&row.preparedUaeSelection?.generationId===target.generationId&&row.preparedUaeSelection?.city===CITY),'items');
  return value;
}

export function uaeLiveDetailPathMatches(pathname,offerId) {
  if(!/^[a-f0-9]{24}$/.test(offerId||''))return false;
  const base='/cars/offer/'+offerId;
  return pathname===base||pathname.startsWith(base+'/')
    &&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname.slice(base.length+1))&&pathname.length<=base.length+161;
}

export function selectUaeLivePricedDetail(items) {
  return items.find(row=>Number.isFinite(row.totalRub)&&row.totalRub>0&&typeof row.make==='string'&&row.make
    // Retro cars remain in the inventory; their accepted UI says price on
    // request, so they cannot witness the displayed numeric-price equality.
    &&!(Number.isInteger(Number(row.year))&&Number(row.year)>=1886&&Number(row.year)<1990));
}

// Invoked only by the data cycle. A code release alone can still serve the
// earlier price generation. Its browser contract and receipts stay unchanged.
const FREIGHT_WORKER='1d5bb7455c162a65bf06e1b20f392122badfad66',PORT='Астрахань';
const customFreight=car=>car.vehicleCategory==='N1'&&Number.isFinite(car.transportToBorderRub)&&car.transportToBorderRub>=0;
function detailAddress(value,id,city,generationId) {
  const url=new URL(value,ORIGIN),p=url.searchParams;
  need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash&&uaeLiveDetailPathMatches(url.pathname,id)
    &&p.size===3&&p.get('market')==='uae'&&p.get('city')===city&&p.get('preparedCut')===generationId,'detail_url');
  return url;
}

// A streamed React child is emitted outside <main> in a hidden segment.
// Resolve only the exact server-issued $RS(S,P) pair reachable from this
// card. Never execute scripts or accept an unrelated hidden price panel.
function joinOfferSegments(root,main) {
  const slots=root.querySelectorAll('template[id]'),parts=root.querySelectorAll('div[hidden][id]');
  const links=new Map();
  for(const script of root.querySelectorAll('script:not([src])')){
    const move=/(?:^|;)\$RS\("(S:[0-9a-f]+)","(P:[0-9a-f]+)"\);?\s*$/.exec(script.rawText);
    if(!move)continue;
    need(!links.has(move[2])&&links.size<256,'segment_links');
    links.set(move[2],move[1]);
  }
  const used=new Set();
  function join(node) {
    for(const slot of node.querySelectorAll('template[id]')){
      const id=slot.getAttribute('id'),key=links.get(id);
      if(!key)continue;
      const matches=parts.filter(part=>part.getAttribute('id')===key);
      need(!used.has(key)&&matches.length===1&&slots.filter(s=>s.getAttribute('id')===id).length===1,'segment_identity');
      used.add(key);
      const part=matches[0];
      need(!part.querySelector('main[data-offer-id]'),'segment_scope');
      join(part);
      part.remove();slot.replaceWith(...part.childNodes);
    }
  }
  join(main);
}

// Read server-rendered markup only. Next may canonicalize the legacy ID URL
// with a permanent HTTP redirect or a streamed meta refresh. Neither is
// followed automatically, and an issued slug must still identify this card.
async function freightDetail(get,car,city,generationId,freight,domestic) {
  const {parse}=createRequire(import.meta.url)('next/dist/compiled/node-html-parser');
  let path='/cars/offer/'+car.id+'?'+new URLSearchParams({market:'uae',city,preparedCut:generationId});
  for(let hop=0;hop<2;hop++){
    const response=await get(detailAddress(path,car.id,city,generationId),true);
    const root=response.body&&parse(response.body);
    const redirect=response.location||root?.querySelector('meta#__next-page-redirect')?.getAttribute('content')?.match(/^[01];url=(.+)$/)?.[1];
    if(redirect){path=redirect;continue;}
    const [main,...others]=root.querySelectorAll('main[data-offer-id]');
    need(main?.getAttribute('data-offer-id')===car.id&&!others.length,'detail_identity');
    joinOfferSegments(root,main);
    // A saved private scenario may intentionally replace the public quote.
    if(main.querySelector('.ac-inline-parameters.ac-personal-parameters'))return false;
    const total=car.preparedUaeCityPrices.values[city];
    const schema=JSON.parse(main.querySelector('script[type="application/ld+json"]')?.rawText||'null');
    need(schema?.['@type']==='Car'&&schema.offers?.priceCurrency==='RUB'&&schema.offers.price===total
      &&schema.offers.url===schema.url&&main.getAttribute('data-offer-price-rub')===String(total),'same_city_price');
    detailAddress(schema.url,car.id,city,generationId);
    const [block,...extra]=main.querySelectorAll('.ac-original-calculation details.ac-offer-breakdown');
    need(block&&!extra.length,'breakdown');
    const lines=block.querySelectorAll('[data-price-line]').map(row=>({
      id:row.getAttribute('data-price-line'), amount:Number(row.getAttribute('data-price-amount-rub')),
      text:digits(row.querySelector('.ac-cost-amount')?.text||'')}));
    need(lines.every(row=>Number.isSafeInteger(row.amount))&&lines.reduce((sum,row)=>sum+row.amount,0)===total,'breakdown_sum');
    for(const [id,expected] of [['logistics',freight],['rf-delivery',domestic]]){
      const matches=lines.filter(row=>row.id===id);
      need(expected===0?matches.length===0:matches.length===1&&matches[0].amount===expected
        &&matches[0].text===String(expected),'breakdown_'+id);
    }
    return true;
  }
  need(false,'detail_redirect');
}

/** Bounded aggregate evidence only, no card identifiers or raw responses.
 * The first search deliberately omits preparedCut: a retained rollback can
 * also answer pinned queries. Bind the public rates to the active manifest. */
export async function verifyUaePublishedLogistics({generationId,manifestSha256,pricingRuntimeSha,pricingAsOf,
  ledger,fetcher=globalThis.fetch}) {
  if(pricingRuntimeSha!==FREIGHT_WORKER)return null;
  const target=checkedUaeLocalTarget({generationId,manifestSha256});
  const signal=AbortSignal.timeout(90000);
  let requests=0;
  async function get(url,html=false) {
    need(++requests<=13&&url.origin===ORIGIN,'budget');
    const response=await fetcher(url,{method:'GET',cache:'no-store',credentials:'omit',redirect:'manual',
      signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
    need(!response.redirected&&(!response.url||response.url===url.href),'origin');
    if(html&&[307,308].includes(response.status)){
      const location=response.headers.get('location');await response.body?.cancel();
      need(location,'detail_url');return {location};
    }
    need(response.status===200&&(html?/^text\/html(?:;|$)/i:/^application\/json(?:;|$)/i).test(response.headers.get('content-type')),'http');
    if(!html)need(response.headers.get('x-avtocena-uae-generation')===generationId
      &&response.headers.get('x-avtocena-uae-manifest')===manifestSha256,'generation_headers');
    const chunks=[];let size=0;
    for await(const chunk of response.body){size+=chunk.byteLength;need(size<=MAX_BYTES,'response_size');chunks.push(chunk);}
    need(size>0,'response_size');return {body:Buffer.concat(chunks,size).toString('utf8')};
  }
  const query=new URLSearchParams({market:'uae',city:CITY,page:'1',pageSize:'24',hasPrice:'yes',includeRates:'1'});
  const response=await get(new URL('/api/catalog/search?'+query,ORIGIN));
  const first=checkedUaeLiveSearch(JSON.parse(response.body),target,{allowEmpty:true,allowZeroPriced:true});
  need(first.page===1&&first.items.length===Math.min(24,first.total)
    &&first.items.every(car=>Number.isSafeInteger(car.totalRub)&&car.totalRub>0),'priced_detail');
  const [usd,...duplicates]=first.rates?.filter(rate=>rate.currency==='USD')||[];
  need(usd&&!duplicates.length&&Number.isFinite(usd.effectiveRate)&&usd.effectiveRate>0&&Number.isFinite(Date.parse(usd.rateDate))
    &&(!first.total||Math.abs(Date.parse(pricingAsOf)-Date.parse(usd.rateDate))<=4*86300000)
    &&Number.isFinite(Date.parse(pricingAsOf))&&first.preparedUae.pricingAsOf===pricingAsOf&&first.ratesUpdatedAt===pricingAsOf,'generation_fx');
  const logisticsRub=Math.round(3000*usd.effectiveRate);
  need(Number.isSafeInteger(logisticsRub)&&logisticsRub>0,'generation_fx');
  if(ledger)need(ledger.rateDate===usd.rateDate&&ledger.rateRub===usd.effectiveRate&&ledger.logisticsUsd===3000
    &&ledger.logisticsRub===logisticsRub&&first.total<=ledger.pricedRows&&(!ledger.pricedRows||first.total>0),'ledger');
  const result={pricingRuntimeSha,generationId,manifestSha256,pricingAsOf,rateRub:usd.effectiveRate,rateDate:usd.rateDate,
    logisticsUsd:3000,logisticsRub,pricedCount:first.total,checkedCities:0,tariffVerified:false};
  const candidates=first.items.filter(car=>selectUaeLivePricedDetail([car]))
    .sort((a,b)=>Number(customFreight(a))-Number(customFreight(b)));
  for(const car of candidates.slice(0,3)){
    const prices=car.preparedUaeCityPrices,quote=car.calculationSnapshot?.deliveryQuote;
    need(prices?.generationId===generationId&&prices.values?.[CITY]===car.totalRub
      &&Number.isSafeInteger(prices.values[PORT])&&prices.values[PORT]>0&&prices.values[PORT]<car.totalRub
      &&quote?.status==='estimated'&&quote.city===CITY&&quote.origin===PORT
      &&Number.isSafeInteger(quote.amountRub)&&quote.amountRub>0,'city_index');
    const custom=customFreight(car),freight=custom?car.transportToBorderRub:logisticsRub;
    if(!await freightDetail(get,car,CITY,generationId,freight,quote.amountRub))continue;
    if(!await freightDetail(get,car,PORT,generationId,freight,0))continue;
    return {...result,status:'verified',checkedCities:2,tariffVerified:!custom,customTransport:custom,requests};
  }
  return {...result,status:'no_eligible_card',requests};
}


// Explicit comparison with the previous published generation BEFORE the UAE cutover. No release code or host access.
const report=await verifyUaePublishedLogistics({...{"generationId":"gen_uae_48358532255_1","manifestSha256":"cb1aa8d1222bafac78deb21a217c3d18b2a124c864720c9c559b7e9f2c495aff","pricingAsOf":"2026-12-09T17:29:45.514Z"},pricingRuntimeSha:FREIGHT_WORKER}).catch(e=>{console.log((''+e.message).match(/^uae_local_live_[a-z_]+$/)?.[0]??[e?.name,...(e?.stack?.match(/price\.mjs:\d+:\d+/g)||[])]);process.exitCode=1});
if(report){console.log(JSON.stringify({status:report.status,rateRub:report.rateRub,logisticsRub:report.logisticsRub,logisticsUsd:report.logisticsUsd,checkedCities:report.checkedCities,requests:report.requests}));if(!report.tariffVerified||report.checkedCities!==2)process.exitCode=1;}
