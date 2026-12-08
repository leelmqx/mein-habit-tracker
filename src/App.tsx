import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Settings,
  Timer,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { HabitAlarmBanner } from './components/HabitAlarmBanner';
import { HabitCard } from './components/HabitCard';
import { HabitFormSheet, type HabitFormValues } from './components/HabitFormSheet';
import { HistoryView } from './components/HistoryView';
import { MonthCalendar } from './components/MonthCalendar';
import { ProfileFormModal, type ProfileFormValues } from './components/ProfileFormModal';
import { ProfileSelectorScreen } from './components/ProfileSelectorScreen';
import { ProfileSwitcherSheet } from './components/ProfileSwitcherSheet';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { auth, isFirebaseConfigured } from './firebase';
import { useHabitReminders } from './hooks/useHabitReminders';
import { useHabitTimers } from './hooks/useHabitTimers';
import { getTranslations, isRtlLanguage } from './i18n/translations';
import {
  deleteHabitFromCloud,
  deleteUserProfileFromCloud,
  migrateLegacyUserDataToProfile,
  replaceAllProfileCloudData,
  saveHabitBlockStatesToCloud,
  saveHabitsBatchToCloud,
  saveHabitToCloud,
  saveUserProfileToCloud,
  subscribeProfileCloudData,
  subscribeUserProfiles,
} from './services/firestoreSync';
import type {
  AppSettings,
  AppTab,
  BackupPayload,
  Habit,
  HabitCategory,
  HabitLogs,
  UserProfile,
} from './types';
import { playTimerCompleteChime, triggerHaptic } from './utils/audio';
import {
  DEFAULT_CATEGORIES,
  formatReadableDate,
  formatScheduleSummary,
  formatShortDate,
  formatTimerClock,
  getBlockStates,
  getContrastInk,
  getDayNumber,
  getHabitDayProgress,
  getMondayWeekKeys,
  getOverallStreak,
  getTodayKey,
  getWeekdayShort,
  isHabitScheduledOnDate,
  normalizeHexColor,
  resolveCategory,
  shiftDateKey,
} from './utils/habits';
import {
  createStarterHabits,
  deleteLocalProfileData,
  isLocalModeEnabled,
  loadInitialState,
  loadLocalActiveProfileId,
  loadLocalProfileData,
  loadLocalProfiles,
  saveLocalActiveProfileId,
  saveLocalProfileHabits,
  saveLocalProfileLogs,
  saveLocalProfiles,
  saveSettings,
  setLocalModeEnabled,
} from './utils/storage';

