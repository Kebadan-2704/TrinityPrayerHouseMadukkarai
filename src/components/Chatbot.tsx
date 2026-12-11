'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { MessageSquare, X } from 'lucide-react';
import styles from './Chatbot.module.css';

// Two-stage lazy load: react-markdown, remark-gfm & chat state only download when user hovers or opens chat
const ChatbotWindow = dynamic(() => import('./ChatbotWindow'), { ssr: false });

const prefetchWindow = () => {
  void import('./ChatbotWindow');
};

export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className={`${styles.chatWrapper} ${isOpen ? styles.chatWrapperOpen : ''}`}>
      {isOpen && <ChatbotWindow onClose={() => setIsOpen(false)} />}

      <button
        type="button"
        className={`${styles.toggleBtn} ${isOpen ? styles.toggleOpen : ''}`}
        onClick={() => setIsOpen((o) => !o)}
        onMouseEnter={prefetchWindow}
        onFocus={prefetchWindow}
        aria-label="Toggle Chat"
        aria-expanded={isOpen}
      >
        {isOpen ? <X size={26} /> : <MessageSquare size={26} />}
      </button>
    </div>
  );
}
