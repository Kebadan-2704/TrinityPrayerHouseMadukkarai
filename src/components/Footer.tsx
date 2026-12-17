'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Mail, MapPin, Phone, Users, Globe } from 'lucide-react';
import { FacebookIcon, InstagramIcon, YouTubeIcon, WhatsAppIcon } from './ui/SocialIcons';
import { useLang } from './LangContext';
import styles from './Footer.module.css';
import MagneticEffect from '@/components/ui/MagneticEffect';
import ScrollReveal from '@/components/ui/ScrollReveal';
import CountryFlag from '@/components/ui/CountryFlag';

export default function Footer() {
  const { t } = useLang();

  return (
    <footer className={`${styles.footer} cv-auto`}>
      <ScrollReveal amount={0.08} className={`container ${styles.footerGrid}`}>
        <div className={styles.brandCol}>
          <div className={styles.logo}>
            <div className={styles.logoImgWrap}>
              <Image src="/tph-logo.png" alt="Trinity Prayer House" width={44} height={44} style={{ borderRadius: '10px' }} />
            </div>
            <div className={styles.logoText}>
              <span className={styles.churchName}>{t.churchName}</span>
              <span className={styles.location}>{t.locationTag}</span>
            </div>
          </div>
          <p className={styles.mission}>{t.footerMission}</p>
          <div className={styles.socials}>
            <MagneticEffect strength={0.4}><a href="https://www.facebook.com/share/1HXvvKSbNE/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><FacebookIcon size={16} /></a></MagneticEffect>
            <MagneticEffect strength={0.4}><a href="https://www.instagram.com/trinityprayerhouse_church?igsh=MXEwcXpiaXh6a21jaQ==" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><InstagramIcon size={16} /></a></MagneticEffect>
            <MagneticEffect strength={0.4}><a href="https://www.youtube.com/@Pas.Vasanth" target="_blank" rel="noopener noreferrer" aria-label="YouTube"><YouTubeIcon size={16} /></a></MagneticEffect>
            <MagneticEffect strength={0.4}><a href="https://wa.me/919786888999" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><WhatsAppIcon size={16} /></a></MagneticEffect>
          </div>
        </div>
        <div className={styles.navCol}>
          <h2 className={styles.heading}>{t.navigate}</h2>
          <ul className={styles.linkList}>
            <li><Link href="/">{t.home}</Link></li>
            <li><Link href="/vision">{t.about}</Link></li>
            <li><Link href="/mission">{t.mission}</Link></li>
            <li><Link href="/sermons">{t.sermons}</Link></li>
            <li><Link href="/special-meeting">{t.events}</Link></li>
            <li><Link href="/online-meet">{t.googleMeet}</Link></li>
            <li><Link href="/give">{t.giving}</Link></li>
            <li><Link href="/contact">{t.contact}</Link></li>
          </ul>
        </div>
        <div className={styles.navCol}>
          <h2 className={styles.heading}>{t.services}</h2>
          <ul className={styles.serviceList}>
            <li className={styles.serviceItem}>
              <span className={styles.serviceName}>{t.promiseService}</span>
              <span className={styles.serviceTime}>{t.promiseTime}</span>
            </li>
            <li className={styles.serviceItem}>
              <span className={styles.serviceName}>{t.sunWorship}</span>
              <span className={styles.serviceTime}>{t.sunTime}</span>
            </li>
            <li className={styles.serviceItem}>
              <span className={styles.serviceName}>{t.hindiService}</span>
              <span className={styles.serviceTime}>{t.hindiTime}</span>
            </li>
            <li className={styles.serviceItem}>
              <span className={styles.serviceName}>{t.bibleStudy}</span>
              <span className={styles.serviceTime}>{t.bibleTime}</span>
            </li>
            <li className={styles.serviceItem}>
              <Link href="/online-meet" className={styles.serviceName} style={{ color: '#c7a760' }}>{t.onlineMeetName}</Link>
              <span className={styles.serviceTime}>{t.onlineMeetTime}</span>
            </li>
          </ul>
        </div>
        <div className={styles.contactCol}>
          <h2 className={styles.heading}>{t.contactUs}</h2>
          <ul>
            <li><Phone size={16} /><div><span>{t.phone}</span><p>+91 9786888999</p></div></li>
            <li><Mail size={16} /><div><span>{t.email}</span><p>trinityprayerhouse.mdk@gmail.com</p></div></li>
            <li><MapPin size={16} /><div><span>{t.address}</span><p><a href="https://www.google.com/maps/dir/?api=1&destination=Trinity+Prayer+House+Madukkarai+Coimbatore" target="_blank" rel="noopener noreferrer" className={styles.addressLink}>{t.footerAddress}</a></p></div></li>
          </ul>
        </div>
      </ScrollReveal>
      <div className={styles.bottomBar}>
        <div className={`container ${styles.bottomBarContainer}`}>
          <p>&copy; {new Date().getFullYear()} Trinity Prayer House. {t.rights}</p>

          <div className={styles.globalReach}>
            <div className={styles.flagGroup}>
              <span className={styles.flagItem} title="Global Overall">
                <Globe size={16} color="#60A5FA" />
                <span>20k</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
              <span className={styles.flagItem} title="India">
                <CountryFlag code="in" alt="India" />
                <span>13.1k</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
              <span className={styles.flagItem} title="United Arab Emirates">
                <CountryFlag code="ae" alt="UAE" />
                <span>817</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
              <span className={styles.flagItem} title="United States">
                <CountryFlag code="us" alt="USA" />
                <span>428</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
              <span className={styles.flagItem} title="United Kingdom">
                <CountryFlag code="gb" alt="UK" />
                <span>256</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
              <span className={styles.flagItem} title="Russia">
                <CountryFlag code="ru" alt="Russia" />
                <span>209</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
              <span className={styles.flagItem} title="Kuwait">
                <CountryFlag code="kw" alt="Kuwait" />
                <span>186</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
              <span className={styles.flagItem} title="Canada">
                <CountryFlag code="ca" alt="Canada" />
                <span>154</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
              <span className={styles.flagItem} title="Australia">
                <CountryFlag code="au" alt="Australia" />
                <span>128</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
              <span className={styles.flagItem} title="South Korea">
                <CountryFlag code="kr" alt="South Korea" />
                <span>96</span>
                <Users size={12} className={styles.animatedPeople} />
              </span>
            </div>
          </div>

          <p>{t.footerGlory}</p>
        </div>
      </div>
    </footer>
  );
}
