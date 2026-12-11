'use client';

import { useEffect, useRef, ReactNode, CSSProperties } from 'react';
import { prefersReducedMotion } from './revealObserver';

interface ParallaxProps {
  children: ReactNode;
  speed?: number;
  className?: string;
}

/**
 * 120fps GPU-composited Parallax:
 * Uses native CSS Scroll-Driven Animations (`animation-timeline: view()`) where supported,
 * and falls back to an IntersectionObserver-gated rAF direct-DOM transform (zero React setState).
 */
export default function Parallax({ children, speed = 0.3, className = '' }: ParallaxProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;

    // Native CSS Scroll-Driven Animations run purely off-main-thread on the compositor
    if (typeof CSS !== 'undefined' && CSS.supports('animation-timeline: view()')) {
      return;
    }

    let isIntersecting = false;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      if (!isIntersecting || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const windowH = window.innerHeight;
      const progress = (windowH - rect.top) / (windowH + rect.height);
      const offset = (progress - 0.5) * 90 * speed;
      ref.current.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
    };

    const onScroll = () => {
      if (isIntersecting && !rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isIntersecting = entry.isIntersecting;
        if (isIntersecting) onScroll();
      },
      { rootMargin: '120px 0px' }
    );

    observer.observe(el);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [speed]);

  const style = {
    '--parallax-shift': `${Math.round(speed * 45)}px`,
  } as CSSProperties;

  return (
    <div ref={ref} className={`tph-parallax ${className}`.trim()} style={style}>
      {children}
    </div>
  );
}
