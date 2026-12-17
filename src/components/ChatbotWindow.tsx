'use client';

import React, { memo, useState, useEffect, useRef, useCallback } from 'react';
import { X, Send, Trash2 } from 'lucide-react';
import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  cleanSuggestionText,
  normalizeChatQuery,
  safeMarkdownUrlTransform,
} from '@/lib/chatbotUtils';
import { getChurchScheduleSnapshot } from '@/lib/istSchedule';
import { useLang, type Language } from './LangContext';
import styles from './Chatbot.module.css';

let _nextMsgId = 0;
const nextMsgId = () => `${Date.now().toString(36)}-${(++_nextMsgId).toString(36)}`;

const MAX_INPUT_LENGTH = 500;
const CHAT_STORAGE_KEY = 'tph_chatbot_messages';
const REQUEST_TIMEOUT_MS = 20000;
const MAX_CACHE_ENTRIES = 50;
const MAX_STORED_MESSAGES = 40;
const MAX_STORED_TEXT_LEN = 4000;
const GOOGLE_MEET_URL = 'https://meet.google.com/gct-xkdh-cni';
const MAPS_URL = 'https://www.google.com/maps/dir/?api=1&destination=Trinity+Prayer+House+Madukkarai+Coimbatore';

const CHAT_COPY: Record<
  Language,
  {
    botName: string;
    online: string;
    welcomeTitle: string;
    welcomeDesc: string;
    placeholder: string;
    clearChat: string;
    closeChat: string;
    sendMessage: string;
    unavailableError: string;
    networkError: string;
    suggestions: { label: string; query: string }[];
  }
> = {
  en: {
    botName: 'Trinity Bot',
    online: 'Online',
    welcomeTitle: 'Welcome to Trinity Bot 👋',
    welcomeDesc: "I'm here to help you with service times, directions, events, and anything about Trinity Prayer House.",
    placeholder: 'Ask Trinity Bot anything…',
    clearChat: 'Clear chat',
    closeChat: 'Close chat',
    sendMessage: 'Send message',
    unavailableError: "I'm sorry, I couldn't process that right now. The service may be temporarily unavailable. Please try again in a moment.",
    networkError: "Sorry, I couldn't process that request right now.",
    suggestions: [
      { label: '⛪ Service times', query: 'Service times' },
      { label: '📍 Location & directions', query: 'Location & directions' },
      { label: '📞 Contact us', query: 'Contact us' },
      { label: '🙏 Upcoming events', query: 'Upcoming events' },
    ],
  },
  ta: {
    botName: 'டிரினிட்டி பாட்',
    online: 'ஆன்லைன்',
    welcomeTitle: 'டிரினிட்டி பாட்டிற்கு வரவேற்கிறோம் 👋',
    welcomeDesc: 'ஆராதனை நேரங்கள், வழிகாட்டுதல், சிறப்பு கூட்டங்கள் மற்றும் டிரினிட்டி ஜெப இல்லம் குறித்த தகவல்களுக்கு நான் உதவத் தயாராக இருக்கிறேன்.',
    placeholder: 'எதையும் கேளுங்கள்…',
    clearChat: 'உரையாடலை அழி',
    closeChat: 'உரையாடலை மூடு',
    sendMessage: 'செய்தி அனுப்பு',
    unavailableError: 'மன்னிக்கவும், இப்போது பதிலளிக்க முடியவில்லை. சிறிது நேரத்தில் மீண்டும் முயற்சிக்கவும்.',
    networkError: 'மன்னிக்கவும், இந்தக் கோரிக்கையை இப்போது செயல்படுத்த முடியவில்லை.',
    suggestions: [
      { label: '⛪ ஆராதனை நேரங்கள்', query: 'ஆராதனை நேரங்கள்' },
      { label: '📍 முகவரி & வழி', query: 'முகவரி & வழி' },
      { label: '📞 தொடர்பு கொள்ள', query: 'தொடர்பு கொள்ள' },
      { label: '🙏 வரவிருக்கும் கூட்டங்கள்', query: 'வரவிருக்கும் கூட்டங்கள்' },
    ],
  },
  hi: {
    botName: 'ट्रिनिटी बॉट',
    online: 'ऑनलाइन',
    welcomeTitle: 'ट्रिनिटी बॉट में आपका स्वागत है 👋',
    welcomeDesc: 'आराधना के समय, पता, विशेष बैठकों और ट्रिनिटी प्रेयर हाउस से जुड़ी किसी भी जानकारी के लिए मैं यहाँ हूँ।',
    placeholder: 'कुछ भी पूछें…',
    clearChat: 'चैट साफ करें',
    closeChat: 'चैट बंद करें',
    sendMessage: 'संदेश भेजें',
    unavailableError: 'क्षमा करें, अभी यह सेवा अस्थायी रूप से उपलब्ध नहीं है। कृपया थोड़ी देर बाद पुनः प्रयास करें।',
    networkError: 'क्षमा करें, अभी आपका अनुरोध पूरा नहीं हो सका।',
    suggestions: [
      { label: '⛪ आराधना का समय', query: 'आराधना का समय' },
      { label: '📍 स्थान और दिशा', query: 'स्थान और दिशा' },
      { label: '📞 संपर्क करें', query: 'संपर्क करें' },
      { label: '🙏 आगामी बैठकें', query: 'आगामी बैठकें' },
    ],
  },
};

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

  const {
    currentDateTime,
    currentDay,
    todayServices,
    todayServicesStr,
    upcomingEventsStr,
  } = getChurchScheduleSnapshot();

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

