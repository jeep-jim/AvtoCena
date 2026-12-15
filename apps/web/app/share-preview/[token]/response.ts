import type {Metadata} from 'next';

const escapeHtml=(value:unknown)=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");

export function previewResponse(data:{metadata:Metadata;path:string}|null){
  const headers={
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'private, no-store',
    'Vary':'User-Agent',
    'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  };
  const og=data?.metadata.openGraph;
  if(!data || !og?.title || !og.url || !/^\/(?![\\/])/.test(data.path)){
    // Match the existing short page's soft 404 for unpublished or absent records.
    return new Response('<!doctype html><html><head><meta name="robots" content="noindex,nofollow"></head><body></body></html>',{status:200,headers});
  }
  const first=Array.isArray(og.images)?og.images[0]:og.images;
  const image=first && typeof first==='object' && 'url' in first ? first : undefined;
  const meta=(key:string,value:unknown)=>value ?
    `<meta ${key.startsWith('og:')?'property':'name'}="${key}" content="${escapeHtml(value)}">`:'';
  const head=[
    meta('og:title',og.title),meta('og:description',og.description),
    meta('og:image',image?.url),meta('og:image:secure_url',image?.secureUrl),
    meta('og:image:type',image?.type),meta('og:image:alt',image?.alt),
    meta('og:url',og.url),meta('og:type','website'),meta('og:site_name',og.siteName),meta('og:locale',og.locale),
    meta('robots','noindex, follow, max-image-preview:large'),meta('description',og.description),
    meta('twitter:card',image?'summary_large_image':'summary'),meta('twitter:title',og.title),
    meta('twitter:description',og.description),meta('twitter:image',image?.url),
    `<title>${escapeHtml(og.title)}</title><link rel="canonical" href="${escapeHtml(og.url)}">`,
  ].join('');
  return new Response(`<!doctype html><html lang="ru"><head><meta charset="utf-8">${head}</head>`+
    `<body><a href="${escapeHtml(data.path)}">${escapeHtml(og.title)}</a></body></html>`,{headers});
}