export default function App() {
  const initialLocalState = useMemo(() => loadInitialState(), []);

  // Firebase Auth, Local Mode & Multi-Profile state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(() => !isFirebaseConfigured || !auth);
  const [isLocalMode, setIsLocalMode] = useState<boolean>(() => isLocalModeEnabled());
  const [localLoadedProfileId, setLocalLoadedProfileId] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profilesLoaded, setProfilesLoaded] = useState<boolean>(false);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);

  // Profile modals & switcher state
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState<boolean>(false);
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);
  const [editingProfile, setEditingProfile] = useState<UserProfile | null>(null);

  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLogs>({});
  const [settings, setSettings] = useState<AppSettings>(initialLocalState.settings);
  const [categories, setCategories] = useState<HabitCategory[]>(
    () => DEFAULT_CATEGORIES.map((c) => ({ ...c }))
  );
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayKey());
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showCalendar, setShowCalendar] = useState<boolean>(false);
  const [showOtherHabits, setShowOtherHabits] = useState<boolean>(false);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? null,
    [profiles, activeProfileId]
  );

  // Refs for latest state in debounced / async Firestore writes
  const habitsRef = useRef<Habit[]>(habits);
  const logsRef = useRef<HabitLogs>(logs);
  const settingsRef = useRef<AppSettings>(settings);
  const categoriesRef = useRef<HabitCategory[]>(categories);
  const profilesRef = useRef<UserProfile[]>(profiles);
  const activeProfileRef = useRef<UserProfile | null>(activeProfile);
  const profileDebounceRef = useRef<number | null>(null);
  const migrationCheckedUidRef = useRef<string | null>(null);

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
    categoriesRef.current = categories;
  }, [categories]);
  useEffect(() => {
    profilesRef.current = profiles;
  }, [profiles]);
  useEffect(() => {
    activeProfileRef.current = activeProfile;
  }, [activeProfile]);

  // Inline category heading rename + recolor state
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryDraft, setEditingCategoryDraft] = useState<string>('');
  const [editingCategoryColor, setEditingCategoryColor] = useState<string>('#C4F82A');

  // Habit create/edit modal state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [editingFocusSection, setEditingFocusSection] = useState<'note' | 'reminder' | null>(null);

  // Brief non-intrusive feedback toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3400);
  }, []);

  const lang = settings.language;
  const t = useMemo(() => getTranslations(lang), [lang]);

  // Keep <html lang> and RTL direction in sync with the chosen language
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
  }, [lang]);

  // Keep UI preference (language/audio) cached locally so Login & Profile Picker use chosen language
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      setCloudError(null);
      setProfileSwitcherOpen(false);
      setProfileModalOpen(false);
      setCategoryFilter('all');
      setActiveTab('today');

      if (firebaseUser) {
        // Signed-in Firebase account always takes precedence over local mode
        setLocalModeEnabled(false);
        setIsLocalMode(false);
        setLocalLoadedProfileId(null);
        setActiveProfileId(null);
        setHabits([]);
        setLogs({});
        setCategories(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
      } else {
        migrationCheckedUidRef.current = null;
        if (!isLocalModeEnabled()) {
          setActiveProfileId(null);
          setHabits([]);
          setLogs({});
          setCategories(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
          setProfiles([]);
          setProfilesLoaded(false);
        }
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  // 1) Subscribe to account-level profiles list: users/{uid}/profiles
  useEffect(() => {
    if (!authReady || !uid) return;
    setProfilesLoaded(false);

    const unsubscribe = subscribeUserProfiles(uid, {
      onProfiles: (cloudProfiles, { fromCache }) => {
        setCloudError(null);
        setProfiles(cloudProfiles);
        setProfilesLoaded(true);

        // If the server confirms no profiles exist yet, migrate any legacy pre-profile cloud data once
        if (
          cloudProfiles.length === 0 &&
          !fromCache &&
          migrationCheckedUidRef.current !== uid
        ) {
          migrationCheckedUidRef.current = uid;
          const fallbackName =
            user?.displayName?.trim().split(/\s+/)[0] ||
            user?.email?.split('@')[0] ||
            'Mein Profil';
          void migrateLegacyUserDataToProfile(uid, fallbackName, settingsRef.current);
        }
      },
      onError: (error) => {
        setProfilesLoaded(true);
        if (error.code === 'permission-denied') {
          setCloudError('permission-denied');
        }
      },
    });

    return () => {
      unsubscribe();
    };
  }, [authReady, uid, user?.displayName, user?.email]);

  // Keep local categories/settings synchronized with the currently selected profile
  useEffect(() => {
    if (!activeProfile) return;
    setCategories(activeProfile.categories);
    setSettings(activeProfile.settings);
  }, [activeProfile]);

  // If the active profile was deleted from another device, return to the Profile Selector
  useEffect(() => {
    if (profilesLoaded && activeProfileId && !profiles.some((p) => p.id === activeProfileId)) {
      setActiveProfileId(null);
      setHabits([]);
      setLogs({});
    }
  }, [activeProfileId, profiles, profilesLoaded]);

  // 1b) Local Mode: load local profiles from localStorage when using app without account
  useEffect(() => {
    if (!authReady || uid || !isLocalMode) return;
    const localProfiles = loadLocalProfiles(settingsRef.current);
    setCloudError(null);
    setProfiles(localProfiles);
    setProfilesLoaded(true);

    const savedId = loadLocalActiveProfileId();
    const resolvedId =
      savedId && localProfiles.some((p) => p.id === savedId)
        ? savedId
        : localProfiles[0]?.id ?? null;
    setActiveProfileId(resolvedId);
    if (resolvedId) {
      saveLocalActiveProfileId(resolvedId);
    }
  }, [authReady, isLocalMode, uid]);

  // 2) Subscribe strictly to the active profile's isolated habits & logs subcollections (Cloud Mode):
  //    users/{uid}/profiles/{profileId}/habits & .../logs
  useEffect(() => {
    if (!authReady || !uid || !activeProfileId) {
      if (!isLocalMode) {
        setHabits([]);
        setLogs({});
      }
      return;
    }

    const unsubscribe = subscribeProfileCloudData(uid, activeProfileId, {
      onHabits: (cloudHabits) => {
        setCloudError(null);
        setHabits(cloudHabits);
      },
      onLogs: (cloudLogs) => {
        setCloudError(null);
        setLogs(cloudLogs);
      },
      onError: (error) => {
        if (error.code === 'permission-denied') {
          setCloudError('permission-denied');
        }
      },
    });

    return () => {
      unsubscribe();
      if (profileDebounceRef.current) {
        window.clearTimeout(profileDebounceRef.current);
        profileDebounceRef.current = null;
      }
    };
  }, [authReady, isLocalMode, uid, activeProfileId]);

  // 2b) Local Mode: load active profile's habits & logs from localStorage
  useEffect(() => {
    if (!authReady || uid || !isLocalMode) {
      setLocalLoadedProfileId(null);
      return;
    }
    if (!activeProfileId || !activeProfile) {
      setLocalLoadedProfileId(null);
      setHabits([]);
      setLogs({});
      return;
    }
    if (localLoadedProfileId === activeProfileId) {
      return;
    }

    const { habits: localHabits, logs: localLogs } = loadLocalProfileData(
      activeProfileId,
      activeProfile.categories
    );
    setHabits(localHabits);
    setLogs(localLogs);
    setLocalLoadedProfileId(activeProfileId);
    saveLocalActiveProfileId(activeProfileId);
  }, [authReady, isLocalMode, uid, activeProfileId, activeProfile, localLoadedProfileId]);

  // 2c) Local Mode: persist habits & logs automatically whenever they change
  useEffect(() => {
    if (!isLocalMode || uid || !activeProfileId || localLoadedProfileId !== activeProfileId) {
      return;
    }
    saveLocalProfileHabits(activeProfileId, habits);
  }, [habits, isLocalMode, uid, activeProfileId, localLoadedProfileId]);

  useEffect(() => {
    if (!isLocalMode || uid || !activeProfileId || localLoadedProfileId !== activeProfileId) {
      return;
    }
    saveLocalProfileLogs(activeProfileId, logs);
  }, [logs, isLocalMode, uid, activeProfileId, localLoadedProfileId]);

  const scheduleProfileCloudSync = useCallback(
    (nextCategories: HabitCategory[], nextSettings: AppSettings, immediate = false) => {
      const currentProfile = activeProfileRef.current;
      if ((!uid && !isLocalMode) || !currentProfile) return;
      const updatedProfile: UserProfile = {
        ...currentProfile,
        categories: nextCategories,
        settings: nextSettings,
      };
      const nextProfiles = profilesRef.current.map((p) =>
        p.id === updatedProfile.id ? updatedProfile : p
      );
      setProfiles(nextProfiles);

      if (!uid && isLocalMode) {
        saveLocalProfiles(nextProfiles);
        return;
      }

      if (!uid) return;
      if (profileDebounceRef.current) {
        window.clearTimeout(profileDebounceRef.current);
        profileDebounceRef.current = null;
      }
      if (immediate) {
        void saveUserProfileToCloud(uid, updatedProfile);
      } else {
        profileDebounceRef.current = window.setTimeout(() => {
          profileDebounceRef.current = null;
          const latest = activeProfileRef.current;
          if (!latest || latest.id !== updatedProfile.id) return;
          void saveUserProfileToCloud(uid, {
            ...latest,
            categories: categoriesRef.current,
            settings: settingsRef.current,
          });
        }, 650);
      }
    },
    [isLocalMode, uid]
  );

  const handleUpdateSettings = useCallback(
    (nextSettings: AppSettings) => {
      setSettings(nextSettings);
      scheduleProfileCloudSync(categoriesRef.current, nextSettings, true);
    },
    [scheduleProfileCloudSync]
  );

  // Complete next open block automatically when a minutes-habit timer ends
  const handleTimerComplete = useCallback(
    (habitId: string) => {
      const targetHabit = habitsRef.current.find((h) => h.id === habitId);
      if (!targetHabit) return;

      if (settingsRef.current.soundEnabled) {
        playTimerCompleteChime();
      }
      triggerHaptic([120, 60, 180], settingsRef.current.hapticsEnabled);

      const currentStates = getBlockStates(targetHabit, logsRef.current, selectedDate);
      const nextOpenIndex = currentStates.findIndex((done) => !done);
      if (nextOpenIndex === -1) return;

      const updatedStates = [...currentStates];
      updatedStates[nextOpenIndex] = true;

      setLogs((prev) => ({
        ...prev,
        [selectedDate]: {
          ...(prev[selectedDate] ?? {}),
          [habitId]: updatedStates,
        },
      }));

      if (uid && activeProfileId) {
        void saveHabitBlockStatesToCloud(uid, activeProfileId, selectedDate, habitId, updatedStates);
      }

      showToast(t.toastBlockDone(targetHabit.name));
    },
    [activeProfileId, selectedDate, showToast, t, uid]
  );

  const { timers, startOrResume, pause, reset } = useHabitTimers({
    onComplete: handleTimerComplete,
  });

  // Habit reminder alarms & Web Notification permission
  const {
    notificationStatus,
    activeAlarms,
    requestNotificationPermission,
    dismissAlarm,
    snoozeAlarm,
    triggerTestAlarm,
  } = useHabitReminders({
    profileId: activeProfile?.id ?? null,
    habits,
    logs,
    settings,
    t,
  });

  const handleRequestNotificationPermission = useCallback(async () => {
    const result = await requestNotificationPermission();
    if (result === 'granted') {
      showToast(t.toastNotifEnabled);
    } else if (result === 'denied') {
      showToast(t.toastNotifBlocked);
    }
    return result;
  }, [requestNotificationPermission, showToast, t]);

  const handleAlarmComplete = useCallback(
    (habitId: string) => {
      const targetHabit = habitsRef.current.find((h) => h.id === habitId);
      if (!targetHabit) {
        dismissAlarm(habitId);
        return;
      }
      const currentTodayKey = getTodayKey();
      triggerHaptic([16, 30, 16], settingsRef.current.hapticsEnabled);

      const allDoneStates = Array.from({ length: targetHabit.blockCount }, () => true);
      setLogs((prev) => ({
        ...prev,
        [currentTodayKey]: {
          ...(prev[currentTodayKey] ?? {}),
          [habitId]: allDoneStates,
        },
      }));

      if (uid && activeProfileId) {
        void saveHabitBlockStatesToCloud(
          uid,
          activeProfileId,
          currentTodayKey,
          habitId,
          allDoneStates
        );
      }

      dismissAlarm(habitId);
      showToast(t.toastBlockDone(targetHabit.name));
    },
    [activeProfileId, dismissAlarm, showToast, t, uid]
  );

  const handleAlarmSnooze = useCallback(
    (habitId: string) => {
      const targetHabit = habitsRef.current.find((h) => h.id === habitId);
      snoozeAlarm(habitId, 5);
      if (targetHabit) {
        showToast(t.toastAlarmSnoozed(targetHabit.name));
      }
    },
    [showToast, snoozeAlarm, t]
  );

  // Toggle a single block tile
  const handleToggleBlock = useCallback(
    (habitId: string, blockIndex: number) => {
      const targetHabit = habitsRef.current.find((h) => h.id === habitId);
      if (!targetHabit) return;

      triggerHaptic(12, settingsRef.current.hapticsEnabled);

      const states = getBlockStates(targetHabit, logsRef.current, selectedDate);
      const nextStates = [...states];
      nextStates[blockIndex] = !nextStates[blockIndex];

      setLogs((prev) => ({
        ...prev,
        [selectedDate]: {
          ...(prev[selectedDate] ?? {}),
          [habitId]: nextStates,
        },
      }));

      if (uid && activeProfileId) {
        void saveHabitBlockStatesToCloud(uid, activeProfileId, selectedDate, habitId, nextStates);
      }
    },
    [activeProfileId, selectedDate, uid]
  );

  // Toggle entire daily goal at once
  const handleToggleAll = useCallback(
    (habitId: string) => {
      const targetHabit = habitsRef.current.find((h) => h.id === habitId);
      if (!targetHabit) return;

      triggerHaptic([16, 30, 16], settingsRef.current.hapticsEnabled);

      const states = getBlockStates(targetHabit, logsRef.current, selectedDate);
      const allDone = states.every(Boolean);
      const nextStates = states.map(() => !allDone);

      setLogs((prev) => ({
        ...prev,
        [selectedDate]: {
          ...(prev[selectedDate] ?? {}),
          [habitId]: nextStates,
        },
      }));

      if (uid && activeProfileId) {
        void saveHabitBlockStatesToCloud(uid, activeProfileId, selectedDate, habitId, nextStates);
      }
    },
    [activeProfileId, selectedDate, uid]
  );

  // Save new or edited habit (new habits always start from creation date = today)
  const handleSaveHabit = useCallback(
    (values: HabitFormValues, existingId?: string) => {
      const optionalFields: Pick<
        Habit,
        'note' | 'noteColor' | 'reminderTime' | 'reminderEnabled'
      > = {};
      const trimmedNote = values.note?.trim();
      if (trimmedNote) {
        optionalFields.note = trimmedNote.slice(0, 500);
        if (values.noteColor) {
          optionalFields.noteColor = values.noteColor;
        }
      }
      if (values.reminderTime) {
        optionalFields.reminderTime = values.reminderTime;
        optionalFields.reminderEnabled = Boolean(values.reminderEnabled);
      }

      if (existingId) {
        const currentList = habitsRef.current;
        const existingIndex = currentList.findIndex((h) => h.id === existingId);
        const existing = existingIndex >= 0 ? currentList[existingIndex] : null;
        if (!existing) return;

        const updated: Habit = {
          id: existing.id,
          name: values.name,
          unit: values.unit,
          dailyGoal: values.dailyGoal,
          blockCount: values.blockCount,
          accent: values.accent,
          frequency: values.frequency,
          weekdays: values.weekdays,
          createdAt: existing.createdAt,
          ...optionalFields,
        };
        setHabits((prev) => prev.map((h) => (h.id === existingId ? updated : h)));
        reset(existingId);

        if (uid && activeProfileId) {
          void saveHabitToCloud(uid, activeProfileId, updated, existingIndex);
        }
        showToast(t.toastHabitSaved(values.name));
      } else {
        const created: Habit = {
          id:
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `habit-${Date.now()}`,
          name: values.name,
          unit: values.unit,
          dailyGoal: values.dailyGoal,
          blockCount: values.blockCount,
          accent: values.accent,
          frequency: values.frequency,
          weekdays: values.weekdays,
          createdAt: getTodayKey(),
          ...optionalFields,
        };
        const nextOrder = habitsRef.current.length;
        setHabits((prev) => [...prev, created]);

        if (uid && activeProfileId) {
          void saveHabitToCloud(uid, activeProfileId, created, nextOrder);
        }
        showToast(t.toastHabitAdded(values.name));
      }
    },
    [activeProfileId, reset, showToast, t, uid]
  );

  // Delete habit and clean up its log entries
  const handleDeleteHabit = useCallback(
    (habitId: string) => {
      const removed = habitsRef.current.find((h) => h.id === habitId);
      const snapshotLogs = logsRef.current;
      reset(habitId);
      setHabits((prev) => prev.filter((h) => h.id !== habitId));
      setLogs((prev) => {
        const next: HabitLogs = {};
        for (const [dk, dayMap] of Object.entries(prev)) {
          if (!dayMap) continue;
          const copy = { ...dayMap };
          delete copy[habitId];
          if (Object.keys(copy).length > 0) {
            next[dk] = copy;
          }
        }
        return next;
      });
      if (uid && activeProfileId) {
        void deleteHabitFromCloud(uid, activeProfileId, habitId, snapshotLogs);
      }
      if (removed) {
        showToast(t.toastHabitDeleted(removed.name));
      }
    },
    [activeProfileId, reset, showToast, t, uid]
  );

  // Category CRUD
  const handleAddCategory = useCallback(
    (name: string, color: string): HabitCategory => {
      const created: HabitCategory = {
        id:
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `cat-${crypto.randomUUID().slice(0, 8)}`
            : `cat-${Date.now()}`,
        name: name.trim().slice(0, 32) || 'Kategorie',
        color: normalizeHexColor(color),
      };
      const nextCategories = [...categoriesRef.current, created];
      setCategories(nextCategories);
      scheduleProfileCloudSync(nextCategories, settingsRef.current, true);
      showToast(t.toastCategoryCreated(created.name));
      return created;
    },
    [scheduleProfileCloudSync, showToast, t]
  );

  const handleUpdateCategory = useCallback(
    (categoryId: string, patch: { name?: string; color?: string }) => {
      const nextCategories = categoriesRef.current.map((cat) => {
        if (cat.id !== categoryId) return cat;
        return {
          ...cat,
          name: patch.name !== undefined ? patch.name.slice(0, 32) : cat.name,
          color:
            patch.color !== undefined
              ? normalizeHexColor(patch.color, cat.color)
              : cat.color,
        };
      });
      setCategories(nextCategories);
      scheduleProfileCloudSync(nextCategories, settingsRef.current, false);
    },
    [scheduleProfileCloudSync]
  );

  const handleDeleteCategory = useCallback(
    (categoryId: string) => {
      const currentCats = categoriesRef.current;
      if (currentCats.length <= 1) return;
      const target = currentCats.find((c) => c.id === categoryId);
      const remaining = currentCats.filter((c) => c.id !== categoryId);
      const fallbackId = remaining[0].id;

      const updatedHabits = habitsRef.current.map((h) =>
        h.accent === categoryId ? { ...h, accent: fallbackId } : h
      );
      const affectedHabits = updatedHabits
        .map((h, idx) => ({ habit: h, idx }))
        .filter(({ habit }) =>
          habitsRef.current.some((old) => old.id === habit.id && old.accent === categoryId)
        );

      setCategories(remaining);
      setHabits(updatedHabits);
      scheduleProfileCloudSync(remaining, settingsRef.current, true);

      if (uid && activeProfileId && affectedHabits.length > 0) {
        affectedHabits.forEach(({ habit, idx }) => {
          void saveHabitToCloud(uid, activeProfileId, habit, idx);
        });
      }

      if (categoryFilter === categoryId) {
        setCategoryFilter('all');
      }
      if (editingCategoryId === categoryId) {
        setEditingCategoryId(null);
      }
      if (target) {
        showToast(t.toastCategoryRemoved(target.name));
      }
    },
    [activeProfileId, categoryFilter, editingCategoryId, scheduleProfileCloudSync, showToast, t, uid]
  );

  const handleCommitInlineCategory = useCallback(() => {
    if (!editingCategoryId) return;
    const current = categoriesRef.current.find((c) => c.id === editingCategoryId);
    const trimmed = editingCategoryDraft.trim();
    const resolvedName = trimmed || current?.name || 'Kategorie';
    const nextCategories = categoriesRef.current.map((cat) =>
      cat.id === editingCategoryId
        ? {
            ...cat,
            name: resolvedName.slice(0, 32),
            color: normalizeHexColor(editingCategoryColor, cat.color),
          }
        : cat
    );
    setCategories(nextCategories);
    scheduleProfileCloudSync(nextCategories, settingsRef.current, true);
    setEditingCategoryId(null);
    showToast(t.toastCategorySaved(resolvedName));
  }, [
    editingCategoryColor,
    editingCategoryDraft,
    editingCategoryId,
    scheduleProfileCloudSync,
    showToast,
    t,
  ]);

  const handleResetCategories = useCallback(() => {
    const defaults = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    const defaultIds = new Set(defaults.map((c) => c.id));
    const updatedHabits = habitsRef.current.map((h) =>
      defaultIds.has(h.accent) ? h : { ...h, accent: defaults[0].id }
    );
    setCategories(defaults);
    setHabits(updatedHabits);
    setCategoryFilter('all');
    scheduleProfileCloudSync(defaults, settingsRef.current, true);
    if (uid && activeProfileId && updatedHabits.length > 0) {
      void saveHabitsBatchToCloud(uid, activeProfileId, updatedHabits);
    }
    showToast(t.toastDefaultCategories);
  }, [activeProfileId, scheduleProfileCloudSync, showToast, t, uid]);

  const handleImportBackup = useCallback(
    (payload: BackupPayload) => {
      const currentProfile = activeProfileRef.current;
      const nextCategories =
        payload.categories && payload.categories.length > 0
          ? payload.categories
          : categoriesRef.current;
      const prevHabitIds = habitsRef.current.map((h) => h.id);
      const prevLogDateKeys = Object.keys(logsRef.current);

      setHabits(payload.habits);
      setLogs(payload.logs);
      setSettings(payload.settings);
      setCategories(nextCategories);
      setCategoryFilter('all');

      if (uid && currentProfile) {
        void replaceAllProfileCloudData(
          uid,
          currentProfile,
          {
            habits: payload.habits,
            logs: payload.logs,
            categories: nextCategories,
            settings: payload.settings,
          },
          prevHabitIds,
          prevLogDateKeys
        );
      } else if (isLocalMode && currentProfile) {
        scheduleProfileCloudSync(nextCategories, payload.settings, true);
      }

      const nextT = getTranslations(payload.settings.language);
      showToast(nextT.backupImportedMsg(payload.habits.length));
    },
    [isLocalMode, scheduleProfileCloudSync, showToast, uid]
  );

  const handleResetAllData = useCallback(() => {
    const currentProfile = activeProfileRef.current;
    const prevHabitIds = habitsRef.current.map((h) => h.id);
    const prevLogDateKeys = Object.keys(logsRef.current);
    for (const id of Object.keys(timers)) {
      reset(id);
    }
    setHabits([]);
    setLogs({});
    setCategoryFilter('all');
    if (uid && currentProfile) {
      void replaceAllProfileCloudData(
        uid,
        currentProfile,
        {
          habits: [],
          logs: {},
          categories: categoriesRef.current,
          settings: settingsRef.current,
        },
        prevHabitIds,
        prevLogDateKeys
      );
    }
  }, [reset, timers, uid]);

  const handleRestoreStarterHabits = useCallback(() => {
    const starter = createStarterHabits();
    const validIds = new Set(categoriesRef.current.map((c) => c.id));
    const fallbackId = categoriesRef.current[0]?.id ?? 'lime';
    const nextHabits = starter.map((h) =>
      validIds.has(h.accent) ? h : { ...h, accent: fallbackId }
    );
    setHabits(nextHabits);
    if (uid && activeProfileId) {
      void saveHabitsBatchToCloud(uid, activeProfileId, nextHabits);
    }
    showToast(t.toastStarterLoaded);
  }, [activeProfileId, showToast, t, uid]);

  // Multi-profile selection, creation, editing & deletion
  const handleSelectProfile = useCallback(
    (profileId: string) => {
      if (profileId === activeProfileId) return;
      for (const id of Object.keys(timers)) {
        reset(id);
      }
      const target = profilesRef.current.find((p) => p.id === profileId);
      setActiveProfileId(profileId);
      setCategoryFilter('all');
      setShowCalendar(false);
      setShowOtherHabits(false);
      setEditingCategoryId(null);
      setSelectedDate(getTodayKey());
      setActiveTab('today');
      if (target && activeProfileId) {
        showToast(t.toastProfileSwitched(target.name));
      }
    },
    [activeProfileId, reset, showToast, t, timers]
  );

  const handleSaveProfile = useCallback(
    (values: ProfileFormValues, existingId?: string) => {
      if (!uid && !isLocalMode) return;
      if (existingId) {
        const existing = profilesRef.current.find((p) => p.id === existingId);
        if (!existing) return;
        const updated: UserProfile = {
          ...existing,
          name: values.name,
          emoji: values.emoji,
          color: values.color,
        };
        const nextProfiles = profilesRef.current.map((p) => (p.id === existingId ? updated : p));
        setProfiles(nextProfiles);
        if (uid) {
          void saveUserProfileToCloud(uid, updated);
        } else if (isLocalMode) {
          saveLocalProfiles(nextProfiles);
        }
        showToast(t.toastProfileUpdated(updated.name));
      } else {
        const created: UserProfile = {
          id:
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? `prof-${crypto.randomUUID().slice(0, 10)}`
              : `prof-${Date.now()}`,
          name: values.name,
          emoji: values.emoji,
          color: values.color,
          categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
          settings: { ...settingsRef.current },
          createdAt: new Date().toISOString(),
          order:
            profilesRef.current.length > 0
              ? Math.max(...profilesRef.current.map((p) => p.order)) + 1
              : 0,
        };
        const nextProfiles = [...profilesRef.current, created];
        setProfiles(nextProfiles);
        if (uid) {
          void saveUserProfileToCloud(uid, created);
        } else if (isLocalMode) {
          saveLocalProfiles(nextProfiles);
        }
        showToast(t.toastProfileCreated(created.name));
        // If user created a profile from the quick switcher while inside an active profile, switch right into it
        if (activeProfileId) {
          for (const id of Object.keys(timers)) {
            reset(id);
          }
          setActiveProfileId(created.id);
          setCategoryFilter('all');
          setSelectedDate(getTodayKey());
          setActiveTab('today');
        }
      }
    },
    [activeProfileId, isLocalMode, reset, showToast, t, timers, uid]
  );

  const handleDeleteProfile = useCallback(
    (profileId: string) => {
      if (!uid && !isLocalMode) return;
      const target = profilesRef.current.find((p) => p.id === profileId);
      if (activeProfileId === profileId) {
        for (const id of Object.keys(timers)) {
          reset(id);
        }
        setActiveProfileId(null);
        setLocalLoadedProfileId(null);
        setHabits([]);
        setLogs({});
        if (!uid && isLocalMode) {
          saveLocalActiveProfileId(null);
        }
      }
      const nextProfiles = profilesRef.current.filter((p) => p.id !== profileId);
      setProfiles(nextProfiles);
      if (uid) {
        void deleteUserProfileFromCloud(uid, profileId);
      } else if (isLocalMode) {
        saveLocalProfiles(nextProfiles);
        deleteLocalProfileData(profileId);
      }
      if (target) {
        showToast(t.toastProfileDeleted(target.name));
      }
    },
    [activeProfileId, isLocalMode, reset, showToast, t, timers, uid]
  );

  const openCreateProfileModal = useCallback(() => {
    setEditingProfile(null);
    setProfileModalOpen(true);
  }, []);

  const openEditProfileModal = useCallback((profile: UserProfile) => {
    setEditingProfile(profile);
    setProfileModalOpen(true);
  }, []);

  const handleStartLocalMode = useCallback(() => {
    setLocalModeEnabled(true);
    setIsLocalMode(true);
    setCloudError(null);
    showToast(t.toastLocalModeStarted);
  }, [showToast, t]);

  const handleSignOut = useCallback(() => {
    for (const id of Object.keys(timers)) {
      reset(id);
    }
    if (!uid && isLocalMode) {
      setLocalModeEnabled(false);
      setIsLocalMode(false);
      setLocalLoadedProfileId(null);
      setActiveProfileId(null);
      setProfileSwitcherOpen(false);
      setProfileModalOpen(false);
      setProfiles([]);
      setProfilesLoaded(false);
      setHabits([]);
      setLogs({});
      return;
    }
    if (auth) {
      void signOut(auth);
    }
  }, [isLocalMode, reset, timers, uid]);

  const openCreateSheet = () => {
    setEditingHabit(null);
    setEditingFocusSection(null);
    setSheetOpen(true);
  };

  const openEditSheet = (habit: Habit, focusSection?: 'note' | 'reminder') => {
    setEditingHabit(habit);
    setEditingFocusSection(focusSection ?? null);
    setSheetOpen(true);
  };

  // Date & week strip calculations
  const todayKey = getTodayKey();
  const weekDays = useMemo(() => getMondayWeekKeys(selectedDate), [selectedDate]);

  // Split habits into those scheduled on `selectedDate` (respecting `createdAt` + rhythm) vs others
  const scheduledHabits = useMemo(
    () => habits.filter((h) => isHabitScheduledOnDate(h, selectedDate)),
    [habits, selectedDate]
  );

  const unscheduledHabits = useMemo(
    () => habits.filter((h) => !isHabitScheduledOnDate(h, selectedDate)),
    [habits, selectedDate]
  );

  // Group scheduled habits by dynamic categories in category list order
  const activeCategories = useMemo(
    () =>
      categories.filter((cat) =>
        scheduledHabits.some((h) => resolveCategory(h.accent, categories).id === cat.id)
      ),
    [categories, scheduledHabits]
  );

  // Only reset category filter if that category no longer exists in the profile
  useEffect(() => {
    if (
      categoryFilter !== 'all' &&
      !categories.some((cat) => cat.id === categoryFilter)
    ) {
      setCategoryFilter('all');
    }
  }, [categories, categoryFilter]);

  const selectedFilterCategory = useMemo(
    () => categories.find((cat) => cat.id === categoryFilter) ?? null,
    [categories, categoryFilter]
  );

  const groupedHabits = useMemo(() => {
    const categoriesToShow =
      categoryFilter === 'all'
        ? activeCategories
        : activeCategories.filter((cat) => cat.id === categoryFilter);
    return categoriesToShow
      .map((category) => ({
        category,
        items: scheduledHabits.filter(
          (h) => resolveCategory(h.accent, categories).id === category.id
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [activeCategories, categories, categoryFilter, scheduledHabits]);

  const daySummary = useMemo(() => {
    if (scheduledHabits.length === 0) {
      return { completedCount: 0, totalCount: 0, avgPercent: 0 };
    }
    let completedCount = 0;
    let sumPercent = 0;
    for (const h of scheduledHabits) {
      const p = getHabitDayProgress(h, logs, selectedDate);
      if (p.isComplete) completedCount += 1;
      sumPercent += p.percentage;
    }
    return {
      completedCount,
      totalCount: scheduledHabits.length,
      avgPercent: Math.round(sumPercent / scheduledHabits.length),
    };
  }, [scheduledHabits, logs, selectedDate]);

  const overallStreak = useMemo(
    () => getOverallStreak(habits, logs, todayKey),
    [habits, logs, todayKey]
  );

  // Check if any timer is running while user is on another tab
  const runningTimers = useMemo(
    () =>
      Object.values(timers)
        .filter((t) => t.isRunning)
        .map((t) => ({
          timer: t,
          habit: habits.find((h) => h.id === t.habitId),
        }))
        .filter((entry): entry is { timer: typeof entry.timer; habit: Habit } =>
          Boolean(entry.habit)
        ),
    [timers, habits]
  );

  // SVG progress ring math
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference - (daySummary.avgPercent / 100) * ringCircumference;

  if (!authReady) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0B0D10] text-[#F4F6F8]">
        <BrandMark />
      </div>
    );
  }

  const isRunningLocalOnly = isLocalMode && !user;

  if (!user && !isLocalMode) {
    return <AuthScreen t={t} onStartLocalMode={handleStartLocalMode} />;
  }

  // Netflix-style Profile Selector shown right after login (and whenever switching via overview)
  if (!activeProfile) {
    return (
      <>
        <ProfileSelectorScreen
          profiles={profiles}
          profilesLoaded={profilesLoaded}
          userEmail={user?.email ?? null}
          cloudError={cloudError}
          isLocalMode={isRunningLocalOnly}
          t={t}
          onSelectProfile={handleSelectProfile}
          onCreateProfile={openCreateProfileModal}
          onEditProfile={openEditProfileModal}
          onSignOut={handleSignOut}
        />

        <ProfileFormModal
          isOpen={profileModalOpen}
          editingProfile={editingProfile}
          existingProfiles={profiles}
          t={t}
          onClose={() => setProfileModalOpen(false)}
          onSave={handleSaveProfile}
          onDelete={handleDeleteProfile}
        />

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#C4F82A]/40 bg-[#14171D] px-4 py-2.5 text-sm font-medium text-[#F4F6F8] shadow-xl"
          >
            <Check className="h-4 w-4 shrink-0 text-[#C4F82A]" aria-hidden="true" />
            <span className="whitespace-nowrap">{toast}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-[#0B0D10] text-[#F4F6F8]">
      {/* Desktop Top Navigation Bar (Strict 3-zone contract) */}
      <header className="hidden border-b border-white/[0.08] bg-[#0B0D10]/95 backdrop-blur-md md:sticky md:top-0 md:z-30 md:block">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#F4F6F8] whitespace-nowrap shrink-0"
          >
            <BrandMark />
            <span>Takt</span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav aria-label="Navigation" className="flex items-center gap-8 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('today')}
              className={`relative py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'today'
                  ? 'text-[#F4F6F8]'
                  : 'text-[#98A2B3] hover:text-[#F4F6F8]'
              }`}
            >
              {t.navToday}
              {activeTab === 'today' && (
                <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#C4F82A]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`relative py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'history'
                  ? 'text-[#F4F6F8]'
                  : 'text-[#98A2B3] hover:text-[#F4F6F8]'
              }`}
            >
              {t.navHistory}
              {activeTab === 'history' && (
                <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#C4F82A]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`relative py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'text-[#F4F6F8]'
                  : 'text-[#98A2B3] hover:text-[#F4F6F8]'
              }`}
            >
              {t.navSettings}
              {activeTab === 'settings' && (
                <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#C4F82A]" />
              )}
            </button>
          </nav>

          {/* Zone 3: Primary Action + Top-Right Active Profile Switcher Icon */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openCreateSheet}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#C4F82A] px-4 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span>{t.newHabit}</span>
            </button>

            <button
              type="button"
              onClick={() => setProfileSwitcherOpen(true)}
              title={`${activeProfile.name} — ${t.switchProfileBtn}`}
              aria-label={`${activeProfile.name} — ${t.switchProfileBtn}`}
              style={{
                backgroundColor: `${activeProfile.color}24`,
                borderColor: activeProfile.color,
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 text-lg transition-transform hover:scale-[1.05] active:scale-[0.95]"
            >
              <span aria-hidden="true">{activeProfile.emoji}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Non-Sticky Top Bar */}
      <header className="flex items-center justify-between gap-3 px-4 pt-5 pb-2 md:hidden">
        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className="flex min-h-[44px] items-center gap-2.5 text-lg font-bold tracking-tight text-[#F4F6F8] whitespace-nowrap shrink-0"
        >
          <BrandMark />
          <span>Takt</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" t={t} />
          <button
            type="button"
            onClick={openCreateSheet}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C4F82A] px-3.5 text-sm font-semibold text-[#0B0D10] transition-transform active:scale-[0.97] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>{t.newShort}</span>
          </button>

          <button
            type="button"
            onClick={() => setProfileSwitcherOpen(true)}
            title={`${activeProfile.name} — ${t.switchProfileBtn}`}
            aria-label={`${activeProfile.name} — ${t.switchProfileBtn}`}
            style={{
              backgroundColor: `${activeProfile.color}24`,
              borderColor: activeProfile.color,
            }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 text-xl transition-transform active:scale-[0.95]"
          >
            <span aria-hidden="true">{activeProfile.emoji}</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-6xl px-4 pt-3 pb-28 sm:px-6 md:pt-8 md:pb-14">
        {/* Firestore Security Rules / Permission Alert */}
        {cloudError === 'permission-denied' && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#FB7185]/40 bg-[#FB7185]/10 px-4 py-3 text-sm text-[#FDA4AF]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.syncErrorPermission}</span>
          </div>
        )}

        {/* Prominent In-App Habit Reminder Alarm Banner */}
        <HabitAlarmBanner
          alarms={activeAlarms}
          habits={habits}
          categories={categories}
          t={t}
          onComplete={handleAlarmComplete}
          onSnooze={handleAlarmSnooze}
          onDismiss={dismissAlarm}
        />

        {/* Live Timer Jump Banner when browsing other tabs */}
        {activeTab !== 'today' && runningTimers.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="mb-5 flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-[#C4F82A]/35 bg-[#C4F82A]/10 px-4 py-3 text-left transition-colors hover:bg-[#C4F82A]/15"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Timer className="h-4 w-4 shrink-0 text-[#C4F82A]" aria-hidden="true" />
              <span className="truncate text-sm font-medium text-[#F4F6F8]">
                {t.timerActiveBanner(runningTimers[0].habit.name)}
              </span>
            </div>
            <span className="font-mono-tabular shrink-0 text-sm font-semibold text-[#C4F82A]">
              {formatTimerClock(runningTimers[0].timer.remainingSec)}
            </span>
          </button>
        )}

        {/* TAB 1: TODAY (Daily Tracker & Calendar) */}
        {activeTab === 'today' && (
          <div className="space-y-6">
            {/* Hero Summary + Week Strip + Expandable Month Calendar */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#14171D] p-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h1 className="text-xl font-bold tracking-tight text-[#F4F6F8] sm:text-2xl [text-wrap:balance]">
                      {formatReadableDate(selectedDate, t, lang)}
                    </h1>
                    {selectedDate !== todayKey && (
                      <button
                        type="button"
                        onClick={() => setSelectedDate(todayKey)}
                        className="text-xs font-medium text-[#C4F82A] underline underline-offset-4 hover:brightness-110 whitespace-nowrap"
                      >
                        {t.backToToday}
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[#98A2B3] tabular-nums">
                    <span>
                      {t.goalsReached(daySummary.completedCount, daySummary.totalCount)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.overallStreakLabel}: {overallStreak.current}{' '}
                      {overallStreak.current === 1 ? t.daySingular : t.dayPlural}
                    </span>
                  </p>
                </div>

                {/* Progress Ring */}
                <div
                  className="relative flex h-16 w-16 shrink-0 items-center justify-center"
                  aria-label={`Tagesfortschritt ${daySummary.avgPercent} Prozent`}
                >
                  <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                    <circle
                      cx="32"
                      cy="32"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.09)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r={ringRadius}
                      fill="none"
                      stroke="#C4F82A"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                      className="transition-[stroke-dashoffset] duration-300 ease-out"
                    />
                  </svg>
                  <span className="font-mono-tabular absolute text-xs font-semibold text-[#F4F6F8]">
                    {daySummary.avgPercent}%
                  </span>
                </div>
              </div>

              {/* Calendar Toolbar: Week Back/Forward + Month Calendar Toggle */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDate((d) => shiftDateKey(d, -7))}
                    aria-label="Vorherige Woche"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#14171D] text-[#D0D5DD] transition-colors hover:border-white/[0.16] hover:bg-[#1C2029] active:scale-[0.96]"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate((d) => shiftDateKey(d, 7))}
                    aria-label="Nächste Woche"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#14171D] text-[#D0D5DD] transition-colors hover:border-white/[0.16] hover:bg-[#1C2029] active:scale-[0.96]"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="pl-1.5 text-xs text-[#98A2B3] tabular-nums">
                    {formatShortDate(weekDays[0], lang)} – {formatShortDate(weekDays[6], lang)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCalendar((v) => !v)}
                  aria-expanded={showCalendar}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors active:scale-[0.97] whitespace-nowrap shrink-0 ${
                    showCalendar
                      ? 'border-[#C4F82A] bg-[#C4F82A] text-[#0B0D10]'
                      : 'border-white/[0.08] bg-[#14171D] text-[#D0D5DD] hover:border-white/[0.16]'
                  }`}
                >
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  <span>{t.calendar}</span>
                </button>
              </div>

              {/* Expandable Full Month Calendar */}
              {showCalendar && (
                <MonthCalendar
                  habits={habits}
                  logs={logs}
                  categories={categories}
                  selectedDate={selectedDate}
                  lang={lang}
                  t={t}
                  onSelectDate={(dk) => {
                    setSelectedDate(dk);
                    setShowCalendar(false);
                  }}
                />
              )}

              {/* Monday–Sunday 7-Day Date Switcher */}
              <div
                role="tablist"
                aria-label="Wochenkalender"
                className="grid grid-cols-7 gap-1.5 sm:gap-2"
              >
                {weekDays.map((dateKey) => {
                  const isSelected = dateKey === selectedDate;
                  const isToday = dateKey === todayKey;
                  const dueOnDay = habits.filter((h) => isHabitScheduledOnDate(h, dateKey));
                  const allDone =
                    dueOnDay.length > 0 &&
                    dueOnDay.every((h) => getHabitDayProgress(h, logs, dateKey).isComplete);
                  const someDone =
                    dueOnDay.length > 0 &&
                    dueOnDay.some((h) => getHabitDayProgress(h, logs, dateKey).completedBlocks > 0);
                  const hasPlanned = dueOnDay.length > 0;

                  return (
                    <button
                      key={dateKey}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelectedDate(dateKey)}
                      className={`flex min-h-[60px] flex-col items-center justify-center rounded-2xl border px-1 py-2 transition-colors active:scale-[0.97] ${
                        isSelected
                          ? 'border-[#C4F82A] bg-[#C4F82A] text-[#0B0D10]'
                          : isToday
                            ? 'border-[#C4F82A]/45 bg-[#14171D] text-[#F4F6F8] hover:bg-[#1C2029]'
                            : 'border-white/[0.08] bg-[#14171D] text-[#D0D5DD] hover:border-white/[0.16] hover:bg-[#1C2029]'
                      }`}
                    >
                      <span
                        className={`text-[11px] font-medium leading-none ${
                          isSelected
                            ? 'text-[#0B0D10]/80'
                            : isToday
                              ? 'text-[#C4F82A]'
                              : 'text-[#98A2B3]'
                        }`}
                      >
                        {getWeekdayShort(dateKey, lang)}
                      </span>
                      <span className="font-mono-tabular mt-1.5 text-sm font-bold leading-none">
                        {getDayNumber(dateKey)}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-1 w-4 rounded-full ${
                          allDone
                            ? isSelected
                              ? 'bg-[#0B0D10]'
                              : 'bg-[#C4F82A]'
                            : someDone
                              ? isSelected
                                ? 'bg-[#0B0D10]/50'
                                : 'bg-[#C4F82A]/50'
                              : hasPlanned
                                ? isSelected
                                  ? 'bg-[#0B0D10]/25'
                                  : 'bg-white/[0.16]'
                                : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Habits Grouped by Dynamic Customizable Categories */}
            {habits.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] px-6 py-12 text-center">
                <h2 className="text-lg font-semibold text-[#F4F6F8]">{t.noHabitsTitle}</h2>
                <p className="mx-auto mt-2 max-w-sm text-sm text-[#98A2B3]">{t.noHabitsDesc}</p>
                <button
                  type="button"
                  onClick={openCreateSheet}
                  className="mt-6 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-6 text-sm font-semibold text-[#0B0D10] transition-transform active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                  <span>{t.createFirstHabit}</span>
                </button>
              </div>
            ) : scheduledHabits.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] px-6 py-10 text-center">
                <h2 className="text-base font-semibold text-[#F4F6F8]">
                  {t.noScheduledForDate(formatReadableDate(selectedDate, t, lang))}
                </h2>
                <p className="mx-auto mt-1.5 max-w-sm text-sm text-[#98A2B3]">
                  {selectedDate < todayKey ? t.noScheduledPastHint : t.noScheduledFutureHint}
                </p>
                {selectedDate !== todayKey && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayKey)}
                    className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#C4F82A] px-5 text-sm font-semibold text-[#0B0D10] transition-transform active:scale-[0.98]"
                  >
                    {t.backToToday}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {/* Interactive Category Filter Bar (All + existing profile categories) */}
                {categories.length > 0 && (
                  <div
                    role="tablist"
                    aria-label={t.categoriesTitle}
                    className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={categoryFilter === 'all'}
                      onClick={() => setCategoryFilter('all')}
                      className={`min-h-[44px] rounded-xl border px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                        categoryFilter === 'all'
                          ? 'border-[#C4F82A] bg-[#C4F82A] text-[#0B0D10] font-semibold'
                          : 'border-white/[0.08] bg-[#14171D] text-[#D0D5DD] hover:border-white/[0.16]'
                      }`}
                    >
                      {t.all} ({scheduledHabits.length})
                    </button>
                    {categories.map((cat) => {
                      const count = scheduledHabits.filter(
                        (h) => resolveCategory(h.accent, categories).id === cat.id
                      ).length;
                      const isSelected = categoryFilter === cat.id;
                      const ink = getContrastInk(cat.color);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => setCategoryFilter(cat.id)}
                          style={
                            isSelected
                              ? {
                                  backgroundColor: cat.color,
                                  color: ink,
                                  borderColor: 'transparent',
                                }
                              : undefined
                          }
                          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                            isSelected
                              ? 'font-semibold'
                              : count === 0
                                ? 'border-white/[0.06] bg-[#14171D]/60 text-[#98A2B3] hover:border-white/[0.14] hover:text-[#D0D5DD]'
                                : 'border-white/[0.08] bg-[#14171D] text-[#D0D5DD] hover:border-white/[0.16]'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                            style={{
                              backgroundColor: isSelected ? ink : cat.color,
                            }}
                            aria-hidden="true"
                          />
                          <span>{cat.name}</span>
                          <span
                            className={`font-mono-tabular text-xs ${
                              isSelected ? 'opacity-75' : 'text-[#98A2B3]'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Empty Filter State when chosen category has 0 scheduled habits on selectedDate */}
                {groupedHabits.length === 0 && selectedFilterCategory && (
                  <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] px-6 py-9 text-center">
                    <p className="text-sm font-medium text-[#D0D5DD]">
                      {t.filterEmptyCategoryTitle(selectedFilterCategory.name)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('all')}
                      className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/[0.12] bg-[#1C2029] px-5 text-sm font-semibold text-[#F4F6F8] transition-colors hover:bg-[#262B37] active:scale-[0.98]"
                    >
                      {t.filterShowAllBtn}
                    </button>
                  </div>
                )}

                {/* Category Sections with Directly Editable Headings & Colors */}
                {groupedHabits.map(({ category, items }) => {
                  const isEditingThis = editingCategoryId === category.id;

                  return (
                    <section
                      key={category.id}
                      aria-label={`Kategorie ${category.name}`}
                      className="space-y-3"
                    >
                      <div className="flex min-h-[44px] items-center justify-between gap-3">
                        {isEditingThis ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleCommitInlineCategory();
                            }}
                            className="flex flex-1 items-center gap-2"
                          >
                            <label
                              title="Kategoriefarbe ändern"
                              className="relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/[0.14] bg-[#14171D]"
                            >
                              <span
                                className="h-4 w-4 rounded-[4px]"
                                style={{ backgroundColor: editingCategoryColor }}
                                aria-hidden="true"
                              />
                              <input
                                type="color"
                                value={editingCategoryColor}
                                onChange={(e) =>
                                  setEditingCategoryColor(e.target.value.toUpperCase())
                                }
                                aria-label="Kategoriefarbe ändern"
                                className="sr-only"
                              />
                            </label>
                            <input
                              type="text"
                              value={editingCategoryDraft}
                              onChange={(e) => setEditingCategoryDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingCategoryId(null);
                                }
                              }}
                              autoFocus
                              maxLength={32}
                              aria-label="Kategorie-Überschrift umbenennen"
                              placeholder={category.name}
                              className="min-h-[44px] w-full max-w-xs rounded-xl border border-[#C4F82A] bg-[#14171D] px-3 text-sm font-semibold text-[#F4F6F8] focus:outline-none"
                            />
                            <button
                              type="submit"
                              aria-label="Kategorie speichern"
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#C4F82A] text-[#0B0D10] active:scale-[0.96]"
                            >
                              <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCategoryId(null)}
                              aria-label="Bearbeiten abbrechen"
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-[#14171D] text-[#98A2B3] hover:text-[#F4F6F8]"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </form>
                        ) : (
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-[4px]"
                              style={{ backgroundColor: category.color }}
                              aria-hidden="true"
                            />
                            <h2 className="truncate text-base font-semibold tracking-tight text-[#F4F6F8]">
                              {category.name}
                            </h2>
                            <span className="text-xs text-[#98A2B3] tabular-nums whitespace-nowrap">
                              · {items.length}{' '}
                              {items.length === 1 ? t.habitSingular : t.habitPlural}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCategoryId(category.id);
                                setEditingCategoryDraft(category.name);
                                setEditingCategoryColor(category.color);
                              }}
                              aria-label={category.name}
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8] active:scale-[0.96]"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {items.map((habit) => (
                          <HabitCard
                            key={habit.id}
                            habit={habit}
                            category={category}
                            logs={logs}
                            dateKey={selectedDate}
                            lang={lang}
                            t={t}
                            timer={timers[habit.id]}
                            onToggleBlock={handleToggleBlock}
                            onToggleAll={handleToggleAll}
                            onEdit={openEditSheet}
                            onTimerStart={startOrResume}
                            onTimerPause={pause}
                            onTimerReset={reset}
                          />
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}

            {/* Collapsible List of Habits Scheduled on Other Days */}
            {unscheduledHabits.length > 0 && (
              <div className="border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  onClick={() => setShowOtherHabits((v) => !v)}
                  aria-expanded={showOtherHabits}
                  className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-1 text-left text-sm font-medium text-[#98A2B3] transition-colors hover:text-[#F4F6F8]"
                >
                  <span>{t.scheduledOtherDays(unscheduledHabits.length)}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-150 ${
                      showOtherHabits ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {showOtherHabits && (
                  <div className="mt-2 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#14171D]">
                    {unscheduledHabits.map((habit) => {
                      const cat = resolveCategory(habit.accent, categories);
                      return (
                        <div
                          key={habit.id}
                          className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#F4F6F8]">
                              {habit.name}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[#98A2B3]">
                              <span style={{ color: cat.color }}>{cat.name}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatScheduleSummary(habit, t, lang)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{t.fromDate(formatShortDate(habit.createdAt, lang))}</span>
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => openEditSheet(habit)}
                            aria-label={`${habit.name} — ${t.editHabitTitle}`}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8]"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Mobile Thumb-Friendly Secondary Add Button */}
            {habits.length > 0 && (
              <div className="pt-1 md:hidden">
                <button
                  type="button"
                  onClick={openCreateSheet}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/[0.16] bg-[#14171D]/60 px-4 text-sm font-medium text-[#D0D5DD] transition-colors hover:border-white/[0.28] hover:text-[#F4F6F8] active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
                  <span>{t.addAnotherHabit}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: HISTORY */}
        {activeTab === 'history' && (
          <HistoryView
            habits={habits}
            logs={logs}
            categories={categories}
            selectedDate={selectedDate}
            lang={lang}
            t={t}
            onSelectDate={(dk) => {
              setSelectedDate(dk);
              setActiveTab('today');
            }}
          />
        )}

        {/* TAB 3: SETTINGS */}
        {activeTab === 'settings' && (
          <SettingsView
            habits={habits}
            logs={logs}
            settings={settings}
            categories={categories}
            activeProfile={activeProfile}
            userEmail={user?.email ?? null}
            isLocalMode={isRunningLocalOnly}
            notificationStatus={notificationStatus}
            t={t}
            onUpdateSettings={handleUpdateSettings}
            onAddCategory={handleAddCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onResetCategories={handleResetCategories}
            onImportBackup={handleImportBackup}
            onResetAllData={handleResetAllData}
            onRestoreStarterHabits={handleRestoreStarterHabits}
            onOpenProfileSwitcher={() => setProfileSwitcherOpen(true)}
            onRequestNotificationPermission={handleRequestNotificationPermission}
            onTestAlarm={triggerTestAlarm}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#0B0D10]/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="grid h-16 grid-cols-3 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            aria-current={activeTab === 'today' ? 'page' : undefined}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'today' ? 'text-[#C4F82A]' : 'text-[#98A2B3]'
            }`}
          >
            <CheckCircle2 className="h-[22px] w-[22px]" aria-hidden="true" />
            <span className="text-[11px] font-medium leading-none">{t.navToday}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            aria-current={activeTab === 'history' ? 'page' : undefined}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'history' ? 'text-[#C4F82A]' : 'text-[#98A2B3]'
            }`}
          >
            <BarChart3 className="h-[22px] w-[22px]" aria-hidden="true" />
            <span className="text-[11px] font-medium leading-none">{t.navHistory}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'settings' ? 'text-[#C4F82A]' : 'text-[#98A2B3]'
            }`}
          >
            <Settings className="h-[22px] w-[22px]" aria-hidden="true" />
            <span className="text-[11px] font-medium leading-none">{t.navSettings}</span>
          </button>
        </div>
      </nav>

      {/* Habit Create / Edit Bottom Sheet */}
      <HabitFormSheet
        isOpen={sheetOpen}
        editingHabit={editingHabit}
        focusSection={editingFocusSection}
        categories={categories}
        notificationStatus={notificationStatus}
        lang={lang}
        t={t}
        onAddCategory={handleAddCategory}
        onUpdateCategory={handleUpdateCategory}
        onRequestNotificationPermission={handleRequestNotificationPermission}
        onClose={() => {
          setSheetOpen(false);
          setEditingFocusSection(null);
        }}
        onSave={handleSaveHabit}
        onDelete={handleDeleteHabit}
      />

      {/* Quick Profile Switcher Sheet (top-right icon) */}
      <ProfileSwitcherSheet
        isOpen={profileSwitcherOpen}
        profiles={profiles}
        activeProfileId={activeProfile.id}
        t={t}
        onClose={() => setProfileSwitcherOpen(false)}
        onSelectProfile={handleSelectProfile}
        onCreateProfile={openCreateProfileModal}
        onEditProfile={openEditProfileModal}
        onDeleteProfile={handleDeleteProfile}
        onShowAllProfiles={() => {
          for (const id of Object.keys(timers)) {
            reset(id);
          }
          setActiveProfileId(null);
          if (isRunningLocalOnly) {
            saveLocalActiveProfileId(null);
          }
        }}
      />

      {/* Profile Create / Rename / Edit Modal */}
      <ProfileFormModal
        isOpen={profileModalOpen}
        editingProfile={editingProfile}
        existingProfiles={profiles}
        t={t}
        onClose={() => setProfileModalOpen(false)}
        onSave={handleSaveProfile}
        onDelete={handleDeleteProfile}
      />

      {/* Non-Intrusive Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#C4F82A]/40 bg-[#14171D] px-4 py-2.5 text-sm font-medium text-[#F4F6F8] shadow-xl md:bottom-6"
        >
          <Check className="h-4 w-4 shrink-0 text-[#C4F82A]" aria-hidden="true" />
          <span className="whitespace-nowrap">{toast}</span>
        </div>
      )}

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator t={t} />
    </div>
  );
}

const BrandMark: React.FC = () => (
  <svg
    viewBox="0 0 28 28"
    className="h-7 w-7 shrink-0"
    fill="none"
    aria-hidden="true"
  >
    <rect width="28" height="28" rx="7" fill="#14171D" stroke="#282E3A" strokeWidth="1.2" />
    <rect x="6" y="16" width="4" height="6" rx="1.4" fill="#3B4354" />
    <rect x="12" y="11" width="4" height="11" rx="1.4" fill="#7CA322" />
    <rect x="18" y="6" width="4" height="16" rx="1.4" fill="#C4F82A" />
  </svg>
);
