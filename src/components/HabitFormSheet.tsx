import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, Minus, Pipette, Plus, StickyNote, Trash2, X } from 'lucide-react';
import type { NotificationStatus } from '../hooks/useHabitReminders';
import type { LanguageCode, TranslationStrings } from '../i18n/translations';
import type { Habit, HabitCategory, HabitFrequency, HabitUnit, NoteColorId } from '../types';
import {
  ALL_WEEKDAYS,
  COLOR_PRESETS,
  formatScheduleSummary,
  formatShortDate,
  formatUnitShort,
  getBlockSizes,
  getContrastInk,
  getFrequencyOptions,
  getNoteColorStyle,
  getTodayKey,
  getWeekdayShortByIndex,
  isValidReminderTime,
  NOTE_COLOR_OPTIONS,
  parseDateKey,
  pickNextUnusedColor,
  resolveCategory,
  WEEKDAY_ORDER,
} from '../utils/habits';

export interface HabitFormValues {
  name: string;
  unit: HabitUnit;
  dailyGoal: number;
  blockCount: number;
  accent: string;
  frequency: HabitFrequency;
  weekdays: number[];
  note?: string;
  noteColor?: NoteColorId;
  reminderTime?: string;
  reminderEnabled?: boolean;
}

interface HabitFormSheetProps {
  isOpen: boolean;
  editingHabit: Habit | null;
  focusSection?: 'note' | 'reminder' | null;
  categories: HabitCategory[];
  notificationStatus: NotificationStatus;
  lang: LanguageCode;
  t: TranslationStrings;
  onAddCategory: (name: string, color: string) => HabitCategory;
  onUpdateCategory: (categoryId: string, patch: { name?: string; color?: string }) => void;
  onRequestNotificationPermission: () => Promise<NotificationStatus>;
  onClose: () => void;
  onSave: (values: HabitFormValues, existingId?: string) => void;
  onDelete?: (habitId: string) => void;
}

const QUICK_BLOCKS = [2, 3, 4, 5, 6, 8, 10];

