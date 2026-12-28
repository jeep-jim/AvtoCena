import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const SHA=/^[a-f0-9]{40}$/;
const digest=/^[a-f0-9]{64}$/;
const gen=/^gen_china_[1-9]\d*_1$/;
const stamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const prefix='CHINA_PUBLICATION_PAIR ';
const exact=(x,names)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&
  Object.keys(x).length===names.length&&names.every(name=>Object.hasOwn(x,name));
const matches=(value,pattern)=>typeof value==='string'&&pattern.test(value);
const positive=value=>Number.isSafeInteger(value)&&value>0;
const time=value=>typeof value==='string'&&stamp.test(value)&&Number.isFinite(Date.parse(value))
  &&new Date(value).toISOString()===value;

function reference(value){
  const fields=['generationId','generationManifestSha256','receiptSha256','sourceDescriptorSha256',
    'runtimeSha','sourceObservedAt','sourceCursor','owner','rows'];
  return exact(value,fields)&&matches(value.generationId,gen)&&matches(value.generationManifestSha256,digest)
    &&matches(value.receiptSha256,digest)&&matches(value.sourceDescriptorSha256,digest)&&matches(value.runtimeSha,SHA)
    &&time(value.sourceObservedAt)&&positive(value.sourceCursor)&&positive(value.rows)
    &&exact(value.owner,['runId','attempt','revision'])&&typeof value.owner.runId==='string'
    &&/^[1-9]\d*$/.test(value.owner.runId)&&value.owner.attempt==='1'&&matches(value.owner.revision,SHA)
    &&value.generationId==='gen_china_'+value.owner.runId+'_1';
}

function observedPair(value,{generationId,manifest}){
  const fields=['version','kind','market','webReleaseSha','webImageId','observedAt','active','rollback','deletionPermitted'];
  return exact(value,fields)&&value.version===1&&value.kind==='china-live-publication-pair-v1'
    &&value.market==='china'&&matches(value.webReleaseSha,SHA)&&matches(value.webImageId,/^sha256:[a-f0-9]{64}$/)
    &&time(value.observedAt)&&reference(value.active)&&reference(value.rollback)
    &&value.active.generationId===generationId&&value.active.generationManifestSha256===manifest
    &&value.active.generationId!==value.rollback.generationId
    &&value.active.generationManifestSha256!==value.rollback.generationManifestSha256
    &&value.active.receiptSha256!==value.rollback.receiptSha256
    &&Date.parse(value.rollback.sourceObservedAt)<Date.parse(value.active.sourceObservedAt)
    &&Date.parse(value.active.sourceObservedAt)<=Date.parse(value.observedAt)
    &&value.active.sourceCursor>=value.rollback.sourceCursor&&value.deletionPermitted===false;
}

export function readChinaLivePublicationPair(log,expected){
  const unavailable=reason=>({version:1,kind:'china-live-publication-pair-v1',market:'china',
    status:'unavailable',reason,deletionPermitted:false});
  if(typeof log!=='string'||log.length>5_000_000||!matches(expected?.generationId??'',gen)
    ||!matches(expected?.manifest??'',digest))return unavailable('invalid_binding');
  const records=log.split(/\r?\n/).filter(line=>line.startsWith(prefix)
    ||line.startsWith('CHINA_PUBLICATION_PAIR_UNAVAILABLE '));
  if(records.length===0)return unavailable('missing_receipt');
  if(records.length!==1)return unavailable('invalid_binding');
  if(records[0]==='CHINA_PUBLICATION_PAIR_UNAVAILABLE predecessor_reference')return unavailable('predecessor_reference');
  if(!records[0].startsWith(prefix)||records[0].length>8000)return unavailable('invalid_binding');
  let value;
  try{value=JSON.parse(records[0].slice(prefix.length));}catch{return unavailable('invalid_binding');}
  return observedPair(value,expected)?{...value,status:'observed'}:unavailable('invalid_binding');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, , filename, generationId, manifest]=process.argv;
  const log=readFileSync(filename,'utf8');
  console.log(JSON.stringify(readChinaLivePublicationPair(log,{generationId,manifest})));
}