function getInstantReply(rawQuery: string, data: ChurchData, hasHistory: boolean, lang: Language): string | null {
  const q = normalizeChatQuery(rawQuery);
  if (!q) return null;

  if (q === 'ஆராதனை நேரங்கள்') {
    return [
      '**வழக்கமான ஆராதனை நேரங்கள்:**',
      '- **ஞாயிறு ஆராதனை (தமிழ்):** ஒவ்வொரு ஞாயிறும் காலை 9:30 மணி (குழந்தைகள் ஊழியம் உட்பட)',
      '- **இந்தி ஆராதனை:** ஒவ்வொரு ஞாயிறும் மாலை 6:30 மணி (திவ்யோதயா மையம், கோபாலபுரம், கோயம்புத்தூர்)',
      '- **வேதப்படிப்பு:** ஒவ்வொரு வியாழனும் இரவு 7:30 மணி (நேரில்)',
      '- **வாக்குத்தத்த ஆராதனை:** ஒவ்வொரு மாதமும் 1-ஆம் தேதி காலை 6:30 மணி',
      '- **உபவாச ஜெபம்:** ஒவ்வொரு மாதமும் முதல் சனிக்கிழமை காலை 10:30 மணி',
      '- **இரவு ஜெபம்:** ஒவ்வொரு மாதமும் 4-வது வெள்ளிக்கிழமை இரவு 10:00 மணி',
      `- **தினசரி ஆன்லைன் கூட்டம் (Google Meet):** தினமும் இரவு 9:00 மணி IST — ${GOOGLE_MEET_URL}`,
    ].join('\n');
  }
  if (q === 'ஆராதனை நேரம்') return null;

  if (q === 'முகவரி & வழி' || q === 'முகவரி வழி') {
    return [
      '**சபை முகவரி & வழிகாட்டுதல்:**',
      `**முகவரி:** ${data.address}`,
      `**Google Maps:** ${MAPS_URL}`,
      '',
      '**இந்தி ஆராதனை இடம் (ஞாயிறு மாலை 6:30):** திவ்யோதயா சர்வ சமய மையம், கோபாலபுரம், கோயம்புத்தூர்.',
    ].join('\n');
  }

  if (q === 'தொடர்பு கொள்ள') {
    return [
      '**டிரினிட்டி ஜெப இல்லம் மடுக்கரை — தொடர்பு:**',
      `- **தொலைபேசி:** ${data.phone}`,
      `- **WhatsApp:** ${data.whatsapp}`,
      `- **மின்னஞ்சல்:** ${data.email}`,
      `- **YouTube:** ${data.youtube}`,
      `- **Instagram:** ${data.instagram}`,
      `- **Google Maps:** ${MAPS_URL}`,
    ].join('\n');
  }

  if (q === 'வரவிருக்கும் கூட்டங்கள்') {
    return [
      '**வரவிருக்கும் நேரடி ஆராதனைகள் (அடுத்தவை முதலில்):**',
      data.upcomingEventsStr,
    ].join('\n');
  }

  if (q === 'आराधना का समय') {
    return [
      '**नियमित आराधना समय:**',
      '- **रविवार आराधना (तमिल):** हर रविवार सुबह 9:30 बजे (बच्चों की सेवकाई सहित)',
      '- **हिंदी आराधना:** हर रविवार शाम 6:30 बजे (दिव्योदय अंतर-धार्मिक केंद्र, गोपालपुरम, कोयम्बटूर)',
      '- **बाइबल अध्ययन:** हर गुरुवार शाम 7:30 बजे (प्रत्यक्ष सभा)',
      '- **प्रतिज्ञा आराधना:** हर महीने की 1 तारीख, सुबह 6:30 बजे',
      '- **उपवास प्रार्थना:** हर महीने का पहला शनिवार, सुबह 10:30 बजे',
      '- **रात्रि प्रार्थना:** हर महीने का चौथा शुक्रवार, रात 10:00 बजे',
      `- **दैनिक ऑनलाइन मीट (Google Meet):** प्रतिदिन रात 9:00 बजे IST — ${GOOGLE_MEET_URL}`,
    ].join('\n');
  }

  if (q === 'स्थान और दिशा') {
    return [
      '**चर्च का स्थान और दिशा-निर्देश:**',
      `**पता:** ${data.address}`,
      `**Google Maps:** ${MAPS_URL}`,
      '',
      '**हिंदी आराधना स्थान (रविवार शाम 6:30 बजे):** दिव्योदय अंतर-धार्मिक केंद्र, गोपालपुरम, कोयम्बटूर।',
    ].join('\n');
  }

  if (q === 'संपर्क करें') {
    return [
      '**ट्रिनिटी प्रेयर हाउस मदुक्करै — संपर्क विवरण:**',
      `- **फ़ोन:** ${data.phone}`,
      `- **WhatsApp:** ${data.whatsapp}`,
      `- **ईमेल:** ${data.email}`,
      `- **YouTube:** ${data.youtube}`,
      `- **Instagram:** ${data.instagram}`,
      `- **Google Maps:** ${MAPS_URL}`,
    ].join('\n');
  }

  if (q === 'आगामी बैठकें') {
    return [
      '**आगामी प्रत्यक्ष आराधना सेवाएँ:**',
      data.upcomingEventsStr,
    ].join('\n');
  }

  if (/^(hi|hello|hey|vanakkam|namaste|good morning|good afternoon|good evening)$/.test(q)) {
    if (lang === 'ta') {
      return 'வணக்கம்! **டிரினிட்டி ஜெப இல்லம் மடுக்கரை**-க்கு அன்புடன் வரவேற்கிறோம். ஆராதனை நேரங்கள், முகவரி, சிறப்பு கூட்டங்கள் அல்லது ஊழியங்கள் குறித்து எவ்வாறு உதவலாம்?';
    }
    if (lang === 'hi') {
      return 'नमस्ते! **ट्रिनिटी प्रेयर हाउस मदुक्करै** में आपका हार्दिक स्वागत है। मैं आराधना के समय, पता, बैठकों या सेवकाइयों के बारे में आपकी कैसे सहायता कर सकता हूँ?';
    }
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

function useFocusTrap(isActive: boolean, onClose: () => void) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isActive) return;
    const container = containerRef.current;
    if (!container) return;

    const focusableSelector = 'button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])';
    const focusable = Array.from(container.querySelectorAll<HTMLElement>(focusableSelector))
      .filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1);

    if (focusable.length > 0) {
      focusable[0].focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last?.focus(); }
      } else if (document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };

    container.addEventListener('keydown', onKeyDown);
    return () => container.removeEventListener('keydown', onKeyDown);
  }, [isActive, onClose]);

  return containerRef;
}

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

