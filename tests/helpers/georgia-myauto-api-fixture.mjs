import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {parserSourceRoot} from '../../scripts/catalog-next/parser-source-storage.mjs';
import {MYAUTO_API_OBSERVATION_SOURCE as SOURCE} from '../../scripts/catalog-next/georgia-myauto-api-observation.mjs';
import {MyAutoApiObservationSshSession} from '../../scripts/catalog-next/georgia-myauto-api-ssh.mjs';

// Deliberately synthetic structural response. It proves diagnostic handling,
// not an observed MyAuto endpoint schema, currency code or pagination field.
export const MYAUTO_API_BODY=JSON.stringify({data:{items:[
  {car_id:71352619,issueYear:2015,price:16921.25,currency:'USD',photos:['https://static.tnet.ge/PRIVATE_PHOTO.jpg'],title:'PRIVATE_TITLE'},
  {car_id:71352620,issueYear:null,price:null,currency:null,photos:[],title:'PRIVATE_UNKNOWN'}],
  meta:{current_page:1,last_page:319,per_page:30,total:9570}},
  next_url:'https://foreign.invalid/PRIVATE_NEXT',script:'globalThis.myAutoApiScriptRan=true'});
export const apiHash=value=>createHash('sha256').update(value).digest('hex');
export const API_TEST_IDENTITY={runId:'947',attempt:'1',revision:'a'.repeat(40)};

export function myAutoApiStorage(identity=API_TEST_IDENTITY) {
  const root=parserSourceRoot('georgia',identity),objects=new Map(),events=[];
  let tick=Date.parse('2026-12-05T18:00:00.000Z');
  return {identity,root,objects,events,now:()=>new Date(tick++).toISOString(),assertAuthority:async()=>true,
    storage:{root,assertPrivateBucket:async()=>{events.push('private');return {verified:true};},
      read:async key=>{events.push('read:'+key);return objects.get(key)??null;},
      create:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);
        events.push('create:'+key);objects.set(key,Buffer.from(bytes));}}};
}

export const apiResponse=(body=MYAUTO_API_BODY,status=200,locations=[],contentEncoding='identity')=>({
  status,url:SOURCE.url,redirected:false,
  headers:new Headers({'content-type':'application/json','content-encoding':contentEncoding}),
  locationValues:locations,arrayBuffer:async()=>Buffer.from(body)});
export const apiOptions=()=>({method:'GET',headers:SOURCE.headers,redirect:'manual',credentials:'omit',cache:'no-store'});
export const apiFrame=(value,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(value)+'\n'),body]);

export async function myAutoApiSession({body=MYAUTO_API_BODY,status=200,locations=[],contentEncoding='identity',onCommand=()=>{}}={}) {
  const child=new EventEmitter(),commands=[];child.stdout=new PassThrough();child.stderr=new PassThrough();
  child.stdin=new Writable({write(chunk,encoding,done){
    done();queueMicrotask(()=>{
      const command=JSON.parse(chunk);commands.push(command);onCommand(command);
      if(command.method==='close') {
        child.stdout.write(apiFrame({id:command.id,ok:true,result:{closed:true,
          attemptedSources:commands.some(row=>row.method==='observe')?[SOURCE.sourceId]:[]}}));return;
      }
      const raw=Buffer.from(body),metadata={sourceId:SOURCE.sourceId,httpStatus:status,contentType:'application/json',
        contentEncoding,locations,bodyBytes:raw.length,bodySha256:apiHash(raw)};
      const bytes=apiFrame({id:command.id,ok:true,result:metadata},raw);
      for(let index=0;index<bytes.length;index+=7)child.stdout.write(bytes.subarray(index,index+7));
    });
  },final(done){done();queueMicrotask(()=>child.emit('close',0));}});
  child.kill=()=>queueMicrotask(()=>child.emit('close',1));
  const session=new MyAutoApiObservationSshSession(child);
  child.stdout.write(apiFrame({version:1,kind:'georgia-myauto-api-host-ready-v1'}));await session.ready;
  return {session,commands,child};
}
