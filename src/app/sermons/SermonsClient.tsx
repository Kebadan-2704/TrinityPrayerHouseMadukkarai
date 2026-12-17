'use client';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import styles from './page.module.css';
import StaggerIn, { StaggerItem } from '@/components/ui/StaggerIn';
import ScrollReveal from '@/components/ui/ScrollReveal';
import { useLang } from '@/components/LangContext';
import type { Sermon } from '@/lib/sermons';

const YouTubeEmbed = dynamic(() => import('@/components/ui/YouTubeEmbed'), { ssr: true });

type Props = {
  latest: Sermon;
  archive: Sermon[];
};

export default function SermonsClient({ latest, archive }: Props) {
  const { t } = useLang();

  return (
    <>
      {/* Hero header */}
      <section className={`${styles.headerSection} mesh-editorial-header`}>
        <div className={styles.headerBg}>
          <Image src="/slide-4.jpg" alt="Sermons and worship" fill sizes="100vw" style={{ objectFit: 'cover' }} preload />
          <div className={styles.headerOverlay} />
        </div>
        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <ScrollReveal immediate variant="blurIn">
            <div className={styles.secLabel}>{t.sermonsEyebrow}</div>
            <h1>
              {t.sermonsH1a} <i>{t.sermonsH1b}</i>
            </h1>
            <p className={styles.headerP}>{t.sermonsSub}</p>
          </ScrollReveal>
        </div>
      </section>

      {/* ── Featured latest sermon (click-to-load facade avoids eager YT cookies & JS) ── */}
      <section className={`${styles.featuredSection} pres-band-muted`}>
        <div className={`container ${styles.featuredGrid}`}>
          <ScrollReveal delay={100} variant="fadeLeft" className={styles.featuredVideo}>
            <div className="hover-lift">
              <YouTubeEmbed
                videoId={latest.videoId}
                title={latest.displayTitle ?? latest.title ?? 'Latest Sermon'}
              />
            </div>
          </ScrollReveal>
          <ScrollReveal delay={220} variant="fadeRight" className={styles.featuredInfo}>
            <div className={styles.secLabel}>{t.latestMessage}</div>
            <h2>{latest.displayTitle ?? latest.title}</h2>
            <p className={styles.featuredDate}>{latest.date}</p>
            <div className={styles.featuredDesc}>
              <p>{t.featuredDesc}</p>
            </div>
            <a href="https://www.youtube.com/@Pas.Vasanth" target="_blank" rel="noopener noreferrer" className={styles.editorialLink}>
              {t.visitYT}
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
            </a>
          </ScrollReveal>
        </div>
      </section>

      {/* ── Sermon grid ───────────────────────────────────────────────────── */}
      <section className={`section-padding ${styles.sermonsSection} pres-band-soft pres-rail`}>
        <div className="container">
          <ScrollReveal amount={0.2} variant="scale" className={styles.filterWrap}>
            <div className={styles.secLabel}>{t.messages}</div>
            <h2 className={styles.archiveTitle}>
              {t.recentSermons} <i>{t.recentSermonsI}</i>
            </h2>
          </ScrollReveal>

          <StaggerIn className={styles.sermonGrid}>
            {archive.map((sermon) => {
              const title = sermon.displayTitle ?? sermon.title;
              return (
                <StaggerItem key={sermon.videoId}>
                  <a 
                    href={`https://www.youtube.com/watch?v=${sermon.videoId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${styles.sermonCard} hover-lift shine-frame`}
                    aria-label={`Play ${title}`}
                  >
                    <div className={`${styles.scVideoThumb} ${styles.scVideoThumbFill}`}>
                      <Image
                        src={`https://img.youtube.com/vi/${sermon.videoId}/mqdefault.jpg`}
                        alt={title}
                        sizes="(max-width: 600px) 100vw, (max-width: 992px) 50vw, 33vw"
                        loading="lazy"
                        decoding="async"
                        fill
                        className={styles.thumbImg}
                      />
                      <div className={styles.thumbOverlay} />
                      <div className={styles.playBtn}><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></div>
                    </div>
                    <div className={styles.scBody}>
                      <div className={styles.scSeries}>{t.sundayService}</div>
                      <h3 className={styles.scTitle}>{title}</h3>
                      <div className={styles.scFooter}>
                        <div className={styles.scDate}>{sermon.date}</div>
                      </div>
                    </div>
                  </a>
                </StaggerItem>
              );
            })}
          </StaggerIn>

          <ScrollReveal delay={100} variant="fadeUp">
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '3rem' }}>
              <a
                href="https://www.youtube.com/@Pas.Vasanth"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.moreSermonBtn}
              >
                {t.moreSermons}
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </a>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </>
  );
}
