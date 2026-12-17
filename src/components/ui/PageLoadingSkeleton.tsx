/** Lightweight zero-JS route loading skeleton for instant tab-switch feedback. */
export default function PageLoadingSkeleton() {
  return (
    <div style={{ minHeight: '75vh', paddingTop: '5.5rem', background: 'var(--surface)' }} aria-busy="true" aria-label="Loading page">
      <div style={{ background: 'var(--primary)', padding: '5rem 1.25rem 4rem', textAlign: 'center' }}>
        <div style={{ maxWidth: '640px', margin: '0 auto' }}>
          <div style={{ height: '12px', width: '90px', margin: '0 auto 1rem', borderRadius: '99px', background: 'rgba(212, 185, 120, 0.25)' }} />
          <div style={{ height: '42px', width: '320px', maxWidth: '85%', margin: '0 auto 1rem', borderRadius: '10px', background: 'rgba(255, 255, 255, 0.12)' }} />
          <div style={{ height: '16px', width: '440px', maxWidth: '90%', margin: '0 auto', borderRadius: '8px', background: 'rgba(255, 255, 255, 0.08)' }} />
        </div>
      </div>
      <div className="container" style={{ padding: '3.5rem 1.25rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem' }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ height: '240px', borderRadius: '18px', background: 'var(--surface-warm)', border: '1px solid var(--border-light)' }} />
        ))}
      </div>
    </div>
  );
}
