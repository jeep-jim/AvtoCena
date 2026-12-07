import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {TARGET_IDENTITY,GENERATION_PREFIX,MARKER,OPERATION,WORKFLOW,MAX_TOTAL_GETS,EXPECTED_RECORDS,
  createGeorgiaGalleryProbeGetFence,projectGeorgiaFailedGalleryPart,inspectGeorgiaFailedGallery,
  verifyGeorgiaGalleryProbeInvocation,georgiaGalleryProbeMain} from '../scripts/catalog-next/inspect-georgia-gallery-47732495393.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex'),CANARY='PRIVATE_CONTACT_CANARY';
const BASE='https://s3.regru.cloud/avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/';
const PHYSICAL='/avtocena-staging-8120751/'+PREFIX,PART=GENERATION_PREFIX+'files/GALLERY_SOURCE.ndjson/';
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:PREFIX,
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'offline-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:CANARY};
const at='2026-12-07T02:00:10.000Z',clock=()=>Date.parse(at)+60000;
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
function record(index,status=403,html='<html><title>Access denied</title>'+CANARY+'</html>'){
  const sourceOfferId=String(900410+index),sourceUrl='https://autopapa.ge/en/usd/fixture/model/'+sourceOfferId,raw=Buffer.from(html);
  return {version:1,sourceOfferId,offerId:hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24),sourceUrl,observedAt:at,
    responseUrl:sourceUrl,httpStatus:status,contentType:'text/html; charset=utf-8',body:{bytes:raw.length,sha256:hash(raw),base64:raw.toString('base64')}};
}
const rawBytes=rows=>Buffer.from(rows.map(row=>JSON.stringify(row)+'\n').join(''));
const journal=()=>[record(0),record(1,429),record(2,503,'x'.repeat(189)),record(3,200,'<html><title>Car</title><script src="recaptcha/api.js"></script>'+CANARY+'</html>')];
function transport({rows=journal(),encoding='gzip',extraKey,empty=false,truncated=false,objectAcl='owner',bucketAcl='owner',missing=false,
  changedEtag=false,changedBody=false,partBytes,wrongKeyDigest=false}={}){
  const raw=rawBytes(rows),bytes=partBytes??(encoding==='gzip'?gzipSync(raw,{level:6}):raw);
  const key=PART+'0-'+(wrongKeyDigest?'f'.repeat(64):hash(bytes)),calls=[];
  const listed=empty?[]:[{key,data:bytes},...(extraKey?[{key:extraKey,data:Buffer.from(CANARY)}]:[])];
  const fetcher=async(url,init)=>{
    const target=new URL(url),relative=target.pathname.startsWith(PHYSICAL)?target.pathname.slice(PHYSICAL.length):null;
    calls.push({method:init.method,key:relative,query:[...target.searchParams]});
    assert.equal(target.origin,'https://s3.regru.cloud');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
    assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);
    if(target.searchParams.has('acl'))return new Response(missing&&relative!==null?'missing':acl(relative===null?bucketAcl:objectAcl),{status:missing&&relative!==null?404:200});
    if(target.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    if(target.searchParams.has('list-type')){
      assert.equal(target.searchParams.get('prefix'),PREFIX+GENERATION_PREFIX);assert.equal(target.searchParams.get('max-keys'),'1000');
      assert.equal(target.searchParams.has('continuation-token'),false);
      return new Response('<ListBucketResult><Name>avtocena-staging-8120751</Name><Prefix>'+encodeURIComponent(PREFIX+GENERATION_PREFIX)
        +'</Prefix><MaxKeys>1000</MaxKeys><EncodingType>url</EncodingType><KeyCount>'+listed.length+'</KeyCount><IsTruncated>'+truncated+'</IsTruncated>'
        +listed.map(row=>'<Contents><Key>'+encodeURIComponent(PREFIX+row.key)+'</Key><Size>'+row.data.length+'</Size><ETag>&quot;offline-etag&quot;</ETag><LastModified>'+at+'</LastModified><Type>Normal</Type></Contents>').join('')
        +(truncated?'<NextContinuationToken>private-cursor</NextContinuationToken>':'')+'</ListBucketResult>');
    }
    assert.equal(relative,key);return new Response(missing?'missing':changedBody?Buffer.concat([bytes,Buffer.from('x')]):bytes,
      {status:missing?404:200,headers:{etag:changedEtag?'"changed"':'"offline-etag"'}});
  };
  return {fetcher,calls,key,bytes,raw};
}

