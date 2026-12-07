import {createHash} from 'node:crypto';

const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_presentation_fx_'+code);};
const exactDate=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)
  &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const official=quote=>quote&&['cbr','cbr_live'].includes(quote.rateSource)&&quote.currency!=='RUB';
const quoteShape=quote=>quote&&/^[A-Z]{3}$/.test(quote.currency)&&exactDate(quote.rateDate)
  &&Number.isSafeInteger(quote.nominal)&&quote.nominal>0&&Number.isFinite(quote.cbrRate)&&quote.cbrRate>0
  &&Number.isFinite(quote.effectiveRate)&&quote.effectiveRate===quote.cbrRate/quote.nominal;

/** Only one older official publication is requested. It supplies display
 * comparison metadata; it is never an input to a new monetary calculation. */
export function historicalGeorgiaFxRequest(batch){
  need(batch?.receipt?.market==='georgia'&&hash(JSON.stringify(batch.receipt))===batch.receiptSha256,'parent_receipt');
  const rates=Object.entries(batch.receipt.rates??{}).filter(([,quote])=>official(quote));
  need(rates.length>0&&rates.every(([currency,quote])=>currency===quote.currency&&quoteShape(quote)),'current_quotes');
  const dates=[...new Set(rates.map(([,quote])=>quote.rateDate))];need(dates.length===1,'mixed_dates');
  const currentRateDate=dates[0],requestedDate=new Date(Date.parse(currentRateDate)-86400000).toISOString().slice(0,10);
  const [year,month,day]=requestedDate.split('-');
  const requestUrl='https://www.cbr.ru/scripts/XML_daily.asp?date_req='+encodeURIComponent(day+'/'+month+'/'+year);
  return {requestUrl,requestedDate,currentRateDate,currencies:rates.map(([currency])=>currency).sort()};
}

export function parseGeorgiaHistoricalCbrXml(bytes,{requestedDate,currentRateDate,currencies}){
  need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=1024*1024,'body');
  // All fields consumed here are ASCII; the Russian names may be CP1251.
  const xml=bytes.toString('latin1');need(!/<!DOCTYPE|<!ENTITY|<\s*xi:include/i.test(xml),'xml');
  const dates=[...xml.matchAll(/<ValCurs\b[^>]*\bDate=["'](\d{2})\.(\d{2})\.(\d{4})["'][^>]*>/gi)];
  need(dates.length===1&&/<\/ValCurs>\s*$/.test(xml),'document');
  const date=dates[0][3]+'-'+dates[0][2]+'-'+dates[0][1];
  need(exactDate(date)&&exactDate(requestedDate)&&exactDate(currentRateDate)&&date<=requestedDate&&date<currentRateDate,'chronology');
  const tag=(block,name)=>{const all=[...block.matchAll(new RegExp('<'+name+'>([^<]+)</'+name+'>','g'))];need(all.length===1,'field');return all[0][1].trim();};
  const result={};
  for(const match of xml.matchAll(/<Valute\b[^>]*>([\s\S]*?)<\/Valute>/g)){
    const currency=tag(match[1],'CharCode');need(/^[A-Z]{3}$/.test(currency)&&!Object.hasOwn(result,currency),'currency');
    const nominalText=tag(match[1],'Nominal'),valueText=tag(match[1],'Value');
    need(/^[1-9]\d*$/.test(nominalText)&&/^\d+(?:,\d+)?$/.test(valueText),'number');
    const nominal=Number(nominalText),cbrRate=Number(valueText.replace(',','.'));
    const quote={currency,cbrRate,nominal,effectiveRate:cbrRate/nominal,rateDate:date,rateSource:'cbr'};
    need(quoteShape(quote),'quote');result[currency]=quote;
  }
  need(currencies.every(currency=>Object.hasOwn(result,currency)),'missing_currency');
  return Object.fromEntries(currencies.map(currency=>[currency,result[currency]]));
}

export function createGeorgiaHistoricalFx({currentFxBatch,requestUrl,responseUrl,httpStatus,contentType,observedAt,requestedDate,bytes}){
  const expected=historicalGeorgiaFxRequest(currentFxBatch);
  need(requestUrl===expected.requestUrl&&responseUrl===requestUrl&&requestedDate===expected.requestedDate,'request');
  need(httpStatus===200&&/^(?:text|application)\/xml(?:;|$)/i.test(contentType??''),'response');
  need(typeof observedAt==='string'&&Number.isFinite(Date.parse(observedAt))&&new Date(observedAt).toISOString()===observedAt,'observation_date');
  const previousRates=parseGeorgiaHistoricalCbrXml(bytes,expected);
  return {version:1,parentFxReceiptSha256:currentFxBatch.receiptSha256,previousRates,
    observations:[{requestUrl,responseUrl,httpStatus,contentType,observedAt,requestedDate,
      bodyBase64:bytes.toString('base64'),bytes:bytes.length,sha256:hash(bytes)}]};
}

export function verifyGeorgiaHistoricalFx({currentFxBatch,historicalFx}){
  need(historicalFx?.version===1&&historicalFx.parentFxReceiptSha256===currentFxBatch?.receiptSha256
    &&Array.isArray(historicalFx.observations)&&historicalFx.observations.length===1,'binding');
  const observation=historicalFx.observations[0];
  need(typeof observation.bodyBase64==='string'&&observation.bodyBase64.length<=2*1024*1024,'raw');
  const bytes=Buffer.from(observation.bodyBase64,'base64');
  need(bytes.toString('base64')===observation.bodyBase64&&bytes.length===observation.bytes&&hash(bytes)===observation.sha256,'raw_hash');
  const checked=createGeorgiaHistoricalFx({currentFxBatch,...observation,bytes});
  need(JSON.stringify(checked.previousRates)===JSON.stringify(historicalFx.previousRates),'rates_changed');
  return {previousRates:checked.previousRates,currentRateDate:historicalGeorgiaFxRequest(currentFxBatch).currentRateDate};
}
