import {modelKey,token} from '../encyclopedia/calculation-index';
import {applyAjesLotAdmission,type AjesAdmissionSnapshot} from './ajes-admission';
import {ajesLot,ajesText} from './ajes-query';
import {ajesResultFilter} from './ajes-result-filter';
import {japanLocalPowerHp,japanSupplierPower,japanUnknownPower} from './japan-source-power';
import {safePublicPricing} from './safe-public-pricing';
import type {CurrencyRateSnapshot} from './rates';

type Params=Record<string,unknown>;
type Group=Record<string,unknown>;
type Bucket={hp:number|null;visible:boolean;visiblePowered:boolean;clear:boolean;clearPowered:boolean;weight:number};
export type JapanAwdBins=ReadonlyArray<Readonly<Bucket>>;
const requireFact=(ok:unknown)=>{if(!ok)throw Error('awd_facet_unproven');};
const unit:CurrencyRateSnapshot={currency:'JPY',sourcePrice:1,sourcePriceRub:1,cbrRate:1,nominal:1,effectiveRate:1,rateSource:'cbr',rateDate:'2000-01-01'};

// These bins contain only counts and membership-relevant facts. They never
// store a representative's source identity, price, model, grade or image.
export function countJapanAwdBins(bins:JapanAwdBins,params:Params){
 const f=ajesResultFilter(params);
 requireFact(!f.priceFilter);
 let total=0,known=0;
 for(const bin of bins){
  if(!Number.isSafeInteger(bin.weight)||bin.weight<0)throw Error('awd_facet_weight');
  if(f.powerFilter?!bin.visiblePowered:!bin.visible)continue;
  if(f.hideSanctioned&&!(f.powerFilter?bin.clearPowered:bin.clear))continue;
  // A positive local/supplier HP is compared with the same range. Missing
  // values stay in the discovery set, as in ajesResultFilter.matchesPower.
  if(f.powerFilter&&bin.hp!==null&&!f.matchesPower({powerHp:bin.hp}))continue;
  total+=bin.weight;if(bin.hp!==null)known+=bin.weight;
 }
 requireFact(Number.isSafeInteger(total));
 return {total,known,unknown:total-known};
}

