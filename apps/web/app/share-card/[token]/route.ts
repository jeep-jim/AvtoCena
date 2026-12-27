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
export async function GET(request: Request, {params}: {params: Promise<{token:string}>}) {
  const {token} = await params;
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
    const images=meta.openGraph.images;
    const first=Array.isArray(images)?images[0]:images;
    if (first) image=String(typeof first==='object' && 'url' in first ? first.url : first);
  }
  const canonical=origin+'/s/'+token+(new URL(request.url).searchParams.get('v')==='4'?'?v=4':'');
  const og:Record<string,string>={'og:title':title,'og:description':description,'og:url':canonical,'og:type':'website','og:site_name':site,'og:locale':'ru_RU'};
  const names:Record<string,string>={description,robots:'noindex,follow,max-image-preview:large','twitter:card':'summary','twitter:title':title,'twitter:description':description};
  if (image.startsWith('https://')) {
    og['og:image']=og['og:image:secure_url']=names['twitter:image']=image;
    og['og:image:alt']=site+' · '+title;
    if (image.startsWith(origin+'/api/') && (new URL(image).searchParams.get('format')==='jpeg'||image.endsWith('.jpg'))) og['og:image:type']='image/jpeg';
    names['twitter:card']='summary_large_image';
  }
  const tags=(key:string,values:Record<string,string>)=>Object.entries(values).map(([name,value])=>'<meta '+key+'="'+name+'" content="'+escapeHtml(value)+'">').join('');
  const html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>'+escapeHtml(title)+'</title>'+tags('property',og)+tags('name',names)+'<link rel="canonical" href="'+canonical+'"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><a id="target" href="'+escapeHtml(target)+'">'+escapeHtml(title)+'</a><script>location.replace(document.getElementById("target").href)</script></body></html>';
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Content-Length':String(Buffer.byteLength(html))}});
}
