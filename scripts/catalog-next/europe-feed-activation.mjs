import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl,nonGrantingPolicy} from './private-storage.mjs';

export const EUROPE_ACTIVATION_MARKER = '.github/market-runs/catalog-next-europe-feed-activation.json';
export const EUROPE_ACTIVATION_OPERATION = 'activate-purchased-europe-feed';
export const EUROPE_ACTIVATION_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-feed-activation.yml@refs/heads/main';
export const EUROPE_CONTROLS_KEY = 'catalog/operations/collection-controls-v1.json';
export const EUROPE_ACTIVATION_ACTOR = 'owner-authorized-europe-feed';
const ROOT = fileURLToPath(new URL('../../',import.meta.url));
const KIND = 'europe-feed-activation-v1';
const LIMIT = 1024 * 1024;
const ETAG = /^"[^"\x00-\x20\x7f]{1,250}"$/;
const CONFIG = Object.freeze({YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/'});
const REQUIRED_MARKETS = ['china','japan','korea','uae','europe','georgia'];
// Paid feed switches were added over time and may be absent in a valid older
// document. Require all incumbent switches, without manufacturing defaults.
const REQUIRED_SOURCES = ['che168_feed','autohome_used_china_open','autohome_new_china_open','encar_direct',
  'kcar_korea_open','dubizzle_uae_open','dubicars_uae_exact','carswitch_uae_open',
  'myauto_georgia_list','autopapa_georgia_open','akebono_green'];
const TARGETS = Object.freeze([
  Object.freeze({field:'markets',scope:'market',id:'europe',enabled:true}),
  Object.freeze({field:'sources',scope:'source',id:'mobilede_feed',enabled:true}),
  Object.freeze({field:'sources',scope:'source',id:'mobile_de_open',enabled:false}),
  Object.freeze({field:'sources',scope:'source',id:'autoscout_europe_open',enabled:false}),
]);
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const instant = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const json = value => Buffer.from(JSON.stringify(value));
class ActivationError extends Error {constructor(code){super('europe_activation_'+code);this.code=code;}}
const need = (value,code) => {if(!value)throw new ActivationError(code);};

export function verifyEuropeFeedActivationInvocation({root=ROOT,environment=process.env}={}) {
  need(environment.GITHUB_ACTIONS==='true' && environment.GITHUB_WORKFLOW_REF===EUROPE_ACTIVATION_WORKFLOW
    && environment.GITHUB_JOB==='activate','invocation');
  return verifyReadonlyInvocation({root,env:environment,markerPath:EUROPE_ACTIVATION_MARKER,
    operation:EUROPE_ACTIVATION_OPERATION});
}

/** Validate the saved UI shape, including unknown future switches, without
 * importing the app normalizer which fills defaults and removes retired IDs. */
export function validateEuropeActivationControls(value) {
  need(record(value) && value.version===1 && Number.isSafeInteger(value.revision) && value.revision>=0
    && (value.updatedAt===null||instant(value.updatedAt)) && record(value.markets) && record(value.sources)
    && Array.isArray(value.history) && value.history.length<=200,'controls_invalid');
  for(const field of ['markets','sources'])for(const row of Object.values(value[field]))
    need(record(row) && typeof row.enabled==='boolean' && [row.enabledAt,row.disabledAt].every(at=>at===null||instant(at))
      && (row.changedBy===null||typeof row.changedBy==='string'),'controls_switch');
  for(const [field,ids] of [['markets',REQUIRED_MARKETS],['sources',REQUIRED_SOURCES]])
    need(ids.every(id=>Object.hasOwn(value[field],id)),'controls_required');
  for(const event of value.history)need(record(event) && Number.isSafeInteger(event.revision) && event.revision>0
    && event.revision<=value.revision && instant(event.at) && typeof event.actor==='string'
    && ['market','source'].includes(event.scope) && typeof event.id==='string' && typeof event.enabled==='boolean','controls_history');
  return value;
}

/** The only authorized delta. Timestamp and history semantics match the UI:
 * one revision/event per actual switch change; newest 200 events are retained. */
export function prepareEuropeFeedActivation(value,at) {
  validateEuropeActivationControls(value);need(instant(at),'activation_time');
  const next=structuredClone(value);let changes=0;
  for(const {field,scope,id,enabled} of TARGETS){
    const before=next[field][id];if(before?.enabled===enabled)continue;
    need(next.revision<Number.MAX_SAFE_INTEGER,'revision_exhausted');
    const revision=++next.revision;
    next[field][id]={...before,enabled,enabledAt:enabled?at:before?.enabledAt??null,
      disabledAt:enabled?before?.disabledAt??null:at,changedBy:EUROPE_ACTIVATION_ACTOR};
    next.updatedAt=at;
    next.history=[{revision,at,actor:EUROPE_ACTIVATION_ACTOR,scope,id,enabled},...next.history].slice(0,200);
    changes++;
  }
  return {next,changes};
}

/** Fixed REG capability: bucket privacy observations and this one controls
 * object only. No list/delete, arbitrary key, provider or unconditional PUT. */
export function createEuropeActivationStorage({environment=process.env,fetcher=fetch,clock=Date.now}={}) {
  for(const [key,value] of Object.entries(CONFIG))need(environment[key]===value,'storage_configuration');
  const accessKeyId=environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,secretAccessKey=environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
  need(typeof accessKeyId==='string' && /^[A-Za-z0-9_+=./-]{1,256}$/.test(accessKeyId)
    && typeof secretAccessKey==='string' && secretAccessKey.length>0 && secretAccessKey.length<=1024
    && !/[\r\n\x00]/.test(secretAccessKey),'storage_credentials');
  let privacy,lastRead,writeAttempted=false;
  const counts={documentGets:0,metadataGets:0,controlsPutRequests:0};
  const path='/avtocena-staging-8120751/migration-staging/full-20261011/'+EUROPE_CONTROLS_KEY;
  async function request({method='GET',bucket=false,query={},body,headers={},limit=64*1024}){
    need(method==='GET'||method==='PUT'&&!bucket&&!Object.keys(query).length,'storage_method');
    need(Object.keys(query).length===0||Object.keys(query).length===1&&(query.acl===''||bucket&&query.policy===''),'storage_query');
    const signed=signRawGcS3Request({method,host:'s3.regru.cloud',path:bucket?'/avtocena-staging-8120751':path,
      query,body:body??'',headers,region:'us-east-1',accessKeyId,secretAccessKey,at:clock()});
    const url='https://s3.regru.cloud'+signed.canonicalPath+(signed.canonicalQuery?'?'+signed.canonicalQuery:'');
    if(method==='PUT')counts.controlsPutRequests++;else if(bucket||Object.keys(query).length)counts.metadataGets++;else counts.documentGets++;
    let response;
    try{response=await fetcher(url,{method,body,headers:signed.headers,redirect:'error',signal:AbortSignal.timeout(30000)});}
    catch{throw new ActivationError(method==='PUT'?'put_uncertain':'read_transport');}
    need(!response.redirected&&(!response.url||response.url===url),'response_origin');
    // A confirmed conflict never becomes a new write attempt or a readback
    // success. The concurrent writer retains its own ETag and settings.
    if(method==='PUT'&&(response.status===409||response.status===412))throw new ActivationError('conflict');
    if(method==='PUT'&&![200,201].includes(response.status))throw new ActivationError(
      response.status===408||response.status===429||response.status>=500?'put_uncertain':'put_rejected');
    const parts=[];let size=0;
    try{for await(const part of response.body??[]){size+=part.byteLength;need(size<=limit,'response_size');parts.push(Buffer.from(part));}}
    catch{throw new ActivationError(method==='PUT'?'put_uncertain':'read_incomplete');}
    return {status:response.status,data:Buffer.concat(parts),etag:response.headers.get('etag')};
  }
  async function assertPrivateBucket(){
    const acl=await request({bucket:true,query:{acl:''}});need(acl.status===200,'bucket_acl');
    let owner;try{owner=privateOwnerAcl(acl.data.toString());}catch{throw new ActivationError('bucket_acl');}
    const policy=await request({bucket:true,query:{policy:''}});let policySha256;
    try{policySha256=nonGrantingPolicy(policy.status,policy.data.toString());}catch{throw new ActivationError('bucket_policy');}
    const current={owner,policySha256};need(!privacy||JSON.stringify(current)===JSON.stringify(privacy),'privacy_changed');
    privacy=current;return {verified:true};
  }
  async function objectAcl(){
    need(privacy,'privacy_not_checked');const acl=await request({query:{acl:''}});
    need(acl.status===200,'controls_missing_or_acl');
    let owner;try{owner=privateOwnerAcl(acl.data.toString());}catch{throw new ActivationError('object_acl');}
    need(owner===privacy.owner,'object_acl');
  }
  return Object.freeze({assertPrivateBucket,counts:()=>({...counts}),
    async readControls(){
      await objectAcl();const result=await request({limit:LIMIT});
      need(result.status===200&&ETAG.test(result.etag??''),'controls_missing_or_etag');
      let value;try{value=JSON.parse(result.data.toString('utf8'));}catch{throw new ActivationError('controls_json');}
      validateEuropeActivationControls(value);lastRead={...result,value};
      // The caller gets a detached snapshot; it cannot rewrite the transport's
      // private baseline and authorize a larger delta with the same ETag.
      return {...lastRead,data:Buffer.from(lastRead.data),value:structuredClone(value)};
    },
    async compareAndSetControls(bytes,expectedETag){
      need(!writeAttempted&&lastRead&&expectedETag===lastRead.etag&&ETAG.test(expectedETag),'write_precondition');
      need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=LIMIT,'write_bytes');
      let next;try{next=JSON.parse(bytes.toString('utf8'));}catch{throw new ActivationError('write_json');}
      const expected=prepareEuropeFeedActivation(lastRead.value,next.updatedAt);
      need(expected.changes>0&&json(expected.next).equals(bytes),'write_scope');
      await objectAcl();writeAttempted=true;
      await request({method:'PUT',body:bytes,headers:{'content-type':'application/json','x-amz-acl':'private',
        // Native REG CAS expects the opaque ETag without its HTTP quotes.
        'if-match':expectedETag.slice(1,-1)}});
      return {acknowledged:true};
    },
  });
}

function emptyReport(){return {version:1,kind:KIND,completed:false,changed:false,alreadyActive:false,
  plannedChanges:0,appliedChanges:0,privateStorageVerified:false,readbackVerified:false,acknowledgementRecovered:false,
  marketEnabled:false,feedEnabled:false,legacyParsersDisabled:false,otherSettingsPreserved:false,historyPreserved:false,
  providerRequests:0,catalogWrites:0,controlsPutRequests:0,documentGets:0,metadataGets:0};}

export async function activatePurchasedEuropeFeed({storage,clock=Date.now,report=emptyReport()}={}) {
  need(storage&&['assertPrivateBucket','readControls','compareAndSetControls','counts'].every(name=>typeof storage[name]==='function'),'capabilities');
  need((await storage.assertPrivateBucket())?.verified===true,'private_storage');report.privateStorageVerified=true;
  const before=await storage.readControls();need(Buffer.isBuffer(before.data)&&ETAG.test(before.etag??''),'controls_snapshot');
  const prepared=prepareEuropeFeedActivation(before.value,new Date(clock()).toISOString());report.plannedChanges=prepared.changes;
  report.beforeRevision=before.value.revision;report.afterRevision=before.value.revision;
  if(prepared.changes){
    need((await storage.assertPrivateBucket())?.verified===true,'private_storage');
    const desired=json(prepared.next);let uncertain=false;
    try{await storage.compareAndSetControls(desired,before.etag);}
    catch(error){if(!(error instanceof ActivationError)||error.code!=='put_uncertain')throw error;uncertain=true;}
    // Exactly one re-observation resolves either an acknowledgement or its
    // loss. Never retry with the old or a newly observed ETag.
    need((await storage.assertPrivateBucket())?.verified===true,'private_storage');
    const after=await storage.readControls();
    need(Buffer.isBuffer(after.data)&&after.data.equals(desired)&&ETAG.test(after.etag??''),'readback_mismatch');
    report.readbackVerified=true;report.acknowledgementRecovered=uncertain;
    report.changed=true;report.appliedChanges=prepared.changes;report.afterRevision=prepared.next.revision;
  }else report.alreadyActive=true;
  report.marketEnabled=true;report.feedEnabled=true;report.legacyParsersDisabled=true;
  report.otherSettingsPreserved=true;report.historyPreserved=true;report.completed=true;
  return Object.assign(report,storage.counts());
}

export async function europeFeedActivationMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,
  fetcher=fetch,clock=Date.now,output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}) {
  const report=emptyReport();let storage;
  try{
    need(argv.length===1&&['--verify','--activate'].includes(argv[0]),'arguments');
    verifyEuropeFeedActivationInvocation({root,environment});
    if(argv[0]==='--verify'){output({...report,verified:true});return 0;}
    storage=createEuropeActivationStorage({environment,fetcher,clock});
    await activatePurchasedEuropeFeed({storage,clock,report});output(report);return 0;
  }catch(error){
    Object.assign(report,storage?.counts()??{});report.errorCode=error instanceof ActivationError?error.code:'invocation_or_operation_failed';
    output(report);return 1;
  }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await europeFeedActivationMain();