function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value) =>
    key === '__proto__' || key === 'constructor' || key === 'prototype' ? undefined : value
  );
}

function loadStoredMessages(): Message[] {
  if (typeof window === 'undefined') return [];
  const saved = localStorage.getItem(CHAT_STORAGE_KEY);
  if (!saved) return [];
  try {
    const parsed: unknown = safeJsonParse(saved);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(-MAX_STORED_MESSAGES)
      .filter((m): m is StoredMessage => Boolean(m && typeof m === 'object' && 'text' in m && 'role' in m))
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'bot',
        text: String(m.text).slice(0, MAX_STORED_TEXT_LEN),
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
    <div className={`${styles.messageWrap} ${msg.role === 'user' ? styles.userWrap : styles.botWrap} ${styles.messageEnter}`}>
      {msg.role === 'bot' && (
        <div className={styles.avatar}>
          <Image src="/sam-avatar-v3.webp" alt="Trinity Bot" width={28} height={28} className={styles.msgAvatar} />
        </div>
      )}
      <div className={styles.messageBubble}>
        <div className={`${styles.message} ${msg.role === 'user' ? styles.userMsg : styles.botMsg}`}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={markdownComponents}
            urlTransform={safeMarkdownUrlTransform}
          >
            {msg.text}
          </ReactMarkdown>
        </div>
        <div className={styles.timestamp}>{formatTime(msg.time)}</div>
      </div>
    </div>
  );
});

