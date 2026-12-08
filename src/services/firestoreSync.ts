import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  writeBatch,
  type FirestoreError,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { VALID_LANGUAGE_CODES, type LanguageCode } from '../i18n/translations';
import type {
  AppSettings,
  Habit,
  HabitCategory,
  HabitFrequency,
  HabitLogs,
  HabitUnit,
  NoteColorId,
  UserProfile,
} from '../types';
import {
  ALL_WEEKDAYS,
  DEFAULT_CATEGORIES,
  getTodayKey,
  isValidReminderTime,
  normalizeHexColor,
  VALID_NOTE_COLORS,
} from '../utils/habits';
import { DEFAULT_SETTINGS } from '../utils/storage';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export const PROFILE_EMOJI_PRESETS: string[] = [
  '⚡',
  '🔥',
  '🎯',
  '🌿',
  '🚀',
  '💪',
  '🧘',
  '📚',
  '🏃',
  '🎧',
  '🌙',
  '☀️',
  '🦁',
  '🦊',
  '🐼',
  '🌊',
  '💎',
  '🎨',
];

export const PROFILE_COLOR_PRESETS: string[] = [
  '#C4F82A',
  '#38BDF8',
  '#F59E0B',
  '#FB7185',
  '#A78BFA',
  '#34D399',
  '#F97316',
  '#EC4899',
  '#2DD4BF',
  '#60A5FA',
];

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const user = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

const VALID_UNITS = new Set<HabitUnit>(['reps', 'minutes']);
const VALID_FREQUENCIES = new Set<HabitFrequency>(['daily', 'weekly', 'biweekly', 'monthly']);

function sanitizeHabitDoc(docId: string, raw: Record<string, unknown>): (Habit & { order: number }) | null {
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : null;
  const dailyGoal =
    typeof raw.dailyGoal === 'number' && Number.isFinite(raw.dailyGoal) && raw.dailyGoal >= 1
      ? Math.min(10000, Math.round(raw.dailyGoal))
      : null;
  if (!name || dailyGoal === null) return null;

  const blockCount =
    typeof raw.blockCount === 'number' && Number.isFinite(raw.blockCount) && raw.blockCount >= 1
      ? Math.min(dailyGoal, Math.min(20, Math.round(raw.blockCount)))
      : 1;
  const unit: HabitUnit = VALID_UNITS.has(raw.unit as HabitUnit) ? (raw.unit as HabitUnit) : 'reps';
  const frequency: HabitFrequency = VALID_FREQUENCIES.has(raw.frequency as HabitFrequency)
    ? (raw.frequency as HabitFrequency)
    : 'daily';
  const accent =
    typeof raw.accent === 'string' && raw.accent.trim() ? raw.accent.trim().slice(0, 64) : 'lime';
  const weekdays = Array.isArray(raw.weekdays)
    ? Array.from(
        new Set(
          raw.weekdays
            .map((v) => Number(v))
            .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
        )
      )
    : [...ALL_WEEKDAYS];
  const createdAt =
    typeof raw.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.createdAt)
      ? raw.createdAt
      : getTodayKey();
  const order =
    typeof raw.order === 'number' && Number.isFinite(raw.order) && raw.order >= 0
      ? Math.round(raw.order)
      : 0;

  const note =
    typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 500) : undefined;
  const noteColor =
    typeof raw.noteColor === 'string' && VALID_NOTE_COLORS.has(raw.noteColor as NoteColorId)
      ? (raw.noteColor as NoteColorId)
      : undefined;
  const reminderTime = isValidReminderTime(raw.reminderTime) ? raw.reminderTime : undefined;
  const reminderEnabled =
    typeof raw.reminderEnabled === 'boolean' ? raw.reminderEnabled : undefined;

  const habitDoc: Habit & { order: number } = {
    id: docId,
    name,
    unit,
    dailyGoal,
    blockCount,
    accent,
    frequency,
    weekdays: weekdays.length > 0 ? weekdays : [...ALL_WEEKDAYS],
    createdAt,
    order,
  };

  if (note !== undefined) {
    habitDoc.note = note;
    if (noteColor) habitDoc.noteColor = noteColor;
  }
  if (reminderTime !== undefined) {
    habitDoc.reminderTime = reminderTime;
    habitDoc.reminderEnabled = Boolean(reminderEnabled);
  }

  return habitDoc;
}

