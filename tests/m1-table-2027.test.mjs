import assert from 'node:assert/strict';
import {test} from 'node:test';
import {utilizationCoefficient2027 as coefficient,calculateRussiaCustomsForIndividual as calculate} from '../packages/engine/src/calculation/russiaCustoms.ts';
const fee=(cc,kw,used=false,personal=true,kind='combustion')=>Math.round(20000*coefficient({
  engineCc:cc,utilizationPowerKw:kw,powertrainKind:kind,personalUseEligible:personal,
  ageBand:used?'from_3_to_5_years':'up_to_3_years'
}));
test('personal use and point 4 distinction',()=>{
  assert.equal(fee(3000,117.68),3400);
  assert.equal(fee(3000,117.68,true),5200);
  assert.equal(fee(1000,117.69,true),625600);
  assert.equal(fee(1000,139.75,true,false),625400);
  assert.equal(fee(1001,117.69,true),1642000);
  assert.equal(fee(2000,117.68,false,false),880800);
  assert.equal(fee(2001,117.69),2537400);
  assert.equal(fee(3001,90),2842400);
  assert.equal(fee(3501,367.76,true),7574200);
  for(const kind of ['electric','series_hybrid']){
    assert.equal(fee(0,58.84,true,true,kind),5200);
    assert.equal(fee(0,58.85,false,true,kind),1090400);
    assert.equal(fee(0,205.95,true,true,kind),5258800);
  }
});
test('early forecast changes recycling, keeps production age',()=>{
  const quote=(day,utilizationTariffYear)=>calculate({utilizationTariffYear,year:2025,productionDate:'2025-01',powerKw:130,utilizationPowerKw:130,engineCc:1800,
    customsValueRub:1200000,eurRateRub:90,powertrainKind:'combustion',importedAt:new Date(day)});
  assert.equal(quote('2026-12-26',2026).utilizationFeeRub,900000);
  for(const day of ['2026-12-24','2026-12-27','2027-01-01']){
    const q=quote(day);
    assert.equal(q.utilizationFeeRub,990000);
    assert.equal(q.totalCustomsRub,q.knownCustomsRub+990000);
    assert.equal(q.ageBand,'up_to_3_years');
  }
});

test('Geely E5 at 70 kW uses 2027 even for retained 2026 quote',()=>{
  const q=calculate({year:2026,productionDate:'2026-01',powerKw:70,power30MinKw:70,
    customsValueRub:2889627,eurRateRub:90,powertrainKind:'electric',importedAt:new Date('2026-12-24')});
  assert.equal(q.utilizationFeeRub,1090400);
});
