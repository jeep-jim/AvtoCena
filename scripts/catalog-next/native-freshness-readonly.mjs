import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createKoreaState} from './korea-state.mjs';
import {createUaeState} from './uae-state.mjs';
import {createEuropeState} from './europe-state.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createKoreaRegStorage} from './korea-reg-storage.mjs';
import {createUaeRegStorage} from './uae-reg-storage.mjs';
import {createEuropeRegStorage} from './europe-reg-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {georgiaSourceDescriptor} from './georgia-generation.mjs';
import {DETAIL_REFRESH,createDetailRefreshCapabilities,parseDetailRefreshCheckpoint} from './japan-cached-detail-refresh.mjs';
import {marketSwitches} from './market-switches.mjs';

export const NATIVE_MARKETS=Object.freeze(['china','korea','uae','europe','green','georgia']);
export const HEALTH_STORAGE=Object.freeze({origin:'https://s3.regru.cloud',bucket:'avtocena-staging-8120751',
  prefix:'migration-staging/full-20261011/',controls:'catalog/operations/collection-controls-v1.json'});
export const HEALTH_READ_LIMITS=Object.freeze({workMs:5*60000,requestMs:15000,requests:192,responseBytes:32*1024**2,metadataBytes:1024**2});
const need=(value,code)=>{if(!value)throw Error('native_freshness_'+code);};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const denyWrite=()=>{throw Error('native_freshness_write_forbidden');};
const same=(left,right)=>left.found===right.found&&left.etag===right.etag&&left.sha256===right.sha256;

/** The original private storage readers retain ACL, canonical-byte and schema
 * checks. This outer capability rejects writes, LIST, host/provider requests,
 * arbitrary keys and redirects BEFORE the underlying network sees them. */
export function createNativeFreshnessReadGuard({fetcher=fetch,clock=Date.now}={}){
  const started=clock(),deadline=started+HEALTH_READ_LIMITS.workMs;
  const base=HEALTH_STORAGE.origin+'/'+HEALTH_STORAGE.bucket,prefix=base+'/'+HEALTH_STORAGE.prefix;
  const allowed=new Set([base+'?acl=',base+'?policy=']);
  const add=key=>{allowed.add(prefix+key);allowed.add(prefix+key+'?acl=');};
  for(const market of NATIVE_MARKETS.filter(m=>m!=='china'))for(const name of ['accepted','intent','lease'])add(`catalog/market-rebuild/v1/${market}/${name}.json`);
  add(HEALTH_STORAGE.controls);add(DETAIL_REFRESH.checkpointKey);
  let georgiaRoot=null,gets=0,responseBytes=0,rejectedRequests=0;
  return Object.freeze({
    authorizeGeorgiaMetadata(reference){
      parserMarketStateModel('georgia').validateReference(reference);
      need(reference.owner&&reference.receiptSha256,'georgia_receipt_reference');
      const root=parserMarketStateModel('georgia').generationRoot(reference);
      need(georgiaRoot===null||georgiaRoot===root,'georgia_reference_changed');
      georgiaRoot=root;add(root+'complete.json');
    },
    stats:()=>({gets,responseBytes,rejectedRequests,storageWrites:0,providerRequests:0,hostRequests:0}),
    async fetch(input,options){
      const isPart=typeof input==='string'&&georgiaRoot!==null&&input.startsWith(prefix+georgiaRoot+'files/SOURCE.json/')
        &&/^(?:0|[1-9][0-9]*)-[a-f0-9]{64}(?:\?acl=)?$/.test(input.slice((prefix+georgiaRoot+'files/SOURCE.json/').length));
      if(typeof input!=='string'||!(allowed.has(input)||isPart)||options?.method!=='GET'||options.body!==undefined
        ||options.redirect!=='error'||![undefined,'omit'].includes(options.credentials)||!options.signal||options.signal.aborted){
        rejectedRequests++;throw Error('native_freshness_request_forbidden');
      }
      need(clock()<deadline&&gets<HEALTH_READ_LIMITS.requests,'read_budget');gets++;
      const signal=AbortSignal.any([options.signal,AbortSignal.timeout(Math.min(HEALTH_READ_LIMITS.requestMs,deadline-clock()))]);
      const response=await fetcher(input,{...options,credentials:'omit',signal});
      need(response instanceof Response&&!response.redirected&&(!response.url||response.url===input),'response_origin');
      const reader=response.body?.getReader(),chunks=[];let length=0;
      try{
        if(reader)for(;;){const part=await reader.read();if(part.done)break;
          length+=part.value.byteLength;responseBytes+=part.value.byteLength;
          need(!signal.aborted&&clock()<deadline&&length<=HEALTH_READ_LIMITS.metadataBytes
            &&responseBytes<=HEALTH_READ_LIMITS.responseBytes,'response_budget');chunks.push(Buffer.from(part.value));}
        need(!signal.aborted&&clock()<deadline,'read_deadline');
        return new Response(Buffer.concat(chunks,length),{status:response.status,headers:response.headers});
      }finally{await reader?.cancel().catch(()=>{});reader?.releaseLock();}
    },
  });
}

