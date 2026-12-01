import type {Metadata} from 'next';
import type {ShortSharePage} from './short-share-page';

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, character => (
  {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]!
));
const text = (value: unknown) => typeof value === 'string' ? value : value instanceof URL ? value.href : '';
const list = <T,>(value: T | T[] | null | undefined): T[] => value == null ? [] : Array.isArray(value) ? value : [value];

function titleText(metadata: Metadata) {
  if (typeof metadata.title === 'string') return metadata.title;
  return metadata.title && ('absolute' in metadata.title ? metadata.title.absolute : metadata.title.default) || 'АвтоЦена';
}

function imageTags(value: unknown, property: 'og:image' | 'twitter:image') {
  return list(value).map(image => {
    const item = typeof image === 'string' || image instanceof URL ? {url: image} : image as Record<string, unknown>;
    if (!item || !text(item.url)) return '';
    const tag = (key: string, value: unknown) => `<meta ${property === 'og:image' ? 'property' : 'name'}="${key}" content="${escapeHtml(value)}">`;
    let result = tag(property, text(item.url));
    if (item.alt) result += tag(property + ':alt', item.alt);
    if (property === 'og:image') {
      if (item.secureUrl) result += tag(property + ':secure_url', text(item.secureUrl));
      if (item.type) result += tag(property + ':type', item.type);
      for (const dimension of ['width', 'height']) {
        if (typeof item[dimension] === 'number' && Number.isSafeInteger(item[dimension]) && Number(item[dimension]) > 0)
          result += tag(property + ':' + dimension, item[dimension]);
      }
    }
    return result;
  }).join('');
}

/** No user data is interpolated into executable JavaScript. */
export const SHORT_SHARE_REDIRECT_SCRIPT = `(() => {
  const page = document.querySelector('[data-share-target]');
  if (!page) return;
  const path = page.getAttribute('data-share-target');
  if (!path || !path.startsWith('/') || path.startsWith('//')) return;
  const target = new URL(path, window.location.origin);
  if (target.origin !== window.location.origin) return;
  if (page.getAttribute('data-share-selection') === 'true') {
    const query = target.searchParams;
    const city = query.get('city')?.trim();
    if (query.get('selection') === '1' && city && city.length <= 300 && !/[<>\\u0000-\\u001f\\u007f]/.test(city)) {
      try { localStorage.setItem('avtocena_city', city); } catch {}
      try { document.cookie = 'avtocena_city=' + encodeURIComponent(city) + '; Max-Age=15552000; Path=/; SameSite=Lax'; } catch {}
      window.dispatchEvent(new Event('avtocena:city-changed'));
    }
  }
  window.location.replace(path);
})();`;

/** Complete metadata is in the first HTML head for every client, without React streaming. */
export function renderShortShareDocument(page: ShortSharePage) {
  const {metadata, path, selection} = page;
  const title = titleText(metadata);
  const og = metadata.openGraph;
  const twitter = metadata.twitter;
  const tag = (kind: 'name' | 'property', name: string, value: unknown) => value == null || value === '' ? '' : `<meta ${kind}="${name}" content="${escapeHtml(value)}">`;
  const robots = typeof metadata.robots === 'string' ? metadata.robots : metadata.robots
    ? [metadata.robots.index === false ? 'noindex' : 'index', metadata.robots.follow === false ? 'nofollow' : 'follow',
       metadata.robots['max-image-preview'] ? `max-image-preview:${metadata.robots['max-image-preview']}` : ''].filter(Boolean).join(', ')
    : 'noindex, follow';
  const canonical = metadata.alternates?.canonical;
  const canonicalUrl = typeof canonical === 'string' || canonical instanceof URL ? text(canonical) : canonical ? text(canonical.url) : '';
  const head = [
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`, tag('name', 'description', metadata.description), tag('name', 'robots', robots),
    canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">` : '',
    og ? tag('property', 'og:title', text(og.title) || title) : '',
    og ? tag('property', 'og:description', og.description) : '',
    og ? tag('property', 'og:url', text(og.url)) : '',
    og ? tag('property', 'og:type', 'type' in og ? og.type : 'website') : '',
    og ? tag('property', 'og:site_name', og.siteName) + tag('property', 'og:locale', og.locale) + imageTags(og.images, 'og:image') : '',
    twitter ? tag('name', 'twitter:card', 'card' in twitter ? twitter.card : 'summary') : '',
    twitter ? tag('name', 'twitter:title', text(twitter.title) || title) + tag('name', 'twitter:description', twitter.description) + imageTags('images' in twitter ? twitter.images : [], 'twitter:image') : '',
  ].join('');
  const safePath = path && path.startsWith('/') && !path.startsWith('//') && !/[\u0000-\u001f\u007f\\]/.test(path) ? path : null;
  const action = selection ? 'Открыть подборку автомобилей' : 'Открыть карточку автомобиля';
  return `<!doctype html><html lang="ru"><head>${head}<style>body{margin:0;padding:48px 24px;background:#1a2029;color:#f2f4f7;font:16px/1.5 system-ui,sans-serif}main{max-width:640px;margin:auto}h1{font-size:28px;line-height:1.2}a{display:inline-block;margin-top:16px;color:#fff;background:#187ac5;padding:12px 20px;border-radius:12px;text-decoration:none}a:focus-visible{outline:3px solid #fff;outline-offset:4px}</style></head><body><main${safePath ? ` data-share-target="${escapeHtml(safePath)}" data-share-selection="${selection}"` : ''}><h1>${escapeHtml(title)}</h1>${metadata.description ? `<p>${escapeHtml(metadata.description)}</p>` : ''}${safePath ? `<p>${selection ? 'Открываем подборку…' : 'Открываем автомобиль…'}</p><a href="${escapeHtml(safePath)}">${action}</a>` : '<p>Проверьте ссылку или запросите новую.</p><a href="/cars">Перейти в каталог</a>'}</main>${safePath ? `<script>${SHORT_SHARE_REDIRECT_SCRIPT}</script>` : ''}</body></html>`;
}
