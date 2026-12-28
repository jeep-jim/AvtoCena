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
let t=`3274 3380 3484 3564 3802 3802 3802 3802 3802 3802 3802 3802 3802
6072 6254 6442 6626 6626 6626 6626 6626 6626 6626 6626 6626 6626
8808 9900 10480 11114 12566 14204 16052 18296 20856 23760 27112 30888 35218
15496 16420 17424 18454 20222 22124 24236 26532 29040 31812 34848 38148 41764
24756 25374 26004 26426 27720 28828 29990 31178 32446 33740 35086 36484 37936
37480 38016 38518 39072 40260 41474 42610 43798 45038 46306 47600 48920 50292
28424 28988 29568 30176 30914 31680 33422 35270 37224 39256 41422 43692 46094
43518 44008 44484 44960 45592 46728 47916 49342 50820 52352 53908 55546 57208
36198 36802 37436 38068 38834 39600 41000 42432 43930 45460 47044 48682 50398
47584 48286 49024 49764 50900 52060 54912 57948 61142 64496 68060 71808 75742
8810 10904 14494 17160 20328 24130 28592 33872 40128
15496 18058 21040 24500 28538 33264 38756 45144 52588`
let n=0
t.split('\n').forEach((r,i)=>r.split(' ').forEach((a,j)=>{
let kw=(i<10?[117.68,139.75,161.81,183.88,205.94,228,250.07,272.13,294.2,316.26,338.33,367.75,367.76]:[58.84,73.55,95.61,117.68,139.75,161.81,183.88,205.94,205.95])[j]
let b=fee([1000,2000,3000,3500,3501,0][i>>1],kw,i%2,false,i<10?'combustion':'electric')
assert.equal(b,a*100);n++
}))
assert.equal(n,148)

test('UAE Huracan 2018, saved input uses current fee on replay',()=>{
 const result=calculate({year:2018,productionDate:'2018-07',engineCc:5204,powerKw:448.65,
   powertrainKind:'combustion',customsValueRub:13358898,eurRateRub:87.5963,importedAt:new Date('2026-12-27')});
 assert.equal(result.utilizationFeeRub,7574200);
 assert.equal(result.totalCustomsRub,result.knownCustomsRub+7574200);
});