// The Europe collector consumes the paid feed flag directly. Legacy open
// parsers do not authorize or block this read-only observation.
function servingObservationSwitches(saved,marketId,sourceId){
  const market=saved?.markets?.[marketId],source=saved?.sources?.[sourceId];
  need(saved?.version===1&&typeof market?.enabled==='boolean'&&typeof source?.enabled==='boolean','controls_unknown');
  for(const row of [market,source])for(const field of ['enabledAt','disabledAt'])
    need(row[field]==null||Number.isFinite(Date.parse(row[field])),'controls_unknown');
  return {markets:{[marketId]:{...market}},sources:{[sourceId]:{...source}}};
}

export function europeObservationSwitches(saved){
  return servingObservationSwitches(saved,'europe','mobilede_feed');
}

export function aleadoObservationSwitches(saved){
  return servingObservationSwitches(saved,'japan','aleado_japan_feed');
}

export function createNativeFreshnessReader({environment=process.env,fetcher=fetch,clock=Date.now}={}){
  const guard=createNativeFreshnessReadGuard({fetcher,clock});
  const config={environment,fetcher:guard.fetch,clock},stores=new Map(),readers=new Map();
  function storage(market){
    if(!stores.has(market)){
      need(market!=='china'&&NATIVE_MARKETS.includes(market),'market');
      const value=market==='korea'?createKoreaRegStorage(config)
        :market==='uae'?createUaeRegStorage(config):market==='europe'?createEuropeRegStorage(config)
        :createParserMarketRegStorage({...config,market});
      stores.set(market,value);
    }
    return stores.get(market);
  }
  async function reader(market){
    if(!readers.has(market)){
      const value=storage(market);await value.assertPrivateBucket();
      const readonly=Object.freeze({market,read:key=>value.read(key),write:denyWrite});
      const read=(market==='korea'?createKoreaState({storage:readonly}):market==='uae'?createUaeState({storage:readonly})
          :market==='europe'?createEuropeState({storage:readonly}):parserMarketStateModel(market).createState({storage:readonly})).read;
      readers.set(market,read);
    }
    return readers.get(market);
  }
  return Object.freeze({stats:guard.stats,
    async controls(){
      await reader('korea');
      const saved=await storage('korea').readControls();
      const controls={version:1,markets:{},sources:{}};
      for(const market of [...NATIVE_MARKETS,'japan']){
        try{
          const checked=market==='europe'?europeObservationSwitches(saved)
            :market==='japan'?aleadoObservationSwitches(saved):marketSwitches(saved,market);
          Object.assign(controls.markets,checked.markets);
          Object.assign(controls.sources,checked.sources);
        }catch{
          // Absent switches are unknown, never an authorization to collect.
        }
      }
      return controls;
    },
    async state(market){
      const read=await reader(market);
      // A concurrent normal publication is an unknown observation, not a
      // fabricated state conflict. Never acquire/renew/release the writer lease.
      for(let pass=0;pass<2;pass++){
        const accepted=await read('accepted'),intent=await read('intent');
        const afterAccepted=await read('accepted'),afterIntent=await read('intent');
        if(same(accepted,afterAccepted)&&same(intent,afterIntent))return {accepted,intent,lease:await read('lease')};
      }
      throw Error('native_freshness_state_changed');
    },
    async japanCheckpoint(){
      const capability=createDetailRefreshCapabilities({environment:{REGCLOUD_S3_ACCESS_KEY_ID:environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
        REGCLOUD_S3_SECRET_ACCESS_KEY:environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY},fetcher:guard.fetch,now:clock});
      await capability.assertPrivate();const row=await capability.readCheckpoint();
      return row.found?parseDetailRefreshCheckpoint(row.bytes):null;
    },
    async georgiaCoverage(reference){
      guard.authorizeGeorgiaMetadata(reference);await reader('georgia');const value=storage('georgia');
      const directory=await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()),'native-freshness-'));
      try{
        const restored=await restorePrivateParserGeneration({market:'georgia',owner:reference.owner,
          expectedReceiptSha256:reference.receiptSha256,outputDirectory:path.join(directory,'source'),names:['SOURCE.json'],
          storage:Object.freeze({assertPrivateBucket:()=>value.assertPrivateBucket(),async getBinary(key){
            const row=await value.read(key);need(row.found,'georgia_metadata_missing');
            if(key.endsWith('/complete.json')){
              need(sha(row.data)===reference.receiptSha256,'georgia_receipt_checksum');const receipt=JSON.parse(row.data);
              need(receipt.binding?.generationId===reference.generationId&&receipt.binding.generationManifestSha256===reference.manifestSha256
                &&receipt.binding.runtimeSha===reference.runtimeSha,'georgia_receipt_binding');
              const source=receipt.files?.find(file=>file.name==='SOURCE.json');
              need(source&&source.bytes>0&&source.bytes<=HEALTH_READ_LIMITS.metadataBytes,'georgia_metadata_size');
            }
            return {data:row.data,size:row.data.length,checksum:sha(row.data)};
          }})});
        const source=georgiaSourceDescriptor(JSON.parse(await fs.readFile(restored.paths['SOURCE.json'],'utf8')));
        need(source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
          &&source.sourceObservedAt===reference.sourceObservedAt,'georgia_source_binding');
        return {marketCoverageComplete:source.marketCoverageComplete,mode:source.version===2?'provider_preserving':'complete_capture',
          providers:source.providers.map(provider=>({sourceId:provider.sourceId,status:provider.status,
            sourceObservedAt:provider.sourceObservedAt??null,sourceCount:provider.sourceCount??null}))};
      }finally{await fs.rm(directory,{recursive:true,force:true});}
    },
  });
}
