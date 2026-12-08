import type {
  AppSettings,
  BackupPayload,
  Habit,
  HabitCategory,
  HabitFrequency,
  HabitLogs,
  HabitUnit,
  NoteColorId,
  UserProfile,
} from '../types';
import {
  VALID_LANGUAGE_CODES,
  type LanguageCode,
} from '../i18n/translations';
import {
  ALL_WEEKDAYS,
  DEFAULT_CATEGORIES,
  getTodayKey,
  isValidReminderTime,
  normalizeHexColor,
  VALID_NOTE_COLORS,
} from './habits';

const STORAGE_KEYS = {
  habits: 'takt.habits.v1',
  logs: 'takt.logs.v1',
  settings: 'takt.settings.v1',
  legacyCategories: 'takt.categories.v1',
  categories: 'takt.categories.v2',
  initialized: 'takt.initialized.v1',
  localModeActive: 'takt.localModeActive.v1',
  localModeNoticeSeen: 'takt.localModeNoticeSeen.v1',
  localProfiles: 'takt.localProfiles.v1',
  localActiveProfileId: 'takt.localActiveProfileId.v1',
} as const;

const localProfileHabitsKey = (profileId: string) => `takt.localProfile.${profileId}.habits.v1`;
const localProfileLogsKey = (profileId: string) => `takt.localProfile.${profileId}.logs.v1`;

export const DEFAULT_SETTINGS: AppSettings = {
  soundEnabled: true,
  hapticsEnabled: true,
  language: 'de',
};

function sanitizeLanguage(value: unknown): LanguageCode {
  if (typeof value === 'string' && VALID_LANGUAGE_CODES.has(value as LanguageCode)) {
    return value as LanguageCode;
  }
  return 'de';
}

const VALID_UNITS = new Set<HabitUnit>(['reps', 'minutes']);
const VALID_FREQUENCIES = new Set<HabitFrequency>([
  'daily',
  'weekly',
  'biweekly',
  'monthly',
]);

function cloneDefaultCategories(): HabitCategory[] {
  return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
}

function migrateLegacyCategoryLabels(raw: unknown): HabitCategory[] {
  const base = cloneDefaultCategories();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }
  const obj = raw as Record<string, unknown>;
  return base.map((cat) => {
    const label = obj[cat.id];
    if (typeof label === 'string' && label.trim()) {
      return { ...cat, name: label.trim().slice(0, 32) };
    }
    return cat;
  });
}

function sanitizeCategories(raw: unknown, legacyLabels?: unknown): HabitCategory[] {
  if (Array.isArray(raw)) {
    const seenIds = new Set<string>();
    const clean: HabitCategory[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const c = item as Record<string, unknown>;
      const id = typeof c.id === 'string' && c.id.trim() ? c.id.trim().slice(0, 64) : null;
      const name = typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 32) : null;
      const color = typeof c.color === 'string' ? normalizeHexColor(c.color) : '#C4F82A';
      if (!id || !name || seenIds.has(id)) continue;
      seenIds.add(id);
      clean.push({ id, name, color });
    }
    if (clean.length > 0) {
      return clean;
    }
  }
  if (legacyLabels) {
    return migrateLegacyCategoryLabels(legacyLabels);
  }
  return cloneDefaultCategories();
}

function sanitizeWeekdays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...ALL_WEEKDAYS];
  const unique = Array.from(
    new Set(
      raw
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    )
  );
  return unique.length > 0 ? unique : [...ALL_WEEKDAYS];
}

