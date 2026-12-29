import {loadAleadoReference} from '../../apps/web/lib/encyclopedia/aleado-reference';
import {DatabaseSync} from 'node:sqlite';
import {prepareSoldPrices} from './price';
import {captureAleadoFxBatch,withCatalogFxBatch,convertToRub} from '../../apps/web/lib/catalog/rates';
import {getEffectiveMarketsWithDefaults,withEffectiveMarketVersion} from '../../apps/web/lib/effective-market-settings';
import {applyActiveBusinessPricingBatch} from '../../apps/web/lib/catalog/live-business-pricing';
import {admitAleadoLot} from '../../apps/web/lib/catalog/aleado-admission';
import {readAleadoSnapshot} from '../../apps/web/lib/catalog/aleado-reader';
import {buildAleadoIndex} from '../../apps/web/lib/catalog/aleado-index';
import {readCalculationIndex} from '../../apps/web/lib/encyclopedia/calculation-index';
import {readCatalogEditorialFresh} from '../../apps/web/lib/catalog/editorial';
import {existsSync} from 'node:fs';

export async function buildPrivateIndex(){
 if(existsSync('/out/candidate.sqlite'))throw Error('aleado_existing');
 const fx=await captureAleadoFxBatch();
 return withCatalogFxBatch(fx,async()=>{
  const markets=await getEffectiveMarketsWithDefaults();
  const version=markets.find(m=>m.id==='japan')?.effectiveVersion;
  const calculationIndex=readCalculationIndex();
  const rate=await convertToRub(1,'JPY');
  if(!version||!rate||!calculationIndex)throw Error('aleado_missing_inputs');
  const referencePath='/run/avtocena-japan/encyclopedia.sqlite';
  const reference=existsSync(referencePath)?(()=>{
   const source=new DatabaseSync(referencePath,{readOnly:true});
   try{return loadAleadoReference(source)}finally{source.close()}
  })():undefined;
  const context={calculationIndex,reference,editorial:await readCatalogEditorialFresh()};
  const db=new DatabaseSync('/out/candidate.sqlite');
  const raw=new DatabaseSync('/in.sqlite',{readOnly:true});
  const now=new Date();
  try{
   db.exec('PRAGMA cache_size=-48000');
   const totals=buildAleadoIndex(db,(function*(){
    // A tariff-only replay must retain auction ids and expiry times, including
    // expired rows. Public queries still enforce the original closing time.
    const replay=existsSync('/accepted.sqlite');
    if(replay){
     const prior=new DatabaseSync('/accepted.sqlite',{readOnly:true});
     try{
      for(const row of prior.prepare("SELECT id,offer FROM lots WHERE section='trades'").iterate()){
       const item=JSON.parse(String(row.offer));
       if(item.id!==row.id||item.status!=='active'||!item.expiresAt||!Number.isFinite(Date.parse(item.expiresAt)))throw Error('aleado_prior_trade');
       yield item;
      }
     }finally{prior.close()}
    }
    for(const row of readAleadoSnapshot(raw,now)){
     if(replay&&row.section==='trades')continue;
     const offer=admitAleadoLot(row,now.toISOString(),context,rate);
     if(offer)yield offer;
    }
   })());
   const result=await withEffectiveMarketVersion('japan',version,()=>prepareSoldPrices(db,
    rows=>applyActiveBusinessPricingBatch(rows,markets),JSON.stringify(fx)));
   if((await readCatalogEditorialFresh()).revision!==context.editorial.revision||
     readCalculationIndex()?.digest!==calculationIndex.digest||db.prepare('pragma quick_check').get()?.quick_check!=='ok')
    throw Error('aleado_inputs_changed');
   return {...totals,...result};
  }finally{raw.close();db.close()}
 });
}
