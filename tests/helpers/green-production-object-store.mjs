// Offline diagnostic storage only. The application keeps its real production
// ObjectJsonStorage guard/client; this server owns no external storage capability.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';

const BUCKET='green-browser-fixture',PREFIX='readonly',REGION='fixture';
const ACCESS='green-fixture-access',SECRET='green-fixture-secret-not-a-production-credential';
const EMPTY_HASH=createHash('sha256').update('').digest('hex');
const MAX_LOG=256,MAX_SEED_BYTES=8*1024**2;
export const GREEN_PRODUCTION_PUBLIC_KEYS=Object.freeze([
  'settings/public-features.json',
  'settings/site-business.json',
  'fees/exchange-rates.json',
  'catalog-editorial/current.json',
  'content/blog/v1/index.json',
  'knowledge/encyclopedia/v1/manifest.json',
  'dealers/dealers.json',
  'dealers/showcases/dealer_topavto.json',
  'dealers/memberships/dealer_topavto.json',
  'dealers/rates/usdrub.json',
  'catalog/operations/collection-controls-v1.json',
  'catalog/manifest.json',
  'catalog/public/overview.json',
  'catalog/public/facets.json',
  'catalog/public/brand-summary.json',
  'catalog-translations/ru/specifications-v1.json',
  'catalog/autocatalog/v1/manifest.json',
]);
const MARKETS=Object.freeze(['china','japan','korea','uae','europe','georgia']);
const LANDING_MARKETS=MARKETS.filter(market=>market!=='japan');
const BRAND_KEYS=Object.freeze(['toyota-337b8d2c1e132acd','audi-b51026e4444f98ec','bmw-27df9ed9a477af0f','tesla-7358bd4ec877e1b6']);
const EMPTY_INDEX='catalog/generations/empty/indexes/';
const BUDGET_SCOPE='b1b17bd89a901616dcd9c2d768da925463f0683918ba59c19d7534865ff132ea';
// Exact missing-manifest/public-prefetch branches of the pinned runtime. No arbitrary
// generation, brand, day, selector directory or object-store listing is allowed.
function publicReadKeys(){
  const now=Date.now(),days=[...new Set([now,now+20*60*1000].map(ms=>new Date(ms+7*60*60*1000).toISOString().slice(0,10)))];
  return {days,keys:[...GREEN_PRODUCTION_PUBLIC_KEYS,
    ...['overview','facets','brand-summary','offers-by-id','order-updatedAt',...['1','2','3'].map(v=>'budget-count-v'+v)].map(name=>EMPTY_INDEX+name+'.json'),
    ...['1','2','3'].map(v=>EMPTY_INDEX+'budget-markets-v'+v+'/ready.json'),
    EMPTY_INDEX+'budget-markets-v7/'+BUDGET_SCOPE+'/ready.json',
    ...MARKETS.flatMap(market=>[EMPTY_INDEX+'market/'+market+'.json',EMPTY_INDEX+'projection/'+market+'.json']),
    ...['all',...MARKETS].map(market=>'catalog/public/projection/'+market+'.json'),
    ...LANDING_MARKETS.map(market=>EMPTY_INDEX+'market-landing-v1/'+market+'.json'),
    ...days.flatMap(day=>[EMPTY_INDEX+'overview.'+day+'.json',...LANDING_MARKETS.map(market=>EMPTY_INDEX+'market-landing-v1/'+market+'.'+day+'.json')]),
    ...BRAND_KEYS.flatMap(brand=>['catalog/public/',EMPTY_INDEX].map(base=>base+'projection-brand/'+brand+'.json')),
  ]};
}
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('green_production_object_store_'+code);};
const hmac=(key,value)=>createHmac('sha256',key).update(value).digest();
const encodeKey=key=>key.split('/').map(encodeURIComponent).join('/');

async function seedFile(dataRoot,key){
  let current=dataRoot;
  for(const part of key.split('/')){
    current=path.join(current,part);
    let stat;try{stat=await fs.lstat(current);}catch(error){if(error?.code==='ENOENT')return null;throw error;}
    need(!stat.isSymbolicLink(),'seed_symlink');
    if(current!==path.join(dataRoot,key))need(stat.isDirectory(),'seed_directory');
    else need(stat.isFile()&&stat.size<=MAX_SEED_BYTES,'seed_file');
  }
  need(await fs.realpath(current)===current,'seed_path');
  const bytes=await fs.readFile(current);need(bytes.length<=MAX_SEED_BYTES,'seed_file');
  try{JSON.parse(bytes.toString('utf8'));}catch{need(false,'seed_json');}
  return {bytes,sha256:hash(bytes),etag:'"'+hash(bytes)+'"'};
}

function validReadSignature(request,origin){
  const headers=request.headers,authorization=headers.authorization;
  if(typeof authorization!=='string'||headers.host!==new URL(origin).host
    ||headers['x-amz-content-sha256']!==EMPTY_HASH||typeof headers['x-amz-date']!=='string'
    ||!/^\d{8}T\d{6}Z$/.test(headers['x-amz-date']))return false;
  const match=authorization.match(/^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request, SignedHeaders=([a-z0-9;-]+), Signature=([a-f0-9]{64})$/);
  if(!match||match[1]!==ACCESS||match[2]!==headers['x-amz-date'].slice(0,8)||match[3]!==REGION)return false;
  const names=match[4].split(';'),permitted=new Set(['host','x-amz-content-sha256','x-amz-date','if-none-match']);
  if(names.length!==new Set(names).size||names.join(';')!==[...names].sort().join(';')
    ||!['host','x-amz-content-sha256','x-amz-date'].every(name=>names.includes(name))
    ||names.some(name=>!permitted.has(name)||typeof headers[name]!=='string'))return false;
  const canonicalHeaders=names.map(name=>name+':'+headers[name].trim()+'\n').join('');
  const canonical=[request.method,request.url,'',canonicalHeaders,match[4],EMPTY_HASH].join('\n');
  const scope=match[2]+'/'+REGION+'/s3/aws4_request';
  const signingKey=hmac(hmac(hmac(hmac('AWS4'+SECRET,match[2]),REGION),'s3'),'aws4_request');
  const expected=createHmac('sha256',signingKey).update(['AWS4-HMAC-SHA256',headers['x-amz-date'],scope,hash(canonical)].join('\n')).digest();
  return timingSafeEqual(expected,Buffer.from(match[5],'hex'));
}

