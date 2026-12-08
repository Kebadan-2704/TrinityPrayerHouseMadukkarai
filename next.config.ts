import type { NextConfig } from "next";

const isVercelProd = process.env.VERCEL === "1";

const cspDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://img.youtube.com https://i.ytimg.com https://flagcdn.com https://*.google-analytics.com https://www.googletagmanager.com",
  "font-src 'self' data:",
  "connect-src 'self' https://chatbot.codexapi.workers.dev https://*.google-analytics.com https://analytics.google.com https://www.googletagmanager.com",
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://maps.google.com",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isVercelProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  // Automatically serve images as WebP/AVIF — reduces image payload by 30-50%
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        pathname: '/vi/**',
      },
      {
        protocol: 'https',
        hostname: 'drive.google.com',
        pathname: '/uc',
      },
    ],
  },
  // Tree-shake heavy packages — only the icons/functions actually used are bundled
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion'],
  },
  async headers() {
    const privateApiHeaders = [
      { key: 'Cache-Control', value: 'private, no-store, no-cache, must-revalidate' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
    ];

    const staticIconHeaders = [
      { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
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
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        ],
      },
      { source: '/api/contact', headers: privateApiHeaders },
      { source: '/api/push/:path*', headers: privateApiHeaders },
      { source: '/api/cron/:path*', headers: privateApiHeaders },
      { source: '/api/health-check', headers: privateApiHeaders },
      { source: '/api/health', headers: privateApiHeaders },
      { source: '/tph-icon-192.png', headers: staticIconHeaders },
      { source: '/tph-icon-512.png', headers: staticIconHeaders },
      { source: '/apple-touch-icon.png', headers: staticIconHeaders },
    ];
  },
};

export default nextConfig;
