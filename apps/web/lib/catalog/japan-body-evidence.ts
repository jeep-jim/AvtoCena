import {aleadoIdentity} from './aleado-identity';
import {canonicalCatalogBrand} from './brands';
import {japanSourceBody} from './japan-source-body';

type BodySource={kind:'manufacturer'|'official_registry';url:string;locator:string};
export type JapanBodyReference={
 id:string;make:string;models:readonly string[];chassisCodes:readonly string[];
 yearScope:'type'|'years';yearFrom?:number;yearTo?:number;bodyType:string;identitySource:BodySource;bodySource:BodySource;
};
export type JapanBodyReferenceRegistry={version:1;revision:string;references:readonly JapanBodyReference[]};
function immutable<T>(value:T):T {
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const child of Object.values(value))immutable(child);Object.freeze(value);}
 return value;
}

/** Only independently checked Japanese type/body relationships belong here.
 * A saved annual model, drive lookup or a similar model name is not body proof.
 */
export const JAPAN_BODY_REFERENCE_REGISTRY:JapanBodyReferenceRegistry=immutable({
 version:1,revision:'japan-chassis-body-v1-2026-11-29',references:[{
  id:'audi-q2-gachz',make:'Audi',models:['Q2'],chassisCodes:['GACHZ','ABA-GACHZ'],yearScope:'type',bodyType:'suv',
  identitySource:{kind:'manufacturer',url:'https://www.audi-press.jp/press-releases/2020/11/074_Audi_Q2_DataInformation.pdf',
   locator:'PDF page 2, Q2 30 TFSI specification table: type ABA-GACHZ.'},
  bodySource:{kind:'manufacturer',url:'https://www.audi-press.jp/press-releases/2017/b7rqqm0000002lu0.html',
   locator:'Manufacturer launch article title identifies the Audi Q2 as a new SUV.'},
 },{
  id:'audi-q3-f3dfgf',make:'Audi',models:['Q3','Q3 Sportback'],chassisCodes:['F3DFGF','3DA-F3DFGF'],yearScope:'type',bodyType:'suv',
  identitySource:{kind:'manufacturer',url:'https://www.productinfo.audi.co.jp/related_link/57/top/162/pdf/Q3_DI_240415_s.pdf',
   locator:'Q3 and Q3 Sportback Specifications tables, type row, 35 TDI quattro columns: 3DA-F3DFGF.'},
  bodySource:{kind:'manufacturer',url:'https://www.audi-press.jp/press-releases/2020/b7rqqm000000wcur.html',
   locator:'Opening lead identifies Q3 as a compact SUV and Q3 Sportback as a compact crossover SUV.'},
 },{
  id:'audi-q3-f3dfy',make:'Audi',models:['Q3','Q3 Sportback'],chassisCodes:['F3DFY','3AA-F3DFY'],yearScope:'type',bodyType:'suv',
  identitySource:{kind:'manufacturer',url:'https://www.productinfo.audi.co.jp/related_link/57/top/162/pdf/Q3_DI_240415_s.pdf',
   locator:'Q3 and Q3 Sportback Specifications tables, type row, 35 TFSI columns: 3AA-F3DFY.'},
  bodySource:{kind:'manufacturer',url:'https://www.audi-press.jp/press-releases/2020/b7rqqm000000wcur.html',
   locator:'Opening lead identifies Q3 as a compact SUV and Q3 Sportback as a compact crossover SUV.'},
 },{
  id:'audi-q5-fydtps',make:'Audi',models:['Q5'],chassisCodes:['FYDTPS','3CA-FYDTPS'],yearScope:'type',bodyType:'suv',
  identitySource:{kind:'manufacturer',url:'https://www.productinfo.audi.co.jp/category/15/diPdf/Q5_SQ5_Product_Information_250402.pdf',
   locator:'Specifications table, type row: Q5 40 TDI quattro advanced and S line standard-suspension columns show 3CA-FYDTPS.'},
  bodySource:{kind:'manufacturer',url:'https://www.audi-press.jp/press-releases/2021/b7rqqm00000152l5.html',
   locator:'Opening manufacturer release lead identifies Q5/SQ5 as premium midsize SUVs.'},
 },{
  id:'audi-q5-gu20',make:'Audi',models:['Q5','Q5 Sportback'],chassisCodes:['GU20','3AA-GU20','3CA-GU20'],yearScope:'type',bodyType:'suv',
  identitySource:{kind:'manufacturer',url:'https://media.audi.com/is/content/audi/country/jp/ja/assets/catalogue/q5/my26/MY26_Q5_SQ5_Product_Information_260409_02.pdf',
   locator:'Q5 and Q5 Sportback Specifications tables, type row: TFSI quattro 150kW advanced shows 3AA-GU20; TDI shows 3CA-GU20.'},
  bodySource:{kind:'manufacturer',url:'https://www.audi-press.jp/press-releases/2025/s5n52g0000003i3l.html',
   locator:'Opening manufacturer release lead identifies Q5 and Q5 Sportback as premium midsize SUVs.'},
 },{
  id:'bmw-x1-52ee20',make:'BMW',models:['X1'],chassisCodes:['52EE20','3BA-52EE20'],yearScope:'type',bodyType:'suv',
  identitySource:{kind:'manufacturer',url:'https://www.bmw.co.jp/content/dam/bmw/marketJP/bmw_co_jp/pdf/topics/service-and-accessory/tokutei/BMW_tokuteiseibi_202604.pdf.asset.1778743424865.pdf',
   locator:'PDF page 3 of 4, X1 (U11) type table row includes 3BA-52EE20.'},
  bodySource:{kind:'manufacturer',url:'https://www.bmw.co.jp/ja/all-models/x-series/x1/bmw-x1.html',
   locator:'BMW X1 overview describes the vehicle as a premium compact SUV.'},
 },{
  id:'bmw-x2-82gm20',make:'BMW',models:['X2'],chassisCodes:['82GM20','3BA-82GM20'],yearScope:'type',bodyType:'suv',
  identitySource:{kind:'manufacturer',url:'https://www.bmw.co.jp/content/dam/bmw/marketJP/bmw_co_jp/pdf/topics/service-and-accessory/tokutei/BMW_tokuteiseibi_202604.pdf.asset.1778743424865.pdf',
   locator:'PDF page 3 of 4, X2 (U10) type table row includes 3BA-82GM20.'},
  bodySource:{kind:'manufacturer',url:'https://www.bmw.co.jp/ja/all-models/x-series/x2/bmw-x2-overview.html',
   locator:'BMW X2 overview heading identifies its coupe-style SUV body.'},
 },{
  id:'mercedes-glb-247613m',make:'Mercedes-Benz',models:['GLB'],chassisCodes:['247613M','3DA-247613M'],yearScope:'type',bodyType:'suv',
  identitySource:{kind:'official_registry',url:'https://www.mlit.go.jp/en/jidosha/content/001492410.pdf',
   locator:'PDF page 1, campaign Gai-3441 dated 2022-06-30: type 3DA-247613M / commercial name GLB200d 4MATIC.'},
  bodySource:{kind:'manufacturer',url:'https://media.mercedes-benz.jp/download/1012172/20210405-glb180-200d4matic-.pdf',
   locator:'PDF page 1, GLB 180 / GLB 200 d 4MATIC launch headline and lead identify the GLB as an SUV.'},
 }],
});

