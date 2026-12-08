import type { LanguageCode } from './i18n/translations';

export type HabitUnit = 'reps' | 'minutes';

export type HabitFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly';

export type DefaultAccentId = 'lime' | 'sky' | 'amber' | 'rose';

export interface HabitCategory {
  id: string;
  name: string;
  color: string; // #RRGGBB hex
}

export interface UserProfile {
  id: string;
  name: string;
  emoji: string;
  color: string; // #RRGGBB hex
  categories: HabitCategory[];
  settings: AppSettings;
  createdAt: string; // ISO string
  order: number;
}

export type NoteColorId = 'yellow' | 'blue' | 'green' | 'orange' | 'purple' | 'gray';

export interface Habit {
  id: string;
  name: string;
  unit: HabitUnit;
  dailyGoal: number;
  blockCount: number;
  /** References HabitCategory.id */
  accent: string;
  /** Scheduling interval */
  frequency: HabitFrequency;
  /** JS weekday indices (0=So, 1=Mo, ..., 6=Sa) */
  weekdays: number[];
  /** Local creation date (YYYY-MM-DD); habit appears in calendar from this date onwards */
  createdAt: string;
  /** Optional free-text note (e.g., training cues or motivation) */
  note?: string;
  /** Optional dark-mode highlight color for the note */
  noteColor?: NoteColorId;
  /** Optional daily reminder time in 24h HH:MM format */
  reminderTime?: string;
  /** Optional toggle enabling/disabling the daily reminder alarm */
  reminderEnabled?: boolean;
}

/**
 * Completion state indexed by local date key (YYYY-MM-DD),
 * then habitId, storing a boolean per block.
 */
export type HabitLogs = Record<string, Record<string, boolean[]>>;

export type CategoryLabels = Record<string, string>;

export interface AppSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  language: LanguageCode;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  habits: Habit[];
  logs: HabitLogs;
  settings: AppSettings;
  categories?: HabitCategory[];
  /** Legacy v1 field retained for backwards-compatible import */
  categoryLabels?: CategoryLabels;
}

export type AppTab = 'today' | 'history' | 'settings';

export interface HabitTimerState {
  habitId: string;
  durationSec: number;
  remainingSec: number;
  isRunning: boolean;
  endTimeMs: number | null;
}