test('the exact failed native owner is fixed and successful inspection is five private GETs without raw output',async()=>{
  assert.deepEqual(TARGET_IDENTITY,{runId:'47732495393',attempt:'1',revision:'ec3482be5da9ad56c34739e313efa7a776393051'});
  assert.equal(EXPECTED_RECORDS,4);assert.equal(MAX_TOTAL_GETS,5);
  const f=transport(),result=await inspectGeorgiaFailedGallery({environment,fetcher:f.fetcher,clock});
  assert.equal(result.completed,true,result.failure?.errorCode);assert.equal(result.partVerified,true);assert.equal(result.privateBucketVerified,true);
  assert.equal(result.requests.totalGets,5);assert.equal(result.requests.listGets,1);assert.equal(result.requests.objectGets,1);
  assert.equal(result.scope.listMaxKeys,1000);assert.equal(result.scope.maximumListPages,1);
  assert.deepEqual(result.part.records.map(row=>row.httpStatus),[403,429,503,200]);
  assert.deepEqual(result.part.records.map(row=>row.classification),['challenge_markup','challenge_markup','http_other','http_success_unclassified']);
  assert.equal(result.part.records[2].knownQueueResponse,false,'189 bytes alone are not the established queue response');
  assert.deepEqual(result.part.records[3].challengeMarkers,{cloudflareChallenge:false,challengeTitle:false});
  assert.equal(result.part.encoded.sha256,hash(f.bytes));assert.equal(result.part.raw.sha256,hash(f.raw));
  assert.equal(result.part.encoded.encoding,'gzip');assert.equal(result.scope.publicationAuthority,false);
  const text=JSON.stringify(result);for(const forbidden of [CANARY,'autopapa.ge','sourceOfferId','sourceUrl','base64','offline-key','private-cursor'])assert.equal(text.includes(forbidden),false,forbidden);
  assert.equal(f.calls.every(row=>row.method==='GET'),true);
});

test('identity encoding and transport-only records remain explicit and cannot become HTTP200 or empty success',()=>{
  const rows=journal(),transportOnly=rows[0];delete transportOnly.responseUrl;delete transportOnly.httpStatus;delete transportOnly.contentType;delete transportOnly.body;
  transportOnly.errorCode='gallery_transport_failed';const bytes=rawBytes(rows),result=projectGeorgiaFailedGalleryPart(bytes,hash(bytes));
  assert.equal(result.encoded.encoding,'identity');assert.equal(result.records.length,4);
  assert.deepEqual(result.records[0],{sequence:1,httpStatus:null,mediaType:null,bodyBytes:null,bodySha256:null,knownQueueResponse:false,
    challengeMarkers:null,classification:'transport_unverified'});
});

test('truncated pagination, extra objects and missing objects fail before a selected body can be trusted',async t=>{
  for(const [name,options,calls] of [['pagination',{truncated:true},3],['extra',{extraKey:GENERATION_PREFIX+'complete.json'},3],
    ['empty',{empty:true},3],['other_part',{extraKey:PART+'1-'+'a'.repeat(64)},3],['stable404',{missing:true},5]])await t.test(name,async()=>{
      const f=transport(options),result=await inspectGeorgiaFailedGallery({environment,fetcher:f.fetcher,clock});
      assert.equal(result.completed,false);assert.equal(result.partVerified,false);assert.equal(f.calls.length,calls);
      assert.equal(f.calls.some(row=>row.query.some(([key])=>key==='continuation-token')),false);
      assert.equal(result.part,undefined);
    });
});

test('private ACL, object version, length and encoded digest are independently checked',async t=>{
  for(const [name,options] of [['foreign_acl',{objectAcl:'foreign'}],['etag',{changedEtag:true}],['length',{changedBody:true}],
    ['encoded_sha',{wrongKeyDigest:true}],['bad_gzip',{partBytes:Buffer.from([0x1f,0x8b,0,1,2,3])}]])await t.test(name,async()=>{
      const f=transport(options),result=await inspectGeorgiaFailedGallery({environment,fetcher:f.fetcher,clock});
      assert.equal(result.completed,false);assert.equal(result.partVerified,false);assert.ok(result.failure);
      if(name==='foreign_acl')assert.equal(f.calls.length,4);
    });
});