function sanitizeHabitItem(
  item: unknown,
  validCategoryIds: Set<string>,
  fallbackCategoryId: string
): Habit | null {
  if (!item || typeof item !== 'object') return null;
  const h = item as Record<string, unknown>;
  const id = typeof h.id === 'string' && h.id.trim() ? h.id.trim() : crypto.randomUUID();
  const name = typeof h.name === 'string' && h.name.trim() ? h.name.trim().slice(0, 80) : null;
  const unit = VALID_UNITS.has(h.unit as HabitUnit) ? (h.unit as HabitUnit) : 'reps';
  const dailyGoal =
    typeof h.dailyGoal === 'number' && Number.isFinite(h.dailyGoal) && h.dailyGoal >= 1
      ? Math.min(10000, Math.round(h.dailyGoal))
      : null;
  const blockCount =
    typeof h.blockCount === 'number' && Number.isFinite(h.blockCount) && h.blockCount >= 1
      ? Math.min(dailyGoal ?? 1, Math.min(20, Math.round(h.blockCount)))
      : 1;
  const accent =
    typeof h.accent === 'string' && validCategoryIds.has(h.accent)
      ? h.accent
      : fallbackCategoryId;
  const frequency = VALID_FREQUENCIES.has(h.frequency as HabitFrequency)
    ? (h.frequency as HabitFrequency)
    : 'daily';
  const weekdays = sanitizeWeekdays(h.weekdays);
  const createdAt =
    typeof h.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.createdAt)
      ? h.createdAt
      : getTodayKey();

  if (!name || dailyGoal === null) return null;

  const note =
    typeof h.note === 'string' && h.note.trim() ? h.note.trim().slice(0, 500) : undefined;
  const noteColor =
    typeof h.noteColor === 'string' && VALID_NOTE_COLORS.has(h.noteColor as NoteColorId)
      ? (h.noteColor as NoteColorId)
      : undefined;
  const reminderTime = isValidReminderTime(h.reminderTime) ? h.reminderTime : undefined;
  const reminderEnabled =
    typeof h.reminderEnabled === 'boolean' && reminderTime ? h.reminderEnabled : undefined;

  const result: Habit = {
    id,
    name,
    unit,
    dailyGoal,
    blockCount,
    accent,
    frequency,
    weekdays,
    createdAt,
  };

  if (note !== undefined) {
    result.note = note;
    if (noteColor) result.noteColor = noteColor;
  }
  if (reminderTime !== undefined) {
    result.reminderTime = reminderTime;
    result.reminderEnabled = Boolean(reminderEnabled);
  }

  return result;
}

export function createStarterHabits(): Habit[] {
  const today = getTodayKey();
  return [
    {
      id: 'habit-liegestuetze',
      name: 'Liegestütze',
      unit: 'reps',
      dailyGoal: 100,
      blockCount: 5,
      accent: 'lime',
      frequency: 'daily',
      weekdays: [...ALL_WEEKDAYS],
      createdAt: today,
    },
    {
      id: 'habit-meditieren',
      name: 'Meditieren',
      unit: 'minutes',
      dailyGoal: 15,
      blockCount: 3,
      accent: 'sky',
      frequency: 'daily',
      weekdays: [...ALL_WEEKDAYS],
      createdAt: today,
    },
    {
      id: 'habit-lesen',
      name: 'Lesen',
      unit: 'minutes',
      dailyGoal: 20,
      blockCount: 2,
      accent: 'amber',
      frequency: 'daily',
      weekdays: [...ALL_WEEKDAYS],
      createdAt: today,
    },
  ];
}

export interface LoadedState {
  habits: Habit[];
  logs: HabitLogs;
  settings: AppSettings;
  categories: HabitCategory[];
}

export function loadInitialState(): LoadedState {
  if (typeof window === 'undefined') {
    return {
      habits: createStarterHabits(),
      logs: {},
      settings: DEFAULT_SETTINGS,
      categories: cloneDefaultCategories(),
    };
  }

  try {
    const initialized = window.localStorage.getItem(STORAGE_KEYS.initialized);
    if (!initialized) {
      const starter = createStarterHabits();
      const defaultCats = cloneDefaultCategories();
      window.localStorage.setItem(STORAGE_KEYS.habits, JSON.stringify(starter));
      window.localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify({}));
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(DEFAULT_SETTINGS));
      window.localStorage.setItem(STORAGE_KEYS.categories, JSON.stringify(defaultCats));
      window.localStorage.setItem(STORAGE_KEYS.initialized, '1');
      return {
        habits: starter,
        logs: {},
        settings: DEFAULT_SETTINGS,
        categories: defaultCats,
      };
    }

    const rawHabits = window.localStorage.getItem(STORAGE_KEYS.habits);
    const rawLogs = window.localStorage.getItem(STORAGE_KEYS.logs);
    const rawSettings = window.localStorage.getItem(STORAGE_KEYS.settings);
    const rawCategoriesV2 = window.localStorage.getItem(STORAGE_KEYS.categories);
    const rawLegacyCategories = window.localStorage.getItem(STORAGE_KEYS.legacyCategories);

    const categories = sanitizeCategories(
      rawCategoriesV2 ? JSON.parse(rawCategoriesV2) : null,
      rawLegacyCategories ? JSON.parse(rawLegacyCategories) : null
    );
    const validCategoryIds = new Set(categories.map((c) => c.id));
    const fallbackCategoryId = categories[0].id;

    const parsedHabits = rawHabits ? JSON.parse(rawHabits) : [];
    const habits: Habit[] = Array.isArray(parsedHabits)
      ? parsedHabits
          .map((item) => sanitizeHabitItem(item, validCategoryIds, fallbackCategoryId))
          .filter((h): h is Habit => h !== null)
      : [];

    const logs = rawLogs ? (JSON.parse(rawLogs) as HabitLogs) : {};
    const parsedSettings = rawSettings ? (JSON.parse(rawSettings) as Partial<AppSettings>) : {};

    return {
      habits,
      logs: logs && typeof logs === 'object' ? logs : {},
      settings: {
        soundEnabled: parsedSettings.soundEnabled ?? true,
        hapticsEnabled: parsedSettings.hapticsEnabled ?? true,
        language: sanitizeLanguage(parsedSettings.language),
      },
      categories,
    };
  } catch {
    return {
      habits: createStarterHabits(),
      logs: {},
      settings: DEFAULT_SETTINGS,
      categories: cloneDefaultCategories(),
    };
  }
}

