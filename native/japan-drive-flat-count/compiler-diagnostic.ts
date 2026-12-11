import type {AjesAdmissionSnapshot} from '../native/apps/web/lib/catalog/ajes-admission';
import {editorialSpecificationOptions} from '../native/apps/web/lib/catalog/editorial-specifications';
import {GROUPED_CONSTRAINT_FIELDS,GROUPED_LEGACY_POWER_FIELDS,isGroupedTechnicalAstraFact,type GroupedCompilerRefusal} from './grouped-count-prototype';

/** Closed numeric shape. Never return index keys, editorial IDs, constraint
 * values, modification names, or provider rows. Every unknown key is `other`. */
export const COMPILER_DIAGNOSTIC_FIELDS=Object.freeze([...GROUPED_CONSTRAINT_FIELDS,'motorPeakKw','batteryKwh','astraIdentity','other']);
export const COMPILER_DIAGNOSTIC_SPEC_FIELDS=Object.freeze(['drive','bodyType','transmission','color',...GROUPED_LEGACY_POWER_FIELDS,'other']);
export function groupedCompilerStructure(snapshot:AjesAdmissionSnapshot){
 const allowed=new Set(GROUPED_CONSTRAINT_FIELDS),known=new Set(COMPILER_DIAGNOSTIC_FIELDS);
 const constraints=Object.fromEntries(COMPILER_DIAGNOSTIC_FIELDS.map(field=>[field,0]));
 const specifications=Object.fromEntries(COMPILER_DIAGNOSTIC_SPEC_FIELDS.map(field=>[field,0]));
 const result={indexPresent:Boolean(snapshot.calculationIndex),modelBuckets:0,facts:0,
  astraYearZeroBuckets:0,astraYearZeroFacts:0,ignoredAstraFacts:0,otherFacts:0,
  legacyUnsupportedConstraintFacts:0,astraUnsupportedConstraintFacts:0,otherUnsupportedConstraintFacts:0,
  editorialEntries:0,japanEditorialEntries:0,visibleJapanEditorialEntries:0,
  legacyUnsupportedEditorialEntries:0,forcedNativeEditorialEntries:0,unsupportedEditorialEntries:0,invalidDriveEntries:0,invalidBodyEntries:0,
  constraints,specifications};
 for(const [key,facts] of Object.entries(snapshot.calculationIndex?.models??{})){
  result.modelBuckets++;let technicalBucket=false;
  for(const fact of facts){
   result.facts++;
   const technical=key.startsWith('@astra-power30:')&&fact.year===0;
   const ignored=isGroupedTechnicalAstraFact(key,fact);
   if(ignored)result.ignoredAstraFacts++;
   if(technical){result.astraYearZeroFacts++;technicalBucket=true;}else result.otherFacts++;
   let unsupported=false;
   for(const field of Object.keys(fact.constraints??{})){
    constraints[known.has(field)?field:'other']++;
    if(!allowed.has(field))unsupported=true;
   }
   if(unsupported){result.legacyUnsupportedConstraintFacts++;
    if(ignored)result.astraUnsupportedConstraintFacts++;else result.otherUnsupportedConstraintFacts++;}
  }
  if(technicalBucket)result.astraYearZeroBuckets++;
 }
 for(const entry of Object.values(snapshot.editorial.entries)){
  result.editorialEntries++;
  if(entry.market!=='japan'||entry.sourceId!=='ajes_japan_feed')continue;
  result.japanEditorialEntries++;
  if(entry.status!=='visible')continue;
  result.visibleJapanEditorialEntries++;
  const specs=entry.specifications;
  if(!specs)continue;
  let unsupported=false,legacyUnsupported=false;
  for(const field of Object.keys(specs)){
   const canonical=COMPILER_DIAGNOSTIC_SPEC_FIELDS.includes(field)?field:'other';
   specifications[canonical]++;if(canonical==='other')unsupported=true;
   if(!['drive','bodyType','transmission','color'].includes(field))legacyUnsupported=true;
  }
  if(GROUPED_LEGACY_POWER_FIELDS.some(field=>Object.hasOwn(specs,field)))result.forcedNativeEditorialEntries++;
  if(specs.drive!==undefined&&!editorialSpecificationOptions.drive.some(([drive])=>drive===specs.drive)){
   result.invalidDriveEntries++;unsupported=true;legacyUnsupported=true;
  }
  if(specs.bodyType!==undefined&&!editorialSpecificationOptions.bodyType.some(([body])=>body===specs.bodyType)){
   result.invalidBodyEntries++;unsupported=true;legacyUnsupported=true;
  }
  if(unsupported)result.unsupportedEditorialEntries++;
  if(legacyUnsupported)result.legacyUnsupportedEditorialEntries++;
 }
 return result;
}
export type GroupedCompilerDiagnostic={version:1;code:'ready'|GroupedCompilerRefusal['code'];guard:0|GroupedCompilerRefusal['guard'];structure:ReturnType<typeof groupedCompilerStructure>};
