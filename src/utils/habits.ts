import type { LanguageCode, TranslationStrings } from '../i18n/translations';
import type {
  Habit,
  HabitCategory,
  HabitFrequency,
  HabitLogs,
  HabitUnit,
  NoteColorId,
} from '../types';

export interface ColorPreset {
  hex: string;
  label: string;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { hex: '#C4F82A', label: 'Limette' },
  { hex: '#38BDF8', label: 'Himmel' },
  { hex: '#FBBF24', label: 'Bernstein' },
  { hex: '#FB7185', label: 'Koralle' },
  { hex: '#34D399', label: 'Mint' },
  { hex: '#2DD4BF', label: 'Türkis' },
  { hex: '#A78BFA', label: 'Lavendel' },
  { hex: '#FB923C', label: 'Orange' },
  { hex: '#F472B6', label: 'Pink' },
  { hex: '#818CF8', label: 'Indigo' },
  { hex: '#FDE047', label: 'Sonne' },
  { hex: '#CBD5E1', label: 'Silber' },
];

export const DEFAULT_CATEGORIES: HabitCategory[] = [
  { id: 'lime', name: 'Limette', color: '#C4F82A' },
  { id: 'sky', name: 'Himmel', color: '#38BDF8' },
  { id: 'amber', name: 'Bernstein', color: '#FBBF24' },
  { id: 'rose', name: 'Koralle', color: '#FB7185' },
];

export interface NoteColorStyle {
  id: NoteColorId;
  hex: string;
  bg: string;
  border: string;
  text: string;
  icon: string;
}

export const NOTE_COLOR_OPTIONS: NoteColorStyle[] = [
  {
    id: 'yellow',
    hex: '#FACC15',
    bg: 'rgba(250, 204, 21, 0.12)',
    border: 'rgba(250, 204, 21, 0.34)',
    text: '#FEF08A',
    icon: '#FACC15',
  },
  {
    id: 'blue',
    hex: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.12)',
    border: 'rgba(56, 189, 248, 0.34)',
    text: '#BAE6FD',
    icon: '#38BDF8',
  },
  {
    id: 'green',
    hex: '#4ADE80',
    bg: 'rgba(74, 222, 128, 0.12)',
    border: 'rgba(74, 222, 128, 0.34)',
    text: '#BBF7D0',
    icon: '#4ADE80',
  },
  {
    id: 'orange',
    hex: '#FB923C',
    bg: 'rgba(251, 146, 60, 0.12)',
    border: 'rgba(251, 146, 60, 0.34)',
    text: '#FED7AA',
    icon: '#FB923C',
  },
  {
    id: 'purple',
    hex: '#C084FC',
    bg: 'rgba(192, 132, 252, 0.12)',
    border: 'rgba(192, 132, 252, 0.34)',
    text: '#E9D5FF',
    icon: '#C084FC',
  },
  {
    id: 'gray',
    hex: '#94A3B8',
    bg: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.32)',
    text: '#E2E8F0',
    icon: '#94A3B8',
  },
];

export const VALID_NOTE_COLORS = new Set<NoteColorId>(NOTE_COLOR_OPTIONS.map((o) => o.id));

export function getNoteColorStyle(colorId?: NoteColorId): NoteColorStyle {
  return (
    NOTE_COLOR_OPTIONS.find((o) => o.id === colorId) ?? NOTE_COLOR_OPTIONS[0]
  );
}

export function isValidReminderTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Monday-first display order for weekday toggles (JS getDay values) */
export const WEEKDAY_ORDER: readonly number[] = [1, 2, 3, 4, 5, 6, 0];

export const ALL_WEEKDAYS: number[] = [1, 2, 3, 4, 5, 6, 0];

export function getFrequencyOptions(
  t: TranslationStrings
): { id: HabitFrequency; label: string }[] {
  return [
    { id: 'daily', label: t.freqDaily },
    { id: 'weekly', label: t.freqWeekly },
    { id: 'biweekly', label: t.freqBiweekly },
    { id: 'monthly', label: t.freqMonthly },
  ];
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value);
}