const scope='japan_chassis_body_reference';
const token=(value:unknown)=>String(value??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'');
const make=(value:unknown)=>token(canonicalCatalogBrand(String(value??'')));
const chassis=(value:unknown)=>typeof value==='string'?value.normalize('NFKC').trim().toUpperCase().replace(/\s+/g,' '):'';
const present=(value:unknown)=>value!==undefined&&value!==null&&(typeof value!=='string'||value.trim()!=='');
const own=(value:unknown,key:string)=>Boolean(value&&typeof value==='object'&&Object.hasOwn(value,key));
const record=(value:unknown):value is Record<string,any>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));

function source(value:any):value is BodySource {
 if(!record(value)||!['manufacturer','official_registry'].includes(value.kind)||typeof value.locator!=='string'||!value.locator.trim())return false;
 try{const url=new URL(value.url);return url.protocol==='https:'&&Boolean(url.hostname)&&!url.username&&!url.password;}catch{return false;}
}
function reference(value:any):value is JapanBodyReference {
 return record(value)&&typeof value.id==='string'&&/^[a-z0-9][a-z0-9_-]*$/.test(value.id)
  &&typeof value.make==='string'&&Boolean(make(value.make))
  &&Array.isArray(value.models)&&value.models.length>0&&value.models.every((v:unknown)=>typeof v==='string'&&Boolean(token(v)))
  &&Array.isArray(value.chassisCodes)&&value.chassisCodes.length>0&&value.chassisCodes.every((v:unknown)=>typeof v==='string'&&/^[A-Z0-9][A-Z0-9 ._-]*$/.test(chassis(v)))
  &&(value.yearScope==='type'?!own(value,'yearFrom')&&!own(value,'yearTo')
   :value.yearScope==='years'&&Number.isSafeInteger(value.yearFrom)&&Number.isSafeInteger(value.yearTo)&&value.yearFrom>0&&value.yearTo>=value.yearFrom)
  &&japanSourceBody(value.bodyType)===value.bodyType&&source(value.identitySource)&&source(value.bodySource);
}
export function japanBodyReferences(registry:JapanBodyReferenceRegistry=JAPAN_BODY_REFERENCE_REGISTRY):readonly JapanBodyReference[]|null {
 if(registry?.version!==1||typeof registry.revision!=='string'||!registry.revision||!Array.isArray(registry.references)
  ||!registry.references.every(reference)||new Set(registry.references.map(value=>value.id)).size!==registry.references.length)return null;
 return registry.references;
}
function identity(offer:any):string|undefined {
 const supplier=offer?.sourceId==='ajes_japan_feed'&&offer.id===`ajes-stats-${offer.sourceOfferId}`;
 const local=offer&&aleadoIdentity(offer)&&offer.id===`aleado-${offer.status==='sold'?'sold':'trades'}-${offer.sourceOfferId}`;
 if(offer?.market!=='japan'||(!supplier&&!local)||typeof offer.sourceOfferId!=='string'
  ||!/^[A-Za-z0-9_-]{1,64}$/.test(offer.sourceOfferId)
  ||typeof offer.make!=='string'||!make(offer.make)||typeof offer.model!=='string'||!token(offer.model)
  ||!Number.isSafeInteger(offer.year)||offer.year<=0)return;
 // Bind the same make/model identities used by the reviewed-reference match.
 // Display capitalization or a verified canonical brand spelling does not
 // change the type; year, grade and every source chassis value remain bound.
 return JSON.stringify([offer.id,offer.sourceId,offer.sourceOfferId,offer.market,make(offer.make),token(offer.model),offer.year,offer.trim??null,
  offer.chassisCode??null,offer.operational?.chassisCode??null,offer.operational?.raw?.chassisCode??null]);
}
function codes(offer:any):string[] {
 const values=[offer.chassisCode,offer.operational?.chassisCode,offer.operational?.raw?.chassisCode].filter(present);
 if(!values.length||values.some(value=>typeof value!=='string'||!/^[A-Z0-9][A-Z0-9 ._-]*$/.test(chassis(value))))return [];
 return [...new Set(values.map(chassis))];
}
function matches(offer:any,value:JapanBodyReference):boolean {
 const known=codes(offer);
 return known.length>0&&make(offer.make)===make(value.make)&&value.models.some(model=>token(model)===token(offer.model))
  &&(value.yearScope==='type'||offer.year>=value.yearFrom!&&offer.year<=value.yearTo!)&&known.every(code=>value.chassisCodes.some(candidate=>chassis(candidate)===code));
}
function blocked(offer:any):boolean {
 return present(offer.bodyType)||own(offer.editorialSpecifications,'bodyType')||present(offer.operational?.raw?.sourceBody)
  ||Boolean(offer.manualEditedAt)||/customer_input|manual/i.test(offer.powerDataSource||'')||Boolean(offer.calculationSnapshot?.modificationScenario)
  ||present(offer.operational?.semanticEvidence?.bodyType);
}
function semanticSource(e:any){return `${scope}:${e.referenceRevision}`;}
function ownsSemantic(offer:any,e:any):boolean {
 const value=offer.operational?.semanticEvidence?.bodyType;
 return value?.source===semanticSource(e)&&value?.referenceKey===e.referenceKey&&value?.value===e.bodyType&&value?.status==='exact';
}
function retire<T extends Record<string,any>>(offer:T):T {
 const e=offer.operational?.japanBodyEvidence;
 if(e?.version!==1||e?.kind!==scope)return offer;
 const operational={...offer.operational};delete operational.japanBodyEvidence;
 if(ownsSemantic(offer,e)){
  const semantic={...operational.semanticEvidence};delete semantic.bodyType;
  if(!e.hadSemanticEvidence&&!Object.keys(semantic).length)delete operational.semanticEvidence;
  else operational.semanticEvidence=semantic;
 }
 const next:any={...offer,operational};
 if(!e.hadOperational&&!Object.keys(operational).length)delete next.operational;
 return next;
}

