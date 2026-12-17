import type { NextConfig } from "next";

const isVercelProd = process.env.VERCEL === "1";

const cspDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://va.vercel-scripts.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://img.youtube.com https://i.ytimg.com https://*.google-analytics.com https://www.googletagmanager.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.google-analytics.com https://analytics.google.com https://www.googletagmanager.com https://va.vercel-scripts.com",
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com/maps https://maps.google.com",
  "media-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isVercelProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  // Automatically serve images as WebP/AVIF — reduces image payload by 30-50%
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 2592000,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        pathname: '/vi/**',
      },
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
        pathname: '/vi*/**',
      },
    ],
  },
  // Tree-shake heavy packages — only the icons/functions actually used are bundled
  experimental: {
    optimizePackageImports: ['lucide-react'],
    webVitalsAttribution: ['CLS', 'LCP', 'INP'],
  },
  async headers() {
    const privateApiHeaders = [
      { key: 'Cache-Control', value: 'private, no-store, no-cache, must-revalidate' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
    ];

    const staticAssetHeaders = [
      { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' },
    ];

    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: cspDirectives },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), hid=(), serial=(), browsing-topics=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
          { key: 'Origin-Agent-Cluster', value: '?1' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
        ],
      },
      // Default-private headers for all API endpoints, with public edge caching restored for /api/latest-sermon
      { source: '/api/:path*', headers: privateApiHeaders },
      {
        source: '/api/latest-sermon',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400' },
          { key: 'X-Robots-Tag', value: 'noindex' },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, no-cache, no-store, must-revalidate' },
        ],
      },
      {
        source: '/manifest.json',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
        ],
      },
      { source: '/tph-icon-192.png', headers: staticAssetHeaders },
      { source: '/tph-icon-512.png', headers: staticAssetHeaders },
      { source: '/apple-touch-icon.png', headers: staticAssetHeaders },
      { source: '/tph-logo.png', headers: staticAssetHeaders },
      { source: '/sam-avatar-v3.webp', headers: staticAssetHeaders },
      { source: '/upi-qr.png', headers: staticAssetHeaders },
      { source: '/special-meetings/:path*', headers: staticAssetHeaders },
      { source: '/vision-photos/:path*', headers: staticAssetHeaders },
      { source: '/youth-ministry/:path*', headers: staticAssetHeaders },
      { source: '/kids-ministry/:path*', headers: staticAssetHeaders },
      { source: '/mens-ministry/:path*', headers: staticAssetHeaders },
      { source: '/womens-ministry/:path*', headers: staticAssetHeaders },
      { source: '/hindi-ministry/:path*', headers: staticAssetHeaders },
    ];
  },
};

export default nextConfig;
