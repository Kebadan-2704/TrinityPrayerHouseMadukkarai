'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useLang } from './LangContext';
import type { Language } from './LangContext';
import CountryFlag from './ui/CountryFlag';
import styles from './LangPicker.module.css';

const languages: { code: Language; label: string; native: string; flagCode: 'gb' | 'in' }[] = [
  { code: 'en', label: 'English', native: 'English', flagCode: 'gb' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்', flagCode: 'in' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', flagCode: 'in' },
];

export default function LangPicker() {
  const { showPicker, setShowPicker, showQuickPrompt, dismissQuickPrompt, setLang, t, lang } = useLang();

  useEffect(() => {
    if (!showPicker) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPicker(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showPicker, setShowPicker]);

  return (
    <>
      {showQuickPrompt && !showPicker && (
        <aside className={styles.quickPrompt} aria-label="Quick language selector">
          <div className={styles.quickPromptLabel}>{t.languageLabel}</div>
          <div className={styles.quickPromptPills}>
            {languages.map((l) => (
              <button
                key={l.code}
                type="button"
                className={`${styles.quickPill} ${lang === l.code ? styles.quickPillActive : ''}`}
                onClick={() => setLang(l.code)}
                lang={l.code}
              >
                <CountryFlag code={l.flagCode} alt={l.label} width={16} height={11} />
                <span>{l.native}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className={styles.quickDismiss}
            onClick={dismissQuickPrompt}
            aria-label={t.keepEnglishDismiss}
          >
            <X size={14} />
          </button>
        </aside>
      )}

      {showPicker && (
        <div
          id="lang-picker-modal"
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="lang-picker-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPicker(false);
          }}
        >
          <div className={styles.modal}>
            <button
              type="button"
              className={styles.modalClose}
              onClick={() => setShowPicker(false)}
              aria-label={t.closeModal}
            >
              <X size={18} />
            </button>
            <div className={styles.crossIcon} aria-hidden>
              ✝
            </div>
            <h2 id="lang-picker-title" className={styles.title}>
              {t.selectLang}
            </h2>
            <p className={styles.subtitle}>{t.selectLangSub}</p>
            <div className={styles.langGrid}>
              {languages.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  className={`${styles.langBtn} ${lang === l.code ? styles.active : ''}`}
                  onClick={() => setLang(l.code)}
                >
                  <CountryFlag code={l.flagCode} alt={l.label} width={28} height={20} className={styles.flag} />
                  <span className={styles.langLabel}>{l.label}</span>
                  <span className={styles.langNative} lang={l.code}>{l.native}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
