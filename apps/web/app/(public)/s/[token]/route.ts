import {readShortSharePage} from '@/lib/catalog/short-share-page';
import {renderShortShareDocument} from '@/lib/catalog/short-share-document';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Context = {params: Promise<{token: string}>};

export async function GET(_request: Request, {params}: Context) {
  try {
    const page = await readShortSharePage((await params).token);
    const html = renderShortShareDocument(page);
    return new Response(html, {
      status: page.status,
      headers: {'Content-Type': 'text/html; charset=utf-8', 'Content-Language': 'ru', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'},
    });
  } catch {
    return new Response(renderShortShareDocument({
      metadata: {title: 'Не удалось открыть ссылку', robots: {index: false, follow: false}},
      path: null, selection: false, status: 503,
    }), {
      status: 503,
      headers: {'Content-Type': 'text/html; charset=utf-8', 'Content-Language': 'ru', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Retry-After': '30'},
    });
  }
}

export async function HEAD(request: Request, context: Context) {
  const response = await GET(request, context);
  return new Response(null, {status: response.status, headers: response.headers});
}
