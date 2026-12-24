import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {signRawGcS3Request,signImmutableS3FilePut} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl,nonGrantingPolicy} from './private-storage.mjs';

const host='s3.regru.cloud',bucket='/avtocena-staging-8120751',root=bucket+'/migration-staging/full-20261011/catalog/market-rebuild/v1/japan/aleado/source/';
const {YC_OBJECT_STORAGE_ACCESS_KEY_ID:accessKeyId,YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:secretAccessKey}=process.env;
const names=['auct_results_xml','auct_auctions_xml','auct_companies_xml','auct_models_xml','auct_colors_xml','auct_lots_xml_jp','stats_lots_full'].map(n=>n+'.sql.bz2');
const auth={host,accessKeyId,secretAccessKey,region:'us-east-1'};
function server(source,data={}){
 const input='settings='+JSON.stringify(data)+'\n'+
 `import hashlib, json, pathlib, os, ssl, http.client
base=pathlib.Path('/var/lib/avtocena-aleado')
snap=max(base.glob('snapshot-*'))
assert snap.parent==base and not snap.is_symlink() and (snap/'private-v1.sqlite').is_file()
def digest(p):
    assert p.parent==snap and not p.is_symlink() and p.is_file() and 0<p.stat().st_size<512*1024**2
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
`+source;
 return JSON.parse(execFileSync('ssh',['-i',process.env.SSH_FILE,'-o','BatchMode=yes','-o','ConnectTimeout=15','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile=docs/operations/regcloud-staging-known-hosts','root@151.248.113.177','python3 -'],{input,encoding:'utf8',timeout:240000,maxBuffer:16384,stdio:['pipe','pipe','pipe']}));
}
async function get(path,query={},method='GET'){
 const s=signRawGcS3Request({...auth,path,query,method,at:Date.now()});
 return fetch('https://'+host+s.canonicalPath+(s.canonicalQuery?'?'+s.canonicalQuery:''),{method,headers:s.headers,redirect:'error',signal:AbortSignal.timeout(30000)});
}
async function privacy(){
 const acl=await get(bucket,{acl:''});assert.equal(acl.status,200);
 const owner=privateOwnerAcl(await acl.text());
 const policy=await get(bucket,{policy:''});nonGrantingPolicy(policy.status,await policy.text());
 return owner;
}
async function main(){
 const owner=await privacy();
 const inventory=server('print(json.dumps([[digest(snap/n),(snap/n).stat().st_size] for n in settings]))',names);
 assert.equal(inventory.length,names.length);
 const jobs=inventory.map(([sha,size],i)=>{
  assert.match(sha,/^[a-f0-9]{64}$/);assert.ok(Number.isSafeInteger(size)&&size>0&&size<512*1024**2);
  const path=root+sha+'/'+names[i];
  const headers={'content-type':'application/octet-stream','if-none-match':'*','x-amz-acl':'private'};
  return {name:names[i],path,sha,size,headers:signImmutableS3FilePut({...auth,path,method:'PUT',at:Date.now(),headers,payloadSha256:sha}).headers,
    read:signRawGcS3Request({...auth,path,method:'GET',at:Date.now()}).headers};
 });
 const ok=server(`for j in settings:
    file=snap/j['name']
    assert digest(file)==j['sha']
    conn=http.client.HTTPSConnection('s3.regru.cloud',timeout=90)
    with file.open('rb') as f:
        conn.request('PUT',j['path'],body=f,headers={**j['headers'],'content-length':str(j['size'])})
        reply=conn.getresponse()
        assert reply.status in (200,201,412)
        reply.read(8192)
        conn.close()
    conn=http.client.HTTPSConnection('s3.regru.cloud',timeout=90)
    conn.request('GET',j['path'],headers=j['read'])
    reply=conn.getresponse()
    assert reply.status==200 and int(reply.getheader('Content-Length'))==j['size']
    assert hashlib.file_digest(reply,'sha256').hexdigest()==j['sha']
    conn.close()
print(json.dumps(len(settings)))`,jobs);
 assert.equal(ok,jobs.length);
 for(const j of jobs){
  const acl=await get(j.path,{acl:''});
  assert.equal(acl.status,200);assert.equal(privateOwnerAcl(await acl.text()),owner);
 }
 assert.equal(await privacy(),owner);
 console.log('aleado_private_verified',ok,jobs.reduce((n,j)=>n+j.size,0));
}
main().catch(e=>{console.error('aleado_archive_failed',e.name,String(e.stack).split('\n').filter(l=>l.startsWith('    at ')&&l.includes('aleado-archive.mjs')).map(l=>l.match(/mjs:(\d+)/)?.[1]));process.exitCode=1});
