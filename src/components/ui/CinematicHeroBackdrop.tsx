'use client';

import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import Image, { type StaticImageData } from 'next/image';
import styles from './CinematicHeroBackdrop.module.css';
import { prefersReducedMotion } from './revealObserver';

type Props = {
  /** Called when the background video starts or stops playing. Kept for backwards compatibility. */
  onVideoActive?: (active: boolean) => void;
  /** Custom images to rotate (supports static imports with automatic blurDataURL). */
  images?: Array<string | StaticImageData>;
};

const DEFAULT_SLIDES = ['/hero-bg.jpg', '/slide-2.webp', '/slide-3.webp', '/slide-4.jpg', '/slide-5.webp'];

export default function CinematicHeroBackdrop({ onVideoActive, images }: Props) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(true);

  const slides = useMemo(
    () => (images && images.length > 0 ? images : DEFAULT_SLIDES),
    [images]
  );

  const hasMultipleSlides = slides.length > 1;

  useEffect(() => {
    onVideoActive?.(false);
  }, [onVideoActive]);

  useEffect(() => {
    if (!hasMultipleSlides) return;
    const el = wrapRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMultipleSlides]);

  const nextSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  useEffect(() => {
    if (!hasMultipleSlides || !isVisible || prefersReducedMotion()) return;
    const timer = setTimeout(nextSlide, 5000);
    return () => clearTimeout(timer);
  }, [currentIndex, hasMultipleSlides, isVisible, nextSlide]);

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <div className={styles.mesh} aria-hidden />
      <div className={styles.aurora} aria-hidden />

      {slides.map((src, index) => {
        const isActive = index === currentIndex;
        const isFirstImageSlide = index === 0;
        const key = typeof src === 'string' ? src : src.src;
        const hasStaticBlur = typeof src !== 'string' && Boolean(src.blurDataURL);

        return (
          <div
            key={key}
            className={`${styles.mediaLayer} ${isActive ? styles.mediaVisible : ''}`}
          >
            <Image
              src={src}
              alt=""
              fill
              style={{ objectFit: 'cover' }}
              sizes="100vw"
              priority={isFirstImageSlide}
              fetchPriority={isFirstImageSlide ? 'high' : 'low'}
              placeholder={hasStaticBlur ? 'blur' : 'empty'}
              decoding={isFirstImageSlide ? 'sync' : 'async'}
              aria-hidden
            />
          </div>
        );
      })}

      <div className={styles.vignette} aria-hidden />
    </div>
  );
}
