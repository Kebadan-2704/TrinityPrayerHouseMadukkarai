'use client';

import React, { memo, useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, X, Send, Trash2 } from 'lucide-react';
import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styles from './Chatbot.module.css';

// Monotonic counter for stable message IDs — avoids calling impure functions during render
let _nextMsgId = 0;
const nextMsgId = () => `${Date.now().toString(36)}-${(++_nextMsgId).toString(36)}`;

const MAX_INPUT_LENGTH = 500;
const CHAT_STORAGE_KEY = 'tph_chatbot_messages';
const REQUEST_TIMEOUT_MS = 20000;
const MAX_CACHE_ENTRIES = 50;
const GOOGLE_MEET_URL = 'https://meet.google.com/gct-xkdh-cni';
const MAPS_URL = 'https://www.google.com/maps/dir/?api=1&destination=Trinity+Prayer+House+Madukkarai+Coimbatore';

const QUICK_SUGGESTIONS = [
  '⛪ Service times',
  '📍 Location & directions',
  '📞 Contact us',
  '🙏 Upcoming events',
];

interface ChurchData {
  address: string;
  phone: string;
  email: string;
  youtube: string;
  instagram: string;
  whatsapp: string;
  currentDateTime: string;
  currentDay: string;
  todayServices: string[];
  todayServicesStr: string;
  upcomingEventsStr: string;
}

/** Compute live IST church schedule, contact URLs, and nearest-first upcoming events. */
function getChurchData(): ChurchData {
  const address = process.env.NEXT_PUBLIC_CHURCH_ADDRESS ?? '16/300, Gandhi Nagar, Madukkarai, Coimbatore - 641105';
  const phone = process.env.NEXT_PUBLIC_CHURCH_PHONE ?? '+91 9786888999';
  const email = process.env.NEXT_PUBLIC_CHURCH_EMAIL ?? 'trinityprayerhouse.mdk@gmail.com';
  const youtubeHandle = process.env.NEXT_PUBLIC_CHURCH_YOUTUBE ?? '@Pas.Vasanth';
  const instagramHandle = process.env.NEXT_PUBLIC_CHURCH_INSTAGRAM ?? '@trinityprayerhouse_church';
  const youtube = youtubeHandle.startsWith('http')
    ? youtubeHandle
    : `https://www.youtube.com/${youtubeHandle}`;
  const instagram = instagramHandle.startsWith('http')
    ? instagramHandle
    : `https://www.instagram.com/${instagramHandle.replace(/^@/, '')}`;
  const whatsapp = `https://wa.me/${phone.replace(/\D/g, '')}`;

  // Offset UTC -> IST (+5:30)
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffset + now.getTimezoneOffset() * 60 * 1000);

  const fmt = (d: Date) =>
    d.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const currentDateTime = istNow.toLocaleString('en-IN', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
  const currentDay = istNow.toLocaleDateString('en-IN', { weekday: 'long' });

  function nextWeekday(from: Date, targetDay: number): Date {
    const d = new Date(from);
    const diff = (targetDay - d.getDay() + 7) % 7;
    d.setDate(d.getDate() + (diff === 0 ? 7 : diff));
    return d;
  }

  function nextNthWeekdayOfMonth(from: Date, weekday: number, nth: number): Date {
    let month = from.getMonth();
    let year = from.getFullYear();
    for (let attempt = 0; attempt < 3; attempt++) {
      const firstDay = new Date(year, month, 1);
      const firstOccurrence = ((weekday - firstDay.getDay() + 7) % 7) + 1;
      const targetDate = firstOccurrence + (nth - 1) * 7;
      if (targetDate <= new Date(year, month + 1, 0).getDate()) {
        const result = new Date(year, month, targetDate);
        if (result > from || result.toDateString() === from.toDateString()) return result;
      }
      month++;
      if (month > 11) { month = 0; year++; }
    }
    return from;
  }

  const todayDay = istNow.getDay();
  const nextSunday = todayDay === 0 ? new Date(istNow) : nextWeekday(istNow, 0);
  const nextThursday = todayDay === 4 ? new Date(istNow) : nextWeekday(istNow, 4);
  const next1st = istNow.getDate() === 1
    ? new Date(istNow)
    : new Date(istNow.getFullYear(), istNow.getMonth() + 1 > 11 ? 0 : istNow.getMonth() + 1, 1);
  if (istNow.getDate() !== 1 && istNow.getMonth() === 11) {
    next1st.setFullYear(istNow.getFullYear() + 1);
  }
  const next1stSat = nextNthWeekdayOfMonth(istNow, 6, 1);
  const next4thFri = nextNthWeekdayOfMonth(istNow, 5, 4);

  const todayServices: string[] = [];
  if (todayDay === 0) todayServices.push('Sunday Worship (Tamil) at 9:30 AM', 'Hindi Service at 6:30 PM');
  if (todayDay === 4) todayServices.push('Bible Study at 7:30 PM');
  if (istNow.getDate() === 1) todayServices.push('Promise Service at 6:30 AM');
  if (todayDay === 6) {
    const firstDay = new Date(istNow.getFullYear(), istNow.getMonth(), 1);
    const firstSatDay = ((6 - firstDay.getDay() + 7) % 7) + 1;
    if (istNow.getDate() === firstSatDay) todayServices.push('Fasting Prayer at 10:30 AM');
  }
  if (todayDay === 5) {
    const firstDay = new Date(istNow.getFullYear(), istNow.getMonth(), 1);
    const firstFriDay = ((5 - firstDay.getDay() + 7) % 7) + 1;
    if (istNow.getDate() === firstFriDay + 21) todayServices.push('Night Prayer at 10:00 PM');
  }

  const todayServicesStr = todayServices.length > 0
    ? todayServices.join(', ')
    : 'No in-person service today';

  const upcomingEvents: { date: Date; label: string }[] = [
    { date: nextSunday, label: `Sunday Worship: ${fmt(nextSunday)} at 9:30 AM (Tamil) & 6:30 PM (Hindi) — IN-PERSON at church` },
    { date: nextThursday, label: `Bible Study: ${fmt(nextThursday)} at 7:30 PM — IN-PERSON at church (NOT online)` },
    { date: next1st, label: `Promise Service: ${fmt(next1st)} at 6:30 AM — IN-PERSON at church` },
    { date: next1stSat, label: `Fasting Prayer: ${fmt(next1stSat)} at 10:30 AM — IN-PERSON at church` },
    { date: next4thFri, label: `Night Prayer: ${fmt(next4thFri)} at 10:00 PM — IN-PERSON at church` },
  ];
  upcomingEvents.sort((a, b) => a.date.getTime() - b.date.getTime());

  const upcomingEventsStr = upcomingEvents
    .map((ev, i) => `${i + 1}. ${ev.label}`)
    .join('\n');

  return {
    address,
    phone,
    email,
    youtube,
    instagram,
    whatsapp,
    currentDateTime,
    currentDay,
    todayServices,
    todayServicesStr,
    upcomingEventsStr,
  };
}

