// Server Component — data is fetched at request time on the server.
// No client-side fetch delay; sermons are embedded in the HTML sent to the browser.
import Image from 'next/image';
import styles from './page.module.css';
import ScrollReveal from '@/components/ui/ScrollReveal';
import StaggeredText from '@/components/ui/StaggeredText';
import SermonsClient from './SermonsClient';
import { getSermons } from '@/lib/sermons';
import { serializeJsonLd } from '@/lib/jsonLd';

// Re-use the same cache window as the API route.
export const revalidate = 3600;

export default async function Sermons() {
  const { latest, archive } = await getSermons({ count: 9, liveReplayBufferHours: 0.1 });

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Trinity Prayer House Sermons',
    description: 'Latest sermons and messages from Trinity Prayer House Madukkarai.',
    itemListElement: archive.map((sermon, index) => {
      let isoDate = new Date().toISOString();
      try { isoDate = new Date(sermon.date).toISOString(); } catch { /* ignore invalid date */ }

      return {
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'VideoObject',
          name: sermon.displayTitle,
          description: `Watch ${sermon.displayTitle} by Trinity Prayer House.`,
          thumbnailUrl: `https://img.youtube.com/vi/${sermon.videoId}/maxresdefault.jpg`,
          uploadDate: isoDate,
          embedUrl: `https://www.youtube.com/embed/${sermon.videoId}`,
          contentUrl: `https://www.youtube.com/watch?v=${sermon.videoId}`,
        },
      };
    }),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <div className={styles.pageWrap}>
        {/* Hero header */}
        <section className={`${styles.headerSection} mesh-editorial-header`}>
          <div className={styles.headerBg}>
            <Image src="/slide-4.jpg" alt="Sermons and worship" fill sizes="100vw" style={{ objectFit: 'cover' }} preload />
            <div className={styles.headerOverlay} />
          </div>
          <div className="container" style={{ position: 'relative', zIndex: 2 }}>
            <ScrollReveal delay={80} variant="blurIn">
              <div className={styles.secLabel}>The Word</div>
              <h1>
                <StaggeredText text="Sermons &" el="span" />{' '}
                <i><StaggeredText text="Messages" el="span" /></i>
              </h1>
              <p className={styles.headerP}>
                <StaggeredText text="Be transformed by the Word of God. Watch our latest messages and explore our library of sermons." el="span" />
              </p>
            </ScrollReveal>
          </div>
        </section>

        {/* Interactive sections — modal, video grid etc. */}
        <SermonsClient latest={latest} archive={archive} />
      </div>
    </>
  );
}
