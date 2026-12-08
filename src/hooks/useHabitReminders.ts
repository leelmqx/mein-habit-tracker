import { useCallback, useEffect, useRef, useState } from 'react';
import type { TranslationStrings } from '../i18n/translations';
import type { AppSettings, Habit, HabitLogs } from '../types';
import { playAlarmRingtone, primeAudioContext, triggerHaptic } from '../utils/audio';
import {
  formatBlockSummary,
  getHabitDayProgress,
  getTodayKey,
  isHabitScheduledOnDate,
  isValidReminderTime,
} from '../utils/habits';

export type NotificationStatus = NotificationPermission | 'unsupported';

export interface ActiveHabitAlarm {
  habitId: string;
  triggeredAtTime: string; // HH:MM
  isSnoozed: boolean;
}

function readNotificationStatus(): NotificationStatus {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

function getCurrentHHMM(date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

async function dispatchSystemNotification(
  title: string,
  body: string,
  tag: string
): Promise<void> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;

  // Prefer Service Worker showNotification on mobile/PWA Chrome where direct `new Notification` can throw
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return;
      }
    }
  } catch {
    // Fall through to standard Notification constructor
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
  } catch {
    // Ignore restricted notification environments
  }
}

interface UseHabitRemindersOptions {
  profileId: string | null;
  habits: Habit[];
  logs: HabitLogs;
  settings: AppSettings;
  t: TranslationStrings;
}

