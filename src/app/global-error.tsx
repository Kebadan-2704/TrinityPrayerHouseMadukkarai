'use client';

import { useEffect } from 'react';

export default function GlobalError({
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
    console.error('Global error boundary triggered', digest ? { digest } : undefined);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          background: '#141428',
          color: '#f7f4ee',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem',
          textAlign: 'center',
        }}
      >
        <div style={{ maxWidth: '480px' }}>
          <h1 style={{ fontSize: '2rem', marginBottom: '0.75rem', color: '#d4b978' }}>
            Trinity Prayer House
          </h1>
          <p style={{ opacity: 0.85, lineHeight: 1.6, marginBottom: '1.5rem' }}>
            A temporary error occurred while rendering this page.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              background: '#d4b978',
              color: '#0a0a14',
              border: 'none',
              borderRadius: '999px',
              padding: '0.85rem 1.75rem',
              fontWeight: 700,
              fontSize: '0.8rem',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              cursor: 'pointer',
            }}
          >
            Reload Page
          </button>
        </div>
      </body>
    </html>
  );
}