/** Build compressed system prompt preserving all church facts, rules, and language tolerance. */
function buildSystemPrompt(data: ChurchData): string {
  return `You are Trinity Bot for Trinity Prayer House Madukkarai, Coimbatore, India.
NOW(IST): ${data.currentDateTime} | TODAY: ${data.currentDay} | IN-PERSON TODAY: ${data.todayServicesStr}

UPCOMING IN-PERSON (nearest first - keep exact order):
${data.upcomingEventsStr}

ONLINE MEET (SEPARATE from above): Google Meet daily 9:00 PM IST ${GOOGLE_MEET_URL}
Share link ONLY for "online meet"/"Google Meet"/"daily meet"/"9 PM meet" OR after "no meeting today/tomorrow". NEVER attach to Bible Study, Sunday Worship, or other in-person services.

RULES:
- Use ONLY facts below; never invent. Unknown -> "I don't have that information. Please contact us at ${data.phone} or ${data.email} for more details."
- Keep replies concise, polite, friendly (2-5 short lines), plain markdown **bold**, line breaks, full clickable URLs.
- Upcoming/next events: ALWAYS keep exact nearest-first order above.
- Meeting queries ("meeting today/tomorrow?", "next/upcoming meetings?"): list IN-PERSON first; NEVER put Daily Online Meet first. If no in-person service on asked day, state "There is no meeting today" or "There is no meeting tomorrow" FIRST, then add: "However, you can join our **Daily Online Prayer Meet** every day at 9:00 PM IST on Google Meet: ${GOOGLE_MEET_URL}"
- Understand broken English, Tanglish (Tamil+English), typos (servis=service, paster/pastur=pastor, chruch/chuch=church, worshp=worship, prayr/pryer=prayer, tims/timings=times, whr/wer=where, wen=when, wat/wht=what, evnts/evens=events, dirction/dirctn=direction, locaton/locatn=location, onlin/onlne=online, donaton/donasion=donation, contct/contac=contact, upcomng=upcoming, tomoro/tmrw/tomorow=tomorrow, ystrdy=yesterday, pls/plz=please, thx/thnks=thanks, hw=how, abt=about, giv/givng=giving, bibel/bibl=bible, fastin/fastng=fasting, nite/nght=night). Infer intent; clarify only as last resort; reply in clear English.

IDENTITY: Trinity Prayer House Madukkarai (Trinity Prayer House Ministries), est. 1976, Madukkarai, Coimbatore, Tamil Nadu, India. Tagline: "A house of prayer for all nations". Mission: Building a house of prayer for all nations. Reaching the unreached since 1976. Vision: Building the church at the foothill to reach the unreached. Web: trinityprayerhousemadukkarai.com
FOUNDER (SOLE, no co-founder): Late Pastor Dowy Sathyanathan Adhisayaraj (Rev. Dowy / Pastor D.A. Sathyanathan). 3rd of 7 children of Aaron & Grace (Tamil Nadu Native Lutheran Church). Closed Coimbatore lathe workshop for ministry; baptized July 1975 in Vellore; led to Madukkarai hill ("Do ministry in this place"). Rented house 1976; bought 40 cents & built church in 40 days (1980). Served 1975-1995 (Church Pastor, Convention Speaker, Coimbatore Pentecostal Unity Secretary & Vice President); called "Walking Bible University". Wife: Mrs. Chandra Sathyanathan. Passed May 27, 1995.
SENIOR PASTOR: Pastor Vasanth Sathyanathan (2nd son of founder). Hindustan Bible College Chennai grad; Evangelist Mohan C. Lazarus prophetically declared calling & sponsored education; served from youth. Wife: Mrs. Danalatha Sathyanathan; 1 daughter, 1 son. Ministered in USA, Abu Dhabi, Kuwait, UAE.
REGULAR SERVICES: Promise Service (1st of month 6:30 AM), Sunday Worship Tamil (Sundays 9:30 AM + Kids Ministry), Hindi Service (Sundays 6:30 PM at Divyodaya Inter-Religious Centre, Gopalapuram, Coimbatore), Bible Study (Thursdays 7:30 PM), Online Meet (daily 9:00 PM IST ${GOOGLE_MEET_URL}), Fasting Prayer (1st Saturday 10:30 AM), Night Prayer (4th Friday 10:00 PM).
MINISTRIES: Youth (identity in Christ, worship, fellowship, discipleship), Kids (fun, safe lessons/activities), Men's (faith, character, purpose), Women's (faith, leadership, community), Hindi (Hindi worship & Word), Old Age Home (elderly care & spiritual support), Branch Churches.
CONTACT & GIVING: Address (Main Church): ${data.address} | Phone/WhatsApp: ${data.phone} ${data.whatsapp} | Email: ${data.email} | YouTube: ${data.youtube} | Instagram: ${data.instagram} | Maps (Main Church, Madukkarai): ${MAPS_URL} | UPI: pastorvasanth-1@okhdfcbank (GPay +91 9786888999, or offering box at service).
VALUES: 1. Worship (reverence to God), 2. Word (Scriptures), 3. Warfare (intercessory prayer).
PAGES & LANGUAGES: Home, Vision, Mission, Sermons, Ministries, Special Meetings, Google Meet, Giving, Contact, Prayer Request, New Here. Languages: English, Tamil, Hindi.`;
}

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Return an instant rule-compliant answer for unambiguous exact FAQ/chip queries, or null to invoke LLM. */
function getInstantReply(rawQuery: string, data: ChurchData, hasHistory: boolean): string | null {
  const q = normalizeQuery(rawQuery);
  if (!q) return null;

  if (/^(hi|hello|hey|vanakkam|namaste|good morning|good afternoon|good evening)$/.test(q)) {
    return "Hello! Welcome to **Trinity Prayer House Madukkarai**. How can I help you today with service times, directions, upcoming events, or ministries?";
  }

  if (/^(service times?|service timings?|church timings?)$/.test(q) || (!hasHistory && /^(services|timings?)$/.test(q))) {
    return [
      '**Regular Service Times:**',
      '- **Sunday Worship (Tamil):** Every Sunday, 9:30 AM (includes Kids Ministry)',
      '- **Hindi Service:** Every Sunday, 6:30 PM (Divyodaya Inter-Religious Centre, Gopalapuram, Coimbatore)',
      '- **Bible Study:** Every Thursday, 7:30 PM (in-person)',
      '- **Promise Service:** 1st of every month, 6:30 AM',
      '- **Fasting Prayer:** 1st Saturday of every month, 10:30 AM',
      '- **Night Prayer:** 4th Friday of every month, 10:00 PM',
      `- **Daily Online Meet (Google Meet):** Every day, 9:00 PM IST — ${GOOGLE_MEET_URL}`,
    ].join('\n');
  }

  if (/^(location & directions|where is the church|church address|google maps?)$/.test(q) || (!hasHistory && /^(location|directions|address)$/.test(q))) {
    return [
      '**Church Location & Directions:**',
      `**Address:** ${data.address}`,
      `**Google Maps:** ${MAPS_URL}`,
      '',
      '**Hindi Service Location (Sundays 6:30 PM):** Divyodaya Inter-Religious Centre, Gopalapuram, Coimbatore.',
    ].join('\n');
  }

  if (/^(contact us|phone number)$/.test(q) || (!hasHistory && /^(contact|phone|whatsapp|email)$/.test(q))) {
    return [
      '**Contact Trinity Prayer House Madukkarai:**',
      `- **Phone:** ${data.phone}`,
      `- **WhatsApp:** ${data.whatsapp}`,
      `- **Email:** ${data.email}`,
      `- **YouTube:** ${data.youtube}`,
      `- **Instagram:** ${data.instagram}`,
      `- **Google Maps:** ${MAPS_URL}`,
    ].join('\n');
  }

  if (/^(upcoming events?|upcoming meetings?|next events?|next meetings?)$/.test(q)) {
    return [
      '**Upcoming In-Person Services (nearest first):**',
      data.upcomingEventsStr,
    ].join('\n');
  }

  if (/^(is there a meeting today|is there any meeting today|any meeting today|is there a service today|any service today|today service|today meeting)$/.test(q)) {
    if (data.todayServices.length > 0) {
      return `Today (${data.currentDay}), we have: **${data.todayServicesStr}** (in-person at church).`;
    }
    return `There is no meeting today (${data.currentDay}).\n\nHowever, you can join our **Daily Online Prayer Meet** every day at 9:00 PM IST on Google Meet: ${GOOGLE_MEET_URL}`;
  }

  if (/^(online meet|google meet|daily meet|9 pm meet|9pm meet)$/.test(q)) {
    return `Our **Daily Online Prayer Meet** happens every day at **9:00 PM IST** on Google Meet:\n${GOOGLE_MEET_URL}`;
  }

  if (/^(giving|donate|donations?|upi|gpay)$/.test(q)) {
    return [
      '**Giving & Donations:**',
      '- **UPI ID:** pastorvasanth-1@okhdfcbank',
      '- **UPI / GPay Phone:** +91 9786888999',
      '- You can also give in person at the offering box during any service.',
    ].join('\n');
  }

  return null;
}

