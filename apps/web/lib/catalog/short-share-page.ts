import type {Metadata} from 'next';
import {offerIdFromPath} from '@/lib/catalog/offer-url';
import {readShortShare} from '@/lib/catalog/short-share';
import {readDealerSelection} from '@/lib/dealers/selection-share-server';
import {SELECTION_TITLE} from '@/lib/dealers/selection-share';

export type ShortSharePage = {
  metadata: Metadata;
  path: string | null;
  selection: boolean;
  status: 200 | 404 | 503;
};

/** A short link has one public snapshot for both its preview and its destination. */
export async function readShortSharePage(token: string): Promise<ShortSharePage> {
  const record = await readShortShare(token);
  if (!record) return {
    metadata: {title: 'Ссылка не найдена', robots: {index: false, follow: false}},
    path: null, selection: false, status: 404,
  };
  const url = `https://avtocena.com/s/${token}`;
  if (record.version === 2) {
    const selection = await readDealerSelection(record);
    if (!selection) return {
      metadata: {title: 'Подборка недоступна', robots: {index: false, follow: false}},
      path: null, selection: true, status: 404,
    };
    const title = record.title || SELECTION_TITLE;
    const images = selection.images.map(url => ({
      url, secureUrl: url, alt: selection.dealerName ? `${selection.dealerName} — подборка автомобилей` : title,
      ...(new URL(url).searchParams.get('format') === 'jpeg' || new URL(url).pathname.startsWith('/api/dealers/social-image/') ? {type: 'image/jpeg'} : {}),
    }));
    return {
      metadata: {
        title, description: selection.description,
        robots: {index: false, follow: true, 'max-image-preview': 'large'},
        alternates: {canonical: url},
        openGraph: {
          type: 'website', title, description: selection.description, url,
          siteName: selection.dealerName || 'АвтоЦена', locale: 'ru_RU', images,
        },
        twitter: {
          card: images.length ? 'summary_large_image' : 'summary',
          title, description: selection.description, images,
        },
      },
      path: selection.path, selection: true, status: 200,
    };
  }
  const target = new URL(record.path, 'https://avtocena.com');
  const {generateOfferMetadata} = await import('@/lib/catalog/offer-metadata');
  const metadata = await generateOfferMetadata({
    params: Promise.resolve({id: offerIdFromPath(target.pathname)}),
    searchParams: Promise.resolve(Object.fromEntries(target.searchParams)),
  });
  return {
    metadata: {...metadata, robots: {index: false, follow: true}, openGraph: {...metadata.openGraph, url}},
    path: record.path, selection: false, status: 200,
  };
}

/** Kept separate from HTML rendering so ordinary offer metadata is unchanged. */
export async function generateShortShareMetadata({params}: {params: Promise<{token: string}>}): Promise<Metadata> {
  return (await readShortSharePage((await params).token)).metadata;
}