function sanitizeProfileCategories(raw: unknown): HabitCategory[] {
  if (!Array.isArray(raw)) return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  const seen = new Set<string>();
  const clean: HabitCategory[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : null;
    const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 32) : null;
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    clean.push({
      id,
      name,
      color: typeof obj.color === 'string' ? normalizeHexColor(obj.color) : '#C4F82A',
    });
    if (clean.length >= 50) break;
  }
  return clean.length > 0 ? clean : DEFAULT_CATEGORIES.map((c) => ({ ...c }));
}

function sanitizeProfileSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const obj = raw as Record<string, unknown>;
  const language: LanguageCode =
    typeof obj.language === 'string' && VALID_LANGUAGE_CODES.has(obj.language as LanguageCode)
      ? (obj.language as LanguageCode)
      : 'de';
  return {
    soundEnabled: typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : true,
    hapticsEnabled: typeof obj.hapticsEnabled === 'boolean' ? obj.hapticsEnabled : true,
    language,
  };
}

function sanitizeUserProfileDoc(docId: string, raw: Record<string, unknown>): UserProfile | null {
  const name =
    typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 32) : null;
  if (!name) return null;

  const emoji =
    typeof raw.emoji === 'string' && raw.emoji.trim() ? raw.emoji.trim().slice(0, 16) : '⚡';
  const color = typeof raw.color === 'string' ? normalizeHexColor(raw.color) : '#C4F82A';
  const createdAt =
    typeof raw.createdAt === 'string' && raw.createdAt.trim()
      ? raw.createdAt.slice(0, 64)
      : new Date().toISOString();
  const order =
    typeof raw.order === 'number' && Number.isFinite(raw.order) && raw.order >= 0
      ? Math.min(1000, Math.round(raw.order))
      : 0;

  return {
    id: docId,
    name,
    emoji,
    color,
    categories: sanitizeProfileCategories(raw.categories),
    settings: sanitizeProfileSettings(raw.settings),
    createdAt,
    order,
  };
}

function buildUserProfilePayload(profile: UserProfile) {
  const safeCats = sanitizeProfileCategories(profile.categories);
  const safeSettings = sanitizeProfileSettings(profile.settings);
  return {
    id: profile.id.slice(0, 100),
    name: profile.name.trim().slice(0, 32) || 'Profil',
    emoji: profile.emoji.trim().slice(0, 16) || '⚡',
    color: normalizeHexColor(profile.color),
    categories: safeCats.map((c) => ({
      id: c.id.slice(0, 64),
      name: c.name.trim().slice(0, 32) || 'Kategorie',
      color: normalizeHexColor(c.color),
    })),
    settings: {
      soundEnabled: Boolean(safeSettings.soundEnabled),
      hapticsEnabled: Boolean(safeSettings.hapticsEnabled),
      language: safeSettings.language,
    },
    createdAt: (profile.createdAt || new Date().toISOString()).slice(0, 64),
    order: Math.max(0, Math.min(1000, Math.round(profile.order))),
    updatedAt: new Date().toISOString(),
  };
}

