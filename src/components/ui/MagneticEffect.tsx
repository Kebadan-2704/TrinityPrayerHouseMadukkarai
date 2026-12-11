'use client';

import { useRef, useEffect, ReactNode } from 'react';
import { prefersReducedMotion } from './revealObserver';

type Props = {
  children: ReactNode;
  strength?: number;
};

/**
 * Zero-React-rerender GPU magnetic hover effect.
 * Disabled automatically on touch devices (`pointer: coarse`) and `prefers-reduced-motion`.
 */
export default function MagneticEffect({ children, strength = 0.2 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number>(0);
  const enabledRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    enabledRef.current = finePointer && !prefersReducedMotion();
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleMouseEnter = () => {
    if (!enabledRef.current || !ref.current) return;
    rectRef.current = ref.current.getBoundingClientRect();
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!enabledRef.current || !ref.current) return;
    const rect = rectRef.current ?? ref.current.getBoundingClientRect();
    rectRef.current = rect;
    const x = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const y = (e.clientY - (rect.top + rect.height / 2)) * strength;

    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(() => {
      if (!ref.current) return;
      ref.current.style.transition = 'transform 90ms cubic-bezier(0.22, 1, 0.36, 1)';
      ref.current.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    });
  };

  const reset = () => {
    rectRef.current = null;
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (ref.current) {
      ref.current.style.transition = 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)';
      ref.current.style.transform = 'translate3d(0, 0, 0)';
    }
  };

  return (
    <div
      ref={ref}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={reset}
      style={{ display: 'inline-block', position: 'relative', zIndex: 1 }}
    >
      {children}
    </div>
  );
}
