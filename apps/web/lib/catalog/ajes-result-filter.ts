import {cityName} from '../location/city-url';
import {isOwnerStepwgnNonHybrid} from './japan-owner-specifications';
import {japanSupplierPower,japanUnknownPower} from './japan-source-power';
import {matchesCatalogColor} from './catalog-color-index';
import {filterSelections,matchesFilterSelection} from './filter-selections';
import {AjesInputError} from './ajes-query';
import {priceCardForCity} from './card-city-delivery';
import {catalogBodyType} from './pickup-body';
import {hasModificationSelection} from './modification-contract';
import {catalogChassisSelections,normalizeJapanCatalogParams} from './catalog-filter-query';
import {japanSanctionsDescription} from './japan-sanctions-display';
import {assessJapanExportRestriction} from './japan-export-restriction';
import {safePublicPricing} from './safe-public-pricing';
const scalar=(v:unknown)=>String(Array.isArray(v)?v[0]??'':v??'').trim();
export function ajesResultFilter(params:Record<string,unknown>){
 params=normalizeJapanCatalogParams(params);
 const amount=(v:unknown)=>{const s=scalar(v);if(!s)return undefined;const n=Number(s);if(!Number.isSafeInteger(n)||n<0)throw new AjesInputError();return n;};
 const from=amount(params.budgetFrom),to=amount(params.budgetTo||params.budget);
 if(from!==undefined&&to!==undefined&&from>to)throw new AjesInputError();
 const powerFrom=amount(params.powerFrom),powerTo=amount(params.powerTo);
 if(powerFrom!==undefined&&powerTo!==undefined&&powerFrom>powerTo)throw new AjesInputError();
 const powerFilter=powerFrom!==undefined||powerTo!==undefined;
 const japanSanctions=(params.market===undefined||params.market===null||params.market===''||params.market==='japan')&&params.stock!=='green';
 const sanctionsValue=japanSanctions?scalar(params.hideSanctioned):'';
 if(sanctionsValue&&!['0','1'].includes(sanctionsValue))throw new AjesInputError();
 const hideSanctioned=sanctionsValue==='1';
 // Match the badge's publicOffer shape: rejected specifications must not
 // hide an unmarked car, while the existing assessment retains its evidence.
 const matchesSanctions=(offer:any)=>!hideSanctioned||!japanSanctionsDescription({
  ...safePublicPricing(offer),japanExportRestriction:assessJapanExportRestriction(offer),
 });
 const drive=scalar(params.drive),japanDrive=params.market==='japan'&&Boolean(drive);
 const fuel=scalar(params.fuel),japanFuel=params.market==='japan'&&Boolean(fuel);
 const chassis=scalar(params.chassis),japanChassis=(params.market===undefined||params.market===null||params.market===''||params.market==='japan')&&params.stock!=='green'&&Boolean(chassis);
 const selectedChassis=japanChassis?catalogChassisSelections(chassis):[];
 if(!selectedChassis)throw new AjesInputError();
 const body=scalar(params.bodyType||params.body),hasPrice=scalar(params.hasPrice),city=cityName(scalar(params.city)||'');
 if(filterSelections(body).some(value=>!['suv','offroad','sedan','hatchback','wagon','minivan','coupe','convertible','pickup','van'].includes(value)))throw new AjesInputError();
 if(hasPrice&&!['yes','no'].includes(hasPrice))throw new AjesInputError();
 const priceFilter=from!==undefined||to!==undefined||Boolean(hasPrice);
 const matchesPower=(offer:any)=>{
  if(!powerFilter)return true;
  const exact=isOwnerStepwgnNonHybrid(offer)?150:Number(offer.powerHp);
  const within=(hp:number)=>(powerFrom===undefined||hp>=powerFrom)&&(powerTo===undefined||hp<=powerTo);
  // Local/manual values retain priority even when they contradict supplier PW.
  if(Number.isFinite(exact)&&exact>0)return within(exact);
  if(params.market!=='japan')return false;
  const supplier=japanSupplierPower(offer);
  // PW is confirmed integer hp for discovery, not certified tax/calculation power.
  if(supplier)return within(supplier.hp);
  // Owner policy: a missing or malformed PW does not remove a Japanese listing.
  // The public row and page summary keep that uncertainty visible.
  return japanUnknownPower(offer);
 };
 return {budgetMinimum:from,budgetMaximum:to,priceCity:city,active:priceFilter||Boolean(body)||powerFilter||Boolean(params.color)||japanDrive||japanFuel||japanChassis||hideSanctioned,priceFilter,powerFilter,hideSanctioned,matchesPower,matchesSanctions,matches(offer:any){
  if(!matchesSanctions(offer))return false;
  if(japanChassis&&!selectedChassis.includes(String(offer.operational?.chassisCode??offer.operational?.raw?.chassisCode??offer.chassisCode??'').trim().toUpperCase()))return false;
  if(japanFuel&&!matchesFilterSelection(offer.fuel,fuel==='electrified'?'hybrid|electric':fuel.replaceAll('electrified','hybrid|electric')))return false;
  if(japanDrive&&!matchesFilterSelection(offer.drive,drive))return false;
  if(!matchesCatalogColor(offer,scalar(params.color)))return false;
  if(!matchesPower(offer))return false;
  if(!matchesFilterSelection(catalogBodyType(offer),body))return false;
  if(!priceFilter)return true;
  const cityPrice=city?priceCardForCity(offer,city):null;
  const priced=cityPrice?.offer||offer;
  const preview=priced.savedCalculationPreview?null:priced.japanDeliveredPreview||priced.deliveredCalculationPreview;
  const total=cityPrice?Number(priced.japanDeliveredPreview?.totalRub||priced.totalRub||0):Number(preview?.totalRub||priced.totalRub||0);
  const complete=!hasModificationSelection(offer)&&total>0&&(!cityPrice||cityPrice.included)&&Boolean(preview||priced.savedCalculationPreview||priced.catalogPricingMode!=='seller');
  if(hasPrice&&(complete?'yes':'no')!==hasPrice)return false;
  if(from!==undefined||to!==undefined){if(!complete)return false;if(from!==undefined&&total<from)return false;if(to!==undefined&&total>to)return false;}
  return true;
 }};
}
