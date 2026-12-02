import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { HabitCard } from './components/HabitCard';
import { HabitFormSheet, type HabitFormValues } from './components/HabitFormSheet';
import { HistoryView } from './components/HistoryView';
import { MonthCalendar } from './components/MonthCalendar';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { useHabitTimers } from './hooks/useHabitTimers';
import { getTranslations, isRtlLanguage } from './i18n/translations';
import type {
  AppSettings,
  AppTab,
  BackupPayload,
  Habit,
  HabitCategory,
  HabitLogs,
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
  loadInitialState,
  saveCategories,
  saveHabits,
  saveLogs,
  saveSettings,
} from './utils/storage';

export default function App() {
  const initialState = useMemo(() => loadInitialState(), []);

  const [habits, setHabits] = useState<Habit[]>(initialState.habits);
  const [logs, setLogs] = useState<HabitLogs>(initialState.logs);
  const [settings, setSettings] = useState<AppSettings>(initialState.settings);
  const [categories, setCategories] = useState<HabitCategory[]>(initialState.categories);
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayKey());
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showCalendar, setShowCalendar] = useState<boolean>(false);
  const [showOtherHabits, setShowOtherHabits] = useState<boolean>(false);

  // Inline category heading rename + recolor state
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryDraft, setEditingCategoryDraft] = useState<string>('');
  const [editingCategoryColor, setEditingCategoryColor] = useState<string>('#C4F82A');

  // Habit create/edit modal state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);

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

  // Persist to localStorage on changes
  useEffect(() => {
    saveHabits(habits);
  }, [habits]);

  useEffect(() => {
    saveLogs(logs);
  }, [logs]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveCategories(categories);
  }, [categories]);

  // Complete next open block automatically when a minutes-habit timer ends
  const handleTimerComplete = useCallback(
    (habitId: string) => {
      const targetHabit = habits.find((h) => h.id === habitId);
      if (!targetHabit) return;

      if (settings.soundEnabled) {
        playTimerCompleteChime();
      }
      triggerHaptic([120, 60, 180], settings.hapticsEnabled);

      setLogs((prev) => {
        const currentStates = getBlockStates(targetHabit, prev, selectedDate);
        const nextOpenIndex = currentStates.findIndex((done) => !done);
        if (nextOpenIndex === -1) return prev;

        const updatedStates = [...currentStates];
        updatedStates[nextOpenIndex] = true;

        return {
          ...prev,
          [selectedDate]: {
            ...(prev[selectedDate] ?? {}),
            [habitId]: updatedStates,
          },
        };
      });

      showToast(t.toastBlockDone(targetHabit.name));
    },
    [habits, selectedDate, settings.hapticsEnabled, settings.soundEnabled, showToast, t]
  );

  const { timers, startOrResume, pause, reset } = useHabitTimers({
    onComplete: handleTimerComplete,
  });

  // Toggle a single block tile
  const handleToggleBlock = useCallback(
    (habitId: string, blockIndex: number) => {
      const targetHabit = habits.find((h) => h.id === habitId);
      if (!targetHabit) return;

      triggerHaptic(12, settings.hapticsEnabled);

      setLogs((prev) => {
        const states = getBlockStates(targetHabit, prev, selectedDate);
        const nextStates = [...states];
        nextStates[blockIndex] = !nextStates[blockIndex];

        return {
          ...prev,
          [selectedDate]: {
            ...(prev[selectedDate] ?? {}),
            [habitId]: nextStates,
          },
        };
      });
    },
    [habits, selectedDate, settings.hapticsEnabled]
  );

  // Toggle entire daily goal at once
  const handleToggleAll = useCallback(
    (habitId: string) => {
      const targetHabit = habits.find((h) => h.id === habitId);
      if (!targetHabit) return;

      triggerHaptic([16, 30, 16], settings.hapticsEnabled);

      setLogs((prev) => {
        const states = getBlockStates(targetHabit, prev, selectedDate);
        const allDone = states.every(Boolean);
        const nextStates = states.map(() => !allDone);

        return {
          ...prev,
          [selectedDate]: {
            ...(prev[selectedDate] ?? {}),
            [habitId]: nextStates,
          },
        };
      });
    },
    [habits, selectedDate, settings.hapticsEnabled]
  );

  // Save new or edited habit (new habits always start from creation date = today)
  const handleSaveHabit = useCallback(
    (values: HabitFormValues, existingId?: string) => {
      if (existingId) {
        setHabits((prev) =>
          prev.map((h) => (h.id === existingId ? { ...h, ...values } : h))
        );
        reset(existingId);
        showToast(t.toastHabitSaved(values.name));
      } else {
        const created: Habit = {
          id:
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `habit-${Date.now()}`,
          ...values,
          createdAt: getTodayKey(),
        };
        setHabits((prev) => [...prev, created]);
        showToast(t.toastHabitAdded(values.name));
      }
    },
    [reset, showToast, t]
  );

  // Delete habit and clean up its log entries
  const handleDeleteHabit = useCallback(
    (habitId: string) => {
      const removed = habits.find((h) => h.id === habitId);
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
      if (removed) {
        showToast(t.toastHabitDeleted(removed.name));
      }
    },
    [habits, reset, showToast, t]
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
      setCategories((prev) => [...prev, created]);
      showToast(t.toastCategoryCreated(created.name));
      return created;
    },
    [showToast, t]
  );

  const handleUpdateCategory = useCallback(
    (categoryId: string, patch: { name?: string; color?: string }) => {
      setCategories((prev) =>
        prev.map((cat) => {
          if (cat.id !== categoryId) return cat;
          return {
            ...cat,
            name: patch.name !== undefined ? patch.name.slice(0, 32) : cat.name,
            color:
              patch.color !== undefined
                ? normalizeHexColor(patch.color, cat.color)
                : cat.color,
          };
        })
      );
    },
    []
  );

  const handleDeleteCategory = useCallback(
    (categoryId: string) => {
      if (categories.length <= 1) return;
      const target = categories.find((c) => c.id === categoryId);
      const remaining = categories.filter((c) => c.id !== categoryId);
      const fallbackId = remaining[0].id;

      setCategories(remaining);
      setHabits((prev) =>
        prev.map((h) => (h.accent === categoryId ? { ...h, accent: fallbackId } : h))
      );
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
    [categories, categoryFilter, editingCategoryId, showToast, t]
  );

  const handleCommitInlineCategory = useCallback(() => {
    if (!editingCategoryId) return;
    const current = categories.find((c) => c.id === editingCategoryId);
    const trimmed = editingCategoryDraft.trim();
    const resolvedName = trimmed || current?.name || 'Kategorie';
    handleUpdateCategory(editingCategoryId, {
      name: resolvedName,
      color: editingCategoryColor,
    });
    setEditingCategoryId(null);
    showToast(t.toastCategorySaved(resolvedName));
  }, [
    categories,
    editingCategoryColor,
    editingCategoryDraft,
    editingCategoryId,
    handleUpdateCategory,
    showToast,
    t,
  ]);

  const handleResetCategories = useCallback(() => {
    const defaults = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    const defaultIds = new Set(defaults.map((c) => c.id));
    setCategories(defaults);
    setHabits((prev) =>
      prev.map((h) => (defaultIds.has(h.accent) ? h : { ...h, accent: defaults[0].id }))
    );
    setCategoryFilter('all');
    showToast(t.toastDefaultCategories);
  }, [showToast, t]);

  const handleImportBackup = useCallback(
    (payload: BackupPayload) => {
      setHabits(payload.habits);
      setLogs(payload.logs);
      setSettings(payload.settings);
      if (payload.categories && payload.categories.length > 0) {
        setCategories(payload.categories);
      }
      setCategoryFilter('all');
      const nextT = getTranslations(payload.settings.language);
      showToast(nextT.backupImportedMsg(payload.habits.length));
    },
    [showToast]
  );

  const handleResetAllData = useCallback(() => {
    for (const id of Object.keys(timers)) {
      reset(id);
    }
    setHabits([]);
    setLogs({});
    setCategoryFilter('all');
  }, [reset, timers]);

  const handleRestoreStarterHabits = useCallback(() => {
    const starter = createStarterHabits();
    const validIds = new Set(categories.map((c) => c.id));
    const fallbackId = categories[0]?.id ?? 'lime';
    setHabits(
      starter.map((h) => (validIds.has(h.accent) ? h : { ...h, accent: fallbackId }))
    );
    showToast(t.toastStarterLoaded);
  }, [categories, showToast, t]);

  const openCreateSheet = () => {
    setEditingHabit(null);
    setSheetOpen(true);
  };

  const openEditSheet = (habit: Habit) => {
    setEditingHabit(habit);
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

  useEffect(() => {
    if (
      categoryFilter !== 'all' &&
      !activeCategories.some((cat) => cat.id === categoryFilter)
    ) {
      setCategoryFilter('all');
    }
  }, [activeCategories, categoryFilter]);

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

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={openCreateSheet}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#C4F82A] px-4 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span>{t.newHabit}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Non-Sticky Top Bar */}
      <header className="flex items-center justify-between gap-4 px-4 pt-5 pb-2 md:hidden">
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
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-6xl px-4 pt-3 pb-28 sm:px-6 md:pt-8 md:pb-14">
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
                {/* Interactive Category Filter Bar */}
                {activeCategories.length > 1 && (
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
                    {activeCategories.map((cat) => {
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
            t={t}
            onUpdateSettings={setSettings}
            onAddCategory={handleAddCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onResetCategories={handleResetCategories}
            onImportBackup={handleImportBackup}
            onResetAllData={handleResetAllData}
            onRestoreStarterHabits={handleRestoreStarterHabits}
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
        categories={categories}
        lang={lang}
        t={t}
        onAddCategory={handleAddCategory}
        onUpdateCategory={handleUpdateCategory}
        onClose={() => setSheetOpen(false)}
        onSave={handleSaveHabit}
        onDelete={handleDeleteHabit}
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
