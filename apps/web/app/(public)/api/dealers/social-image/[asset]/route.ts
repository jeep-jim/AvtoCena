import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {dealerStaticSocialAsset} from '@/lib/dealers/social-preview-assets';
import {PhotoMemoryCache} from '@/lib/catalog/photo-memory-cache';
import {renderSocialPhoto} from '@/lib/catalog/photo-rendition';

export const runtime = 'nodejs';
const cache = new PhotoMemoryCache(8 * 1024 * 1024);
type Context = {params: Promise<{asset: string}>};

export async function GET(_request: Request, {params}: Context) {
  const {asset} = await params;
  const source = dealerStaticSocialAsset(asset);
  if (!source) return new Response(null, {status: 404});
  try {
    const image = await cache.read(`https://avtocena.com/api/dealers/social-image/${asset}`, async () => {
      const publicRoot = existsSync(path.join(process.cwd(), 'public/brands/topavto-logo.png'))
        ? path.join(process.cwd(), 'public') : path.join(process.cwd(), 'apps/web/public');
      return {data: await renderSocialPhoto(await readFile(path.join(publicRoot, source.slice(1)))), type: 'image/jpeg'};
    }, 'social-jpeg');
    return new Response(new Uint8Array(image.data), {headers: {
      'Content-Type': 'image/jpeg', 'Content-Length': String(image.data.length),
      'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff',
    }});
  } catch {
    return new Response(null, {status: 404});
  }
}

export async function HEAD(request: Request, context: Context) {
  const response = await GET(request, context);
  return new Response(null, {status: response.status, headers: response.headers});
}
