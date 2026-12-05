import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync,statSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {Writable,PassThrough} from 'node:stream';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {MYAUTO_ORIGINAL_URL,GeorgiaMyAutoRedirectSshSession,openGeorgiaMyAutoRedirectSsh,myAutoMetadataSha256,classifyMyAutoRedirect}
  from '../scripts/catalog-next/georgia-myauto-redirect-ssh.mjs';
import {GEORGIA_OBSERVATION_SOURCES} from '../scripts/catalog-next/georgia-source-observation.mjs';

const execute=promisify(execFile),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const frame=(value,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(value)+'\n'),body]);
const ready={version:1,kind:'georgia-myauto-redirect-host-ready-v1'};
const metadata=(sequence=1,body=Buffer.from('PRIVATE_RAW'),changes={})=>({sourceId:'myauto_georgia_list',sequence,
  requestUrl:sequence===1?MYAUTO_ORIGINAL_URL:'https://myauto.ge/en',httpStatus:sequence===1?301:200,contentType:'text/html',
  locations:sequence===1?['https://myauto.ge/en']:[],bodyBytes:body.length,bodySha256:hash(body),...changes});
function childFixture(handler,program=false) {
  const child=new EventEmitter(),commands=[],inputs=[];let first=true;
  child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>queueMicrotask(()=>child.emit('close',1));
  child.stdin=new Writable({write(bytes,encoding,callback){inputs.push(Buffer.from(bytes));callback();queueMicrotask(()=>{
    if(program&&first){first=false;child.stdout.write(frame(ready));return;}
    const command=JSON.parse(bytes);commands.push(command);handler(command,child);
  });},final(callback){callback();queueMicrotask(()=>child.emit('close',0));}});
  return {child,commands,inputs};
}
async function sessionFixture(handler) {const f=childFixture(handler),session=new GeorgiaMyAutoRedirectSshSession(f.child);
  f.child.stdout.write(frame(ready));await session.ready;return {...f,session};}
const params=value=>({initialBodySha256:value.bodySha256,initialMetadataSha256:myAutoMetadataSha256(value)});

