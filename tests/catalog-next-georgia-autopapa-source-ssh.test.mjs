import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {statSync,readFileSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {autoPapaSourceUrl,AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {GeorgiaAutoPapaSourceSshSession,createAutoPapaSshRequest,openGeorgiaAutoPapaSourceSsh} from '../scripts/catalog-next/georgia-autopapa-source-ssh.mjs';
import {sourceSession,sourceChild,frame,bodyMetadata} from './helpers/georgia-saved-source-fixtures.mjs';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const options={method:'GET',headers:AUTOPAPA_HEADERS,redirect:'manual',credentials:'omit',cache:'no-store'};
test('fixed page request adapter preserves raw bytes and binds each next command to exact previous metadata/body',async()=>{
  const bodies=[Buffer.from([255,0,10,13,123]),Buffer.from('PRIVATE_RAW')],f=await sourceSession({htmls:bodies.map(body=>({body,status:200}))});
  const request=createAutoPapaSshRequest(f.session);
  for(let page=1;page<=2;page++){const response=await request(autoPapaSourceUrl(page),options);assert.deepEqual(await response.arrayBuffer(),bodies[page-1]);}
  const first=bodyMetadata(1,bodies[0]);assert.deepEqual(f.commands[1].params,{pageNumber:2,previousBodySha256:first.bodySha256,previousMetadataSha256:hash(JSON.stringify(first)+'\n')});
  await f.session.close();assert.deepEqual(f.commands.map(row=>row.method),['getPage','getPage','close']);assert.doesNotMatch(JSON.stringify(f.commands),/PRIVATE_|https:/);
});
test('caller cannot choose foreign source URL, year2020, gaps, cookies/auth or automatic redirects',async()=>{
  let calls=0;for(const [url,changes]of[[autoPapaSourceUrl(2),{}],[autoPapaSourceUrl(1).replace('2015','2020'),{}],
    ['https://myauto.ge/en/main',{}],[autoPapaSourceUrl(1),{redirect:'follow'}],[autoPapaSourceUrl(1),{credentials:'include'}],
    [autoPapaSourceUrl(1),{headers:{...AUTOPAPA_HEADERS,cookie:'PRIVATE'}}],[autoPapaSourceUrl(1),{headers:{...AUTOPAPA_HEADERS,authorization:'PRIVATE'}}]]) {
    const request=createAutoPapaSshRequest({call:async()=>{calls++;assert.fail();}});await assert.rejects(request(url,{...options,...changes}),/request_scope|request_headers/);
  }assert.equal(calls,0);
});
test('301/403/429 and uncertain failed GET cannot authorize the next source request',async()=>{
  for(const spec of [{status:301,body:'PRIVATE_301'},{status:403,body:'PRIVATE_403'},{status:429,body:'PRIVATE_429'},{failed:true}]) {
    const f=await sourceSession({htmls:[spec]}),request=createAutoPapaSshRequest(f.session);
    if(spec.failed)await assert.rejects(request(autoPapaSourceUrl(1),options),/request_failed/);else assert.equal((await request(autoPapaSourceUrl(1),options)).status,spec.status);
    await assert.rejects(request(autoPapaSourceUrl(2),options),/binding|source_failed/);assert.equal(f.commands.length,1);await f.session.close();
  }
});
test('malformed metadata, wrong page/digest, trailing or truncated frames never expose body bytes',async()=>{
  for(const mode of ['page','digest','url','extra','truncated','private_error']) {
    const f=sourceChild((command,child)=>{
      if(mode==='private_error'){child.stdout.write(frame({id:command.id,ok:false,error:'PRIVATE_ERROR'}));return;}
      const body=Buffer.from('PRIVATE_RAW'),row=bodyMetadata(1,body);if(mode==='page')row.pageNumber=2;
      if(mode==='digest')row.bodySha256='0'.repeat(64);if(mode==='url')row.requestUrl='https://evil.invalid';
      child.stdout.write(frame({id:command.id,ok:true,result:row},mode==='extra'?Buffer.concat([body,Buffer.from('x')]):mode==='truncated'?body.subarray(0,2):body));
      if(mode==='truncated')child.emit('close',1);
    }),session=new GeorgiaAutoPapaSourceSshSession(f.child);
    f.child.stdout.write(frame({version:1,kind:'georgia-autopapa-source-host-ready-v1'}));await session.ready;
    await assert.rejects(createAutoPapaSshRequest(session)(autoPapaSourceUrl(1),options),error=>{assert.match(error.message,/^georgia_autopapa_ssh_/);assert.doesNotMatch(error.message,/PRIVATE_/);return true;});
    assert.equal(f.commands.length,1);
  }
});
test('Python and controller agree on fixed2015 query/headers and exact metadata digest',async()=>{
  const code="import runpy,json;v=runpy.run_path('scripts/catalog-next/georgia-autopapa-source-host.py');print(json.dumps({'url':'https://'+v['HOST']+v['QUERY_PREFIX']+'1','headers':v['HEADERS']}))";
  const value=JSON.parse((await execute('python3',['-I','-B','-c',code])).stdout);assert.equal(value.url,autoPapaSourceUrl(1));assert.deepEqual(value.headers,AUTOPAPA_HEADERS);
});
test('SSH uses exact new Python bytes and existing host pin, never copies credentials to command/environment/output',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'autopapa-source-ssh-test-'));
  try {
    const root=path.join(directory,'repo'),work=path.join(directory,'work');await fs.mkdir(work);
    await fs.mkdir(path.join(root,'docs/operations'),{recursive:true});await fs.mkdir(path.join(root,'scripts/catalog-next'),{recursive:true});
    await fs.copyFile('docs/operations/regcloud-staging-known-hosts',path.join(root,'docs/operations/regcloud-staging-known-hosts'));
    const program=await fs.readFile('scripts/catalog-next/georgia-autopapa-source-host.py');await fs.writeFile(path.join(root,'scripts/catalog-next/georgia-autopapa-source-host.py'),program);
    const f=sourceChild((command,child)=>child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedPages:0}})),{program:true});
    const session=await openGeorgiaAutoPapaSourceSsh({root,directory:work,privateKey:'PRIVATE_KEY',spawnImpl:(command,args,settings)=>{
      assert.equal(command,'/usr/bin/ssh');assert.equal(args.at(-2),'root@151.248.113.177');assert.ok(args.includes('StrictHostKeyChecking=yes'));
      assert.ok(args.includes('ClearAllForwardings=yes'));assert.ok(args.includes('ForwardAgent=no'));assert.ok(args.at(-1).includes(hash(program)));
      assert.deepEqual(settings.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});const key=args[args.indexOf('-i')+1];assert.equal(statSync(key).mode&0o777,0o600);
      assert.equal(readFileSync(key,'utf8'),'PRIVATE_KEY\n');assert.doesNotMatch(JSON.stringify([args,settings]),/PRIVATE_KEY/);return f.child;
    }});
    assert.deepEqual(f.inputs[0],program);assert.deepEqual(await fs.readdir(work),[]);await session.close();
    await fs.appendFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),'changed');
    await assert.rejects(openGeorgiaAutoPapaSourceSsh({root,directory:work,privateKey:'PRIVATE',spawnImpl:()=>assert.fail()}),/host_pin/);
  }finally{await fs.rm(directory,{recursive:true,force:true});}
});