export async function createGreenProductionObjectStore({dataRoot}){
  need(typeof dataRoot==='string'&&path.isAbsolute(dataRoot),'data_root');
  dataRoot=path.resolve(dataRoot);need(await fs.realpath(dataRoot)===dataRoot,'data_root');
  const {days,keys}=publicReadKeys(),allowed=new Set(keys);need(allowed.size===keys.length,'duplicate_key');
  const seeds=new Map();
  for(const key of keys)seeds.set(key,await seedFile(dataRoot,key));
  const log=[],counts={requests:0,get:0,head:0,found:0,missing:0,notModified:0,refused:0,mutationAttempts:0,omitted:0};
  let origin,closed=false,firstFailure=null;
  const record=(request,key,result,status)=>{
    const row={method:['GET','HEAD','PUT','POST','DELETE','PATCH','OPTIONS'].includes(request.method)?request.method:'other',
      keySha256:typeof key==='string'?hash(key):null,result,status};
    if(log.length<MAX_LOG)log.push(row);else counts.omitted++;
  };
  const refuse=(request,response,code,status,key)=>{
    counts.refused++;firstFailure??=code;
    record(request,key,code,status);request.resume();
    response.writeHead(status,{'content-type':'application/xml','cache-control':'no-store','connection':'close'});
    response.end('<Error><Code>FixtureReadRefused</Code></Error>');
  };
  const server=http.createServer({maxHeaderSize:8192,requestTimeout:10000,headersTimeout:10000},(request,response)=>{
    counts.requests++;
    if(!['GET','HEAD'].includes(request.method)){
      if(['PUT','POST','DELETE','PATCH'].includes(request.method))counts.mutationAttempts++;
      refuse(request,response,'method',405,null);return;
    }
    counts[request.method==='GET'?'get':'head']++;
    const base='/'+BUCKET+'/'+PREFIX+'/';let key=null;
    if(typeof request.url!=='string'||request.url.length>1024||request.url.includes('?')||request.url.includes('#')||!request.url.startsWith(base)){
      refuse(request,response,'path',403,null);return;
    }
    try{key=decodeURIComponent(request.url.slice(base.length));}catch{refuse(request,response,'path',403,null);return;}
    if(!allowed.has(key)||request.url!==base+encodeKey(key)||request.headers['transfer-encoding']
      ||request.headers['content-length']&&request.headers['content-length']!=='0'){
      refuse(request,response,'scope',403,key);return;
    }
    if(!validReadSignature(request,origin)){refuse(request,response,'signature',403,key);return;}
    const seed=seeds.get(key);
    if(seed===null){
      counts.missing++;record(request,key,'missing',404);
      response.writeHead(404,{'content-type':'application/xml','cache-control':'no-store'});
      response.end(request.method==='HEAD'?undefined:'<Error><Code>NoSuchKey</Code></Error>');return;
    }
    if(request.headers['if-none-match']===seed.etag){
      counts.notModified++;record(request,key,'not_modified',304);response.writeHead(304,{etag:seed.etag});response.end();return;
    }
    counts.found++;record(request,key,'found',200);
    response.writeHead(200,{'content-type':'application/json','content-length':String(seed.bytes.length),etag:seed.etag,'cache-control':'no-store'});
    response.end(request.method==='HEAD'?undefined:seed.bytes);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const address=server.address();need(address&&typeof address==='object'&&address.address==='127.0.0.1','listen');
  origin='http://127.0.0.1:'+address.port;
  return {
    environment:Object.freeze({JSON_STORAGE_DRIVER:'object',YC_OBJECT_STORAGE_ENDPOINT:origin,YC_OBJECT_STORAGE_REGION:REGION,
      YC_OBJECT_STORAGE_BUCKET:BUCKET,YC_OBJECT_STORAGE_PREFIX:PREFIX,YC_OBJECT_STORAGE_ACCESS_KEY_ID:ACCESS,YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:SECRET}),
    assertClean(){need(firstFailure===null,'refused');},
    async assertUnchanged(){
      for(const key of keys){const now=await seedFile(dataRoot,key),prior=seeds.get(key);need(now?.sha256===prior?.sha256,'seed_changed');}
    },
    snapshot(){return {version:1,kind:'green-production-loopback-object-store-v1',serverNetwork:'127.0.0.1_only',
      readOnly:true,productionStorageAuthority:false,closed,firstFailure,policyDays:days.slice(),counts:{...counts},requests:log.map(row=>({...row})),
      seeds:keys.map(key=>({keySha256:hash(key),present:seeds.get(key)!==null,
        bytes:seeds.get(key)?.bytes.length??null,sha256:seeds.get(key)?.sha256??null}))};},
    async close(){if(closed)return;closed=true;await new Promise((resolve,reject)=>{server.close(error=>error?reject(error):resolve());server.closeAllConnections();});}
  };
}
