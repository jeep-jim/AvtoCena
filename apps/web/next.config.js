const path = require("path");

/** @type {import("next").NextConfig} */
const nextConfig = {
  output: "standalone",
  htmlLimitedBots: new RegExp(require("next/dist/shared/lib/router/utils/html-bots").HTML_LIMITED_BOT_UA_RE.source + "|TelegramBot|Viber|vkbot|MAX|TamTam|OdklBot|Pinterest|Snapchat", "i"),
  serverExternalPackages: ["pdfkit", "heic-decode", "libheif-js", "geoip-country", "pdfjs-dist"],
  outputFileTracingIncludes: {"/*": ["../../node_modules/geoip-country/data/**/*", "../../node_modules/pdfjs-dist/legacy/build/pdf*.mjs"]},
  outputFileTracingRoot: path.join(__dirname, "../.."),

  experimental: {
    // Yandex forwards its internal container host; accept only our public origins.
    serverActions: { allowedOrigins: ["avtocena.com", "www.avtocena.com"] }
  },

  async rewrites() {
    // Only link fetchers need a standalone document. Keep MAX and browsers on the page.
    return {beforeFiles: [{
      source: "/s/:token([a-zA-Z0-9_-]{16})",
      has: [{type: "header", key: "user-agent", value: ".*(?:TelegramBot|WhatsApp|facebookexternalhit).*"}],
      destination: "/share-preview/:token"
    }], afterFiles: [], fallback: []};
  },

  async headers() {
    return [
      {source:"/model-directory.:hash.json",headers:[{key:"Cache-Control",value:"public, max-age=31536000, immutable"}]},
      {source: "/:path*", headers: [{key:"X-Content-Type-Options",value:"nosniff"},{key:"Referrer-Policy",value:"strict-origin-when-cross-origin"}]},
      ...["/crm/:path*", "/login"].map(source => ({source, headers: [{key:"X-Frame-Options",value:"DENY"},{key:"Content-Security-Policy",value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'"}]})),
      ...["/cars/30sec", "/api/power30", "/crm/:path*", "/api/crm/:path*", "/api/leads", "/api/auth/:path*", "/login"].map(source => ({ source, headers: [{key: "X-Robots-Tag", value: "noindex, nofollow, noarchive"}] })),
      {
        source: "/login",
        headers: [
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups"
          }
        ]
      }
    ];
  },

  eslint: {
    ignoreDuringBuilds: true
  },

  typescript: {
    ignoreBuildErrors: false
  }
};

module.exports = nextConfig;
