'use client';

import { useReportWebVitals } from 'next/web-vitals';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

const reportMetric = (metric: Parameters<Parameters<typeof useReportWebVitals>[0]>[0]) => {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', metric.name, {
      value: Math.round(metric.name === 'CLS' ? metric.value * 1000 : metric.value),
      event_label: metric.id,
      metric_rating: metric.rating,
      non_interaction: true,
    });
  } else if (process.env.NODE_ENV === 'development') {
    // Surface Core Web Vitals locally without polluting production logs
    console.debug(`[WebVitals] ${metric.name}: ${metric.value.toFixed(1)} (${metric.rating})`);
  }
};

/** Reports real-user Core Web Vitals (LCP, INP, CLS, FCP, TTFB) to GA4 without blocking hydration. */
export default function WebVitals() {
  useReportWebVitals(reportMetric);
  return null;
}