test('two digest-bound binary responses preserve private Location and raw bytes through chunk boundaries, no URL argument',async()=>{
  const body=Buffer.from([255,0,10,13,123,125]),first=metadata(1,body),second=metadata(2,body);
  const f=await sessionFixture((command,child)=>{
    if(command.method==='close'){child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedSteps:['initial','follow']}}));return;}
    const row=command.method==='initial'?first:second,bytes=frame({id:command.id,ok:true,result:row},body);
    for(let i=0;i<bytes.length;i+=3)child.stdout.write(bytes.subarray(i,i+3));
  });
  const response=await f.session.call('initial');assert.deepEqual(response.body,body);
  assert.deepEqual(response.locations,['https://myauto.ge/en']);
  const followed=await f.session.call('follow',params(first));assert.deepEqual(followed.body,body);
  await assert.rejects(f.session.call('follow',params(first)),/follow_state/);await assert.rejects(f.session.call('initial'),/initial_scope/);
  await f.session.close();assert.deepEqual(f.commands.map(row=>row.method),['initial','follow','close']);
  assert.deepEqual(f.commands[1].params,params(first));assert.doesNotMatch(JSON.stringify(f.commands),/myauto\.ge|PRIVATE/);
});
test('refusals and unsupported or secret-bearing Location values cannot issue a second request',async()=>{
  for(const changes of [{httpStatus:403},{locations:[]},{locations:['/en','/ru']},{locations:['/en?token=PRIVATE']},
    {locations:['https://foreign.invalid/en']},{locations:['/en/login']},{locations:[MYAUTO_ORIGINAL_URL]}]) {
    const row=metadata(1,Buffer.alloc(0),changes),f=await sessionFixture((command,child)=>child.stdout.write(frame({id:command.id,ok:true,result:row})));
    await f.session.call('initial');assert.equal(classifyMyAutoRedirect(row).allowed,false);
    await assert.rejects(f.session.call('follow',params(row)),/redirect_rejected/);assert.equal(f.commands.length,1);f.session.abort();
  }
});
test('changed digests, caller URL, unexpected step/request URL, corrupt bodies and private errors are rejected',async()=>{
  for(const mode of ['digest','step','url','extra','private_error','caller_url','changed_pin']) {
    const body=Buffer.from('PRIVATE_RAW'),row=metadata(1,body),f=await sessionFixture((command,child)=>{
      if(mode==='private_error'){child.stdout.write(frame({id:command.id,ok:false,error:'PRIVATE_ERROR'}));return;}
      const altered={...row};if(mode==='digest')altered.bodySha256='0'.repeat(64);if(mode==='step')altered.sequence=2;
      if(mode==='url')altered.requestUrl='https://foreign.invalid';
      child.stdout.write(frame({id:command.id,ok:true,result:altered},mode==='extra'?Buffer.concat([body,Buffer.from('extra')]):body));
    });
    if(['caller_url','changed_pin'].includes(mode)) {
      await f.session.call('initial');await assert.rejects(f.session.call('follow',mode==='caller_url'?{...params(row),url:'https://foreign.invalid'}:
        {...params(row),initialMetadataSha256:'0'.repeat(64)}),/follow_/);f.session.abort();
    } else await assert.rejects(f.session.call('initial'),error=>{assert.match(error.message,/^georgia_myauto_ssh_/);assert.doesNotMatch(error.message,/PRIVATE/);return true;});
    assert.equal(f.commands.length,1);
  }
});
test('JS and exact Python host agree on canonical navigation, original headers and ASCII metadata digest',async()=>{
  const locations=['https://myauto.ge/en','/en','//myauto.ge/en/','https://myauto.ge','en','https:en','https:/myauto.ge/en',
    'https://myauto.ge:443/en','https://MYAUTO.ge/en','/en?token=PRIVATE','/en#PRIVATE','/en/%2f','/en/../ru','/en/login','/cdn-cgi/challenge',
    '/en/authentication','/en/authenticate','/en/sign_in','/en/sign-up','/en/register','/en/PRIVATE_UNKNOWN_PATH','/en/main/',
    'https://api2.myauto.ge/en/products','http://myauto.ge/en',MYAUTO_ORIGINAL_URL];
  const code=`import json,runpy,hashlib\nv=runpy.run_path('scripts/catalog-next/georgia-myauto-redirect-host.py')\nlocations=${JSON.stringify(locations)}\nrows=[]\nfor location in locations:\n try: rows.append(v['redirect_target'](301,location))\n except v['RedirectError']: rows.append(None)\nprint(json.dumps({'rows':rows,'headers':v['HEADERS'],'original':v['ORIGINAL_URL']}))`;
  const {stdout}=await execute('python3',['-I','-B','-c',code]),actual=JSON.parse(stdout);
  assert.deepEqual(actual.headers,GEORGIA_OBSERVATION_SOURCES[0].headers);assert.equal(actual.original,MYAUTO_ORIGINAL_URL);
  assert.deepEqual(actual.rows,locations.map(location=>classifyMyAutoRedirect(metadata(1,Buffer.alloc(0),{locations:[location]})).url));
  const row=metadata(),sha=(await execute('python3',['-I','-B','-c',`import hashlib,json;v=json.loads(${JSON.stringify(JSON.stringify(row))});print(hashlib.sha256((json.dumps(v,separators=(',',':'))+'\\n').encode('ascii')).hexdigest())`])).stdout.trim();
  assert.equal(myAutoMetadataSha256(row),sha);
});
test('SSH pins accepted host, streams exact new Python program in isolated environment and removes key',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-redirect-ssh-test-'));
  try {
    const root=path.join(directory,'repo'),work=path.join(directory,'work');await fs.mkdir(work);
    await fs.mkdir(path.join(root,'docs/operations'),{recursive:true});await fs.mkdir(path.join(root,'scripts/catalog-next'),{recursive:true});
    await fs.copyFile('docs/operations/regcloud-staging-known-hosts',path.join(root,'docs/operations/regcloud-staging-known-hosts'));
    const program=await fs.readFile('scripts/catalog-next/georgia-myauto-redirect-host.py');await fs.writeFile(path.join(root,'scripts/catalog-next/georgia-myauto-redirect-host.py'),program);
    const f=childFixture((command,child)=>child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedSteps:[]}})),true);
    const session=await openGeorgiaMyAutoRedirectSsh({root,directory:work,privateKey:'PRIVATE_KEY',spawnImpl:(command,args,settings)=>{
      assert.equal(command,'/usr/bin/ssh');assert.equal(args.at(-2),'root@151.248.113.177');
      assert.ok(args.includes('StrictHostKeyChecking=yes'));assert.ok(args.includes('ClearAllForwardings=yes'));assert.ok(args.includes('ForwardAgent=no'));
      assert.match(args.at(-1),/^\/usr\/bin\/env -i PATH=\/usr\/bin:\/bin \/usr\/bin\/python3 -I -B -c /);assert.ok(args.at(-1).includes(hash(program)));
      assert.deepEqual(settings.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});const key=args[args.indexOf('-i')+1];
      assert.equal(statSync(key).mode&0o777,0o600);assert.equal(readFileSync(key,'utf8'),'PRIVATE_KEY\n');return f.child;
    }});
    assert.deepEqual(f.inputs[0],program);assert.deepEqual(await fs.readdir(work),[]);await session.close();
    await fs.appendFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),'changed');
    await assert.rejects(openGeorgiaMyAutoRedirectSsh({root,directory:work,privateKey:'PRIVATE_KEY',spawnImpl:()=>assert.fail()}),/host_pin/);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});