export function saveHabits(habits: Habit[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.habits, JSON.stringify(habits));
    window.localStorage.setItem(STORAGE_KEYS.initialized, '1');
  } catch {
    // Ignore quota errors gracefully
  }
}

export function saveLogs(logs: HabitLogs): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(logs));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function saveCategories(categories: HabitCategory[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.categories, JSON.stringify(categories));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function isLocalModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEYS.localModeActive) === '1';
  } catch {
    return false;
  }
}

export function setLocalModeEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.localStorage.setItem(STORAGE_KEYS.localModeActive, '1');
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.localModeActive);
    }
  } catch {
    // Ignore storage errors
  }
}

export function hasSeenLocalModeNotice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEYS.localModeNoticeSeen) === '1';
  } catch {
    return false;
  }
}

export function markLocalModeNoticeSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.localModeNoticeSeen, '1');
  } catch {
    // Ignore storage errors
  }
}

export function loadLocalActiveProfileId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(STORAGE_KEYS.localActiveProfileId);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveLocalActiveProfileId(profileId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (profileId) {
      window.localStorage.setItem(STORAGE_KEYS.localActiveProfileId, profileId);
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.localActiveProfileId);
    }
  } catch {
    // Ignore storage errors
  }
}

export function saveLocalProfiles(profiles: UserProfile[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.localProfiles, JSON.stringify(profiles));
  } catch {
    // Ignore quota errors
  }
}

export function saveLocalProfileHabits(profileId: string, habits: Habit[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(localProfileHabitsKey(profileId), JSON.stringify(habits));
  } catch {
    // Ignore quota errors
  }
}

export function saveLocalProfileLogs(profileId: string, logs: HabitLogs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(localProfileLogsKey(profileId), JSON.stringify(logs));
  } catch {
    // Ignore quota errors
  }
}

export function deleteLocalProfileData(profileId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(localProfileHabitsKey(profileId));
    window.localStorage.removeItem(localProfileLogsKey(profileId));
  } catch {
    // Ignore storage errors
  }
}

export function loadLocalProfiles(fallbackSettings: AppSettings): UserProfile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.localProfiles);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean: UserProfile[] = [];
        const seen = new Set<string>();
        for (const item of parsed) {
          if (!item || typeof item !== 'object') continue;
          const p = item as Record<string, unknown>;
          const id = typeof p.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 100) : null;
          const name =
            typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 32) : null;
          if (!id || !name || seen.has(id)) continue;
          seen.add(id);
          const emoji =
            typeof p.emoji === 'string' && p.emoji.trim() ? p.emoji.trim().slice(0, 16) : '⚡';
          const color = typeof p.color === 'string' ? normalizeHexColor(p.color) : '#C4F82A';
          const categories = sanitizeCategories(p.categories);
          const rawS =
            p.settings && typeof p.settings === 'object'
              ? (p.settings as Record<string, unknown>)
              : {};
          const settings: AppSettings = {
            soundEnabled:
              typeof rawS.soundEnabled === 'boolean'
                ? rawS.soundEnabled
                : fallbackSettings.soundEnabled,
            hapticsEnabled:
              typeof rawS.hapticsEnabled === 'boolean'
                ? rawS.hapticsEnabled
                : fallbackSettings.hapticsEnabled,
            language: rawS.language
              ? sanitizeLanguage(rawS.language)
              : fallbackSettings.language,
          };
          const createdAt =
            typeof p.createdAt === 'string' && p.createdAt.trim()
              ? p.createdAt
              : new Date().toISOString();
          const order =
            typeof p.order === 'number' && Number.isFinite(p.order) && p.order >= 0
              ? Math.round(p.order)
              : clean.length;
          clean.push({ id, name, emoji, color, categories, settings, createdAt, order });
        }
        if (clean.length > 0) {
          clean.sort((a, b) => a.order - b.order);
          return clean;
        }
      }
    }

    // First-time local-mode bootstrap: create a default profile seeded with any existing local data
    const initial = loadInitialState();
    const defaultProfile: UserProfile = {
      id: 'local-default',
      name: 'Mein Profil',
      emoji: '⚡',
      color: '#C4F82A',
      categories: initial.categories,
      settings: {
        soundEnabled: fallbackSettings.soundEnabled,
        hapticsEnabled: fallbackSettings.hapticsEnabled,
        language: fallbackSettings.language,
      },
      createdAt: new Date().toISOString(),
      order: 0,
    };
    saveLocalProfiles([defaultProfile]);
    saveLocalProfileHabits(defaultProfile.id, initial.habits);
    saveLocalProfileLogs(defaultProfile.id, initial.logs);
    return [defaultProfile];
  } catch {
    const fallbackProfile: UserProfile = {
      id: 'local-default',
      name: 'Mein Profil',
      emoji: '⚡',
      color: '#C4F82A',
      categories: cloneDefaultCategories(),
      settings: { ...fallbackSettings },
      createdAt: new Date().toISOString(),
      order: 0,
    };
    return [fallbackProfile];
  }
}

