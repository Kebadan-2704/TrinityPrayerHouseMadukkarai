'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function RouteError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    const errName =
      typeof error === 'object' && error !== null && 'name' in error
        ? String((error as { name?: unknown }).name ?? '')
        : '';
    const errMsg =
      typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : '';
    if (
      errName === 'ChunkLoadError' ||
      /Loading chunk [\w-]+ failed/i.test(errMsg) ||
      /CSS_CHUNK_LOAD_FAILED/i.test(errMsg)
    ) {
      try {
        if (!sessionStorage.getItem('tph_chunk_reloaded')) {
          sessionStorage.setItem('tph_chunk_reloaded', '1');
          window.location.reload();
          return;
        }
      } catch { /* ignore storage errors */ }
    }

    const digest =
      typeof error === 'object' && error !== null && 'digest' in error
        ? String((error as { digest?: unknown }).digest ?? '')
        : '';
    console.error('Route error boundary triggered', digest ? { digest } : undefined);
  }, [error]);

  return (
    <div
      style={{
        minHeight: '70vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem',
        textAlign: 'center',
      }}
    >
      <div style={{ maxWidth: '520px' }}>
        <p
          style={{
            fontSize: '0.7rem',
            letterSpacing: '0.24em',
            textTransform: 'uppercase',
            color: 'var(--accent-dark)',
            fontWeight: 700,
            marginBottom: '0.75rem',
          }}
        >
          Temporary Error
        </p>
        <h1
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(1.8rem, 4vw, 2.5rem)',
            marginBottom: '0.85rem',
          }}
        >
          Something went wrong
        </h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.75rem', lineHeight: 1.6 }}>
          We couldn&apos;t load this section right now. Please try again or return home.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn-primary" onClick={() => retry()}>
            Try Again
          </button>
          <Link
            href="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '0.9rem 1.75rem',
              borderRadius: '100px',
              border: '1px solid var(--border)',
              color: 'var(--text-primary)',
              fontWeight: 700,
              fontSize: '0.7rem',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
            }}
          >
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
