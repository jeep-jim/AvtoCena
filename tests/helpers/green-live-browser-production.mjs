// Fixture-only production build evidence and one synthetic read-only setting.
// No application process, provider, production storage or remote writes.
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createHash} from 'node:crypto';

const need=(value,code)=>{if(!value)throw Error('green_live_browser_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');

export function checkedGreenBrowserMode(value){
  const mode=value===undefined?'development':value;
  need(mode==='development'||mode==='production','mode');return mode;
}

/** Mutually exclusive logical request classes. Static means Next's actual
 * /_next/static path; response bodies are neither inspected nor replaced. */
export function greenBrowserRequestClass({url,resourceType='other',headers={}}){
  const parsed=new URL(url);need(parsed.origin==='https://avtocena.com','request_class_origin');
  if(parsed.pathname.startsWith('/api/'))return 'api';
  if(parsed.pathname.startsWith('/_next/static/'))return 'static';
  if(parsed.searchParams.has('_rsc')||headers.rsc==='1')return 'rsc';
  return resourceType==='document'?'document':'other';
}

/** Use the application's ordinary object driver in production mode. Only the
 * anonymous layout's exact synthetic setting exists; an unknown read remains
 * a recorded diagnostic failure even if application code catches the 403. */
export async function startGreenProductionStorageFixture(){
  const key='settings/public-features.json',bucket='green-fixture';
  const body=Buffer.from(JSON.stringify({version:0,affiliatesEnabled:true,knowledgeEnabled:false,partnersEnabled:false})+'\n');
  const etag='"'+hash(body)+'"';
  const state={kind:'green-production-object-fixture-v1',driver:'object',network:'loopback_only',
    keys:[key],objectSha256:hash(body),requests:0,get:0,head:0,notModified:0,
    deniedMethods:0,unexpectedReads:0,invalidAuthentication:0,writes:0,unexpectedKeySha256:[]};
  let origin;
  const server=http.createServer((request,response)=>{
    state.requests++;
    const refuse=()=>{request.resume();response.writeHead(403,{'content-type':'application/xml'});response.end('<Error><Code>AccessDenied</Code></Error>');};
    if(!['GET','HEAD'].includes(request.method)){state.deniedMethods++;refuse();return;}
    const url=new URL(request.url,origin);
    if(url.origin!==origin||url.pathname!=='/'+bucket+'/'+key||url.search){
      state.unexpectedReads++;const digest=hash(url.pathname+url.search);
      if(!state.unexpectedKeySha256.includes(digest))state.unexpectedKeySha256.push(digest);
      refuse();return;
    }
    if(typeof request.headers.authorization!=='string'
      ||!request.headers.authorization.startsWith('AWS4-HMAC-SHA256 Credential=synthetic-green/')){
      state.invalidAuthentication++;refuse();return;
    }
    state[request.method==='GET'?'get':'head']++;
    if(request.headers['if-none-match']===etag){state.notModified++;response.writeHead(304,{etag});response.end();return;}
    response.writeHead(200,{'content-type':'application/json; charset=utf-8','content-length':String(body.length),etag});
    response.end(request.method==='HEAD'?undefined:body);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  origin='http://127.0.0.1:'+server.address().port;
  return {
    environment:{JSON_STORAGE_DRIVER:'object',YC_OBJECT_STORAGE_ENDPOINT:origin,YC_OBJECT_STORAGE_REGION:'fixture-local',
      YC_OBJECT_STORAGE_BUCKET:bucket,YC_OBJECT_STORAGE_PREFIX:'',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-green',
      YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-green-secret'},
    snapshot:()=>structuredClone(state),
    assertClean(){need(state.deniedMethods===0&&state.unexpectedReads===0&&state.invalidAuthentication===0&&state.writes===0,'storage_fixture_scope');},
    async close(){server.closeAllConnections();await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
  };
}

async function fileRecord(root,relative){
  const file=path.join(root,relative),stat=await fs.lstat(file);
  need(stat.isFile()&&!stat.isSymbolicLink(),'build_file');
  const digest=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(file)){bytes+=chunk.length;digest.update(chunk);}
  need(bytes===stat.size,'build_file_changed');
  return {path:relative,bytes,sha256:digest.digest('hex')};
}
async function inventory(root,relative){
  const directory=path.join(root,relative),stat=await fs.lstat(directory);
  need(stat.isDirectory()&&!stat.isSymbolicLink(),'build_directory');
  const records=[];
  for(const item of (await fs.readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
    const name=relative+'/'+item.name;
    if(item.isDirectory())records.push(...await inventory(root,name));
    else records.push(await fileRecord(root,name));
  }
  return records;
}

/** npm's existing workspace link may resolve into the controller checkout.
 * Verify every exact-runtime tracked engine file before sharing that link. */
export async function verifyGreenSharedEngine({runtime,installedRoot,trackedFiles}){
  const prefix='packages/engine/';
  need(Array.isArray(trackedFiles)&&trackedFiles.length>0&&new Set(trackedFiles).size===trackedFiles.length
    &&trackedFiles.includes(prefix+'package.json')&&trackedFiles.includes(prefix+'src/index.ts')
    &&trackedFiles.every(name=>typeof name==='string'&&name.startsWith(prefix)&&name.length>prefix.length
      &&!name.includes('\\')&&!name.split('/').includes('..')),'engine_dependency_files');
  const records=[];
  for(const name of [...trackedFiles].sort()){
    const [expected,actual]=await Promise.all([fileRecord(runtime,name),fileRecord(installedRoot,name.slice(prefix.length))]);
    need(expected.bytes===actual.bytes&&expected.sha256===actual.sha256,'engine_dependency_mismatch');records.push(expected);
  }
  return {name:'@avtocena/engine',trackedFiles:records.length,sourceInventorySha256:hash(JSON.stringify(records))};
}

/** Fingerprint actual Next build metadata, compiled server files and static
 * assets. A missing directory, symlink, changed file or incomplete build is an
 * error, never a zero-file successful build. Cache/trace/standalone copies are
 * excluded: next start executes this server tree and serves these static bytes. */
export async function readGreenProductionBuildFingerprint(runtime){
  const root=path.join(runtime,'apps/web/.next'),stat=await fs.lstat(root);
  need(stat.isDirectory()&&!stat.isSymbolicLink(),'build_directory');
  const idStat=await fs.lstat(path.join(root,'BUILD_ID'));
  need(idStat.isFile()&&!idStat.isSymbolicLink(),'build_file');
  const buildIdRaw=await fs.readFile(path.join(root,'BUILD_ID'));
  const buildId=buildIdRaw.toString('utf8').trim();
  need(/^[A-Za-z0-9_-]{1,128}$/.test(buildId),'build_id');
  const manifests=await Promise.all(['BUILD_ID','build-manifest.json','app-build-manifest.json',
    'routes-manifest.json','required-server-files.json'].map(name=>fileRecord(root,name)));
  const [server,assets]=await Promise.all([inventory(root,'server'),inventory(root,'static')]);
  need(server.length>0&&assets.length>0&&assets.some(row=>row.path.endsWith('.js')),'build_incomplete');
  const result={version:1,kind:'green-production-build-fingerprint-v1',buildId,
    manifestFiles:manifests.length,manifestSha256:hash(JSON.stringify(manifests)),
    serverFiles:server.length,serverBytes:server.reduce((sum,row)=>sum+row.bytes,0),serverInventorySha256:hash(JSON.stringify(server)),
    staticFiles:assets.length,staticBytes:assets.reduce((sum,row)=>sum+row.bytes,0),staticInventorySha256:hash(JSON.stringify(assets))};
  return {...result,fingerprintSha256:hash(JSON.stringify(result))};
}
