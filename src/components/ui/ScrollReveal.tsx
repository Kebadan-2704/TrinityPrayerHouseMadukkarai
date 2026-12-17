'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import { observeOnce, prefersReducedMotion } from './revealObserver';

export type ScrollRevealVariant = 'fadeUp' | 'fadeLeft' | 'fadeRight' | 'scale' | 'blurIn';

interface ScrollRevealProps {
  children: ReactNode;
  delay?: number;
  className?: string;
  amount?: number | 'some' | 'all';
  margin?: string;
  variant?: ScrollRevealVariant;
  /** Render immediately visible in SSR/initial HTML (recommended for above-the-fold hero content). */
  immediate?: boolean;
}

const MAX_DELAY_MS = 120;

export default function ScrollReveal({
  children,
  delay = 0,
  className = '',
  amount = 0.08,
  margin,
  variant = 'fadeUp',
  immediate = false,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(immediate);

  useEffect(() => {
    if (immediate || prefersReducedMotion()) return;
    const el = ref.current;
    if (!el) return;

    let active = true;
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 1.05) {
      queueMicrotask(() => {
        if (active) setVisible(true);
      });
      return () => { active = false; };
    }

    const threshold = amount === 'all' ? 0.9 : amount === 'some' ? 0.05 : amount;
    return observeOnce(el, () => setVisible(true), {
      threshold,
      rootMargin: margin || '280px 0px',
    });
  }, [amount, margin, immediate]);

  const clampedDelay = immediate ? 0 : Math.min(delay, MAX_DELAY_MS);
  const variantClass = `tph-reveal-${variant}`;

  return (
    <div
      ref={ref}
      className={`tph-reveal ${variantClass} ${visible ? 'tph-reveal-visible' : ''} ${className}`.trim()}
      style={{ transitionDelay: visible && clampedDelay > 0 ? `${clampedDelay}ms` : '0ms' }}
    >
      {children}
    </div>
  );
}