export function useHabitReminders({
  profileId,
  habits,
  logs,
  settings,
  t,
}: UseHabitRemindersOptions) {
  const [notificationStatus, setNotificationStatus] = useState<NotificationStatus>(() =>
    readNotificationStatus()
  );
  const [activeAlarms, setActiveAlarms] = useState<ActiveHabitAlarm[]>([]);

  // Track already-fired scheduled alarms for the current day: key = `${profileId}:${habitId}:${dateKey}:${HH:MM}`
  const firedKeysRef = useRef<Set<string>>(new Set());
  // Track snoozed alarms: map of habitId -> due timestamp in ms
  const snoozeMapRef = useRef<Map<string, number>>(new Map());

  const habitsRef = useRef(habits);
  const logsRef = useRef(logs);
  const settingsRef = useRef(settings);
  const tRef = useRef(t);

  useEffect(() => {
    habitsRef.current = habits;
  }, [habits]);
  useEffect(() => {
    logsRef.current = logs;
  }, [logs]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  // Reset active & snoozed alarms cleanly when switching profiles or signing out
  useEffect(() => {
    setActiveAlarms([]);
    snoozeMapRef.current.clear();
  }, [profileId]);

  // Passively unlock AudioContext on first user interaction so scheduled alarms can play sound
  useEffect(() => {
    const unlock = () => {
      primeAudioContext();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Refresh browser notification permission whenever user returns to the tab
  useEffect(() => {
    const syncPermission = () => {
      setNotificationStatus(readNotificationStatus());
    };
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', syncPermission);
    return () => {
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', syncPermission);
    };
  }, []);

  // Automatically dismiss active alarms when the habit is completed or deleted
  useEffect(() => {
    const todayKey = getTodayKey();
    setActiveAlarms((prev) => {
      if (prev.length === 0) return prev;
      const filtered = prev.filter((alarm) => {
        const habit = habits.find((h) => h.id === alarm.habitId);
        if (!habit) return false;
        const progress = getHabitDayProgress(habit, logs, todayKey);
        return !progress.isComplete;
      });
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [habits, logs]);

  const fireAlarmForHabit = useCallback((habit: Habit, timeLabel: string, isSnoozed: boolean) => {
    const currentSettings = settingsRef.current;
    const currentT = tRef.current;

    if (currentSettings.soundEnabled) {
      playAlarmRingtone();
    }
    if (currentSettings.hapticsEnabled) {
      triggerHaptic([220, 100, 220, 100, 320], true);
    }

    const summary = formatBlockSummary(habit, currentT);
    const body = habit.note?.trim()
      ? `${currentT.alarmNotifBody(summary)} — ${habit.note.trim().slice(0, 120)}`
      : currentT.alarmNotifBody(summary);

    void dispatchSystemNotification(
      `Takt · ${habit.name}`,
      body,
      `takt-alarm-${habit.id}`
    );

    setActiveAlarms((prev) => {
      const rest = prev.filter((a) => a.habitId !== habit.id);
      return [{ habitId: habit.id, triggeredAtTime: timeLabel, isSnoozed }, ...rest];
    });
  }, []);

  const checkDueReminders = useCallback(() => {
    if (!profileId) return;
    const now = new Date();
    const nowMs = now.getTime();
    const todayKey = getTodayKey();
    const currentHHMM = getCurrentHHMM(now);
    const currentHabits = habitsRef.current;
    const currentLogs = logsRef.current;

    // 1. Check scheduled HH:MM reminders
    for (const habit of currentHabits) {
      if (!habit.reminderEnabled || !isValidReminderTime(habit.reminderTime)) continue;
      if (habit.reminderTime !== currentHHMM) continue;
      if (!isHabitScheduledOnDate(habit, todayKey)) continue;

      const progress = getHabitDayProgress(habit, currentLogs, todayKey);
      if (progress.isComplete) continue;

      const fireKey = `${profileId}:${habit.id}:${todayKey}:${habit.reminderTime}`;
      if (firedKeysRef.current.has(fireKey)) continue;
      firedKeysRef.current.add(fireKey);

      fireAlarmForHabit(habit, habit.reminderTime, false);
    }

    // 2. Check 5-minute snoozed alarms
    for (const [habitId, dueMs] of Array.from(snoozeMapRef.current.entries())) {
      if (nowMs < dueMs) continue;
      snoozeMapRef.current.delete(habitId);

      const habit = currentHabits.find((h) => h.id === habitId);
      if (!habit) continue;
      if (!isHabitScheduledOnDate(habit, todayKey)) continue;
      const progress = getHabitDayProgress(habit, currentLogs, todayKey);
      if (progress.isComplete) continue;

      fireAlarmForHabit(habit, getCurrentHHMM(now), true);
    }
  }, [fireAlarmForHabit, profileId]);

  useEffect(() => {
    if (!profileId) return;
    checkDueReminders();
    const intervalId = window.setInterval(checkDueReminders, 4000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkDueReminders();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [checkDueReminders, profileId]);

  const requestNotificationPermission = useCallback(async (): Promise<NotificationStatus> => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setNotificationStatus('unsupported');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationStatus(result);
      return result;
    } catch {
      const current = readNotificationStatus();
      setNotificationStatus(current);
      return current;
    }
  }, []);

  const dismissAlarm = useCallback((habitId: string) => {
    snoozeMapRef.current.delete(habitId);
    setActiveAlarms((prev) => prev.filter((a) => a.habitId !== habitId));
  }, []);

  const snoozeAlarm = useCallback((habitId: string, minutes = 5) => {
    snoozeMapRef.current.set(habitId, Date.now() + minutes * 60 * 1000);
    setActiveAlarms((prev) => prev.filter((a) => a.habitId !== habitId));
  }, []);

  const triggerTestAlarm = useCallback(() => {
    primeAudioContext();
    if (settingsRef.current.soundEnabled) {
      playAlarmRingtone();
    }
    if (settingsRef.current.hapticsEnabled) {
      triggerHaptic([220, 100, 220, 100, 320], true);
    }
    void dispatchSystemNotification(
      `Takt · ${tRef.current.alarmBannerLabel}`,
      tRef.current.notifCardDesc,
      'takt-alarm-test'
    );
  }, []);

  return {
    notificationStatus,
    activeAlarms,
    requestNotificationPermission,
    dismissAlarm,
    snoozeAlarm,
    triggerTestAlarm,
  };
}
