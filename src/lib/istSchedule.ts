export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export interface IstParts {
  year: number;
  month: number;
  date: number;
  day: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Return calendar & clock components in fixed UTC+05:30 (IST) without Intl string re-parsing. */
export function getIstParts(now: Date = new Date()): IstParts {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth(),
    date: ist.getUTCDate(),
    day: ist.getUTCDay(),
    hours: ist.getUTCHours(),
    minutes: ist.getUTCMinutes(),
    seconds: ist.getUTCSeconds(),
  };
}

/** Daily Online Meet runs Mon-Sat at 9:00 PM IST; warning banner starts at 8:50 PM IST. */
export function isDailyMeetWarning(parts: IstParts): boolean {
  return parts.day !== 0 && parts.hours === 20 && parts.minutes >= 50;
}

export function isDailyMeetLive(parts: IstParts): boolean {
  return parts.day !== 0 && parts.hours === 21;
}

export function isDailyMeetBannerActive(parts: IstParts): boolean {
  return parts.day !== 0 && ((parts.hours === 20 && parts.minutes >= 50) || parts.hours === 21);
}

/** Compute next timer interval so idle hours sleep until 20:50 IST instead of polling every 60s. */
export function getMeetNextCheckDelayMs(parts: IstParts): number {
  const totalMin = parts.hours * 60 + parts.minutes;
  if (totalMin >= 1250 && totalMin < 1320) return 30_000;
  if (totalMin < 1250) {
    return Math.max((1250 - totalMin) * 60_000 - parts.seconds * 1000, 60_000);
  }
  return 3_600_000;
}

function nextWeekdayUtc(from: Date, targetDay: number): Date {
  const d = new Date(from.getTime());
  const diff = (targetDay - d.getUTCDay() + 7) % 7;
  d.setUTCDate(d.getUTCDate() + (diff === 0 ? 7 : diff));
  return d;
}

function nextNthWeekdayOfMonthUtc(from: Date, weekday: number, nth: number): Date {
  let month = from.getUTCMonth();
  let year = from.getUTCFullYear();
  const todayMidnight = Date.UTC(year, month, from.getUTCDate());

  for (let attempt = 0; attempt < 3; attempt++) {
    const firstDay = new Date(Date.UTC(year, month, 1));
    const firstOccurrence = ((weekday - firstDay.getUTCDay() + 7) % 7) + 1;
    const targetDate = firstOccurrence + (nth - 1) * 7;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    if (targetDate <= daysInMonth) {
      const candidateMs = Date.UTC(year, month, targetDate);
      if (candidateMs >= todayMidnight) {
        return new Date(candidateMs);
      }
    }
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  return from;
}

export interface ChurchScheduleSnapshot {
  currentDateTime: string;
  currentDay: string;
  todayServices: string[];
  todayServicesStr: string;
  upcomingEventsStr: string;
}

/** Shared IST schedule & upcoming in-person events snapshot for Chatbot client & server prompt. */
export function getChurchScheduleSnapshot(now: Date = new Date()): ChurchScheduleSnapshot {
  const istShifted = new Date(now.getTime() + IST_OFFSET_MS);
  const year = istShifted.getUTCFullYear();
  const month = istShifted.getUTCMonth();
  const date = istShifted.getUTCDate();
  const todayDay = istShifted.getUTCDay();

  const fmt = (d: Date) =>
    d.toLocaleDateString('en-IN', {
      timeZone: 'UTC',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

  const currentDateTime = istShifted.toLocaleString('en-IN', {
    timeZone: 'UTC',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const currentDay = istShifted.toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'long' });

  const todayDateUtc = new Date(Date.UTC(year, month, date));
  const nextSunday = todayDay === 0 ? todayDateUtc : nextWeekdayUtc(todayDateUtc, 0);
  const nextThursday = todayDay === 4 ? todayDateUtc : nextWeekdayUtc(todayDateUtc, 4);
  const next1st =
    date === 1
      ? todayDateUtc
      : new Date(Date.UTC(month === 11 ? year + 1 : year, month === 11 ? 0 : month + 1, 1));
  const next1stSat = nextNthWeekdayOfMonthUtc(todayDateUtc, 6, 1);
  const next4thFri = nextNthWeekdayOfMonthUtc(todayDateUtc, 5, 4);

  const todayServices: string[] = [];
  if (todayDay === 0) {
    todayServices.push('Sunday Worship (Tamil) at 9:30 AM', 'Hindi Service at 6:30 PM');
  }
  if (todayDay === 4) todayServices.push('Bible Study at 7:30 PM');
  if (date === 1) todayServices.push('Promise Service at 6:30 AM');
  if (todayDay === 6) {
    const firstDay = new Date(Date.UTC(year, month, 1));
    const firstSatDay = ((6 - firstDay.getUTCDay() + 7) % 7) + 1;
    if (date === firstSatDay) todayServices.push('Fasting Prayer at 10:30 AM');
  }
  if (todayDay === 5) {
    const firstDay = new Date(Date.UTC(year, month, 1));
    const firstFriDay = ((5 - firstDay.getUTCDay() + 7) % 7) + 1;
    if (date === firstFriDay + 21) todayServices.push('Night Prayer at 10:00 PM');
  }

  const todayServicesStr =
    todayServices.length > 0 ? todayServices.join(', ') : 'No in-person service today';

  const upcomingEvents = [
    {
      date: nextSunday,
      label: `Sunday Worship: ${fmt(nextSunday)} at 9:30 AM (Tamil) & 6:30 PM (Hindi) — IN-PERSON at church`,
    },
    {
      date: nextThursday,
      label: `Bible Study: ${fmt(nextThursday)} at 7:30 PM — IN-PERSON at church (NOT online)`,
    },
    {
      date: next1st,
      label: `Promise Service: ${fmt(next1st)} at 6:30 AM — IN-PERSON at church`,
    },
    {
      date: next1stSat,
      label: `Fasting Prayer: ${fmt(next1stSat)} at 10:30 AM — IN-PERSON at church`,
    },
    {
      date: next4thFri,
      label: `Night Prayer: ${fmt(next4thFri)} at 10:00 PM — IN-PERSON at church`,
    },
  ].sort((a, b) => a.date.getTime() - b.date.getTime());

  return {
    currentDateTime,
    currentDay,
    todayServices,
    todayServicesStr,
    upcomingEventsStr: upcomingEvents.map((ev, i) => `${i + 1}. ${ev.label}`).join('\n'),
  };
}