/** Bind private admission output to the current immutable reviewed references.
 * Removed, changed or conflicting references invalidate an old attestation even
 * before it re-enters admission. This browser-safe accessor never turns the
 * display body into a mechanical/pricing input.
 */
export function japanBodyEvidence(offer:Record<string,any>,registry:JapanBodyReferenceRegistry=JAPAN_BODY_REFERENCE_REGISTRY):string|undefined {
 const e=offer.operational?.japanBodyEvidence,sourceIdentity=identity(offer);
 if(!sourceIdentity||e?.version!==1||e?.kind!==scope||e.sourceIdentity!==sourceIdentity)return;
 const current=japanBodyReferences(registry)?.filter(value=>matches(offer,value));
 if(!current?.length||e.referenceRevision!==registry?.revision||japanSourceBody(e.bodyType)!==e.bodyType
  ||!Array.isArray(e.references)||!e.references.length||!e.references.every(reference)
  ||e.referenceKey!==JSON.stringify([e.referenceRevision,e.references])
  ||e.referenceKey!==JSON.stringify([registry.revision,current])
  ||!e.references.every((value:JapanBodyReference)=>matches(offer,value)&&value.bodyType===e.bodyType)||!ownsSemantic(offer,e))return;
 if(blocked(retire(offer)))return;
 return e.bodyType;
}

