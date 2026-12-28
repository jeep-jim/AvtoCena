// Toyota Prius specifications 004/202106 and 005/202507. Fuel classification
// alone does not certify electric motor power or a customs calculation.
const codes=['ZVW30','ZVW50','ZVW51','ZVW55','ZVW52','ZVW60','ZVW65','MXWH60','MXWH65','MXWH61'];
const prefix=['DAA','DLA','6AA','6LA'];
const approved=codes.flatMap(c=>[c,...prefix.map(p=>p+'-'+c)]);
export const effectiveFuelSql="(CASE WHEN make='TOYOTA' AND model IN ('PRIUS','PRIUS PHV','PRIUS PHEV') AND chassis IN ("+
 approved.map(c=>"'"+c+"'").join(',')+") AND COALESCE(fuel,'') IN ('','unknown','petrol') THEN 'hybrid' ELSE fuel END)";
export function withFactoryFuel<T extends Record<string,any>>(o:T):T{
 if(o.market!=='japan'||o.sourceId!=='aleado_japan'||String(o.make).toUpperCase()!=='TOYOTA'||
 !['PRIUS','PRIUS PHV','PRIUS PHEV'].includes(String(o.model).toUpperCase())||
 !approved.includes(String(o.operational?.chassisCode||o.chassisCode||'').toUpperCase())||
 !['','unknown','petrol'].includes(o.fuel??'')||o.editorialSpecifications?.fuel)return o;
 const chassis=String(o.operational?.chassisCode||o.chassisCode).toUpperCase().split('-').pop()!;
 const url='https://toyota.jp/pages/contents/'+(chassis==='ZVW30'?'prius/003_p_007/pdf/spec/prius_spec_201501.pdf':chassis==='ZVW52'?'priusphv/002_p_001/pdf/spec/priusphv_special_spec_201712.pdf':
 chassis.startsWith('ZVW5')?'prius/004_p_007/4.0/pdf/spec/prius_spec_202106.pdf':'prius/005_p_001/pdf/prius_spec_202507.pdf');
 const source='manufacturer_chassis_fuel:'+url;
 return {...o,fuel:'hybrid',powertrainKind:'other_hybrid',
 operational:{...o.operational,fuelDefault:undefined,semanticEvidence:{...o.operational?.semanticEvidence,
 fuel:{status:'exact',value:'hybrid',source},powertrainKind:{status:'exact',value:'other_hybrid',source}}}};
}

import type {ManagementKnowledge} from './management-knowledge';
export type FuelRules=Map<string,string>;
const norm=(v:unknown)=>String(v||'').trim().toUpperCase();
export function fuelKey(make:unknown,model:unknown,year:unknown,chassis:unknown,cc:unknown){
 return [norm(make),norm(model),year,norm(chassis),cc].join('|');
}
export function learnedFuel(index:ManagementKnowledge){
 const rules:FuelRules=new Map();
 for(const group of Object.values(index.models))for(const fact of Object.values(group)){
  const key=fact.confirmedFuelKey;
  if(!key||!fact.offerId.startsWith('aleado-'))continue;
  const value=fact.values.fuel;
  if(!['petrol','diesel','electric','hybrid','lpg','cng'].includes(value))continue;
  rules.set(key,rules.has(key)&&rules.get(key)!==value?'':value);
 }
 for(const [key,value] of rules)if(!value)rules.delete(key);
 return rules;
}
export function resolvedLot<T extends Record<string,any>>(o:T,rules?:FuelRules):T{
 const value=rules?.get(fuelKey(o.make,o.model,o.year,o.operational?.chassisCode,o.engineCc));
 if(!value||o.editorialSpecifications?.fuel||o.operational?.fuelDefaultBlocked)return withFactoryFuel(o);
 if(o.fuel===value)return o;
 return {...o,fuel:value,powertrainKind:value==='hybrid'?'unknown':value==='electric'?'electric':'combustion',
 operational:{...o.operational,fuelDefault:undefined}};
}