function buildHabitPayload(habit: Habit, order: number) {
  const safeGoal = Math.max(1, Math.min(10000, Math.round(habit.dailyGoal)));
  const safeBlocks = Math.max(1, Math.min(safeGoal, Math.min(20, Math.round(habit.blockCount))));
  const safeWeekdays = Array.from(
    new Set(
      (habit.weekdays ?? ALL_WEEKDAYS)
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    )
  );
  const payload: Record<string, unknown> = {
    id: habit.id.slice(0, 100),
    name: habit.name.trim().slice(0, 80) || 'Habit',
    unit: VALID_UNITS.has(habit.unit) ? habit.unit : 'reps',
    dailyGoal: safeGoal,
    blockCount: safeBlocks,
    accent: habit.accent.trim().slice(0, 64) || 'lime',
    frequency: VALID_FREQUENCIES.has(habit.frequency) ? habit.frequency : 'daily',
    weekdays: safeWeekdays.length > 0 ? safeWeekdays : [...ALL_WEEKDAYS],
    createdAt: /^\d{4}-\d{2}-\d{2}$/.test(habit.createdAt) ? habit.createdAt : getTodayKey(),
    order: Math.max(0, Math.min(10000, Math.round(order))),
    updatedAt: new Date().toISOString(),
  };

  const trimmedNote = typeof habit.note === 'string' ? habit.note.trim().slice(0, 500) : '';
  if (trimmedNote) {
    payload.note = trimmedNote;
    if (habit.noteColor && VALID_NOTE_COLORS.has(habit.noteColor)) {
      payload.noteColor = habit.noteColor;
    }
  }

  if (isValidReminderTime(habit.reminderTime)) {
    payload.reminderTime = habit.reminderTime;
    payload.reminderEnabled = Boolean(habit.reminderEnabled);
  }

  return payload;
}

// ===============================================================
// Account-Level Profiles Subscription: users/{uid}/profiles
// ===============================================================

export interface ProfilesSubscriptionCallbacks {
  onProfiles: (profiles: UserProfile[], meta: { fromCache: boolean }) => void;
  onError: (error: FirestoreError, info: FirestoreErrorInfo) => void;
}

export function subscribeUserProfiles(
  uid: string,
  callbacks: ProfilesSubscriptionCallbacks
): () => void {
  if (!db) {
    return () => {};
  }

  const profilesPath = `users/${uid}/profiles`;
  const profilesQuery = query(
    collection(db, 'users', uid, 'profiles'),
    orderBy('order', 'asc'),
    limit(30)
  );

  return onSnapshot(
    profilesQuery,
    (snapshot) => {
      const list: UserProfile[] = [];
      snapshot.forEach((docSnap) => {
        const clean = sanitizeUserProfileDoc(docSnap.id, docSnap.data());
        if (clean) list.push(clean);
      });
      list.sort((a, b) => a.order - b.order);
      callbacks.onProfiles(list, { fromCache: snapshot.metadata.fromCache });
    },
    (error) => {
      const info = handleFirestoreError(error, OperationType.LIST, profilesPath);
      callbacks.onError(error, info);
    }
  );
}

/**
 * One-time automatic migration if the user previously stored habits under
 * the pre-profile paths (`users/{uid}/meta/profile`, `users/{uid}/habits`, `users/{uid}/logs`).
 * Moves them into a dedicated first profile and removes the legacy docs so migration only runs once.
 */
