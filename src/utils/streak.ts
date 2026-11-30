import type { Language, MockAttempt, ProgressAttempt } from '../types/exam.ts';

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, delta: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
}

export interface StreakDayCell {
  key: string;
  label: string;
  active: boolean;
  isToday: boolean;
}

export interface StreakStats {
  currentStreak: number;
  bestStreak: number;
  practicedToday: boolean;
  todayCount: number;
  last7Days: StreakDayCell[];
}

export function computeStreakStats(
  attempts: ProgressAttempt[],
  mockHistory: MockAttempt[],
  lang: Language,
  now: Date = new Date()
): StreakStats {
  const todayKey = toLocalDateKey(now);
  const activeDays = new Set<string>();
  let todayCount = 0;

  attempts.forEach((a) => {
    const dt = new Date(a.attemptedAt);
    if (!Number.isNaN(dt.getTime())) {
      const k = toLocalDateKey(dt);
      activeDays.add(k);
      if (k === todayKey) todayCount += 1;
    }
  });

  mockHistory.forEach((m) => {
    const dt = new Date(m.completedAt);
    if (!Number.isNaN(dt.getTime())) {
      activeDays.add(toLocalDateKey(dt));
    }
  });

  const practicedToday = activeDays.has(todayKey);
  const yesterdayKey = toLocalDateKey(addDays(now, -1));

  let currentStreak = 0;
  if (practicedToday || activeDays.has(yesterdayKey)) {
    let cursor = practicedToday ? now : addDays(now, -1);
    while (activeDays.has(toLocalDateKey(cursor))) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    }
  }

  const sortedDayTimestamps = Array.from(activeDays)
    .map((key) => {
      const [y, m, d] = key.split('-').map(Number);
      return new Date(y, m - 1, d).getTime();
    })
    .sort((a, b) => a - b);

  let bestStreak = 0;
  let running = 0;
  let prevTs: number | null = null;
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  for (const ts of sortedDayTimestamps) {
    if (prevTs !== null && Math.round((ts - prevTs) / ONE_DAY_MS) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > bestStreak) bestStreak = running;
    prevTs = ts;
  }

  const weekdayLabels: Record<Language, string[]> = {
    en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    hi: ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'],
    bn: ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'],
    ta: ['ஞாயி', 'திங்', 'செவ்', 'புத', 'வியா', 'வெள்', 'சனி'],
  };
  const labelsForLang = weekdayLabels[lang] ?? weekdayLabels.en;
  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const d = addDays(now, idx - 6);
    const key = toLocalDateKey(d);
    return {
      key,
      label: labelsForLang[d.getDay()],
      active: activeDays.has(key),
      isToday: key === todayKey,
    };
  });

  return {
    currentStreak,
    bestStreak,
    practicedToday,
    todayCount,
    last7Days,
  };
}