export function normalizeHexColor(value: string, fallback = '#C4F82A'): string {
  const trimmed = value.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback;
}

/**
 * Returns high-contrast foreground ink (#0B0D10 or #F4F6F8) for any hex fill color
 * using WCAG 2.1 relative luminance.
 */
export function getContrastInk(hex: string): string {
  const clean = normalizeHexColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.34 ? '#0B0D10' : '#F4F6F8';
}

export function hexWithAlpha(hex: string, alphaHex: string): string {
  return `${normalizeHexColor(hex)}${alphaHex}`;
}

export function resolveCategory(
  categoryId: string,
  categories: HabitCategory[]
): HabitCategory {
  return (
    categories.find((c) => c.id === categoryId) ??
    categories[0] ??
    DEFAULT_CATEGORIES[0]
  );
}

/**
 * Picks a preset color not yet used by existing categories, or cycles cleanly.
 */
export function pickNextUnusedColor(categories: HabitCategory[]): string {
  const used = new Set(categories.map((c) => normalizeHexColor(c.color)));
  const unused = COLOR_PRESETS.find((p) => !used.has(p.hex.toUpperCase()));
  return unused ? unused.hex : COLOR_PRESETS[categories.length % COLOR_PRESETS.length].hex;
}

/**
 * Formats a JS Date into a local YYYY-MM-DD key (avoids UTC midnight drift).
 */
export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toDateKey(d);
}

export function getLastNDaysKeys(days: number, endDateKey = getTodayKey()): string[] {
  const result: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    result.push(shiftDateKey(endDateKey, -i));
  }
  return result;
}

/**
 * Returns the Monday-to-Sunday 7-day strip containing `anchorDateKey`.
 */
export function getMondayWeekKeys(anchorDateKey: string): string[] {
  const d = parseDateKey(anchorDateKey);
  const mondayOffset = (d.getDay() + 6) % 7; // Mo=0 .. So=6
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return toDateKey(day);
  });
}

/**
 * Returns all calendar grid cells (Monday-first, 5 or 6 full weeks) for a given year/month.
 */
export function getMonthCalendarCells(
  year: number,
  monthIndex: number
): { dateKey: string; inMonth: boolean }[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const lastOfMonth = new Date(year, monthIndex + 1, 0);
  const leadingEmpty = (firstOfMonth.getDay() + 6) % 7; // Mo=0 .. So=6
  const totalDays = lastOfMonth.getDate();
  const totalCells = Math.ceil((leadingEmpty + totalDays) / 7) * 7;

  return Array.from({ length: totalCells }, (_, idx) => {
    const date = new Date(year, monthIndex, 1 - leadingEmpty + idx);
    return {
      dateKey: toDateKey(date),
      inMonth: date.getMonth() === monthIndex,
    };
  });
}

const WEEKDAY_SHORT_DE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTH_SHORT_DE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MONTH_LONG_DE = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

// Reference Sunday (2024-01-07 is a Sunday: getDay() === 0)
const REF_SUNDAY_YEAR = 2024;
const REF_SUNDAY_MONTH = 0;
const REF_SUNDAY_DAY = 7;

export function getWeekdayShortByIndex(dayIdx: number, lang: LanguageCode = 'de'): string {
  const normalized = ((dayIdx % 7) + 7) % 7;
  try {
    const refDate = new Date(REF_SUNDAY_YEAR, REF_SUNDAY_MONTH, REF_SUNDAY_DAY + normalized);
    const formatted = new Intl.DateTimeFormat(lang, { weekday: 'short' })
      .format(refDate)
      .replace(/\.$/, '');
    return formatted || WEEKDAY_SHORT_DE[normalized];
  } catch {
    return WEEKDAY_SHORT_DE[normalized];
  }
}