/** Fill only private display/filter evidence. In particular offer.bodyType,
 * encyclopediaCalculation, source specifications and all pricing inputs remain
 * untouched, so a later annual lookup cannot acquire a new mechanical anchor.
 */
export function applyJapanBodyEvidence<T extends Record<string,any>>(offer:T,registry:JapanBodyReferenceRegistry=JAPAN_BODY_REFERENCE_REGISTRY):T {
 const fresh=retire(offer),sourceIdentity=identity(fresh);
 const checked=japanBodyReferences(registry);
 if(!sourceIdentity||blocked(fresh)||!checked)return fresh;
 const references=checked.filter(value=>matches(fresh,value));
 if(!references.length||!references.every(value=>value.bodyType===references[0].bodyType))return fresh;
 const bodyType=references[0].bodyType,referenceKey=JSON.stringify([registry.revision,references]);
 const previous=offer.operational?.japanBodyEvidence;
 if(previous?.referenceKey===referenceKey&&previous.sourceIdentity===sourceIdentity&&japanBodyEvidence(offer,registry)===bodyType)return offer;
 // Copy the small, reviewed references: changing a caller's fixture or source
 // object later must not silently change the bound private attestation.
 const evidence={version:1,kind:scope,sourceIdentity,referenceRevision:registry.revision,referenceKey,bodyType,
  references:JSON.parse(JSON.stringify(references)),hadOperational:own(fresh,'operational'),hadSemanticEvidence:own(fresh.operational,'semanticEvidence')};
 return {...fresh,operational:{...fresh.operational,japanBodyEvidence:evidence,semanticEvidence:{...fresh.operational?.semanticEvidence,
  bodyType:{status:'exact',value:bodyType,source:semanticSource(evidence),referenceKey}}}};
}
