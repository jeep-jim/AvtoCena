import {aleadoIdentity} from '../catalog/aleado-identity';
import type {DatabaseSync} from 'node:sqlite';
import type {VehicleOffer} from '../catalog/types';
import {namedElectrifiedPowertrainKind} from '../catalog/powertrain-safety';

type Fact={id:number;model_date:string;company:string;model_name:string;model_grade:string;
 model_type:string;output:string;drive_system:string;trans_type:string;displacement:string;fuel_use:string;engine_model:string};
const norm=(x:unknown)=>String(x??'').normalize('NFKC').trim().toUpperCase().replace(/\s+/g,' ');
const bare=(x:string)=>x.replace(/^(?:DBA|ABA|CBA|TA|UA|LA|GH|GF|HBD|EBD|[357]BA|[35]BD|3DA|LDA|FDA|QDF|ADF|KG|KD|KH)-/,'');
const key=(...values:unknown[])=>JSON.stringify(values.map(norm));
const drive:Record<string,string>={FF:'fwd',FR:'rwd',FULL4WD:'awd',PART4WD:'awd','4WD':'awd'};
const gear:Record<string,string>={AT:'automatic',MT:'manual',CVT:'cvt',DCT:'dct'};
const valid=(v:unknown)=>!!norm(v)&&!['-','UNKNOWN','N/A','?','0'].includes(norm(v));