export default function ChatbotWindow({ onClose }: { onClose: () => void }) {
  const { lang } = useLang();
  const copy = CHAT_COPY[lang] ?? CHAT_COPY.en;
  const [messages, setMessages] = useState<Message[]>(loadStoredMessages);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(() => messages.length === 0);
  const messagesRef = useRef<Message[]>(messages);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const responseCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-MAX_STORED_MESSAGES)));
    } catch { /* ignore storage quota errors */ }
  }, [messages]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const clearChat = () => {
    setMessages([]);
    setShowSuggestions(true);
    localStorage.removeItem(CHAT_STORAGE_KEY);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = useCallback(async (userMessage: string) => {
    const trimmed = userMessage.trim();
    if (!trimmed || isLoading) return;

    const hasHistory = messagesRef.current.length > 0;
    setShowSuggestions(false);
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: trimmed, _id: nextMsgId(), time: new Date() }]);

    const churchData = getChurchData();
    const instantAnswer = getInstantReply(trimmed, churchData, hasHistory, lang);
    if (instantAnswer) {
      setMessages((prev) => [...prev, { role: 'bot', text: instantAnswer, _id: nextMsgId(), time: new Date() }]);
      return;
    }

    const recentMessages = messagesRef.current.slice(-4);
    const historySig = recentMessages.map((m) => `${m.role}:${m.text.slice(0, 60)}`).join('|');
    const cacheKey = `${historySig}|${normalizeChatQuery(trimmed)}`;
    const cached = responseCacheRef.current.get(cacheKey);
    if (cached) {
      setMessages((prev) => [...prev, { role: 'bot', text: cached, _id: nextMsgId(), time: new Date() }]);
      return;
    }

    setIsLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: recentMessages.map((m) => ({ role: m.role, text: m.text })),
        }),
        signal: controller.signal,
      });
      const data = await res.json();

      const isValidResponse = data && typeof data === 'object' &&
        (typeof data.answer === 'string' || typeof data.text === 'string');

      const answer = res.ok && isValidResponse
        ? (data.answer ?? data.text!).trim()
        : null;

      if (!answer) {
        const errMsg = typeof data?.error === 'string' && res.status === 429
          ? data.error
          : copy.unavailableError;
        setMessages((prev) => [
          ...prev,
          {
            role: 'bot',
            text: errMsg,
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

      setMessages((prev) => [...prev, { role: 'bot', text: answer, _id: nextMsgId(), time: new Date() }]);
    } catch (error) {
      console.error('Chat API error:', error);
      setMessages((prev) => [
        ...prev,
        { role: 'bot', text: copy.networkError, _id: nextMsgId(), time: new Date() },
      ]);
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
    }
  }, [isLoading, lang, copy.unavailableError, copy.networkError]);

  const handleSend = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  }, [input, sendMessage]);

  const handleSuggestionClick = useCallback((suggestion: string) => {
    sendMessage(cleanSuggestionText(suggestion));
  }, [sendMessage]);

  const containerRef = useFocusTrap(true, onClose);
  const hasUserMessages = messages.some((m) => m.role === 'user');

  return (
    <div
      ref={containerRef}
      className={`${styles.chatWindow} ${styles.chatWindowEnter}`}
      role="dialog"
      aria-modal="true"
      aria-label="Trinity Bot chat window"
      aria-live="polite"
    >
      <div className={styles.chatHeader}>
        <div className={styles.headerTitle}>
          <div className={styles.headerIconWrap}>
            <Image src="/sam-avatar-v3.webp" alt="Trinity Bot" width={40} height={40} className={styles.headerAvatar} />
          </div>
          <div>
            <h4>{copy.botName}</h4>
            <span>{copy.online}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
          {messages.length > 0 && (
            <button type="button" onClick={clearChat} className={styles.closeBtn} aria-label={copy.clearChat} title={copy.clearChat}>
              <Trash2 size={16} />
            </button>
          )}
          <button type="button" onClick={onClose} className={styles.closeBtn} aria-label={copy.closeChat}>
            <X size={18} />
          </button>
        </div>
      </div>

      <div className={styles.chatBody}>
        {!hasUserMessages && (
          <div className={styles.welcomeCard}>
            <div className={styles.welcomeAvatarLarge}>
              <Image src="/sam-avatar-v3.webp" alt={copy.botName} width={56} height={56} />
            </div>
            <h3>{copy.welcomeTitle}</h3>
            <p>{copy.welcomeDesc}</p>
          </div>
        )}

        {showSuggestions && !hasUserMessages && (
          <div className={styles.suggestionsWrap}>
            {copy.suggestions.map((suggestion) => (
              <button
                key={suggestion.query}
                className={styles.suggestionChip}
                onClick={() => handleSuggestionClick(suggestion.query)}
                type="button"
              >
                {suggestion.label}
              </button>
            ))}
          </div>
        )}

        {messages.map((msg) => (
          <MessageItem key={msg._id} msg={msg} />
        ))}

        {isLoading && (
          <div className={`${styles.messageWrap} ${styles.botWrap} ${styles.messageEnter}`}>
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
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSend} className={styles.chatInputArea}>
        <div className={styles.inputWrap}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, MAX_INPUT_LENGTH))}
            placeholder={copy.placeholder}
            className={styles.inputField}
            maxLength={MAX_INPUT_LENGTH}
          />
          <div className={`${styles.charCount} ${input.length > 0 ? styles.charCountVisible : ''} ${input.length >= MAX_INPUT_LENGTH - 20 ? styles.charCountWarn : ''}`}>
            {input.length}/{MAX_INPUT_LENGTH}
          </div>
        </div>
        <button type="submit" disabled={!input.trim() || isLoading} className={styles.sendBtn} aria-label={copy.sendMessage}>
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
