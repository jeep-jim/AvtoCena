import {autoPapaSourceUrl} from '../../scripts/catalog-next/georgia-autopapa-html.mjs';
import {GeorgiaAutoPapaSourceSshSession} from '../../scripts/catalog-next/georgia-autopapa-source-ssh.mjs';
import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
export const pageUrl=page=>autoPapaSourceUrl(page).replaceAll('&','&amp;');
export function autoPapaHtml({page=1,last=2,next=page<last?page+1:null,rows=[{id:String(70000+page),year:2015,price:10000}],jsonRows=[],active=page}={}) {
  return '<html><body>'+rows.map(row=>'<article class="source-card"><a href="/en/usd/toyota/camry/'+row.id+'">Toyota Camry</a>'
    +'<a href="/en/usd/toyota/camry/'+row.id+'"><img src="https://autopapa.ge/photos/'+row.id+'.jpg"></a><p>'
    +(row.price===null?'No stated price':'$ '+row.price)+' '+(row.year===null?'Year unknown':row.year+' year')
    +' '+(row.extra??'2.5 l petrol')+'</p></article>').join('')
    +'<div class="pager"><a href="'+pageUrl(1)+'">1</a><span class="active">'+active+'</span>'
    +(next===null?'':'<a rel="next" href="'+pageUrl(next)+'">next</a>')+'<a href="'+pageUrl(last)+'">'+last+'</a></div>'
    +(jsonRows.length?'<script type="application/ld+json">'+JSON.stringify({'@type':'ItemList',itemListElement:jsonRows.map(item=>({'@type':'ListItem',item}))})+'</script>':'')
    +'</body></html>';
}
export const frame=(value,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(value)+'\n'),body]);
export const bodyMetadata=(page,body,status=200)=>({sourceId:'autopapa_georgia_open',pageNumber:page,requestUrl:autoPapaSourceUrl(page),
  httpStatus:status,contentType:'text/html',bodyBytes:body.length,bodySha256:createHash('sha256').update(body).digest('hex')});
export function sourceChild(handler,{program=false}={}) {
  const child=new EventEmitter(),commands=[],inputs=[];let first=true;
  child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>queueMicrotask(()=>child.emit('close',1));
  child.stdin=new Writable({write(bytes,encoding,callback){inputs.push(Buffer.from(bytes));callback();queueMicrotask(()=>{
    if(program&&first){first=false;child.stdout.write(frame({version:1,kind:'georgia-autopapa-source-host-ready-v1'}));return;}
    const command=JSON.parse(bytes);commands.push(command);handler(command,child);
  });},final(callback){callback();queueMicrotask(()=>child.emit('close',0));}});
  return {child,commands,inputs};
}
export async function sourceSession({htmls=[autoPapaHtml({page:1}),autoPapaHtml({page:2})],onCommand=()=>{}}={}) {
  let attempted=0;const f=sourceChild((command,child)=>{
    onCommand(command);if(command.method==='close'){child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedPages:attempted}}));return;}
    attempted++;const spec=htmls[attempted-1];if(spec?.failed){child.stdout.write(frame({id:command.id,ok:false,error:'georgia_autopapa_host_request_failed'}));return;}
    const body=Buffer.from(typeof spec==='string'?spec:spec?.body??'UNEXPECTED_PAGE');
    child.stdout.write(frame({id:command.id,ok:true,result:bodyMetadata(attempted,body,typeof spec==='string'?200:spec?.status??500)},body));
  });
  const session=new GeorgiaAutoPapaSourceSshSession(f.child);f.child.stdout.write(frame({version:1,kind:'georgia-autopapa-source-host-ready-v1'}));await session.ready;
  return {...f,session};
}
