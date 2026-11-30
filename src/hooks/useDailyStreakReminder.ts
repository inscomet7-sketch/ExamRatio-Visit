import { useCallback, useEffect, useState } from 'react';
import type {
  AdminReminderSchedulePreset,
  DailyStudyReminderSlot,
  Language,
  StudyReminderPreferences,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { toLocalDateKey } from '../utils/streak.ts';

const REMINDER_PREFS_KEY = 'examratio_reminder_prefs_v2';
const LEGACY_REMINDER_ENABLED_KEY = 'examratio_reminder_enabled_v1';
const REMINDER_SENT_LOG_KEY = 'examratio_reminder_sent_log_v2';
const NOTIF_PROMPTED_ONCE_KEY = 'examratio_notif_prompted_v1';

export type BrowserPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

function getBrowserPermission(): BrowserPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

export const DEFAULT_LOCAL_REMINDER_PREFS: StudyReminderPreferences = {
  slots: [
    { id: 'slot_1', label: 'Morning Concept & Current Affairs', time: '07:30', enabled: false },
    { id: 'slot_2', label: 'Afternoon Topic-Wise Drill', time: '13:30', enabled: false },
    { id: 'slot_3', label: 'Evening Full Mock / PYQ Session', time: '19:30', enabled: false },
    { id: 'slot_4', label: 'Night Formula & Error Revision', time: '21:45', enabled: false },
    { id: 'slot_5', label: 'Daily Streak Protection Alert', time: '22:30', enabled: false },
  ],
  quietHoursEnabled: true,
  quietHoursStart: '23:00',
  quietHoursEnd: '06:00',
  timezone: getDeviceTimezone(),
};

function hasUserSavedLocalPrefs(): boolean {
  try {
    return Boolean(localStorage.getItem(REMINDER_PREFS_KEY));
  } catch {
    return false;
  }
}

function loadInitialReminderPrefs(): StudyReminderPreferences {
  try {
    const raw = localStorage.getItem(REMINDER_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudyReminderPreferences>;
      if (Array.isArray(parsed.slots) && parsed.slots.length > 0) {
        return {
          slots: parsed.slots.slice(0, 5),
          quietHoursEnabled: parsed.quietHoursEnabled ?? true,
          quietHoursStart: parsed.quietHoursStart || '23:00',
          quietHoursEnd: parsed.quietHoursEnd || '06:00',
          timezone: parsed.timezone || getDeviceTimezone(),
        };
      }
    }
    const legacy = localStorage.getItem(LEGACY_REMINDER_ENABLED_KEY) === 'true';
    if (legacy) {
      return {
        ...DEFAULT_LOCAL_REMINDER_PREFS,
        slots: DEFAULT_LOCAL_REMINDER_PREFS.slots.map((s, idx) =>
          idx === 0 ? { ...s, enabled: true } : s
        ),
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCAL_REMINDER_PREFS;
}

function parseMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Math.max(0, Math.min(23, Number(hStr) || 0));
  const m = Math.max(0, Math.min(59, Number(mStr) || 0));
  return h * 60 + m;
}

function isWithinQuietHours(nowMinutes: number, start: string, end: string): boolean {
  const s = parseMinutes(start);
  const e = parseMinutes(end);
  if (s === e) return false;
  if (s < e) {
    return nowMinutes >= s && nowMinutes < e;
  }
  return nowMinutes >= s || nowMinutes < e;
}

export interface DailyStreakReminderState {
  enabled: boolean;
  permission: BrowserPermissionState;
  inAppBannerVisible: boolean;
  activeReminderLabel: string | null;
  gentlePromptOpen: boolean;
  preferences: StudyReminderPreferences;
  optInBroadcasts: boolean;
  toggleReminder: () => Promise<void>;
  updateSlot: (slotId: string, patch: Partial<DailyStudyReminderSlot>) => Promise<void>;
  updateQuietHours: (patch: {
    quietHoursEnabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  }) => Promise<void>;
  setOptInBroadcasts: (next: boolean) => Promise<void>;
  requestNotificationPermission: () => Promise<BrowserPermissionState>;
  dismissInAppBanner: () => void;
  dismissGentlePrompt: () => void;
  acceptGentlePrompt: () => Promise<void>;
}

export function useDailyStreakReminder(
  practicedToday: boolean,
  currentStreak: number,
  lang: Language,
  studentToken: string | null = null,
  studentUserId: string | null = null
): DailyStreakReminderState {
  const [preferences, setPreferences] = useState<StudyReminderPreferences>(loadInitialReminderPrefs);
  const [optInBroadcasts, setOptInBroadcastsState] = useState<boolean>(true);
  const [permission, setPermission] = useState<BrowserPermissionState>(getBrowserPermission);
  const [inAppBannerVisible, setInAppBannerVisible] = useState<boolean>(false);
  const [activeReminderLabel, setActiveReminderLabel] = useState<string | null>(null);
  const [gentlePromptOpen, setGentlePromptOpen] = useState<boolean>(false);

  const enabled = preferences.slots.some((s) => s.enabled);

  // Sync browser permission state reactively on focus & Permissions API change
  useEffect(() => {
    const syncPerm = () => {
      setPermission(getBrowserPermission());
    };
    window.addEventListener('focus', syncPerm);

    let permStatus: PermissionStatus | null = null;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'notifications' })
        .then((status) => {
          permStatus = status;
          status.onchange = syncPerm;
        })
        .catch(() => {
          // ignore unsupported browser Permissions query
        });
    }

    return () => {
      window.removeEventListener('focus', syncPerm);
      if (permStatus) permStatus.onchange = null;
    };
  }, []);

  // Show gentle 1-time prompt after login when permission is 'default' (never re-prompts if declined or already asked)
  useEffect(() => {
    if (!studentUserId) {
      setGentlePromptOpen(false);
      return;
    }
    if (permission !== 'default') {
      setGentlePromptOpen(false);
      return;
    }
    try {
      const alreadyPrompted = localStorage.getItem(NOTIF_PROMPTED_ONCE_KEY) === '1';
      if (!alreadyPrompted) {
        const timer = window.setTimeout(() => {
          setGentlePromptOpen(true);
        }, 1800);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // ignore
    }
  }, [studentUserId, permission]);

  // Persist locally on change
  useEffect(() => {
    try {
      localStorage.setItem(REMINDER_PREFS_KEY, JSON.stringify(preferences));
    } catch {
      // ignore storage errors
    }
  }, [preferences]);

  // Seed default slots from admin schedule presets when user has not saved custom slots yet
  useEffect(() => {
    let active = true;
    if (hasUserSavedLocalPrefs()) return;

    const loadAdminPresets = async () => {
      try {
        const res = await fetch('/api/notifications/schedules', {
          headers: { 'X-ExamRatio-Client': getOrCreateClientId() },
        });
        if (!res.ok || !active) return;
        const d = (await res.json()) as { schedules?: AdminReminderSchedulePreset[] };
        if (!active || !Array.isArray(d.schedules) || d.schedules.length === 0) return;
        const mappedSlots: DailyStudyReminderSlot[] = d.schedules.slice(0, 5).map((sc) => ({
          id: sc.id,
          label: sc.label,
          time: sc.time,
          enabled: Boolean(sc.enabled) && permission === 'granted',
        }));
        setPreferences((prev) => ({
          ...prev,
          slots: mappedSlots,
        }));
      } catch {
        // ignore offline fallback
      }
    };
    void loadAdminPresets();
    return () => {
      active = false;
    };
  }, [permission]);

  // Fetch synced preferences when authenticated
  useEffect(() => {
    if (!studentUserId) return;
    let active = true;
    const loadServerPrefs = async () => {
      try {
        const headers: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
        if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
        const res = await fetch('/api/notifications/preferences', {
          credentials: 'include',
          headers,
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          optInBroadcasts?: boolean;
          studyReminders?: StudyReminderPreferences;
        };
        if (!active) return;
        if (typeof data.optInBroadcasts === 'boolean') {
          setOptInBroadcastsState(data.optInBroadcasts);
        }
        if (data.studyReminders?.slots?.length) {
          setPreferences({
            ...data.studyReminders,
            timezone: data.studyReminders.timezone || getDeviceTimezone(),
          });
        }
      } catch {
        // ignore offline hiccup
      }
    };
    void loadServerPrefs();
    return () => {
      active = false;
    };
  }, [studentUserId, studentToken]);

  const syncToServer = useCallback(
    async (nextPrefs: StudyReminderPreferences, nextBroadcasts: boolean) => {
      if (!studentUserId) return;
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-ExamRatio-Client': getOrCreateClientId(),
        };
        if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
        await fetch('/api/notifications/preferences', {
          method: 'PUT',
          credentials: 'include',
          headers,
          body: JSON.stringify({
            optInBroadcasts: nextBroadcasts,
            studyReminders: nextPrefs,
          }),
        });
      } catch {
        // ignore
      }
    },
    [studentUserId, studentToken]
  );

  // Never re-prompt users who previously declined notification permissions
  const requestNotificationPermission = useCallback(async (): Promise<BrowserPermissionState> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return 'unsupported';
    }
    if (Notification.permission === 'denied' || Notification.permission === 'granted') {
      setPermission(Notification.permission);
      return Notification.permission;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      try {
        localStorage.setItem(NOTIF_PROMPTED_ONCE_KEY, '1');
      } catch {
        // ignore
      }
      return result;
    } catch {
      const cur = getBrowserPermission();
      setPermission(cur);
      return cur;
    }
  }, []);

  const dismissGentlePrompt = useCallback(() => {
    setGentlePromptOpen(false);
    try {
      localStorage.setItem(NOTIF_PROMPTED_ONCE_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const acceptGentlePrompt = useCallback(async () => {
    setGentlePromptOpen(false);
    try {
      localStorage.setItem(NOTIF_PROMPTED_ONCE_KEY, '1');
    } catch {
      // ignore
    }
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      const nextPrefs: StudyReminderPreferences = {
        ...preferences,
        slots: preferences.slots.map((s, idx) => (idx < 3 ? { ...s, enabled: true } : s)),
      };
      setPreferences(nextPrefs);
      await syncToServer(nextPrefs, optInBroadcasts);
    }
  }, [optInBroadcasts, preferences, requestNotificationPermission, syncToServer]);

  useEffect(() => {
    if (practicedToday) {
      setInAppBannerVisible(false);
    }
  }, [practicedToday]);

  const fireNotification = useCallback(
    async (slot: DailyStudyReminderSlot) => {
      const title = `${slot.label} — ExamRatio Reminder`;
      const body =
        currentStreak > 0
          ? lang === 'hi'
            ? `${slot.label}: अपनी ${currentStreak}-दिन की स्ट्रीक बनाए रखने के लिए 1 प्रश्न हल करें।`
            : `Protect your ${currentStreak}-day study streak with a quick practice set.`
          : lang === 'hi'
          ? `${slot.label}: आज का अभ्यास सत्र शुरू करने का समय!`
          : 'Time for your scheduled study session. Solve 1 quick set now.';

      setActiveReminderLabel(slot.label);
      setInAppBannerVisible(true);

      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;

      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification(title, {
              body,
              icon: '/pwa-192x192.png',
              tag: `examratio-${slot.id}`,
            });
            return;
          }
        }
        const notif = new Notification(title, {
          body,
          icon: '/pwa-192x192.png',
          tag: `examratio-${slot.id}`,
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      } catch {
        // In-app banner remains visible as fallback
      }
    },
    [lang, currentStreak]
  );

  // Evaluate active reminder slots with quiet hours & duplicate prevention
  useEffect(() => {
    if (!enabled) return;

    const checkSlots = () => {
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();

      if (
        preferences.quietHoursEnabled &&
        isWithinQuietHours(nowMinutes, preferences.quietHoursStart, preferences.quietHoursEnd)
      ) {
        return;
      }

      const todayKey = toLocalDateKey(now);
      let sentLog: Record<string, string> = {};
      try {
        const raw = localStorage.getItem(REMINDER_SENT_LOG_KEY);
        if (raw) sentLog = JSON.parse(raw) as Record<string, string>;
      } catch {
        sentLog = {};
      }

      for (const slot of preferences.slots) {
        if (!slot.enabled) continue;
        const slotMinutes = parseMinutes(slot.time);
        if (nowMinutes >= slotMinutes && nowMinutes <= slotMinutes + 30) {
          const sentKey = `${slot.id}:${todayKey}`;
          if (sentLog[sentKey]) continue;
          sentLog[sentKey] = new Date().toISOString();
          try {
            localStorage.setItem(REMINDER_SENT_LOG_KEY, JSON.stringify(sentLog));
          } catch {
            // ignore
          }
          void fireNotification(slot);
          break;
        }
      }
    };

    checkSlots();
    const intervalId = window.setInterval(checkSlots, 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, [enabled, preferences, fireNotification]);

  const toggleReminder = useCallback(async () => {
    const currentlyAny = preferences.slots.some((s) => s.enabled);
    if (!currentlyAny) {
      await requestNotificationPermission();
    }
    const nextPrefs: StudyReminderPreferences = {
      ...preferences,
      slots: preferences.slots.map((s, idx) =>
        idx === 0 ? { ...s, enabled: !currentlyAny } : currentlyAny ? { ...s, enabled: false } : s
      ),
    };
    setPreferences(nextPrefs);
    if (currentlyAny) setInAppBannerVisible(false);
    await syncToServer(nextPrefs, optInBroadcasts);
  }, [preferences, optInBroadcasts, requestNotificationPermission, syncToServer]);

  const updateSlot = useCallback(
    async (slotId: string, patch: Partial<DailyStudyReminderSlot>) => {
      if (patch.enabled) {
        await requestNotificationPermission();
      }
      const nextPrefs: StudyReminderPreferences = {
        ...preferences,
        slots: preferences.slots.map((s) => (s.id === slotId ? { ...s, ...patch } : s)),
      };
      setPreferences(nextPrefs);
      await syncToServer(nextPrefs, optInBroadcasts);
    },
    [preferences, optInBroadcasts, requestNotificationPermission, syncToServer]
  );

  const updateQuietHours = useCallback(
    async (patch: {
      quietHoursEnabled?: boolean;
      quietHoursStart?: string;
      quietHoursEnd?: string;
    }) => {
      const nextPrefs: StudyReminderPreferences = {
        ...preferences,
        ...patch,
      };
      setPreferences(nextPrefs);
      await syncToServer(nextPrefs, optInBroadcasts);
    },
    [preferences, optInBroadcasts, syncToServer]
  );

  const setOptInBroadcasts = useCallback(
    async (next: boolean) => {
      setOptInBroadcastsState(next);
      await syncToServer(preferences, next);
    },
    [preferences, syncToServer]
  );

  const dismissInAppBanner = useCallback(() => {
    setInAppBannerVisible(false);
  }, []);

  return {
    enabled,
    permission,
    inAppBannerVisible,
    activeReminderLabel,
    gentlePromptOpen,
    preferences,
    optInBroadcasts,
    toggleReminder,
    updateSlot,
    updateQuietHours,
    setOptInBroadcasts,
    requestNotificationPermission,
    dismissInAppBanner,
    dismissGentlePrompt,
    acceptGentlePrompt,
  };
}