export async function migrateLegacyUserDataToProfile(
  uid: string,
  defaultProfileName: string,
  fallbackSettings: AppSettings
): Promise<UserProfile | null> {
  if (!db) return null;
  const firestore = db;

  try {
    const legacyProfileRef = doc(firestore, 'users', uid, 'meta', 'profile');
    const legacyProfileSnap = await getDoc(legacyProfileRef);
    const legacyHabitsSnap = await getDocs(
      query(collection(firestore, 'users', uid, 'habits'), limit(200))
    );
    const legacyLogsSnap = await getDocs(
      query(collection(firestore, 'users', uid, 'logs'), limit(400))
    );

    const hasLegacy =
      legacyProfileSnap.exists() || !legacyHabitsSnap.empty || !legacyLogsSnap.empty;
    if (!hasLegacy) {
      return null;
    }

    const legacyProfileData = legacyProfileSnap.exists() ? legacyProfileSnap.data() : {};
    const profileId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `prof-${crypto.randomUUID().slice(0, 10)}`
        : `prof-${Date.now()}`;

    const newProfile: UserProfile = {
      id: profileId,
      name: defaultProfileName.trim().slice(0, 32) || 'Mein Profil',
      emoji: '⚡',
      color: '#C4F82A',
      categories: sanitizeProfileCategories(legacyProfileData.categories),
      settings: legacyProfileSnap.exists()
        ? sanitizeProfileSettings(legacyProfileData.settings)
        : fallbackSettings,
      createdAt: new Date().toISOString(),
      order: 0,
    };

    const now = new Date().toISOString();
    type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
    const ops: BatchOp[] = [];

    ops.push((batch) => {
      batch.set(
        doc(firestore, 'users', uid, 'profiles', profileId),
        buildUserProfilePayload(newProfile)
      );
    });

    const parsedHabits: (Habit & { order: number })[] = [];
    legacyHabitsSnap.forEach((docSnap) => {
      const clean = sanitizeHabitDoc(docSnap.id, docSnap.data());
      if (clean) parsedHabits.push(clean);
    });
    parsedHabits.sort((a, b) => a.order - b.order);

    parsedHabits.forEach((h, idx) => {
      ops.push((batch) => {
        batch.set(
          doc(firestore, 'users', uid, 'profiles', profileId, 'habits', h.id),
          buildHabitPayload(h, idx)
        );
      });
    });

    legacyLogsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const dateKey = typeof data.dateKey === 'string' ? data.dateKey : docSnap.id;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
      const entries = data.entries;
      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return;
      const cleanEntries: Record<string, boolean[]> = {};
      for (const [habitId, states] of Object.entries(entries as Record<string, unknown>)) {
        if (Array.isArray(states) && states.length > 0) {
          cleanEntries[habitId] = states.map((v) => Boolean(v));
        }
      }
      if (Object.keys(cleanEntries).length > 0) {
        ops.push((batch) => {
          batch.set(doc(firestore, 'users', uid, 'profiles', profileId, 'logs', dateKey), {
            dateKey,
            entries: cleanEntries,
            updatedAt: now,
          });
        });
      }
    });

    // Remove legacy docs after writing into the new profile
    if (legacyProfileSnap.exists()) {
      ops.push((batch) => batch.delete(legacyProfileRef));
    }
    legacyHabitsSnap.forEach((docSnap) => {
      ops.push((batch) => batch.delete(docSnap.ref));
    });
    legacyLogsSnap.forEach((docSnap) => {
      ops.push((batch) => batch.delete(docSnap.ref));
    });

    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(firestore);
      ops.slice(i, i + 400).forEach((op) => op(batch));
      await batch.commit();
    }

    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/profiles`);
    return null;
  }
}

export async function saveUserProfileToCloud(
  uid: string,
  profile: UserProfile
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/profiles/${profile.id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'profiles', profile.id),
      buildUserProfilePayload(profile)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Permanently deletes a profile and all its strictly isolated subcollection documents
 * (`habits` and `logs`) in chunks.
 */
export async function deleteUserProfileFromCloud(
  uid: string,
  profileId: string
): Promise<void> {
  if (!db) return;
  const firestore = db;
  const path = `users/${uid}/profiles/${profileId}`;

  try {
    const habitsSnap = await getDocs(
      query(collection(firestore, 'users', uid, 'profiles', profileId, 'habits'), limit(200))
    );
    const logsSnap = await getDocs(
      query(collection(firestore, 'users', uid, 'profiles', profileId, 'logs'), limit(400))
    );

    type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
    const ops: BatchOp[] = [];

    habitsSnap.forEach((docSnap) => {
      ops.push((batch) => batch.delete(docSnap.ref));
    });
    logsSnap.forEach((docSnap) => {
      ops.push((batch) => batch.delete(docSnap.ref));
    });
    ops.push((batch) => batch.delete(doc(firestore, 'users', uid, 'profiles', profileId)));

    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(firestore);
      ops.slice(i, i + 400).forEach((op) => op(batch));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ===============================================================
// Profile-Scoped Habits & Logs Subscription:
//   users/{uid}/profiles/{profileId}/habits
//   users/{uid}/profiles/{profileId}/logs
// ===============================================================

export interface ProfileDataSubscriptionCallbacks {
  onHabits: (habits: Habit[]) => void;
  onLogs: (logs: HabitLogs) => void;
  onError: (error: FirestoreError, info: FirestoreErrorInfo) => void;
}

export function subscribeProfileCloudData(
  uid: string,
  profileId: string,
  callbacks: ProfileDataSubscriptionCallbacks
): () => void {
  if (!db) {
    return () => {};
  }

  const habitsPath = `users/${uid}/profiles/${profileId}/habits`;
  const logsPath = `users/${uid}/profiles/${profileId}/logs`;

  const habitsQuery = query(
    collection(db, 'users', uid, 'profiles', profileId, 'habits'),
    orderBy('order', 'asc'),
    limit(200)
  );

  const unsubHabits = onSnapshot(
    habitsQuery,
    (snapshot) => {
      const parsed: (Habit & { order: number })[] = [];
      snapshot.forEach((docSnap) => {
        const clean = sanitizeHabitDoc(docSnap.id, docSnap.data());
        if (clean) parsed.push(clean);
      });
      parsed.sort((a, b) => a.order - b.order);
      callbacks.onHabits(parsed.map(({ order: _order, ...habit }) => habit));
    },
    (error) => {
      const info = handleFirestoreError(error, OperationType.LIST, habitsPath);
      callbacks.onError(error, info);
    }
  );

  const logsQuery = query(
    collection(db, 'users', uid, 'profiles', profileId, 'logs'),
    orderBy('dateKey', 'desc'),
    limit(400)
  );

  const unsubLogs = onSnapshot(
    logsQuery,
    (snapshot) => {
      const nextLogs: HabitLogs = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const dateKey = typeof data.dateKey === 'string' ? data.dateKey : docSnap.id;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
        const entries = data.entries;
        if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return;
        const cleanDay: Record<string, boolean[]> = {};
        for (const [habitId, states] of Object.entries(entries as Record<string, unknown>)) {
          if (Array.isArray(states)) {
            cleanDay[habitId] = states.map((v) => Boolean(v));
          }
        }
        if (Object.keys(cleanDay).length > 0) {
          nextLogs[dateKey] = cleanDay;
        }
      });
      callbacks.onLogs(nextLogs);
    },
    (error) => {
      const info = handleFirestoreError(error, OperationType.LIST, logsPath);
      callbacks.onError(error, info);
    }
  );

  return () => {
    unsubHabits();
    unsubLogs();
  };
}

export async function saveHabitToCloud(
  uid: string,
  profileId: string,
  habit: Habit,
  order: number
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/profiles/${profileId}/habits/${habit.id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'profiles', profileId, 'habits', habit.id),
      buildHabitPayload(habit, order)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveHabitsBatchToCloud(
  uid: string,
  profileId: string,
  habits: Habit[]
): Promise<void> {
  if (!db) return;
  const firestore = db;
  const path = `users/${uid}/profiles/${profileId}/habits`;
  try {
    const batch = writeBatch(firestore);
    habits.slice(0, 200).forEach((habit, idx) => {
      batch.set(
        doc(firestore, 'users', uid, 'profiles', profileId, 'habits', habit.id),
        buildHabitPayload(habit, idx)
      );
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteHabitFromCloud(
  uid: string,
  profileId: string,
  habitId: string,
  currentLogs: HabitLogs
): Promise<void> {
  if (!db) return;
  const firestore = db;
  const path = `users/${uid}/profiles/${profileId}/habits/${habitId}`;
  const now = new Date().toISOString();

  try {
    await deleteDoc(doc(firestore, 'users', uid, 'profiles', profileId, 'habits', habitId));

    const affectedDates = Object.entries(currentLogs)
      .filter(([, dayMap]) => Boolean(dayMap && habitId in dayMap))
      .map(([dateKey, dayMap]) => ({
        dateKey,
        remainingKeys: Object.keys(dayMap).filter((id) => id !== habitId),
      }));

    for (let i = 0; i < affectedDates.length; i += 400) {
      const batch = writeBatch(firestore);
      affectedDates.slice(i, i + 400).forEach(({ dateKey, remainingKeys }) => {
        const logRef = doc(firestore, 'users', uid, 'profiles', profileId, 'logs', dateKey);
        if (remainingKeys.length === 0) {
          batch.delete(logRef);
        } else {
          batch.set(
            logRef,
            {
              dateKey,
              entries: { [habitId]: deleteField() },
              updatedAt: now,
            },
            { merge: true }
          );
        }
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveHabitBlockStatesToCloud(
  uid: string,
  profileId: string,
  dateKey: string,
  habitId: string,
  states: boolean[]
): Promise<void> {
  if (!db) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
  const path = `users/${uid}/profiles/${profileId}/logs/${dateKey}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'profiles', profileId, 'logs', dateKey),
      {
        dateKey,
        entries: {
          [habitId]: states.map((v) => Boolean(v)),
        },
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function replaceAllProfileCloudData(
  uid: string,
  profile: UserProfile,
  next: {
    habits: Habit[];
    logs: HabitLogs;
    categories: HabitCategory[];
    settings: AppSettings;
  },
  existingHabitIds: string[],
  existingLogDateKeys: string[]
): Promise<void> {
  if (!db) return;
  const firestore = db;
  const basePath = `users/${uid}/profiles/${profile.id}`;
  const now = new Date().toISOString();

  type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: BatchOp[] = [];

  const nextHabitIds = new Set(next.habits.map((h) => h.id));
  const nextLogDateKeys = new Set(Object.keys(next.logs));

  existingHabitIds.forEach((id) => {
    if (!nextHabitIds.has(id)) {
      ops.push((batch) =>
        batch.delete(doc(firestore, 'users', uid, 'profiles', profile.id, 'habits', id))
      );
    }
  });

  existingLogDateKeys.forEach((dk) => {
    if (!nextLogDateKeys.has(dk)) {
      ops.push((batch) =>
        batch.delete(doc(firestore, 'users', uid, 'profiles', profile.id, 'logs', dk))
      );
    }
  });

  ops.push((batch) =>
    batch.set(
      doc(firestore, 'users', uid, 'profiles', profile.id),
      buildUserProfilePayload({
        ...profile,
        categories: next.categories,
        settings: next.settings,
      })
    )
  );

  next.habits.slice(0, 200).forEach((habit, idx) => {
    ops.push((batch) =>
      batch.set(
        doc(firestore, 'users', uid, 'profiles', profile.id, 'habits', habit.id),
        buildHabitPayload(habit, idx)
      )
    );
  });

  Object.entries(next.logs)
    .filter(([dk]) => /^\d{4}-\d{2}-\d{2}$/.test(dk))
    .slice(0, 400)
    .forEach(([dateKey, entries]) => {
      const cleanEntries: Record<string, boolean[]> = {};
      for (const [habitId, states] of Object.entries(entries)) {
        if (Array.isArray(states) && states.length > 0) {
          cleanEntries[habitId] = states.map((v) => Boolean(v));
        }
      }
      if (Object.keys(cleanEntries).length > 0) {
        ops.push((batch) =>
          batch.set(doc(firestore, 'users', uid, 'profiles', profile.id, 'logs', dateKey), {
            dateKey,
            entries: cleanEntries,
            updatedAt: now,
          })
        );
      } else {
        ops.push((batch) =>
          batch.delete(doc(firestore, 'users', uid, 'profiles', profile.id, 'logs', dateKey))
        );
      }
    });

  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(firestore);
      ops.slice(i, i + 400).forEach((op) => op(batch));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}
