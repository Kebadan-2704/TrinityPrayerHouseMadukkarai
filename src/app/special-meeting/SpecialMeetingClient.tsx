'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './special-meeting.module.css';
import ScrollReveal from '@/components/ui/ScrollReveal';
import Image from 'next/image';
import { useLang, type Language } from '@/components/LangContext';
import { type Meeting, type MeetingPhoto, meetingsEn, localTranslations } from './meetingsData';
import dynamic from 'next/dynamic';

const Curved3DCarousel = dynamic(() => import('@/components/ui/Curved3DCarousel'), { ssr: false });
const YouTubeEmbed = dynamic(() => import('@/components/ui/YouTubeEmbed'), { ssr: true });

const meetingsCache: Partial<Record<Language, Meeting[]>> = { en: meetingsEn };

async function loadMeetings(lang: Language): Promise<Meeting[]> {
  const cached = meetingsCache[lang];
  if (cached) return cached;
  if (lang === 'ta') {
    const mod = await import('./meetingsData.ta');
    meetingsCache.ta = mod.meetingsTa;
    return mod.meetingsTa;
  }
  if (lang === 'hi') {
    const mod = await import('./meetingsData.hi');
    meetingsCache.hi = mod.meetingsHi;
    return mod.meetingsHi;
  }
  return meetingsEn;
}

function getPhotoSource(photo: MeetingPhoto) {
  return typeof photo === 'string' ? photo : photo.src;
}

function getPhotoSources(photos: MeetingPhoto[]) {
  return photos.map(photo => ({
    src: getPhotoSource(photo),
    position: getPhotoObjectPosition(photo),
  }));
}

function getPhotoObjectPosition(photo: MeetingPhoto) {
  return typeof photo === 'string' ? 'center' : photo.objectPosition ?? 'center';
}

// ── Lazy-mount wrapper: defers heavy meeting content until near viewport ──
function LazyMeeting({ children, eager = false }: { children: React.ReactNode; eager?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(eager);

  useEffect(() => {
    if (eager || visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      queueMicrotask(() => setVisible(true));
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { rootMargin: '300px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [eager, visible]);

  if (eager || visible) return <>{children}</>;
  return <div ref={ref} style={{ minHeight: 400 }} />;
}

export default function SpecialMeeting() {
  const { lang } = useLang();
  const [loadedByLang, setLoadedByLang] = useState<Partial<Record<Language, Meeting[]>>>({});

  useEffect(() => {
    if (meetingsCache[lang]) return;
    let active = true;
    void loadMeetings(lang).then((loaded) => {
      if (active) {
        setLoadedByLang((prev) => ({ ...prev, [lang]: loaded }));
      }
    });
    return () => { active = false; };
  }, [lang]);

  const meetings = meetingsCache[lang] ?? loadedByLang[lang] ?? meetingsEn;
  const content = localTranslations[lang] || localTranslations.en;

  return (
    <div className={styles.pageWrap}>
      {/* ── Hero Banner ── */}
      <section className={`${styles.headerSection} mesh-editorial-header`}>
        <div className={styles.headerBg}>
          <Image
            src="/special-meetings/meeting1/photo1.jpg"
            alt="Special meetings at Trinity Prayer House"
            fill
            preload
            sizes="100vw"
            style={{
              objectFit: 'cover',
              objectPosition: 'center 70%',
            }}
          />
          <div className={styles.headerOverlay}></div>
        </div>
        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <ScrollReveal immediate variant="blurIn">
            <div className={styles.secLabel}>{content.secLabel}</div>
            <h1>{content.heroTitle}</h1>
            <p className={styles.headerP}>
              {content.subtitle}
            </p>
          </ScrollReveal>
        </div>
      </section>

      {/* ── Meetings List — one per row ── */}
      <section className={styles.meetingsList}>
        <div className="container">
          {meetings.map((meeting, index) => {
            const hasSessions = Boolean(meeting.sessions?.length);

            return (
              <LazyMeeting key={meeting.id} eager={index < 2}>
                <ScrollReveal delay={40} variant="blurIn" margin="200px" className={styles.meetingRow}>
                  <div className={styles.meetingHeading}>
                    <span className={styles.meetingNumber}>
                      {String(meeting.id).padStart(2, '0')}
                    </span>
                    <h2>{meeting.title}</h2>
                  </div>

                  <div className={styles.meetingContentLayout}>
                    {hasSessions ? (
                      <div className={styles.sessionGrid}>
                        {meeting.sessions?.map((session) => (
                          <div key={session.label} className={styles.sessionCol}>
                            <div className={styles.sessionLabel}>{session.label}</div>
                            <div className={styles.videoWrap}>
                              <YouTubeEmbed videoId={session.ytId} title={`${meeting.title} ${session.label}`} />
                            </div>
                            <div className={styles.meetingDescription}>
                              <p>{session.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className={styles.topRow}>
                        <div className={styles.videoCol}>
                          <div className={styles.videoWrap}>
                            {meeting.ytId && <YouTubeEmbed videoId={meeting.ytId} title={meeting.title} />}
                          </div>
                        </div>

                        <div className={styles.textCol}>
                          <div className={styles.meetingDescription}>
                            <p>{meeting.description ?? ''}</p>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className={styles.photoCarouselWrapper} style={{ marginTop: '3rem', width: '100%' }}>
                      <Curved3DCarousel images={getPhotoSources(meeting.photos)} />
                    </div>
                  </div>

                  {index < meetings.length - 1 && <div className={styles.divider} />}
                </ScrollReveal>
              </LazyMeeting>
            );
          })}
        </div>
      </section>
    </div>
  );
}
