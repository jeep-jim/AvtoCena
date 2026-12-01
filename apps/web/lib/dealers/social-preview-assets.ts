/** The existing public dealer assets are the complete allowlist; never accept a file path or remote URL. */
export const DEALER_STATIC_SOCIAL_ASSETS = {
  'topavto-banner-1800x600.jpg': '/dealers/topavto-banner-1800x600.webp',
  'topavto-banner-v2.jpg': '/dealers/topavto-banner-v2.webp',
  'topavto-banner-v3.jpg': '/dealers/topavto-banner-v3.webp',
  'topavto-logo.jpg': '/brands/topavto-logo.png',
} as const;

export function dealerStaticSocialAsset(asset: string): string | null {
  return Object.hasOwn(DEALER_STATIC_SOCIAL_ASSETS, asset) ? DEALER_STATIC_SOCIAL_ASSETS[asset as keyof typeof DEALER_STATIC_SOCIAL_ASSETS] : null;
}

export function dealerStaticSocialImage(pathname: string): string | null {
  const asset = Object.entries(DEALER_STATIC_SOCIAL_ASSETS).find(([, path]) => path === pathname)?.[0];
  return asset ? `/api/dealers/social-image/${asset}` : null;
}