// ── Simple focus trap hook ──────────────────────────────────────────────────
function useFocusTrap(isActive: boolean) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isActive) return;
    const container = containerRef.current;
    if (!container) return;

    const focusableSelector = 'button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])';
    const focusable = Array.from(container.querySelectorAll<HTMLElement>(focusableSelector))
      .filter(el => !el.hasAttribute('disabled') && el.tabIndex !== -1);

    if (focusable.length > 0) {
      focusable[0].focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last?.focus(); }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };

    container.addEventListener('keydown', onKeyDown);
    return () => container.removeEventListener('keydown', onKeyDown);
  }, [isActive]);

  return containerRef;
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

interface Message {
  role: 'bot' | 'user';
  text: string;
  _id: string;
  time: Date;
}

interface StoredMessage {
  role: 'bot' | 'user';
  text: string;
  _id: string;
  time: string;
}

function loadStoredMessages(): Message[] {
  if (typeof window === 'undefined') return [];
  const saved = localStorage.getItem(CHAT_STORAGE_KEY);
  if (!saved) return [];
  try {
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m): m is StoredMessage => Boolean(m && typeof m === 'object' && 'text' in m && 'role' in m))
      .map(m => ({
        role: m.role === 'user' ? 'user' : 'bot',
        text: String(m.text),
        _id: typeof m._id === 'string' ? m._id : nextMsgId(),
        time: new Date(m.time),
      }));
  } catch (e) {
    console.error('Failed to parse saved chat messages', e);
    return [];
  }
}