// For preparation only. No reference reads on visitor requests.
export function loadAleadoReference(db:DatabaseSync){
 const meta=db.prepare('select source,expected,status from meta').all() as {source:string;expected:number;status:string}[];
 const total=db.prepare('select count(*) as n from facts').get()?.n;
 if(meta.length!==1||meta[0].status!=='verified_groups'||meta[0].source!=='https://cabinet.aleado.com/autocatalog/'||
    !total||total!==meta[0].expected||db.prepare('pragma quick_check').get()?.quick_check!=='ok')
    throw Error('aleado_reference_incomplete');
 const index=new Map<string,Fact[]>();
 const group=(make:unknown,model:unknown,code:string)=>key(norm(make).replace(/[ -]/g,''),norm(model).replace(/[ -]/g,''),bare(code));
 const engine=(f:Fact)=>norm(f.company)==='MERCEDES BENZ'&&norm(f.fuel_use)==='DISEL'?norm(f.engine_model).replace(/^OM(?=\d)/,''):norm(f.engine_model);
 for(const f of db.prepare('select * from facts').iterate() as Iterable<Fact>){
  const k=group(f.company,f.model_name,norm(f.model_type));
  const list=index.get(k)||[];list.push(f);index.set(k,list);
 }
 return (o:Partial<VehicleOffer>&{chassisCode?:string;engineCode?:string})=>{
  const op=o.operational as any;
  const code=norm(o.chassisCode||op?.chassisCode);
  if(![o.make,o.model,o.trim,code].every(valid)||!Number.isInteger(o.year)||!o.engineCc||
     o.powerHp!=null||o.powerKw!=null||o.icePowerKw!=null||o.power30MinKw!=null||o.power30MinKwByMotor?.length||o.utilizationPowerKw!=null||
     op?.fuelDefaultBlocked||op?.managementKnowledge?.parameters?.powerHp||
     o.powertrainKind&& !['combustion','unknown'].includes(o.powertrainKind)||
     namedElectrifiedPowertrainKind(o))return;
  if(o.chassisCode&&op?.chassisCode&&norm(op.chassisCode)!==code)return;
  if(['powerHp','powerKw','fuel','engineCc','drive'].some(k=>['ambiguous','conflict'].includes(op?.semanticEvidence?.[k]?.status)))return;
  const allRows=index.get(group(o.make,o.model,code));
  if(!allRows)return;
  // Historical designations are a separate fallback for previously absent
  // groups. Do not pool them into an existing chassis lookup.
  const primary=allRows.filter(f=>!/^(?:CBA|TA|UA|LA|GH|GF)-/.test(norm(f.model_type))||norm(f.model_type)===code);
  const rows=primary.length?primary:allRows;
  const trim=(s:unknown)=>norm(s).replace(/[ -]/g,'');
  const exact=rows.filter(f=>trim(f.model_grade)===trim(o.trim));
  const pool=exact.length?exact:aleadoIdentity(o)?rows:[];
  const auction=aleadoIdentity(o);
  const matches:Fact[]=[];
  for(const f of pool){
   const ref=norm(f.model_type);
   if(ref!==code&&code!==bare(code)&&ref!==bare(ref))continue;
   if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(f.model_date))return;
   // A launch month is not evidence of an end date. Older matching versions
   // remain in the pool, so a change in output blocks the transfer.
   if(Number(f.model_date.slice(0,4))>Number(o.year))continue;
   const cc=Number(f.displacement);
   if(!Number.isInteger(cc)||cc<=0)return;
   if(cc!==o.engineCc&&!(aleadoIdentity(o)&&o.engineCc%10===0&&Math.abs(cc-o.engineCc)<=5)&&!(o.market==='japan'&&o.engineCc%100===0&&Math.abs(o.engineCc-cc)<=25))continue;
   if(auction){
    const gearbox=gear[norm(f.trans_type)];
    if(gearbox&&o.transmission==='manual'&&gearbox!=='manual')continue;
    if(gearbox==='manual'&&o.transmission==='automatic')continue;
    const layout=drive[norm(f.drive_system)];
    if(layout&&o.drive&&o.drive!=='unknown'&&layout!==o.drive&&op?.semanticEvidence?.drive?.status==='exact')continue;
   }
   matches.push(f);
  }
  if(!matches.length)return;
  if(new Set(matches.map(f=>key(auction?bare(norm(f.model_type)):f.model_type,engine(f),f.fuel_use,f.output,f.displacement,f.drive_system,f.trans_type))).size!==1)return;
  const f=matches[0],hp=Number(f.output),fuel=norm(f.fuel_use).toLowerCase().replace(/^disel$/,'diesel');
  if(!Number.isInteger(hp)||hp<1||hp>2500||!['petrol','diesel'].includes(fuel)||!valid(f.engine_model)||
     !drive[norm(f.drive_system)]||!gear[norm(f.trans_type)])return;
  // The auction reader groups AT, FA, IA, FAT and other selector labels
  // under 'automatic'. It does not identify a torque converter. Only allow
  // a single catalog CVT AFTER every mechanical variant agrees. Never change
  // the displayed gearbox or transfer this rule to another provider.
  const auctionAutomatic=aleadoIdentity(o)&&o.transmission==='automatic'&&
   gear[norm(f.trans_type)]==='cvt'&&!o.editorialSpecifications&&
   !op?.semanticEvidence?.transmission&&!op?.managementKnowledge?.parameters?.transmission;
  if(o.fuel&&o.fuel!=='unknown'&&o.fuel!==fuel||o.engineCode&&norm(o.engineCode)!==norm(f.engine_model)||
     o.drive&&o.drive!=='unknown'&&o.drive!==drive[norm(f.drive_system)]||
     o.transmission&&o.transmission!=='unknown'&&o.transmission!==gear[norm(f.trans_type)]&&!auctionAutomatic)return;
  // Allow only explicit combustion type prefixes if independent fuel evidence is absent.
  if(matches.some(row=>!/^(?:DBA|ABA|CBA|TA|UA|LA|GH|GF|HBD|EBD|[357]BA|[35]BD|3DA|LDA|FDA|QDF|ADF|KG|KD|KH)-/.test(norm(row.model_type))))return;
  if(!auction&&/^(?:CBA|TA|UA|LA|GH|GF)-/.test(norm(f.model_type)))return;
  if(o.market!=='japan'&&(!o.engineCode||o.fuel!==fuel||op?.fuelDefault))return;
  return {displacement:Number(f.displacement),ids:matches.map(x=>x.id),powerHp:hp,fuel,engineCode:f.engine_model} as {displacement?:number;ids:number[];powerHp:number;fuel:string;engineCode:string};
 };
}
