'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useLang } from './LangContext';
import CustomLangIcon from '@/components/ui/CustomLangIcon';
import styles from './Navbar.module.css';
import MagneticEffect from '@/components/ui/MagneticEffect';

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isMeetActive, setIsMeetActive] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const { t, showPicker, setShowPicker } = useLang();

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') {
      const handleScroll = () => setScrolled(window.scrollY > 48);
      window.addEventListener('scroll', handleScroll, { passive: true });
      return () => window.removeEventListener('scroll', handleScroll);
    }

    const observer = new IntersectionObserver(
      ([entry]) => setScrolled(!entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const checkTime = () => {
      const now = new Date();
      const istString = now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
      const istTime = new Date(istString);

      const hours = istTime.getHours();
      const minutes = istTime.getMinutes();

      // Between 8:50 PM and 10:00 PM (20:50 - 21:59)
      setIsMeetActive((hours === 20 && minutes >= 50) || hours === 21);
    };

    checkTime();
    const interval = setInterval(checkTime, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1200px)');
    const onChange = () => {
      if (mq.matches) setIsOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const closeMenu = () => setIsOpen(false);

  const navItems = [
    { href: '/vision', label: t.about },
    { href: '/mission', label: t.mission },
    { href: '/sermons', label: t.sermons },
    { href: '/ministries', label: t.ministries },
    { href: '/special-meeting', label: t.events },
    { href: '/online-meet', label: t.googleMeet },
    { href: '/give', label: t.giving },
    { href: '/contact', label: t.contact },
  ];

  return (
    <>
      {/* 1px sentinel at top: IntersectionObserver tracks scroll state with zero scroll listeners */}
      <div
        ref={sentinelRef}
        aria-hidden="true"
        style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 48, pointerEvents: 'none' }}
      />

      <nav
        className={`${styles.navbar} ${styles.navbarEnter} ${scrolled ? styles.scrolled : ''}`}
        aria-label="Primary"
      >
        <div className={styles.navInner}>
          <MagneticEffect strength={0.1}>
            <Link href="/" className={styles.logo} onClick={closeMenu}>
              <div className={styles.logoImgWrap}>
                <Image src="/tph-logo.png" alt="Trinity Prayer House" width={38} height={38} style={{ borderRadius: '8px' }} />
              </div>
              <span className={styles.logoMark}>TPH</span>
            </Link>
          </MagneticEffect>

          <div className={styles.desktopNav}>
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navLink} ${pathname === item.href ? styles.active : ''}`}
                style={{ position: 'relative' }}
              >
                <span>{item.label}</span>
                {item.href === '/online-meet' && isMeetActive && (
                  <span style={{
                    position: 'absolute',
                    top: '-8px',
                    right: '-12px',
                    backgroundColor: '#e74c3c',
                    color: '#fff',
                    fontSize: '11px',
                    fontWeight: 800,
                    width: '20px',
                    height: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '50%',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                    border: '2px solid rgba(14, 14, 28, 0.95)',
                  }}>
                    1
                  </span>
                )}
              </Link>
            ))}
          </div>

          <div className={styles.navActions}>
            <MagneticEffect strength={0.3}>
              <button
                type="button"
                className={styles.langToggle}
                onClick={() => setShowPicker(true)}
                aria-haspopup="dialog"
                aria-expanded={showPicker}
                aria-controls="lang-picker-modal"
                aria-label="Change language"
              >
                <CustomLangIcon size={22} strokeWidth={1.75} />
              </button>
            </MagneticEffect>
            <MagneticEffect strength={0.15}>
              <Link
                href="https://www.google.com/maps/dir/?api=1&destination=Trinity+Prayer+House+Madukkarai+Coimbatore"
                target="_blank"
                rel="noopener noreferrer"
                className={`btn-primary ${styles.ctaBtn}`}
              >
                {t.planVisit}
              </Link>
            </MagneticEffect>
            <button
              type="button"
              className={styles.mobileToggle}
              onClick={() => setIsOpen((o) => !o)}
              aria-expanded={isOpen}
              aria-controls="mobile-navigation"
              aria-label={isOpen ? 'Close menu' : 'Open menu'}
            >
              <div className={`${styles.hamburger} ${isOpen ? styles.open : ''}`}>
                <span />
                <span />
                <span />
              </div>
            </button>
          </div>
        </div>
      </nav>

      {isOpen && (
        <div
          id="mobile-navigation"
          className={`${styles.mobileMenu} ${styles.mobileMenuEnter}`}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div className={styles.mobileMenuInner}>
            {navItems.map((item, i) => (
              <div
                key={item.href}
                className={styles.mobileLinkWrap}
                style={{ animationDelay: `${Math.min(i * 45, 280)}ms` }}
              >
                <Link
                  href={item.href}
                  className={`${styles.mobileLink} ${pathname === item.href ? styles.active : ''}`}
                  onClick={closeMenu}
                  style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
                >
                  <span className={styles.mobileLinkNum}>{String(i + 1).padStart(2, '0')}</span>
                  {item.label}
                  {item.href === '/online-meet' && isMeetActive && (
                    <span style={{
                      marginLeft: '8px',
                      backgroundColor: '#e74c3c',
                      color: '#fff',
                      fontSize: '11px',
                      fontWeight: 800,
                      width: '20px',
                      height: '20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '50%',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                    }}>
                      1
                    </span>
                  )}
                </Link>
              </div>
            ))}
            <div className={styles.mobileActions}>
              <button
                type="button"
                className={styles.mobileLangBtn}
                onClick={() => {
                  setShowPicker(true);
                  closeMenu();
                }}
              >
                <CustomLangIcon size={24} strokeWidth={1.75} /> Change language
              </button>
              <Link
                href="https://www.google.com/maps/dir/?api=1&destination=Trinity+Prayer+House+Madukkarai+Coimbatore"
                target="_blank"
                rel="noopener noreferrer"
                className={`btn-primary ${styles.mobileCta}`}
                onClick={closeMenu}
              >
                {t.planVisit}
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