test('body hashes, exact four records, native identities and unredirected response bindings cannot be fabricated',async t=>{
  for(const change of ['body_hash','body_base64','short','duplicate','url','redirect','retry','extra_field','truncated','bad_utf8'])await t.test(change,()=>{
    const rows=journal();let bytes;
    if(change==='body_hash')rows[0].body.sha256='f'.repeat(64);
    if(change==='body_base64')rows[0].body.base64+='=';
    if(change==='short')rows.pop();if(change==='duplicate')rows[1]=rows[0];
    if(change==='url')rows[0].sourceUrl='https://private.invalid/secret';
    if(change==='redirect')rows[0].responseUrl=rows[0].sourceUrl+'/other';
    if(change==='retry')rows[0].attempts=[];if(change==='extra_field')rows[0].private=CANARY;
    bytes=rawBytes(rows);if(change==='truncated')bytes=bytes.subarray(0,-1);if(change==='bad_utf8')bytes=Buffer.concat([Buffer.from([0xff]),bytes]);
    assert.throws(()=>projectGeorgiaFailedGalleryPart(bytes,hash(bytes)),/georgia_gallery_probe_/);
  });
});

test('the HTTP fence denies writes, other runs, raw source keys, continuation and repeated GETs before transport',async()=>{
  let calls=0;const fence=createGeorgiaGalleryProbeGetFence(async()=>{calls++;return new Response('ok');},{clock});
  const list=BASE+'?'+new URLSearchParams({'list-type':'2','max-keys':'1000','encoding-type':'url','prefix':PREFIX+GENERATION_PREFIX});
  const get={method:'GET',redirect:'error'};
  for(const [url,options] of [[list,{...get,method:'PUT'}],[list+'&continuation-token=bad',get],
    [list.replace('47732495393','47732495394'),get],[BASE+'/'+PREFIX+GENERATION_PREFIX+'complete.json',get],
    ['https://autopapa.ge/en/usd/search',get],[list,{...get,redirect:'follow'}]])await assert.rejects(fence.fetch(url,options));
  assert.equal(calls,0);await fence.fetch(list,get);assert.equal(calls,1);
  await assert.rejects(fence.fetch(list,get));assert.equal(calls,1);
  const key=PART+'0-'+'a'.repeat(64);fence.select({key});
  await assert.rejects(fence.fetch(BASE+'/'+PREFIX+key,{...get,body:'forbidden'}));assert.equal(calls,1);
  await fence.fetch(BASE+'/'+PREFIX+key,get);assert.equal(calls,2);
  await assert.rejects(fence.fetch(BASE+'/'+PREFIX+key,get));assert.equal(calls,2);
});

test('transient adapter retries cannot repeat an actual request or expose exception text',async()=>{
  let calls=0;const result=await inspectGeorgiaFailedGallery({environment,clock,fetcher:async()=>{
    calls++;throw Object.assign(Error(CANARY),{cause:{code:'ECONNRESET'}});
  }});
  assert.equal(calls,1);assert.equal(result.completed,false);assert.equal(JSON.stringify(result).includes(CANARY),false);
});

test('native marker uses exact parent and the workflow exports only its aggregate report after offline gates',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-gallery-marker-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root,encoding:'utf8'}).trim();
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});git('init','-q','--initial-branch=main');
  await fs.writeFile(path.join(root,'controller.txt'),'offline controller');git('add','--all');git('commit','-qm','controller');const parent=git('rev-parse','HEAD');
  await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:parent}));
  git('add','--all');git('commit','-qm','marker');const head=git('rev-parse','HEAD'),event=path.join(root,'event.json');
  await fs.writeFile(event,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'inspect',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,
    GITHUB_REF:'refs/heads/main',GITHUB_EVENT_PATH:event};
  assert.equal(verifyGeorgiaGalleryProbeInvocation({root,environment:env}).approvedSourceSha,parent);
  for(const patch of [{GITHUB_EVENT_NAME:'schedule'},{GITHUB_JOB:'prepare'},{GITHUB_RUN_ATTEMPT:'2'}])
    assert.throws(()=>verifyGeorgiaGalleryProbeInvocation({root,environment:{...env,...patch}}));
  const output=[];assert.equal(await georgiaGalleryProbeMain({root,environment:env,argv:['--verify'],fetcher:()=>assert.fail('no network'),output:value=>output.push(value)}),0);
  assert.equal(output[0].verified,true);
  await fs.writeFile(path.join(root,'controller.txt'),'changed');assert.throws(()=>verifyGeorgiaGalleryProbeInvocation({root,environment:env}));
  const workflow=await fs.readFile(new URL('../.github/workflows/inspect-georgia-gallery-47732495393.yml',import.meta.url),'utf8');
  assert.ok(workflow.indexOf('tests/catalog-next-inspect-georgia-gallery-47732495393.test.mjs')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert.ok(workflow.includes('path: georgia-gallery-47732495393-readonly.json'));assert.equal(workflow.includes('path: .'),false);
  assert.equal(workflow.includes('SSH_PRIVATE_KEY'),false);assert.equal(workflow.includes('workflow_dispatch'),false);
});