export function loadLocalProfileData(
  profileId: string,
  categories: HabitCategory[]
): { habits: Habit[]; logs: HabitLogs } {
  if (typeof window === 'undefined') {
    return { habits: [], logs: {} };
  }
  try {
    const validCategoryIds = new Set(categories.map((c) => c.id));
    const fallbackCategoryId = categories[0]?.id ?? 'lime';

    const rawHabits = window.localStorage.getItem(localProfileHabitsKey(profileId));
    const rawLogs = window.localStorage.getItem(localProfileLogsKey(profileId));

    const parsedHabits = rawHabits ? JSON.parse(rawHabits) : [];
    const habits: Habit[] = Array.isArray(parsedHabits)
      ? parsedHabits
          .map((item) => sanitizeHabitItem(item, validCategoryIds, fallbackCategoryId))
          .filter((h): h is Habit => h !== null)
      : [];

    const parsedLogs = rawLogs ? JSON.parse(rawLogs) : {};
    const logs: HabitLogs =
      parsedLogs && typeof parsedLogs === 'object' && !Array.isArray(parsedLogs)
        ? (parsedLogs as HabitLogs)
        : {};

    return { habits, logs };
  } catch {
    return { habits: [], logs: {} };
  }
}

export function createBackupPayload(
  habits: Habit[],
  logs: HabitLogs,
  settings: AppSettings,
  categories: HabitCategory[]
): BackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    habits,
    logs,
    settings,
    categories,
  };
}

export function downloadBackupJson(payload: BackupPayload): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `takt-backup-${getTodayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseAndValidateBackup(
  rawText: string
): { ok: true; data: BackupPayload } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Die Datei enthält kein gültiges JSON-Format.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Ungültige Backup-Struktur.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.habits)) {
    return { ok: false, error: 'Im Backup fehlt die Liste der Habits.' };
  }

  const cleanCategories = sanitizeCategories(obj.categories, obj.categoryLabels);
  const validCategoryIds = new Set(cleanCategories.map((c) => c.id));
  const fallbackCategoryId = cleanCategories[0].id;

  const cleanHabits: Habit[] = [];
  for (const item of obj.habits) {
    const sanitized = sanitizeHabitItem(item, validCategoryIds, fallbackCategoryId);
    if (!sanitized) {
      return {
        ok: false,
        error: 'Ein Habit im Backup hat ungültige Pflichtfelder (Name oder Tagesziel).',
      };
    }
    cleanHabits.push(sanitized);
  }

  const cleanLogs: HabitLogs = {};
  if (obj.logs && typeof obj.logs === 'object' && !Array.isArray(obj.logs)) {
    for (const [dateKey, dayEntry] of Object.entries(obj.logs as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
      if (!dayEntry || typeof dayEntry !== 'object' || Array.isArray(dayEntry)) continue;
      const cleanDay: Record<string, boolean[]> = {};
      for (const [habitId, states] of Object.entries(dayEntry as Record<string, unknown>)) {
        if (Array.isArray(states)) {
          cleanDay[habitId] = states.map((v) => Boolean(v));
        }
      }
      cleanLogs[dateKey] = cleanDay;
    }
  }

  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};

  const cleanSettings: AppSettings = {
    soundEnabled: typeof rawSettings.soundEnabled === 'boolean' ? rawSettings.soundEnabled : true,
    hapticsEnabled:
      typeof rawSettings.hapticsEnabled === 'boolean' ? rawSettings.hapticsEnabled : true,
    language: sanitizeLanguage(rawSettings.language),
  };

  return {
    ok: true,
    data: {
      version: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      habits: cleanHabits,
      logs: cleanLogs,
      settings: cleanSettings,
      categories: cleanCategories,
    },
  };
}