export const HabitFormSheet: React.FC<HabitFormSheetProps> = ({
  isOpen,
  editingHabit,
  focusSection = null,
  categories,
  notificationStatus,
  lang,
  t,
  onAddCategory,
  onUpdateCategory,
  onRequestNotificationPermission,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<HabitUnit>('reps');
  const [dailyGoal, setDailyGoal] = useState<number>(100);
  const [useBlocks, setUseBlocks] = useState<boolean>(true);
  const [blockCount, setBlockCount] = useState<number>(5);
  const [accent, setAccent] = useState<string>('lime');
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([...ALL_WEEKDAYS]);

  // Optional note & 6-color highlight
  const [note, setNote] = useState<string>('');
  const [noteColor, setNoteColor] = useState<NoteColorId>('yellow');

  // Optional reminder alarm
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(false);
  const [reminderTime, setReminderTime] = useState<string>('09:00');

  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Inline edit of currently selected category
  const [categoryDraft, setCategoryDraft] = useState<string>('');

  // Inline creator for a brand new category
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#34D399');

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    setError(null);
    setShowNewCategory(false);
    setNewCatName('');

    if (editingHabit) {
      const cat = resolveCategory(editingHabit.accent, categories);
      setName(editingHabit.name);
      setUnit(editingHabit.unit);
      setDailyGoal(editingHabit.dailyGoal);
      setUseBlocks(editingHabit.blockCount > 1);
      setBlockCount(editingHabit.blockCount > 1 ? editingHabit.blockCount : 3);
      setAccent(cat.id);
      setCategoryDraft(cat.name);
      setFrequency(editingHabit.frequency ?? 'daily');
      setWeekdays(
        Array.isArray(editingHabit.weekdays) && editingHabit.weekdays.length > 0
          ? editingHabit.weekdays
          : [...ALL_WEEKDAYS]
      );
      setNote(editingHabit.note ?? '');
      setNoteColor(editingHabit.noteColor ?? 'yellow');
      setReminderEnabled(Boolean(editingHabit.reminderEnabled && editingHabit.reminderTime));
      setReminderTime(
        isValidReminderTime(editingHabit.reminderTime) ? editingHabit.reminderTime : '09:00'
      );
    } else {
      const firstCat = categories[0];
      setName('');
      setUnit('reps');
      setDailyGoal(50);
      setUseBlocks(true);
      setBlockCount(5);
      setAccent(firstCat?.id ?? 'lime');
      setCategoryDraft(firstCat?.name ?? 'Limette');
      setFrequency('daily');
      setWeekdays([...ALL_WEEKDAYS]);
      setNote('');
      setNoteColor('yellow');
      setReminderEnabled(false);
      setReminderTime('09:00');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingHabit]);

  useEffect(() => {
    if (!isOpen || focusSection !== 'note') return;
    const timer = window.setTimeout(() => {
      noteTextareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      noteTextareaRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusSection, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const startDateKey = editingHabit?.createdAt ?? getTodayKey();
  const anchorWeekday = parseDateKey(startDateKey).getDay();

  const selectedCategory = resolveCategory(accent, categories);
  const safeGoal = Math.max(1, Math.min(10000, Math.round(dailyGoal || 1)));
  const maxBlocks = Math.min(20, safeGoal);
  const effectiveBlockCount = useBlocks ? Math.max(2, Math.min(maxBlocks, blockCount)) : 1;
  const previewSizes = getBlockSizes(safeGoal, effectiveBlockCount);
  const allEqual = previewSizes.every((s) => s === previewSizes[0]);
  const unitShort = formatUnitShort(unit, t);
  const frequencyOptions = getFrequencyOptions(t);

  const handleUnitChange = (nextUnit: HabitUnit) => {
    setUnit(nextUnit);
    if (!editingHabit) {
      if (nextUnit === 'minutes' && dailyGoal === 50) {
        setDailyGoal(15);
        setBlockCount(3);
      } else if (nextUnit === 'reps' && dailyGoal === 15) {
        setDailyGoal(50);
        setBlockCount(5);
      }
    }
  };

  // 1-click interval preset handler
  const handleSelectFrequency = (nextFreq: HabitFrequency) => {
    setFrequency(nextFreq);
    if (nextFreq === 'daily') {
      setWeekdays([...ALL_WEEKDAYS]);
    } else if (nextFreq === 'weekly' || nextFreq === 'biweekly') {
      if (weekdays.length === 7 || weekdays.length === 0) {
        setWeekdays([anchorWeekday]);
      }
    }
  };

  // 1-click weekday toggle handler
  const handleToggleWeekday = (dayIdx: number) => {
    if (frequency === 'daily' || frequency === 'monthly') {
      // Switching directly to custom weekdays via a single click
      setFrequency('weekly');
      setWeekdays([dayIdx]);
      return;
    }

    const exists = weekdays.includes(dayIdx);
    if (exists) {
      // Keep at least one weekday selected
      if (weekdays.length <= 1) return;
      setWeekdays(weekdays.filter((d) => d !== dayIdx));
    } else {
      const next = [...weekdays, dayIdx];
      if (frequency === 'weekly' && next.length === 7) {
        setFrequency('daily');
        setWeekdays([...ALL_WEEKDAYS]);
      } else {
        setWeekdays(next);
      }
    }
  };

  const commitCategoryDraftIfChanged = () => {
    const trimmed = categoryDraft.trim();
    if (trimmed && trimmed !== selectedCategory.name) {
      onUpdateCategory(selectedCategory.id, { name: trimmed });
    }
  };

  const handleSelectCategory = (cat: HabitCategory) => {
    commitCategoryDraftIfChanged();
    setAccent(cat.id);
    setCategoryDraft(cat.name);
    setShowNewCategory(false);
  };

  const handleOpenNewCategory = () => {
    commitCategoryDraftIfChanged();
    setNewCatName('');
    setNewCatColor(pickNextUnusedColor(categories));
    setShowNewCategory(true);
  };

  const handleCreateNewCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setError(t.errCategoryNameRequired);
      return;
    }
    const created = onAddCategory(trimmed, newCatColor);
    setAccent(created.id);
    setCategoryDraft(created.name);
    setShowNewCategory(false);
    setNewCatName('');
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.errHabitNameRequired);
      return;
    }
    if (!Number.isFinite(dailyGoal) || dailyGoal < 1) {
      setError(t.errGoalMinOne);
      return;
    }

    commitCategoryDraftIfChanged();

    const finalWeekdays =
      frequency === 'daily'
        ? [...ALL_WEEKDAYS]
        : weekdays.length > 0
          ? weekdays
          : [anchorWeekday];

    const trimmedNote = note.trim().slice(0, 500);
    const validTime = isValidReminderTime(reminderTime) ? reminderTime : undefined;

    onSave(
      {
        name: trimmed,
        unit,
        dailyGoal: safeGoal,
        blockCount: safeGoal === 1 ? 1 : effectiveBlockCount,
        accent: selectedCategory.id,
        frequency,
        weekdays: finalWeekdays,
        note: trimmedNote || undefined,
        noteColor: trimmedNote ? noteColor : undefined,
        reminderTime: validTime && (reminderEnabled || editingHabit?.reminderTime) ? validTime : undefined,
        reminderEnabled: validTime ? reminderEnabled : undefined,
      },
      editingHabit?.id
    );
    onClose();
  };

  const noteColorLabels: Record<NoteColorId, string> = {
    yellow: t.noteColorYellow,
    blue: t.noteColorBlue,
    green: t.noteColorGreen,
    orange: t.noteColorOrange,
    purple: t.noteColorPurple,
    gray: t.noteColorGray,
  };
  const activeNoteStyle = getNoteColorStyle(noteColor);

  const isCategoryDirty =
    categoryDraft.trim().length > 0 && categoryDraft.trim() !== selectedCategory.name;

  const schedulePreview = formatScheduleSummary(
    {
      frequency,
      weekdays,
      createdAt: startDateKey,
    },
    t,
    lang
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-sheet-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-white/[0.1] bg-[#14171D] sm:max-w-lg sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle on mobile */}
        <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-white/[0.18] sm:hidden" />

        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
          <h2 id="habit-sheet-title" className="text-lg font-semibold text-[#F4F6F8]">
            {editingHabit ? t.editHabitTitle : t.newHabitTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          id="habit-form"
          onSubmit={handleSubmit}
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/12 px-4 py-3 text-sm text-[#FDA4AF]"
            >
              {error}
            </p>
          )}

          {/* Name */}
          <div>
            <label htmlFor="habit-name" className="block text-sm font-medium text-[#D0D5DD]">
              {t.nameLabel}
            </label>
            <input
              id="habit-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t.namePlaceholder}
              maxLength={60}
              autoFocus
              className="mt-2 min-h-[48px] w-full rounded-xl border border-white/[0.12] bg-[#0B0D10] px-4 text-base text-[#F4F6F8] placeholder:text-[#667085] focus:border-[#C4F82A] focus:outline-none"
            />
          </div>

          {/* Schedule: 1-Click Interval Presets & 1-Click Weekdays */}
          <div className="border-t border-white/[0.08] pt-5">
            <span className="block text-sm font-medium text-[#D0D5DD]">
              {t.scheduleSectionTitle}
            </span>

            {/* 1-Click Frequency Options */}
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {frequencyOptions.map((opt) => {
                const active = frequency === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectFrequency(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-xl border px-3 text-sm font-semibold transition-colors active:scale-[0.97] whitespace-nowrap ${
                      active
                        ? 'border-transparent bg-[#C4F82A] text-[#0B0D10]'
                        : 'border-white/[0.1] bg-[#0B0D10] text-[#D0D5DD] hover:border-white/[0.2] hover:text-[#F4F6F8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* 1-Click Weekday Toggles */}
            <div className="mt-3">
              <span className="block text-xs text-[#98A2B3]">{t.weekdaysClickHint}</span>
              <div className="mt-1.5 grid grid-cols-7 gap-1.5">
                {WEEKDAY_ORDER.map((dayIdx) => {
                  const isActive =
                    (frequency === 'weekly' || frequency === 'biweekly') &&
                    weekdays.includes(dayIdx);
                  return (
                    <button
                      key={dayIdx}
                      type="button"
                      onClick={() => handleToggleWeekday(dayIdx)}
                      aria-pressed={isActive}
                      aria-label={getWeekdayShortByIndex(dayIdx, lang)}
                      className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors active:scale-[0.96] ${
                        isActive
                          ? 'border-transparent bg-[#C4F82A] text-[#0B0D10]'
                          : 'border-white/[0.1] bg-[#1C2029] text-[#D0D5DD] hover:border-white/[0.2] hover:text-[#F4F6F8]'
                      }`}
                    >
                      {getWeekdayShortByIndex(dayIdx, lang)}
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="mt-2.5 text-xs text-[#D0D5DD] tabular-nums">
              {t.schedulePreviewLabel}: {schedulePreview} ·{' '}
              {t.fromDate(formatShortDate(startDateKey, lang))}
            </p>
          </div>

          {/* Unit Segmented Control */}
          <div className="border-t border-white/[0.08] pt-5">
            <span className="block text-sm font-medium text-[#D0D5DD]">{t.unitLabel}</span>
            <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-white/[0.08] bg-[#0B0D10] p-1.5">
              <button
                type="button"
                onClick={() => handleUnitChange('reps')}
                className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                  unit === 'reps'
                    ? 'bg-[#C4F82A] text-[#0B0D10]'
                    : 'text-[#98A2B3] hover:text-[#F4F6F8]'
                }`}
              >
                {t.repsLong}
              </button>
              <button
                type="button"
                onClick={() => handleUnitChange('minutes')}
                className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                  unit === 'minutes'
                    ? 'bg-[#C4F82A] text-[#0B0D10]'
                    : 'text-[#98A2B3] hover:text-[#F4F6F8]'
                }`}
              >
                {t.minutesWithTimer}
              </button>
            </div>
          </div>

          {/* Daily Goal with thumb steppers */}
          <div>
            <label htmlFor="habit-goal" className="block text-sm font-medium text-[#D0D5DD]">
              {t.dailyGoalLabel(unit === 'minutes' ? t.minutesLong : t.repsLong)}
            </label>
            <div className="mt-2 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setDailyGoal((g) => Math.max(1, g - (unit === 'minutes' ? 5 : 10)))
                }
                aria-label="Tagesziel verringern"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-[#1C2029] text-[#F4F6F8] transition-colors hover:bg-[#262B37] active:scale-[0.96]"
              >
                <Minus className="h-5 w-5" />
              </button>
              <input
                id="habit-goal"
                type="number"
                inputMode="numeric"
                min={1}
                max={10000}
                value={dailyGoal || ''}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setDailyGoal(Number.isNaN(val) ? 0 : Math.min(10000, Math.max(0, val)));
                }}
                className="font-mono-tabular min-h-[48px] w-full rounded-xl border border-white/[0.12] bg-[#0B0D10] px-4 text-center text-lg font-semibold text-[#F4F6F8] focus:border-[#C4F82A] focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setDailyGoal((g) => Math.min(10000, g + (unit === 'minutes' ? 5 : 10)))
                }
                aria-label="Tagesziel erhöhen"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-[#1C2029] text-[#F4F6F8] transition-colors hover:bg-[#262B37] active:scale-[0.96]"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Optional Block Split */}
          <div className="border-t border-white/[0.08] pt-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[#F4F6F8]">{t.splitIntoBlocks}</p>
                <p className="mt-0.5 text-xs text-[#98A2B3]">{t.splitIntoBlocksHint}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={useBlocks && safeGoal > 1}
                disabled={safeGoal <= 1}
                onClick={() => setUseBlocks((v) => !v)}
                className={`relative flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-40 ${
                  useBlocks && safeGoal > 1 ? 'bg-[#C4F82A]' : 'bg-[#262B37]'
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full transition-transform duration-150 ${
                    useBlocks && safeGoal > 1
                      ? 'translate-x-6 bg-[#0B0D10]'
                      : 'translate-x-0 bg-[#98A2B3]'
                  }`}
                />
              </button>
            </div>

            {useBlocks && safeGoal > 1 && (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {QUICK_BLOCKS.filter((n) => n <= maxBlocks).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setBlockCount(n)}
                      className={`font-mono-tabular min-h-[44px] min-w-[48px] flex-1 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                        effectiveBlockCount === n
                          ? 'border-transparent bg-[#C4F82A] text-[#0B0D10]'
                          : 'border-white/[0.1] bg-[#1C2029] text-[#F4F6F8] hover:bg-[#262B37]'
                      }`}
                    >
                      {n}×
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-[#98A2B3]">
                    {t.customBlockCount(maxBlocks)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBlockCount((c) => Math.max(2, c - 1))}
                      aria-label="-"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.1] bg-[#1C2029] text-[#F4F6F8] hover:bg-[#262B37]"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="font-mono-tabular w-8 text-center text-sm font-semibold text-[#F4F6F8]">
                      {effectiveBlockCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBlockCount((c) => Math.min(maxBlocks, c + 1))}
                      aria-label="+"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.1] bg-[#1C2029] text-[#F4F6F8] hover:bg-[#262B37]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            <p className="mt-3 text-xs text-[#D0D5DD] tabular-nums">
              {t.previewLabel}:{' '}
              {effectiveBlockCount === 1
                ? t.asSingleBlock(safeGoal, unitShort)
                : allEqual
                  ? t.blocksEqual(effectiveBlockCount, previewSizes[0], unitShort)
                  : `${t.blocksMixed(effectiveBlockCount, safeGoal, unitShort)} (${previewSizes.join(' · ')})`}
            </p>
          </div>

          {/* Category & Color Selector + Add New Category */}
          <div className="border-t border-white/[0.08] pt-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#D0D5DD]">
                {t.categoryAndColor}
              </span>
              {!showNewCategory && (
                <button
                  type="button"
                  onClick={handleOpenNewCategory}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#C4F82A] transition-colors hover:bg-white/[0.06] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                  <span>{t.newCategory}</span>
                </button>
              )}
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {categories.map((cat) => {
                const selected = !showNewCategory && selectedCategory.id === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat)}
                    aria-pressed={selected}
                    className={`flex min-h-[46px] items-center gap-2.5 rounded-xl border px-3 text-left text-sm font-medium transition-colors ${
                      selected
                        ? 'border-white/40 bg-white/[0.08] text-[#F4F6F8]'
                        : 'border-white/[0.08] bg-[#0B0D10] text-[#98A2B3] hover:text-[#F4F6F8]'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-[4px]"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{cat.name}</span>
                  </button>
                );
              })}
            </div>

            {showNewCategory ? (
              <div className="mt-3 space-y-3 rounded-xl border border-white/[0.12] bg-[#0B0D10] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    {t.createNewCategory}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewCategory(false)}
                    aria-label={t.cancel}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#98A2B3] hover:bg-white/[0.06] hover:text-[#F4F6F8]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => {
                    setNewCatName(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateNewCategory();
                    }
                  }}
                  maxLength={32}
                  placeholder={t.categoryNamePlaceholder}
                  className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#14171D] px-3.5 text-sm text-[#F4F6F8] placeholder:text-[#667085] focus:border-[#C4F82A] focus:outline-none"
                />

                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((preset) => {
                    const active = newCatColor.toUpperCase() === preset.hex.toUpperCase();
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => setNewCatColor(preset.hex)}
                        aria-label={`Farbe ${preset.label}`}
                        aria-pressed={active}
                        style={{ backgroundColor: preset.hex }}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg transition-transform active:scale-95 ${
                          active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0B0D10]' : ''
                        }`}
                      >
                        {active && (
                          <Check
                            className="h-4 w-4 stroke-[3]"
                            style={{ color: getContrastInk(preset.hex) }}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}

                  <label
                    title={t.customColor}
                    className="relative flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.16] bg-[#14171D] px-2.5 text-xs font-medium text-[#D0D5DD] hover:border-white/30"
                  >
                    <Pipette className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.customColor}</span>
                    <input
                      type="color"
                      value={newCatColor}
                      onChange={(e) => setNewCatColor(e.target.value.toUpperCase())}
                      aria-label={t.customColor}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowNewCategory(false)}
                    className="min-h-[44px] rounded-xl border border-white/[0.12] bg-[#14171D] text-xs font-semibold text-[#D0D5DD]"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateNewCategory}
                    style={{
                      backgroundColor: newCatColor,
                      color: getContrastInk(newCatColor),
                    }}
                    className="min-h-[44px] rounded-xl text-xs font-semibold transition-transform active:scale-[0.98]"
                  >
                    {t.add}
                  </button>
                </div>
              </div>
            ) : (
              /* Inline Rename & Recolor for Currently Selected Category */
              <div className="mt-3">
                <label htmlFor="category-rename-input" className="block text-xs text-[#98A2B3]">
                  {t.renameSelectedCategoryHint}
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <label
                    title="Kategoriefarbe ändern"
                    className="relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/[0.14] bg-[#0B0D10]"
                  >
                    <span
                      className="h-5 w-5 rounded-md"
                      style={{ backgroundColor: selectedCategory.color }}
                      aria-hidden="true"
                    />
                    <input
                      type="color"
                      value={selectedCategory.color}
                      onChange={(e) =>
                        onUpdateCategory(selectedCategory.id, {
                          color: e.target.value.toUpperCase(),
                        })
                      }
                      aria-label={`Farbe für Kategorie ${selectedCategory.name} ändern`}
                      className="sr-only"
                    />
                  </label>

                  <input
                    id="category-rename-input"
                    type="text"
                    value={categoryDraft}
                    onChange={(e) => setCategoryDraft(e.target.value)}
                    onBlur={() => {
                      const trimmed = categoryDraft.trim();
                      if (trimmed && trimmed !== selectedCategory.name) {
                        onUpdateCategory(selectedCategory.id, { name: trimmed });
                      } else if (!trimmed) {
                        setCategoryDraft(selectedCategory.name);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const trimmed = categoryDraft.trim();
                        if (trimmed) {
                          onUpdateCategory(selectedCategory.id, { name: trimmed });
                        }
                      }
                    }}
                    maxLength={32}
                    placeholder={selectedCategory.name}
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#0B0D10] px-3.5 text-sm text-[#F4F6F8] placeholder:text-[#667085] focus:border-[#C4F82A] focus:outline-none"
                  />

                  {isCategoryDirty && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCategory(selectedCategory.id, { name: categoryDraft.trim() })
                      }
                      aria-label="Kategorienamen übernehmen"
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#C4F82A] px-3.5 text-xs font-semibold text-[#0B0D10] active:scale-[0.97]"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>{t.ok}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Optional Note with 6 Dark-Mode Colors */}
          <div className="border-t border-white/[0.08] pt-5">
            <label
              htmlFor="habit-note"
              className="flex items-center gap-2 text-sm font-medium text-[#D0D5DD]"
            >
              <StickyNote
                className="h-4 w-4 shrink-0"
                style={{ color: activeNoteStyle.icon }}
                aria-hidden="true"
              />
              <span>{t.noteSectionTitle}</span>
            </label>

            <textarea
              ref={noteTextareaRef}
              id="habit-note"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.notePlaceholder}
              style={
                note.trim()
                  ? {
                      backgroundColor: activeNoteStyle.bg,
                      borderColor: activeNoteStyle.border,
                    }
                  : undefined
              }
              className="mt-2.5 w-full resize-none rounded-xl border border-white/[0.12] bg-[#0B0D10] px-3.5 py-3 text-sm leading-relaxed text-[#F4F6F8] placeholder:text-[#667085] focus:border-[#C4F82A] focus:outline-none"
            />

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#98A2B3]">{t.noteColorLabel}</span>
              <div className="flex items-center gap-2">
                {NOTE_COLOR_OPTIONS.map((opt) => {
                  const selected = noteColor === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNoteColor(opt.id)}
                      aria-label={noteColorLabels[opt.id]}
                      title={noteColorLabels[opt.id]}
                      aria-pressed={selected}
                      style={{ backgroundColor: opt.hex }}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg transition-transform active:scale-95 ${
                        selected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#14171D]' : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      {selected && (
                        <Check
                          className="h-4 w-4 stroke-[3]"
                          style={{ color: getContrastInk(opt.hex) }}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Optional Reminder Time (Alarm) */}
          <div className="border-t border-white/[0.08] pt-5">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium text-[#F4F6F8]">
                  <Bell className="h-4 w-4 shrink-0 text-[#C4F82A]" aria-hidden="true" />
                  <span>{t.reminderSectionTitle}</span>
                </p>
                <p className="mt-0.5 text-xs text-[#98A2B3]">{t.reminderSectionDesc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reminderEnabled}
                onClick={() => setReminderEnabled((v) => !v)}
                className={`relative flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
                  reminderEnabled ? 'bg-[#C4F82A]' : 'bg-[#262B37]'
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full transition-transform duration-150 ${
                    reminderEnabled
                      ? 'translate-x-6 bg-[#0B0D10]'
                      : 'translate-x-0 bg-[#98A2B3]'
                  }`}
                />
              </button>
            </div>

            {reminderEnabled && (
              <div className="mt-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="habit-reminder-time"
                    className="text-xs font-medium text-[#D0D5DD]"
                  >
                    {t.reminderTimeLabel}
                  </label>
                  <input
                    id="habit-reminder-time"
                    type="time"
                    value={reminderTime}
                    onChange={(e) => {
                      if (e.target.value) setReminderTime(e.target.value);
                    }}
                    className="font-mono-tabular min-h-[46px] rounded-xl border border-white/[0.14] bg-[#0B0D10] px-3.5 text-base font-semibold text-[#F4F6F8] [color-scheme:dark] focus:border-[#C4F82A] focus:outline-none"
                  />
                </div>

                {notificationStatus === 'default' && (
                  <div className="flex flex-col gap-2 rounded-xl border border-white/[0.1] bg-[#0B0D10] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-[#98A2B3]">{t.reminderEnableNotifHint}</p>
                    <button
                      type="button"
                      onClick={() => void onRequestNotificationPermission()}
                      className="min-h-[40px] shrink-0 rounded-lg bg-[#C4F82A] px-3 text-xs font-semibold text-[#0B0D10] transition-transform active:scale-[0.97] whitespace-nowrap"
                    >
                      {t.reminderEnableNotifBtn}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Delete Habit Section (Edit Mode) */}
          {editingHabit && onDelete && (
            <div className="border-t border-white/[0.08] pt-5">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#FB7185]/30 bg-transparent px-4 text-sm font-medium text-[#FB7185] transition-colors hover:bg-[#FB7185]/10"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t.deleteHabit}</span>
                </button>
              ) : (
                <div className="space-y-2.5 rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4">
                  <p className="text-sm text-[#F4F6F8]">
                    {t.deleteHabitConfirm(editingHabit.name)}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[44px] rounded-xl border border-white/[0.12] bg-[#14171D] text-sm font-medium text-[#F4F6F8]"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(editingHabit.id);
                        onClose();
                      }}
                      className="min-h-[44px] rounded-xl bg-[#FB7185] text-sm font-semibold text-[#0B0D10]"
                    >
                      {t.deleteForever}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </form>

        {/* Pinned Footer Actions */}
        <div className="grid grid-cols-2 gap-3 border-t border-white/[0.08] px-6 py-4 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] rounded-xl border border-white/[0.12] bg-[#1C2029] px-4 text-sm font-semibold text-[#F4F6F8] transition-colors hover:bg-[#262B37] active:scale-[0.98]"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            form="habit-form"
            className="min-h-[48px] rounded-xl bg-[#C4F82A] px-4 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98]"
          >
            {editingHabit ? t.save : t.create}
          </button>
        </div>
      </div>
    </div>
  );
};
