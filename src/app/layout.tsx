import type { Metadata, Viewport } from 'next';
import { GoogleAnalytics } from '@next/third-parties/google';
import { Cormorant_Garamond, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import './presentation.css';
import ClientProviders from '@/components/ClientProviders';
import DailyVerse from '@/components/ui/DailyVerse';
import WebVitals from '@/components/WebVitals';
import { serializeJsonLd } from '@/lib/jsonLd';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-display',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  style: ['normal'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://trinityprayerhouse.com'),
  title: {
    default: 'Trinity Prayer House | Madukkarai, Coimbatore',
    template: '%s | Trinity Prayer House Madukkarai',
  },
  description: 'Spirit-filled Christian church in Madukkarai, Coimbatore. Join us for worship, prayer, and fellowship. Founded by Pastor D.A. Sathyanathan. Senior Pastor: Vasanth Sathyanathan.',
  keywords: [
    'Trinity Prayer House',
    'Trinity Prayer House Madukkarai',
    'Tamil church Coimbatore',
    'church in Madukkarai',
    'Pastor Vasanth Sathyanathan',
    'Pastor D.A. Sathyanathan',
    'Christian church Coimbatore',
    'Sunday worship service Madukkarai',
  ],
  authors: [{ name: 'Trinity Prayer House Madukkarai' }],
  creator: 'Trinity Prayer House',
  publisher: 'Trinity Prayer House',
  robots: { index: true, follow: true },
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Trinity Prayer House | Madukkarai, Coimbatore',
    description: 'A house of prayer for all nations. Spirit-filled church in Coimbatore since 1976.',
    type: 'website',
    locale: 'en_IN',
    siteName: 'Trinity Prayer House',
    url: '/',
    images: [
      {
        url: '/hero-bg.jpg',
        width: 1200,
        height: 630,
        alt: 'Trinity Prayer House Madukkarai',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Trinity Prayer House | Madukkarai, Coimbatore',
    description: 'A house of prayer for all nations. Spirit-filled church in Coimbatore since 1976.',
  },
};

export const viewport: Viewport = {
  themeColor: '#141428',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://trinityprayerhouse.com';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': ['Church', 'LocalBusiness', 'PlaceOfWorship'],
    name: 'Trinity Prayer House Madukkarai',
    description: 'A Spirit-filled Christian church in Madukkarai, Coimbatore, Tamil Nadu, India.',
    url: siteUrl,
    telephone: '+919786888999',
    email: 'trinityprayerhouse.mdk@gmail.com',
    address: {
      '@type': 'PostalAddress',
      streetAddress: '16/300, Gandhi Nagar',
      addressLocality: 'Madukkarai',
      addressRegion: 'Coimbatore',
      addressCountry: 'IN',
      postalCode: '641105',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 10.8988,
      longitude: 76.9626,
    },
    openingHoursSpecification: [
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: '09:00', closes: '13:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: '18:00', closes: '20:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Thursday', opens: '19:00', closes: '21:00' },
    ],
    priceRange: 'Free',
    founder: {
      '@type': 'Person',
      name: 'Pastor D.A. Sathyanathan',
      jobTitle: 'Founder',
    },
    sameAs: [
      'https://www.youtube.com/@Pas.Vasanth',
      'https://www.instagram.com/trinityprayerhouse_church',
      'https://www.facebook.com/share/1HXvvKSbNE/',
    ],
  };

  return (
    <html lang="en" className={`${cormorant.variable} ${jakarta.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                if (sessionStorage.getItem('tph-splash-seen')) {
                  document.documentElement.classList.add('skip-splash');
                }
              } catch (e) {}
            `,
          }}
        />
        <link rel="apple-touch-icon" href="/tph-icon-192.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/tph-icon-192.png" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="twitter:image" content="https://trinityprayerhouse.com/hero-bg.jpg" />
        <meta name="twitter:site" content="@PasVasanth" />
        <link rel="alternate" hrefLang="en" href={`${siteUrl}/`} />
        <link rel="alternate" hrefLang="ta" href={`${siteUrl}/?lang=ta`} />
        <link rel="alternate" hrefLang="hi" href={`${siteUrl}/?lang=hi`} />
        <link rel="alternate" hrefLang="x-default" href={siteUrl} />
        <link rel="preconnect" href="https://i.ytimg.com" />
        <link rel="dns-prefetch" href="https://www.youtube.com" />
        <link rel="dns-prefetch" href="https://chatbot.codexapi.workers.dev" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      </head>
      <body suppressHydrationWarning>
        <a href="#main-content" className="skip-link" id="skip-link">
          Skip to main content
        </a>
        <ClientProviders>{children}</ClientProviders>
        <DailyVerse />
        <WebVitals />
        <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID || 'G-6VR5XTSV4F'} />
      </body>
    </html>
  );
}