export function getWeekdayShort(dateKey: string, lang: LanguageCode = 'de'): string {
  return getWeekdayShortByIndex(parseDateKey(dateKey).getDay(), lang);
}

export function getDayNumber(dateKey: string): number {
  return parseDateKey(dateKey).getDate();
}

export function formatMonthYear(
  year: number,
  monthIndex: number,
  lang: LanguageCode = 'de'
): string {
  try {
    const raw = new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric' }).format(
      new Date(year, monthIndex, 1)
    );
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  } catch {
    return `${MONTH_LONG_DE[monthIndex]} ${year}`;
  }
}

export function formatShortDate(dateKey: string, lang: LanguageCode = 'de'): string {
  const d = parseDateKey(dateKey);
  try {
    return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(d);
  } catch {
    return `${d.getDate()}. ${MONTH_SHORT_DE[d.getMonth()]}`;
  }
}

export function formatReadableDate(
  dateKey: string,
  t: TranslationStrings,
  lang: LanguageCode = 'de'
): string {
  const todayKey = getTodayKey();
  const shortDate = formatShortDate(dateKey, lang);
  if (dateKey === todayKey) {
    return `${t.today}, ${shortDate}`;
  }
  if (dateKey === shiftDateKey(todayKey, -1)) {
    return `${t.yesterday}, ${shortDate}`;
  }
  if (dateKey === shiftDateKey(todayKey, 1)) {
    return `${t.tomorrow}, ${shortDate}`;
  }
  return `${getWeekdayShort(dateKey, lang)}, ${shortDate}`;
}

export function formatUnitShort(unit: HabitUnit, t?: TranslationStrings): string {
  if (t) {
    return unit === 'minutes' ? t.minutesShort : t.repsShort;
  }
  return unit === 'minutes' ? 'Min.' : 'Wdh.';
}

export function formatUnitLong(unit: HabitUnit, t?: TranslationStrings): string {
  if (t) {
    return unit === 'minutes' ? t.minutesLong : t.repsLong;
  }
  return unit === 'minutes' ? 'Minuten' : 'Wiederholungen';
}

/**
 * Returns the Monday-aligned UTC day index for accurate biweekly week parity (DST-safe).
 */
function getMondayWeekNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utcDay = Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86400000);
  const dow = new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
  const mondayOffset = (dow + 6) % 7;
  return Math.floor((utcDay - mondayOffset) / 7);
}

/**
 * Determines whether a habit is scheduled on a given local date (YYYY-MM-DD).
 * Habits only appear from their creation date (`createdAt`) onwards.
 */
export function isHabitScheduledOnDate(habit: Habit, dateKey: string): boolean {
  const createdAt = habit.createdAt || '1970-01-01';
  if (dateKey < createdAt) {
    return false;
  }

  const frequency: HabitFrequency = habit.frequency ?? 'daily';
  const targetDate = parseDateKey(dateKey);
  const targetDow = targetDate.getDay();
  const weekdays =
    Array.isArray(habit.weekdays) && habit.weekdays.length > 0
      ? habit.weekdays
      : ALL_WEEKDAYS;

  if (frequency === 'daily') {
    return true;
  }

  if (frequency === 'weekly') {
    return weekdays.includes(targetDow);
  }

  if (frequency === 'biweekly') {
    if (!weekdays.includes(targetDow)) return false;
    const weekDiff = getMondayWeekNumber(dateKey) - getMondayWeekNumber(createdAt);
    return weekDiff >= 0 && weekDiff % 2 === 0;
  }

  if (frequency === 'monthly') {
    const createdDate = parseDateKey(createdAt);
    const createdDay = createdDate.getDate();
    const daysInTargetMonth = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth() + 1,
      0
    ).getDate();
    const expectedDay = Math.min(createdDay, daysInTargetMonth);
    return targetDate.getDate() === expectedDay;
  }

  return true;
}

