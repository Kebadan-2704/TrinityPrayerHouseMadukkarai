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
}

const MAX_DELAY_MS = 260;

export default function ScrollReveal({
  children,
  delay = 0,
  className = '',
  amount = 0.12,
  margin,
  variant = 'fadeUp',
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const el = ref.current;
    if (!el) return;

    const threshold = amount === 'all' ? 0.9 : amount === 'some' ? 0.05 : amount;
    return observeOnce(el, () => setVisible(true), {
      threshold,
      rootMargin: margin || '180px 0px',
    });
  }, [amount, margin]);

  const clampedDelay = Math.min(delay, MAX_DELAY_MS);
  const variantClass = `tph-reveal-${variant}`;

  return (
    <div
      ref={ref}
      className={`tph-reveal ${variantClass} ${visible ? 'tph-reveal-visible' : ''} ${className}`.trim()}
      style={{ transitionDelay: visible ? `${clampedDelay}ms` : '0ms' }}
    >
      {children}
    </div>
  );
}