export function createJapanAwdFacets(params:Params,snapshot:AjesAdmissionSnapshot){
 const fixed={...params,market:'japan',powerFrom:undefined,powerTo:undefined,hideSanctioned:undefined};
 const filter=ajesResultFilter(fixed),sanctions=ajesResultFilter({...fixed,hideSanctioned:'1'});
 requireFact(!filter.priceFilter);
 const buckets=new Map<string,Bucket>();
 const at=new Date().toISOString();
 const rawSnapshot:AjesAdmissionSnapshot={editorial:{revision:'0',entries:{}},calculationIndex:null};
 function evaluate(row:Group,actual:boolean,edited:boolean):Omit<Bucket,'weight'>|null{
  // FINISH > 0 and the identifier alphabet were verified in independent
  // aggregate lanes. Neither the positive unit nor its conversion is used
  // for pricing, price selection, caching or presentation.
  const lot=ajesLot({...row,ID:row.ID??'aggregate',AUCTION_TYPE:2,FINISH:1},'stats',false);
  if(!lot)return null;
  const offer=applyAjesLotAdmission(lot,unit,at,actual?snapshot:rawSnapshot,edited);
  if(!offer)return null;
  const before=sanctions.matchesSanctions(offer),safe=safePublicPricing(offer);
  const hp=japanLocalPowerHp(safe)??japanSupplierPower(safe)?.hp??null;
  requireFact(hp===null?japanUnknownPower(safe):Number.isFinite(hp)&&hp>0);
  return {hp,visible:filter.matches(offer),visiblePowered:filter.matches(safe),
   clear:before,clearPowered:before&&sanctions.matchesSanctions(safe)};
 }
 function record(facts:Omit<Bucket,'weight'>|null,weight:number){
  if(!facts||!weight||!facts.visible&&!facts.visiblePowered)return 0;
  const key=JSON.stringify(facts),entry=buckets.get(key)??{...facts,weight:0};
  entry.weight+=weight;requireFact(Number.isSafeInteger(entry.weight));buckets.set(key,entry);
  return facts.visible?weight:0;
 }
 const rawBins=new Map<string,Omit<Bucket,'weight'>>();
 // D+C and the text correction use supplier power and the original
 // displacement/fuel only. All model-specific overrides are applied below
 // by subtracting this very same provisional bin before adding the real one.
 function raw(row:Group,weight:number){
  if(!weight)return;
  const {ENG_V,TIME,PW}=row,key=JSON.stringify([ENG_V,TIME,PW]);
  let facts=rawBins.get(key);
  if(!facts){
   const v=evaluate({MARKA_NAME:'AGGREGATE',MODEL_NAME:'AGGREGATE',STATUS:'Sold',YEAR:2014,PRIV:'4WD',ENG_V,TIME,PW},false,false);
   if(!v||!v.visible||!v.visiblePowered)throw Error('awd_facet_baseline');
   facts=v;rawBins.set(key,v);
  }
  record(facts,weight);
 }
 const real=(row:Group,weight:number,edited=false)=>record(evaluate(row,true,edited),weight);
 function finish(expected:number){
  let total=0;
  const out:Bucket[]=[];
  for(const b of buckets.values()){
   requireFact(b.weight>=0);
   if(!b.weight)continue;
   if(b.visible)total+=b.weight;
   out.push(Object.freeze({...b}));
  }
  requireFact(total===expected);
  return Object.freeze(out);
 }

 // Observe only provisional AWD cohorts. A technical donor needs the same
 // chassis (or a missing one); the combustion specification fallback may
 // instead match a known volume and fuel. No AJ offer has an input local HP
 // before enrichment. Overselecting a donor merely costs an extra group.
 const years=new Map<string,Set<number>>(),owners=new Set<string>();
 function observe(row:Group,modelHex:string){
  requireFact(/^(?:[A-F0-9]{2})+$/.test(modelHex));
  const make=ajesText(ajesText(row.MARKA_NAME)),model=ajesText(ajesText(row.MODEL_NAME));
  if(!model)return;
  if(/^HONDA$/i.test(make)&&/^(?:step|степ|ステップ)/i.test(model))owners.add(modelHex);
  const key=modelKey(make,model),facts=snapshot.calculationIndex?.models[key];
  if(!facts?.length)return;
  const chassis=token(ajesText(row.KUZOV)),fuel=ajesText(ajesText(row.TIME)).toUpperCase();
  for(const fact of facts){
   const v=fact.values;
   if(!v.powerHp&&!v.powertrainKind&&!v.fuel&&!v.engineCc)continue;
   if(chassis&&chassis!=='unknown'&&chassis!==token(fact.constraints.chassisCode)
    &&!(['P','D'].includes(fuel)&&Number(row.ENG_V)>0&&Number(row.ENG_V)===Number(v.engineCc)))continue;
   requireFact(Number.isSafeInteger(fact.year));
   const set=years.get(modelHex)??new Set<number>();set.add(fact.year);years.set(modelHex,set);
  }
 }
 function annualSql(){
  const clauses:string[]=[],pairs:string[]=[];
  const values=(items:string[])=>items.sort().map(key=>"upper('"+key+"')").join(',');
  if(owners.size)clauses.push('hex(model_name) in ('+values([...owners])+')');
  for(const [model,set] of years)if(!owners.has(model))for(const year of set)pairs.push(year+'-'+model);
  if(pairs.length)clauses.push("concat(year,'-',hex(model_name)) in ("+values(pairs)+')');
  return clauses.length?'('+clauses.join(' or ')+')':'0';
 }
 return {observe,annualSql,raw,real,finish};
}