export function formatScheduleSummary(
  habit: Pick<Habit, 'frequency' | 'weekdays' | 'createdAt'>,
  t: TranslationStrings,
  lang: LanguageCode = 'de'
): string {
  const frequency: HabitFrequency = habit.frequency ?? 'daily';
  const weekdays =
    Array.isArray(habit.weekdays) && habit.weekdays.length > 0
      ? habit.weekdays
      : ALL_WEEKDAYS;

  if (frequency === 'daily') {
    return t.freqDaily;
  }

  const orderedDays = WEEKDAY_ORDER.filter((d) => weekdays.includes(d));
  const dayLabels = orderedDays.map((d) => getWeekdayShortByIndex(d, lang)).join(', ');

  if (frequency === 'weekly') {
    if (orderedDays.length === 7) return t.freqDaily;
    if (
      orderedDays.length === 5 &&
      [1, 2, 3, 4, 5].every((d) => orderedDays.includes(d))
    ) {
      return t.weekdaysMonFri;
    }
    return `${t.freqWeekly} · ${dayLabels}`;
  }

  if (frequency === 'biweekly') {
    return `${t.freqBiweekly} · ${dayLabels}`;
  }

  const dayNum = parseDateKey(habit.createdAt || getTodayKey()).getDate();
  return t.monthlyOnDay(dayNum);
}

/**
 * Splits dailyGoal into blockCount integer values whose sum equals dailyGoal.
 * Example: (100, 5) -> [20, 20, 20, 20, 20]; (10, 3) -> [4, 3, 3]
 */
