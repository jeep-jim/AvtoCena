import sharp from 'sharp';
import { GET as vehiclePhoto } from '@/app/(public)/api/catalog/photo/[signature]/route';
import { GET as dealerPhoto } from '@/app/(public)/api/dealers/[id]/media/[mediaId]/route';
import { GET as staticPhoto } from '@/app/(public)/api/dealers/social-image/[asset]/route';
import { readShortShare } from '@/lib/catalog/short-share';
import { generateOfferMetadata } from '@/lib/catalog/offer-metadata';
import { offerIdFromPath } from '@/lib/catalog/offer-url';
import { readDealerSelection } from '@/lib/dealers/selection-share-server';
import { SELECTION_TITLE } from '@/lib/dealers/selection-share';

export const dynamic = 'force-dynamic';
const origin = 'https://avtocena.com';
function escapeHtml(value: string) {
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
// Keep the existing signature and local media checks. No arbitrary URL fetch.
const recent = new Map<string,{url:string, dealer:boolean, until:number}>();
function localPhoto(image:string) {
  if (!image.startsWith(origin+'/api/')) return;
  const u=new URL(image);
  const car=/^\/api\/catalog\/photo\/([\w-]+)$/.exec(u.pathname);
  const media=/^\/api\/dealers\/([\w-]+)\/media\/([a-f0-9-]{36})$/.exec(u.pathname);
  const asset=/^\/api\/dealers\/social-image\/([\w.-]+)$/.exec(u.pathname);
  u.searchParams.set('format','jpeg');
  if (car) return ()=>vehiclePhoto(new Request(u),{params:Promise.resolve({signature:car[1]})});
  if (media) return ()=>dealerPhoto(new Request(u),{params:Promise.resolve({id:media[1],mediaId:media[2]})});
  if (asset) return ()=>staticPhoto(new Request(u),{params:Promise.resolve({asset:asset[1]})});
}
function dimensions(dealer:boolean) {
  return dealer?{width:1200,height:675}:{width:1024,height:768};
}
async function jpeg(load:()=>Promise<Response>,dealer:boolean) {
  const response=await load();
  if(!response.ok || response.headers.get('content-type')!=='image/jpeg') return new Response(null,{status:response.ok?404:response.status,headers:{'Cache-Control':'no-store'}});
  let data=await response.arrayBuffer();
  const source=sharp(Buffer.from(data)).rotate();
  const info=await source.metadata();
  const {width,height}=dimensions(dealer);
  if(info.width!==width || info.height!==height || data.byteLength>550000 || (info.orientation??1)!==1){
    const resized=source.resize(width,height,{fit:'contain',background:'#181e28'});
    for(const quality of [85,70,50,30]){
      const bytes=await resized.clone().jpeg({quality}).toBuffer();
      data=Uint8Array.from(bytes).buffer;
      if(data.byteLength<=550000)break;
    }
  }
  return new Response(data,{headers:{'Content-Type':'image/jpeg','Content-Length':String(data.byteLength),'Cache-Control':'public, max-age=600'}});
}
export async function GET(request: Request, {params}: {params: Promise<{token:string}>}) {
  const key=(await params).token;
  const photo=key.endsWith('.jpg');
  const token=photo?key.slice(0,-4):key;
  const saved=photo?recent.get(token):null;
  if(saved && saved.until>Date.now()){
    const load=localPhoto(saved.url);
    if(load)return jpeg(load,saved.dealer);
  }
  const record = await readShortShare(token);
  const missing = () => new Response('Ссылка недоступна', {status:404,headers:{'Cache-Control':'no-store'}});
  if (!record) return missing();
  let title:string, description:string, image='', site='АвтоЦена', target=record.path;
  if (record.version===2) {
    const selection=await readDealerSelection(record);
    if (!selection) return missing();
    site=selection.dealerName;
    title=record.title || SELECTION_TITLE;
    description=selection.description;
    image=selection.images[0] || '';
    // Keep the existing client-side city adoption and dealer catalog routing.
    target='/s/'+token+'?open=web';
  } else {
    const url=new URL(record.path,origin);
    const meta=await generateOfferMetadata({params:Promise.resolve({id:offerIdFromPath(url.pathname)}),searchParams:Promise.resolve(Object.fromEntries(url.searchParams))});
    if (!meta.openGraph) return missing();
    title=String(meta.openGraph.title || meta.title);
    description=meta.description || '';
    const parts=title.split(' — ');
    if(parts.length>=3 && /(?:₽|Цена уточняется)$/.test(title)) {
      const price=parts.pop()!;
      const specs=parts.pop()!;
      title=parts.join(' — ')+' · '+price;
      description=specs+' · '+description;
    }
    const images=meta.openGraph.images;
    const first=Array.isArray(images)?images[0]:images;
    if (first) image=String(typeof first==='object' && 'url' in first ? first.url : first);
  }
  const load=localPhoto(image);
  if(photo)return load?jpeg(load,record.version===2):missing();
  if(load){
    if(recent.size>=512)recent.delete(recent.keys().next().value!);
    recent.set(token,{url:image,dealer:record.version===2,until:Date.now()+60000});
    image=origin+'/share-card/'+token+'.jpg?v=6';
  }
  const v=new URL(request.url).searchParams.get('v');
  const canonical=origin+'/s/'+token+((v==='4'||v==='5'||v==='6')?'?v='+v:'');
  const og:Record<string,string>={'og:title':title,'og:description':description,'og:url':canonical,'og:type':'website','og:site_name':site,'og:locale':'ru_RU'};
  const names:Record<string,string>={description,robots:'noindex,follow,max-image-preview:large','twitter:card':'summary','twitter:title':title,'twitter:description':description};
  if (image.startsWith('https://')) {
    og['og:image']=image;
    og['og:image:secure_url']=image;
    names['twitter:image']=image;
    og['og:image:alt']=site+' · '+title;
    if (load) {
      const size=dimensions(record.version===2);
      og['og:image:type']='image/jpeg';
      og['og:image:width']=String(size.width);
      og['og:image:height']=String(size.height);
    }
    names['twitter:card']='summary_large_image';
  }
  if(new URL(request.url).searchParams.get('probe')==='preview') {
    const agent=request.headers.get('user-agent')||'';
    const family=/telegram/i.test(agent)?'telegram':/whatsapp|facebookexternalhit/i.test(agent)?'meta':/maxbot|tamtam/i.test(agent)?'max':'other';
    console.info('share-preview-check',family,record.version===2?'selection':'car');
  }
  const tags=(key:string,values:Record<string,string>)=>Object.entries(values).map(([name,value])=>'<meta '+key+'="'+name+'" content="'+escapeHtml(value)+'">').join('');
  const html='<!doctype html><html lang="ru" prefix="og: https://ogp.me/ns#"><head><meta charset="utf-8"><title>'+escapeHtml(title)+'</title>'+tags('property',og)+tags('name',names)+'<link rel="canonical" href="'+canonical+'"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><a id="target" href="'+escapeHtml(target)+'">'+escapeHtml(title)+'</a><script>location.replace(document.getElementById("target").href)</script></body></html>';
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Content-Length':String(Buffer.byteLength(html))}});
}