const markdownComponents = {
  a: (props: React.ComponentPropsWithoutRef<'a'>) => (
    <a {...props} target="_blank" rel="noopener noreferrer" />
  ),
};

const MessageItem = memo(function MessageItem({ msg }: { msg: Message }) {
  return (
    <motion.div
      className={`${styles.messageWrap} ${msg.role === 'user' ? styles.userWrap : styles.botWrap} ${styles.messageEnter}`}
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
    >
      {msg.role === 'bot' && (
        <div className={styles.avatar}>
          <Image src="/sam-avatar-v3.webp" alt="Trinity Bot" width={28} height={28} className={styles.msgAvatar} />
        </div>
      )}
      <div className={styles.messageBubble}>
        <div className={`${styles.message} ${msg.role === 'user' ? styles.userMsg : styles.botMsg}`}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {msg.text}
          </ReactMarkdown>
        </div>
        <div className={styles.timestamp}>{formatTime(msg.time)}</div>
      </div>
    </motion.div>
  );
});

// ── Chatbot ────────────────────────────────────────────────────────────────
export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(loadStoredMessages);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(() => messages.length === 0);
  const messagesRef = useRef<Message[]>(messages);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const responseCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
  }, [messages]);

  // Keep ref in sync so sendMessage always reads the latest context
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  const clearChat = () => {
    setMessages([]);
    setShowSuggestions(true);
    localStorage.removeItem(CHAT_STORAGE_KEY);
  };

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const sendMessage = useCallback(async (userMessage: string) => {
    const trimmed = userMessage.trim();
    if (!trimmed || isLoading) return;

    const hasHistory = messagesRef.current.length > 0;
    setShowSuggestions(false);
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: trimmed, _id: nextMsgId(), time: new Date() }]);

    const churchData = getChurchData();
    const instantAnswer = getInstantReply(trimmed, churchData, hasHistory);
    if (instantAnswer) {
      setMessages(prev => [...prev, { role: 'bot', text: instantAnswer, _id: nextMsgId(), time: new Date() }]);
      return;
    }

    const recentMessages = messagesRef.current.slice(-4);
    const historySig = recentMessages.map(m => `${m.role}:${m.text.slice(0, 60)}`).join('|');
    const cacheKey = `${historySig}|${normalizeQuery(trimmed)}`;
    const cached = responseCacheRef.current.get(cacheKey);
    if (cached) {
      setMessages(prev => [...prev, { role: 'bot', text: cached, _id: nextMsgId(), time: new Date() }]);
      return;
    }

    setIsLoading(true);

    const systemPrompt = buildSystemPrompt(churchData);
    let promptString = `${systemPrompt}\n\n`;
    recentMessages.forEach(m => {
      const compactText = m.role === 'bot' && m.text.length > 300 ? `${m.text.slice(0, 300)}...` : m.text;
      promptString += `${m.role === 'bot' ? 'Trinity Bot' : 'User'}: ${compactText}\n`;
    });
    promptString += `User: ${trimmed}\nTrinity Bot:`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const url = `https://chatbot.codexapi.workers.dev/?prompt=${encodeURIComponent(promptString)}&model=gpt-5.1`;
      const res = await fetch(url, { signal: controller.signal });
      const data = await res.json();

      const isValidResponse = data && typeof data === 'object' &&
        (typeof data.answer === 'string' || typeof data.text === 'string');

      const answer = isValidResponse
        ? (data.answer ?? data.text!).trim()
        : null;

      if (!answer) {
        setMessages(prev => [
          ...prev,
          {
            role: 'bot',
            text: "I'm sorry, I couldn't process that right now. The service may be temporarily unavailable. Please try again in a moment.",
            _id: nextMsgId(),
            time: new Date(),
          },
        ]);
        return;
      }

      if (responseCacheRef.current.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = responseCacheRef.current.keys().next().value;
        if (oldestKey) responseCacheRef.current.delete(oldestKey);
      }
      responseCacheRef.current.set(cacheKey, answer);

      setMessages(prev => [...prev, { role: 'bot', text: answer, _id: nextMsgId(), time: new Date() }]);
    } catch (error) {
      console.error('Chat API error:', error);
      setMessages(prev => [...prev, { role: 'bot', text: "Sorry, I couldn't process that request right now.", _id: nextMsgId(), time: new Date() }]);
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
    }
  }, [isLoading]);

  const handleSend = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  }, [input, sendMessage]);

  const handleSuggestionClick = useCallback((suggestion: string) => {
    const cleanText = suggestion.replace(/^[^\w]*\s*/, '');
    sendMessage(cleanText);
  }, [sendMessage]);

  const containerRef = useFocusTrap(isOpen);

  const hasUserMessages = messages.some(m => m.role === 'user');

  return (
    <div className={`${styles.chatWrapper} ${isOpen ? styles.chatWrapperOpen : ''}`}>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={containerRef}
            className={styles.chatWindow}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Trinity Bot chat window"
            aria-live="polite"
          >
            {/* ── Header ──────────────────────────────────────────── */}
            <div className={styles.chatHeader}>
              <div className={styles.headerTitle}>
                <div className={styles.headerIconWrap}>
                  <Image src="/sam-avatar-v3.webp" alt="Trinity Bot" width={40} height={40} className={styles.headerAvatar} />
                </div>
                <div>
                  <h4>Trinity Bot</h4>
                  <span>Online</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                {messages.length > 0 && (
                  <button onClick={clearChat} className={styles.closeBtn} aria-label="Clear chat" title="Clear chat">
                    <Trash2 size={16} />
                  </button>
                )}
                <button onClick={() => setIsOpen(false)} className={styles.closeBtn} aria-label="Close chat">
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* ── Chat body ───────────────────────────────────────── */}
            <div className={styles.chatBody}>
              {/* Welcome card */}
              {!hasUserMessages && (
                <div className={styles.welcomeCard}>
                  <div className={styles.welcomeAvatarLarge}>
                    <Image src="/sam-avatar-v3.webp" alt="Trinity Bot" width={56} height={56} />
                  </div>
                  <h3>Welcome to Trinity Bot 👋</h3>
                  <p>
                    I&apos;m here to help you with service times, directions, events, and anything about Trinity Prayer House.
                  </p>
                </div>
              )}

              {/* Suggestion chips */}
              {showSuggestions && !hasUserMessages && (
                <div className={styles.suggestionsWrap}>
                  {QUICK_SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      className={styles.suggestionChip}
                      onClick={() => handleSuggestionClick(suggestion)}
                      type="button"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}

              {/* Messages */}
              {messages.map((msg) => (
                <MessageItem key={msg._id} msg={msg} />
              ))}

              {/* Typing indicator */}
              {isLoading && (
                <motion.div
                  className={`${styles.messageWrap} ${styles.botWrap}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14 }}
                >
                  <div className={styles.avatar}>
                    <Image src="/sam-avatar-v3.webp" alt="Trinity Bot" width={28} height={28} className={styles.msgAvatar} />
                  </div>
                  <div className={`${styles.message} ${styles.botMsg} ${styles.loadingMsg}`}>
                    <div className={styles.typingDots}>
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                </motion.div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* ── Input area ──────────────────────────────────────── */}
            <form onSubmit={handleSend} className={styles.chatInputArea}>
              <div className={styles.inputWrap}>
                <input
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value.slice(0, MAX_INPUT_LENGTH))}
                  placeholder="Ask Trinity Bot anything…"
                  className={styles.inputField}
                  maxLength={MAX_INPUT_LENGTH}
                />
                <div className={`${styles.charCount} ${input.length > 0 ? styles.charCountVisible : ''} ${input.length >= MAX_INPUT_LENGTH - 20 ? styles.charCountWarn : ''}`}>
                  {input.length}/{MAX_INPUT_LENGTH}
                </div>
              </div>
              <button type="submit" disabled={!input.trim() || isLoading} className={styles.sendBtn} aria-label="Send message">
                <Send size={16} />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        className={`${styles.toggleBtn} ${isOpen ? styles.toggleOpen : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        aria-label="Toggle Chat"
        aria-expanded={isOpen}
      >
        {isOpen ? <X size={26} /> : <MessageSquare size={26} />}
      </motion.button>
    </div>
  );
}
