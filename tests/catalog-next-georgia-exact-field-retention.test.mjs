import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {openGeorgiaExactFieldBaseline,retainGeorgiaExactSourceFields} from '../scripts/catalog-next/georgia-exact-field-retention.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const proof=(value,rawValues=[String(value)])=>({status:'exact',value,rawValues});
const current=()=>({id:'offer-1',sourceId:'autopapa_georgia_open',sourceOfferId:'900410',reasons:['unknown_fuel'],needsSpecs:true,
  preservation:{baselineMatched:true,fields:[],identityConflicts:[],photos:'source'},offer:{id:'offer-1',sourceId:'autopapa_georgia_open',
    sourceOfferId:'900410',make:'Chevrolet',model:'Trail Blazer',year:2022,sourcePrice:16500,sourceCurrency:'USD',powertrainKind:'unknown',
    operational:{fuelDefaultBlocked:true,semanticEvidence:{fuel:{status:'missing',value:null,rawValues:[]}}}}});
const accepted=()=>({...current().offer,fuel:'petrol',powertrainKind:'combustion',transmission:'automatic',bodyType:'suv',drive:'awd',
  operational:{semanticEvidence:{fuel:proof('petrol',['Petrol']),transmission:proof('automatic',['Automatic']),bodyType:proof('suv',['SUV']),
    drive:proof('awd',['Four-wheel drive'])}}});

test('accepted exact AutoPapa fields survive a matching later cycle without price or status carryover',()=>{
  const result=retainGeorgiaExactSourceFields(current(),accepted());
  assert.deepEqual([result.offer.fuel,result.offer.transmission,result.offer.bodyType,result.offer.drive],['petrol','automatic','suv','awd']);
  assert.equal(result.offer.powertrainKind,'combustion');assert.equal(result.offer.operational.fuelDefaultBlocked,undefined);
  assert.deepEqual(result.offer.operational.semanticEvidence.drive,proof('awd',['Four-wheel drive']));
  assert.ok(['fuel','transmission','bodyType','drive'].every(field=>result.preservation.fields.includes(field)));
  assert.equal(result.reasons.includes('unknown_fuel'),false);assert.equal(result.offer.sourcePrice,16500);
});

test('ambiguous or noncanonical evidence and a changed identity cannot become exact',()=>{
  for(const change of [offer=>offer.operational.semanticEvidence.drive=proof('awd',[]),offer=>offer.drive='4wd',offer=>offer.year=2021]){
    const baseline=accepted();change(baseline);const result=retainGeorgiaExactSourceFields(current(),baseline);assert.equal(result.offer.drive,undefined);
  }
});

test('accepted baseline bytes are digest-bound before any field is available',()=>{
  const body=Buffer.from(JSON.stringify({version:1,updatedAt:'2026-12-22T00:00:00.000Z',sourceCount:1,items:[accepted()]}));
  const opened=openGeorgiaExactFieldBaseline({bytes:body,expectedSha256:hash(body)});assert.equal(opened.get('offer-1').drive,'awd');
  assert.throws(()=>openGeorgiaExactFieldBaseline({bytes:Buffer.from('changed'),expectedSha256:hash(body)}),/digest/);
});
