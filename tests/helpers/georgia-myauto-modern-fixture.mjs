import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {parserSourceRoot} from '../../scripts/catalog-next/parser-source-storage.mjs';
import {MYAUTO_MODERN_RESOURCES,MYAUTO_MODERN_SOURCE_ID} from '../../scripts/catalog-next/georgia-myauto-modern-scope.mjs';
import {MyAutoModernSshSession} from '../../scripts/catalog-next/georgia-myauto-modern-ssh.mjs';

export const hash=value=>createHash('sha256').update(value).digest('hex');
export const MODERN_JS=`globalThis.downloadedMyAutoExecuted=true;
const client=axios.create({baseURL:"https://api2.myauto.ge/ka"});
client.get("/ka/products",{params:{yearFrom:2015,page:1,vehicleType:0,bargainType:0,currId:3}});
fetch("https://api2.myauto.ge/ka/products?page=1&token=PRIVATE_SECRET",{method:"GET"});
fetch("/api/authentication?token=PRIVATE_AUTH");
const request={url:"/ka/search",method:"POST",body:{yearFrom:2015,page:2,vehicleType:0}};
client.request(request); client.post("/ka/search",{yearFrom:2015,page:2});
const response={data:{products:[{id:71352619,price:16921,owner:"PRIVATE_PERSON"}],pagination:{currentPage:1,lastPage:100,total:95359}}};
const result=response.data.products; const total=response.data.pagination.total;
const evil={__proto__:{polluted:"PRIVATE_PROTO"},constructor:{prototype:{polluted:"PRIVATE_CONSTRUCTOR"}},page:1};
const ignored="PRIVATE_SCALAR";`;
export const MODERN_HTML='<!doctype html><html><body><main>PRIVATE_TITLE 71352619</main>'
  +MYAUTO_MODERN_RESOURCES.slice(1).map(resource=>'<script src="'+new URL(resource.url).pathname+'"></script>').join('')
  +'<script>globalThis.downloadedMyAutoHtmlExecuted=true;window.initialData={products:[{id:71352619,price:16921}],pagination:{page:1,total:95359}};</script></body></html>';
export const fixtureBody=resource=>Buffer.from(resource.kind==='html'?MODERN_HTML:resource.resourceId==='main-script'?MODERN_JS:'(()=>{const runtime="PRIVATE_RUNTIME";})();');
export const options=resource=>({method:'GET',headers:resource.headers,redirect:'manual',credentials:'omit',cache:'no-store'});
export function response(resource,{body=fixtureBody(resource),status=200,locations=[],encoding='missing'}={}){
  const headers=new Headers({'content-type':resource.kind==='html'?'text/html':'application/javascript'});
  if(encoding!=='missing')headers.set('content-encoding',encoding);
  return {status,url:resource.url,redirected:false,headers,locationValues:locations,arrayBuffer:async()=>Buffer.from(body)};
}
export function modernStorage({identity={runId:'949',attempt:'1',revision:'a'.repeat(40)}}={}){
  const root=parserSourceRoot('georgia',identity),objects=new Map(),events=[];let tick=Date.parse('2026-12-05T22:00:00.000Z');
  return {identity,root,objects,events,now:()=>new Date(tick++).toISOString(),assertAuthority:async()=>true,
    storage:{root,assertPrivateBucket:async()=>{events.push('private');},read:async key=>{events.push('read:'+key);return objects.get(key)??null;},
      create:async(key,bytes,condition)=>{if(condition?.ifNoneMatch!=='*'||objects.has(key))throw Error('fixture_write_condition');
        events.push('create:'+key);objects.set(key,Buffer.from(bytes));}}};
}
export function metadata(resource,{body=fixtureBody(resource),status=200,locations=[],encoding='missing'}={}){
  return {sourceId:MYAUTO_MODERN_SOURCE_ID,resourceId:resource.resourceId,resourceSequence:resource.sequence,requestUrl:resource.url,
    httpStatus:status,contentType:resource.kind==='html'?'text/html':'application/javascript',contentEncoding:encoding,locations,
    bodyBytes:body.length,bodySha256:hash(body)};
}
export const frame=(value,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(value)+'\n'),body]);
export async function modernSession({onCommand=()=>{},changeMetadata=value=>value}={}){
  const child=new EventEmitter(),commands=[];child.stdout=new PassThrough();child.stderr=new PassThrough();
  child.stdin=new Writable({write(chunk,_encoding,done){done();queueMicrotask(()=>{
    const command=JSON.parse(chunk);commands.push(command);onCommand(command);
    if(command.method==='close'){child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,
      attemptedResources:commands.filter(row=>row.method==='observe').map(row=>row.params.resourceId)}}));return;}
    const resource=MYAUTO_MODERN_RESOURCES.find(value=>value.resourceId===command.params.resourceId),body=fixtureBody(resource);
    const bytes=frame({id:command.id,ok:true,result:changeMetadata(metadata(resource))},body);
    for(let i=0;i<bytes.length;i+=17)child.stdout.write(bytes.subarray(i,i+17));
  });},final(done){done();queueMicrotask(()=>child.emit('close',0));}});
  child.kill=()=>queueMicrotask(()=>child.emit('close',1));
  const session=new MyAutoModernSshSession(child);child.stdout.write(frame({version:1,kind:'georgia-myauto-modern-host-ready-v1'}));await session.ready;
  return {session,commands,child};
}