export function getBlockSizes(dailyGoal: number, blockCount: number): number[] {
  const safeGoal = Math.max(1, Math.round(dailyGoal));
  const safeCount = Math.max(1, Math.min(safeGoal, Math.round(blockCount)));
  const base = Math.floor(safeGoal / safeCount);
  const remainder = safeGoal % safeCount;
  return Array.from({ length: safeCount }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

export function getBlockStates(habit: Habit, logs: HabitLogs, dateKey: string): boolean[] {
  const count = Math.max(1, Math.min(habit.dailyGoal, habit.blockCount));
  const raw = logs[dateKey]?.[habit.id];
  if (!Array.isArray(raw)) {
    return Array(count).fill(false);
  }
  return Array.from({ length: count }, (_, idx) => Boolean(raw[idx]));
}

export interface HabitDayProgress {
  blockSizes: number[];
  blockStates: boolean[];
  completedBlocks: number;
  totalBlocks: number;
  completedValue: number;
  dailyGoal: number;
  percentage: number;
  isComplete: boolean;
}

export function getHabitDayProgress(
  habit: Habit,
  logs: HabitLogs,
  dateKey: string
): HabitDayProgress {
  const blockSizes = getBlockSizes(habit.dailyGoal, habit.blockCount);
  const blockStates = getBlockStates(habit, logs, dateKey);
  let completedBlocks = 0;
  let completedValue = 0;

  for (let i = 0; i < blockSizes.length; i++) {
    if (blockStates[i]) {
      completedBlocks += 1;
      completedValue += blockSizes[i];
    }
  }

  const percentage = Math.min(
    100,
    Math.round((completedValue / Math.max(1, habit.dailyGoal)) * 100)
  );
  const isComplete = completedBlocks === blockSizes.length && blockSizes.length > 0;

  return {
    blockSizes,
    blockStates,
    completedBlocks,
    totalBlocks: blockSizes.length,
    completedValue,
    dailyGoal: habit.dailyGoal,
    percentage,
    isComplete,
  };
}

/**
 * Returns the default duration in seconds for the next open block of a minutes-habit.
 */
export function getNextBlockDurationSec(
  habit: Habit,
  logs: HabitLogs,
  dateKey: string
): number {
  const { blockSizes, blockStates } = getHabitDayProgress(habit, logs, dateKey);
  const nextIdx = blockStates.findIndex((done) => !done);
  const minutes = nextIdx >= 0 ? blockSizes[nextIdx] : blockSizes[0];
  return Math.max(1, minutes) * 60;
}

export function formatTimerClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface StreakInfo {
  current: number;
  best: number;
}

/**
 * Calculates current & best streak respecting scheduled days & creation date
 * (unscheduled rest days do not break a streak).
 */
export function getHabitStreak(
  habit: Habit,
  logs: HabitLogs,
  todayKey = getTodayKey()
): StreakInfo {
  const isDoneOn = (dk: string) => getHabitDayProgress(habit, logs, dk).isComplete;
  const createdAt = habit.createdAt || todayKey;

  // Walk backwards across scheduled days from today down to createdAt (max 730 days)
  let current = 0;
  let cursor = todayKey;
  let checkedDays = 0;
  let skippedTodayOpen = false;

  while (cursor >= createdAt && checkedDays < 730) {
    if (isHabitScheduledOnDate(habit, cursor)) {
      if (isDoneOn(cursor)) {
        current += 1;
      } else if (cursor === todayKey && !skippedTodayOpen) {
        // Today is still open — keep streak alive up through the last scheduled day
        skippedTodayOpen = true;
      } else {
        break;
      }
    }
    cursor = shiftDateKey(cursor, -1);
    checkedDays += 1;
  }

  // Best streak scanning forward from createdAt to todayKey
  let best = current;
  let run = 0;
  let scan = createdAt;
  let scanned = 0;
  while (scan <= todayKey && scanned < 730) {
    if (isHabitScheduledOnDate(habit, scan)) {
      if (isDoneOn(scan)) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    scan = shiftDateKey(scan, 1);
    scanned += 1;
  }

  return { current, best };
}

/**
 * Overall streak: consecutive scheduled days where ALL habits due on that day were completed.
 */
export function getOverallStreak(
  habits: Habit[],
  logs: HabitLogs,
  todayKey = getTodayKey()
): StreakInfo {
  if (habits.length === 0) return { current: 0, best: 0 };

  const earliestCreated = habits.reduce(
    (min, h) => (h.createdAt && h.createdAt < min ? h.createdAt : min),
    todayKey
  );

  const dueHabitsOn = (dk: string) =>
    habits.filter((h) => isHabitScheduledOnDate(h, dk));

  const allDueDoneOn = (dk: string) => {
    const due = dueHabitsOn(dk);
    return due.length > 0 && due.every((h) => getHabitDayProgress(h, logs, dk).isComplete);
  };

  let current = 0;
  let cursor = todayKey;
  let checked = 0;
  let skippedTodayOpen = false;

  while (cursor >= earliestCreated && checked < 730) {
    const due = dueHabitsOn(cursor);
    if (due.length > 0) {
      if (allDueDoneOn(cursor)) {
        current += 1;
      } else if (cursor === todayKey && !skippedTodayOpen) {
        skippedTodayOpen = true;
      } else {
        break;
      }
    }
    cursor = shiftDateKey(cursor, -1);
    checked += 1;
  }

  let best = current;
  let run = 0;
  let scan = earliestCreated;
  let scanned = 0;

  while (scan <= todayKey && scanned < 730) {
    const due = dueHabitsOn(scan);
    if (due.length > 0) {
      if (allDueDoneOn(scan)) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    scan = shiftDateKey(scan, 1);
    scanned += 1;
  }

  return { current, best };
}

export function formatBlockSummary(habit: Habit, t: TranslationStrings): string {
  const unit = formatUnitShort(habit.unit, t);
  if (habit.blockCount <= 1) {
    return t.inOneBlock(habit.dailyGoal, unit);
  }
  const sizes = getBlockSizes(habit.dailyGoal, habit.blockCount);
  const allEqual = sizes.every((s) => s === sizes[0]);
  if (allEqual) {
    return t.blocksEqual(habit.blockCount, sizes[0], unit);
  }
  return t.blocksMixed(habit.blockCount, habit.dailyGoal, unit);
}
