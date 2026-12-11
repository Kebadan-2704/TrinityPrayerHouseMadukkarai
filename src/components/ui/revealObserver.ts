'use client';

type RevealCallback = () => void;

interface ObserverBucket {
  observer: IntersectionObserver;
  callbacks: WeakMap<Element, RevealCallback>;
}

const observerPool = new Map<string, ObserverBucket>();

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Shared IntersectionObserver pool: collapses N per-component observers into one
 * observer per `(threshold, rootMargin)` configuration, lowering memory & GC overhead.
 */
export function observeOnce(
  element: Element,
  onEnter: RevealCallback,
  options: { threshold?: number; rootMargin?: string } = {}
): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    onEnter();
    return () => {};
  }

  const threshold = options.threshold ?? 0.12;
  const rootMargin = options.rootMargin ?? '180px 0px';
  const key = `${threshold}|${rootMargin}`;

  let bucket = observerPool.get(key);
  if (!bucket) {
    const callbacks = new WeakMap<Element, RevealCallback>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const cb = callbacks.get(entry.target);
            if (cb) {
              callbacks.delete(entry.target);
              observer.unobserve(entry.target);
              cb();
            }
          }
        }
      },
      { threshold, rootMargin }
    );
    bucket = { observer, callbacks };
    observerPool.set(key, bucket);
  }

  bucket.callbacks.set(element, onEnter);
  bucket.observer.observe(element);

  return () => {
    bucket?.callbacks.delete(element);
    bucket?.observer.unobserve(element);
  };
}
