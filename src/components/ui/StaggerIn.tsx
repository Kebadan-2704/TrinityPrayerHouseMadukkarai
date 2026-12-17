'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import { observeOnce, prefersReducedMotion } from './revealObserver';

type Props = {
  children: ReactNode;
  className?: string;
  amount?: number;
};

export default function StaggerIn({ children, className = '', amount = 0.05 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const el = ref.current;
    if (!el) return;

    let active = true;
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 1.1) {
      queueMicrotask(() => {
        if (active) setVisible(true);
      });
      return () => { active = false; };
    }

    return observeOnce(el, () => setVisible(true), {
      threshold: amount,
      rootMargin: '280px 0px',
    });
  }, [amount]);

  return (
    <div
      ref={ref}
      className={`tph-stagger ${visible ? 'tph-stagger-visible' : ''} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export function StaggerItem({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`tph-stagger-item ${className}`.trim()}>
      {children}
    </div>
  );
}
