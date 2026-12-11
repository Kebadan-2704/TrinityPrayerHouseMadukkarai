'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Video, X, Bell, BellRing } from 'lucide-react';
import { toast } from 'sonner';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function MeetNotifier() {
  const [showWarning, setShowWarning] = useState(false);
  const [showLive, setShowLive] = useState(false);
  const [dismissedLive, setDismissedLive] = useState(false);
  const [dismissedWarning, setDismissedWarning] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);

  const notifiedRef = useRef(false);
  const warnRef = useRef(false);
  const liveRef = useRef(false);

  useEffect(() => {
    warnRef.current = showWarning;
    liveRef.current = showLive;
  }, [showWarning, showLive]);

  useEffect(() => {
    // Defer service worker registration to idle time so it never competes with LCP
    const registerSw = () => {
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        navigator.serviceWorker
          .register('/sw.js')
          .then((registration) =>
            registration.pushManager.getSubscription().then((sub) => setIsSubscribed(Boolean(sub)))
          )
          .catch(() => {});
      }
    };

    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(registerSw, { timeout: 4000 });
    } else {
      setTimeout(registerSw, 1500);
    }

    const checkTime = () => {
      const now = new Date();
      const istString = now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
      const istTime = new Date(istString);

      const hours = istTime.getHours();
      const minutes = istTime.getMinutes();
      const day = istTime.getDay();

      if (day === 0) {
        notifiedRef.current = false;
        if (warnRef.current) {
          setShowWarning(false);
          setDismissedWarning(false);
        }
        if (liveRef.current) {
          setShowLive(false);
          setDismissedLive(false);
        }
        return;
      }

      if (hours === 20 && minutes === 50) {
        if (!notifiedRef.current) {
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('Trinity Prayer House', {
              body: 'We will be having a meet in 10 minutes. Join us!',
              icon: '/tph-icon-192.png',
            });
          }
          notifiedRef.current = true;
        }
      } else {
        notifiedRef.current = false;
      }

      if (hours === 20 && minutes >= 50) {
        if (!warnRef.current) setShowWarning(true);
      } else if (warnRef.current) {
        setShowWarning(false);
        setDismissedWarning(false);
      }

      if (hours === 21) {
        if (!liveRef.current) setShowLive(true);
      } else if (liveRef.current) {
        setShowLive(false);
        setDismissedLive(false);
      }
    };

    const getNextCheckDelay = () => {
      const now = new Date();
      const istString = now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
      const istTime = new Date(istString);
      const totalMin = istTime.getHours() * 60 + istTime.getMinutes();

      if (totalMin >= 1250 && totalMin < 1320) return 30_000;
      if (totalMin < 1250) {
        return Math.max((1250 - totalMin) * 60_000 - istTime.getSeconds() * 1000, 60_000);
      }
      return 3_600_000;
    };

    checkTime();
    let timerId: ReturnType<typeof setTimeout>;
    const scheduleNext = () => {
      timerId = setTimeout(() => {
        checkTime();
        scheduleNext();
      }, getNextCheckDelay());
    };
    scheduleNext();
    return () => clearTimeout(timerId);
  }, []);

  const subscribeToPush = async () => {
    if (!('serviceWorker' in navigator && 'PushManager' in window)) {
      toast.error('Push notifications are not supported in your browser.');
      return;
    }

    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidPublicKey) {
      toast.error('Push notifications are currently unavailable.');
      return;
    }

    setIsSubscribing(true);
    try {
      // Request notification permission strictly on explicit user gesture
      if ('Notification' in window && Notification.permission === 'default') {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') return;
      }

      await navigator.serviceWorker.register('/sw.js');
      const registration = await navigator.serviceWorker.ready;

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription),
      });

      if (res.ok) {
        setIsSubscribed(true);
        toast.success('You will now receive daily notifications when the meet starts!');
      } else {
        throw new Error('Failed to save subscription');
      }
    } catch (err) {
      console.error('Failed to subscribe:', err);
      toast.error('Failed to enable notifications. Please ensure permissions are allowed.');
    } finally {
      setIsSubscribing(false);
    }
  };

  const isWarningActive = showWarning && !dismissedWarning;
  const isLiveActive = showLive && !dismissedLive;

  if (!isWarningActive && !isLiveActive) return null;

  return (
    <div
      className="page-transition-root"
      aria-live="polite"
      role="region"
      style={{
        position: 'fixed',
        bottom: '95px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        width: 'calc(100% - 32px)',
        maxWidth: '420px',
      }}
    >
      <div
        style={{
          background: isLiveActive ? '#c7a760' : '#121420',
          color: isLiveActive ? '#121420' : '#fff',
          border: isLiveActive ? 'none' : '1px solid rgba(199, 167, 96, 0.4)',
          padding: '16px 20px',
          borderRadius: '16px',
          boxShadow: '0 12px 32px rgba(0,0,0,0.25)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        <Link
          href="/online-meet"
          style={{ display: 'flex', alignItems: 'center', gap: '16px', textDecoration: 'none', color: 'inherit', flex: 1 }}
          onClick={() => (isLiveActive ? setDismissedLive(true) : setDismissedWarning(true))}
        >
          <div
            style={{
              background: isLiveActive ? 'rgba(255,255,255,0.3)' : 'rgba(199, 167, 96, 0.15)',
              color: isLiveActive ? '#121420' : '#c7a760',
              padding: '10px',
              borderRadius: '50%',
              display: 'flex',
            }}
          >
            {isLiveActive ? <Video size={24} /> : <Bell size={24} />}
          </div>
          <div>
            <strong style={{ display: 'block', fontSize: '16px', marginBottom: '2px' }}>
              {isLiveActive ? 'Daily Meet Started!' : 'Upcoming Meet'}
            </strong>
            <span style={{ fontSize: '14px', opacity: 0.9 }}>
              {isLiveActive ? 'Google Meet has started, please join.' : 'We will have a meet in 10 minutes.'}
            </span>
          </div>
        </Link>

        <div style={{ display: 'flex', gap: '8px' }}>
          {!isLiveActive && !isSubscribed && (
            <button
              type="button"
              onClick={subscribeToPush}
              disabled={isSubscribing}
              title="Enable daily notifications"
              style={{
                background: 'rgba(199, 167, 96, 0.2)',
                border: 'none',
                color: '#c7a760',
                cursor: 'pointer',
                padding: '8px',
                display: 'flex',
                borderRadius: '50%',
                transition: 'background 0.2s',
              }}
            >
              <BellRing size={18} />
            </button>
          )}

          <button
            type="button"
            onClick={() => (isLiveActive ? setDismissedLive(true) : setDismissedWarning(true))}
            style={{
              background: isLiveActive ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.1)',
              border: 'none',
              color: isLiveActive ? '#121420' : '#fff',
              cursor: 'pointer',
              padding: '8px',
              display: 'flex',
              borderRadius: '50%',
              transition: 'background 0.2s',
            }}
            aria-label="Dismiss"
          >
            <X size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
