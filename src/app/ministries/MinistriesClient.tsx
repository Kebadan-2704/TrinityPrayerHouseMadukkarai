'use client';
import Image from 'next/image';
import Link from 'next/link';
import styles from './ministries.module.css';
import ScrollReveal from '@/components/ui/ScrollReveal';
import StaggerIn, { StaggerItem } from '@/components/ui/StaggerIn';
import StaggeredText from '@/components/ui/StaggeredText';
import { useLang } from '@/components/LangContext';

export default function Ministries() {
  const { t } = useLang();
  const ministries = [
    { id: 'kids', title: t.kidsMin, subtitle: t.ministriesLabel, desc: t.kidsDesc, image: '/kids_ministry_new.webp' },
    { id: 'youth', title: t.youthMin, subtitle: t.ministriesLabel, desc: t.youthDesc, image: '/youth_ministry_new.jpg' },
    { id: 'mens', title: t.mensMin, subtitle: t.ministriesLabel, desc: t.mensDesc, image: '/mens_ministry_new.webp' },
    { id: 'womens', title: t.womenMin, subtitle: t.ministriesLabel, desc: t.womenDesc, image: '/womens_ministry_new.jpg' },
    { id: 'hindi', title: t.hindiMin, subtitle: t.ministriesLabel, desc: t.hindiMinDesc, image: '/hindi_ministry_new.jpg' },
    { id: 'oldage', title: t.oldAgeMin, subtitle: t.ministriesLabel, desc: t.oldAgeMinDesc, image: '/oldage_ministry_new.jpg' },
  ];

  return (
    <div className="pageWrap">
      <section className={`${styles.headerSection} mesh-editorial-header`}>
        <div className={styles.headerBg}>
          <Image
            src="/youth.jpg"
            alt="Youth Ministry header"
            fill
            preload
            sizes="100vw"
            style={{
              objectFit: 'cover',
              objectPosition: 'center 80%',
            }}
          />
          <div className={styles.headerOverlay} />
        </div>
        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <ScrollReveal delay={100} variant="blurIn">
            <div className={styles.secLabel}>{t.ministriesLabel}</div>
            <h1>
              <StaggeredText text={t.ministriesH1a} el="span" /> 
              <i><StaggeredText text={t.ministriesH1b} el="span" /></i>
            </h1>
            <p className={styles.headerSubtext}><StaggeredText text={t.ministriesSub} el="span" /></p>
          </ScrollReveal>
        </div>
      </section>
      <section className={`section-padding ${styles.ministrySection} pres-band-soft pres-rail`}>
        <div className="container">
          <StaggerIn className={styles.ministryGrid}>
            {ministries.map((min) => (
              <StaggerItem key={min.id}>
                <Link href={`/ministries/${min.id}`} className={`${styles.ministryCardLink} hover-lift shine-frame`}>
                  <article className={styles.ministryCard}>
                    <div className={styles.cardImageWrap}>
                      <Image src={min.image} alt={min.title} fill loading="lazy" decoding="async" sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw" style={{ objectFit: 'cover' }} />
                      <div className={styles.cardImageOverlay} />
                    </div>
                    <div className={styles.cardContent}>
                      <h2><StaggeredText text={min.title} el="span" /></h2>
                      <p>{min.desc}</p>
                      <span className={styles.exploreLink}>{t.exploreMinistry}</span>
                    </div>
                  </article>
                </Link>
              </StaggerItem>
            ))}
          </StaggerIn>
        </div>
      </section>
    </div>
  );
}
