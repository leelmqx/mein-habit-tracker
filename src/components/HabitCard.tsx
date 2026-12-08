import React, { useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  StickyNote,
  Undo2,
} from 'lucide-react';
import type { LanguageCode, TranslationStrings } from '../i18n/translations';
import type { Habit, HabitCategory, HabitLogs, HabitTimerState } from '../types';
import {
  formatBlockSummary,
  formatScheduleSummary,
  formatTimerClock,
  formatUnitShort,
  getContrastInk,
  getHabitDayProgress,
  getHabitStreak,
  getNextBlockDurationSec,
  getNoteColorStyle,
} from '../utils/habits';

interface HabitCardProps {
  habit: Habit;
  category: HabitCategory;
  logs: HabitLogs;
  dateKey: string;
  lang: LanguageCode;
  t: TranslationStrings;
  timer?: HabitTimerState;
  onToggleBlock: (habitId: string, blockIndex: number) => void;
  onToggleAll: (habitId: string) => void;
  onEdit: (habit: Habit, focusSection?: 'note' | 'reminder') => void;
  onTimerStart: (habitId: string, defaultDurationSec: number) => void;
  onTimerPause: (habitId: string) => void;
  onTimerReset: (habitId: string) => void;
}

export const HabitCard: React.FC<HabitCardProps> = ({
  habit,
  category,
  logs,
  dateKey,
  lang,
  t,
  timer,
  onToggleBlock,
  onToggleAll,
  onEdit,
  onTimerStart,
  onTimerPause,
  onTimerReset,
}) => {
  const [noteExpanded, setNoteExpanded] = useState(false);

  const accentColor = category.color;
  const accentInk = getContrastInk(accentColor);
  const progress = getHabitDayProgress(habit, logs, dateKey);
  const streak = getHabitStreak(habit, logs);
  const unitShort = formatUnitShort(habit.unit, t);
  const scheduleSummary = formatScheduleSummary(habit, t, lang);
  const trimmedNote = habit.note?.trim() ?? '';
  const noteStyle = trimmedNote ? getNoteColorStyle(habit.noteColor) : null;
  const hasActiveReminder = Boolean(habit.reminderEnabled && habit.reminderTime);

  // Timer computations for minutes-based habits
  const defaultDurationSec =
    habit.unit === 'minutes' ? getNextBlockDurationSec(habit, logs, dateKey) : 0;
  const activeDurationSec = timer ? timer.durationSec : defaultDurationSec;
  const remainingSec = timer ? timer.remainingSec : defaultDurationSec;
  const isTimerRunning = Boolean(timer?.isRunning);
  const isTimerStarted = Boolean(timer && timer.remainingSec < timer.durationSec);
  const timerRatio =
    activeDurationSec > 0
      ? Math.max(0, Math.min(1, (activeDurationSec - remainingSec) / activeDurationSec))
      : 0;

  // Choose thumb-friendly grid columns so every tile remains spacious
  const blockCount = progress.blockSizes.length;
  const gridColsClass =
    blockCount === 1
      ? 'grid-cols-1'
      : blockCount === 2
        ? 'grid-cols-2'
        : blockCount === 3
          ? 'grid-cols-3'
          : blockCount === 4
            ? 'grid-cols-2 sm:grid-cols-4'
            : 'grid-cols-3 sm:grid-cols-5';

  return (
    <article
      className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors duration-200 ${
        progress.isComplete
          ? 'border-white/[0.14] bg-[#161B1F]'
          : 'border-white/[0.08] bg-[#14171D]'
      }`}
    >
      <div>
        {/* Header Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-lg font-semibold tracking-tight text-[#F4F6F8]">
                {habit.name}
              </h3>
              <span
                style={{
                  backgroundColor: `${accentColor}16`,
                  borderColor: `${accentColor}38`,
                  color: accentColor,
                }}
                className="inline-flex max-w-[140px] shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-tight"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: accentColor }}
                  aria-hidden="true"
                />
                <span className="truncate">{category.name}</span>
              </span>
            </div>

            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#98A2B3]">
              <span>{formatBlockSummary(habit, t)}</span>
              {habit.frequency !== 'daily' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{scheduleSummary}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {t.streakLabel}: {streak.current}{' '}
                {streak.current === 1 ? t.daySingular : t.dayPlural}
              </span>
              {hasActiveReminder && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular text-[#D0D5DD]">
                    <Bell className="h-3 w-3 text-[#C4F82A]" aria-hidden="true" />
                    <span>{habit.reminderTime}</span>
                  </span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onEdit(habit)}
            aria-label={`${habit.name} — ${t.editHabitTitle}`}
            className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8] active:scale-[0.96]"
          >
            <Pencil className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>

        {/* Colored Optional Note Box (compact & expandable with 1-tap edit) */}
        {trimmedNote && noteStyle && (
          <div
            style={{
              backgroundColor: noteStyle.bg,
              borderColor: noteStyle.border,
            }}
            className="mt-3.5 flex items-start gap-2 rounded-xl border px-3 py-2.5"
          >
            <button
              type="button"
              onClick={() => setNoteExpanded((v) => !v)}
              aria-expanded={noteExpanded}
              aria-label={noteExpanded ? t.noteCollapseAria : t.noteExpandAria}
              className="flex min-w-0 flex-1 items-start gap-2 text-left"
            >
              <StickyNote
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: noteStyle.icon }}
                aria-hidden="true"
              />
              <span
                style={{ color: noteStyle.text }}
                className={`min-w-0 flex-1 text-xs leading-relaxed whitespace-pre-line break-words ${
                  noteExpanded ? '' : 'line-clamp-2'
                }`}
              >
                {trimmedNote}
              </span>
              {trimmedNote.length > 72 && (
                <ChevronDown
                  style={{ color: noteStyle.icon }}
                  className={`mt-0.5 h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                    noteExpanded ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => onEdit(habit, 'note')}
              aria-label={`${habit.name} — ${t.noteEditAria}`}
              title={t.noteEditAria}
              style={{ color: noteStyle.icon }}
              className="-mr-1 -my-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-white/[0.08]"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Progress Readout & Bar */}
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="font-mono-tabular text-[#D0D5DD]">
              {progress.completedValue} / {progress.dailyGoal} {unitShort}
            </span>
            <span
              className="font-mono-tabular font-semibold text-[#F4F6F8]"
              style={progress.isComplete ? { color: accentColor } : undefined}
            >
              {progress.percentage}%
            </span>
          </div>
          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]"
            role="progressbar"
            aria-valuenow={progress.percentage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Fortschritt für ${habit.name}`}
          >
            <div
              className="h-full w-full origin-left rounded-full transition-transform duration-200 ease-out"
              style={{
                transform: `scaleX(${progress.percentage / 100})`,
                backgroundColor: accentColor,
              }}
            />
          </div>
        </div>

        {/* Interactive Block Tiles */}
        <div className={`mt-4 grid gap-2.5 ${gridColsClass}`}>
          {progress.blockSizes.map((size, idx) => {
            const done = progress.blockStates[idx];
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onToggleBlock(habit.id, idx)}
                aria-pressed={done}
                aria-label={`${habit.name}, ${t.blockLabel(idx + 1)} (${size} ${unitShort}): ${
                  done ? t.done : t.checkOff
                }`}
                style={
                  done
                    ? { backgroundColor: accentColor, color: accentInk }
                    : undefined
                }
                className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border px-2 py-2 transition-transform duration-150 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C4F82A] ${
                  done
                    ? 'border-transparent font-semibold'
                    : 'border-white/[0.09] bg-[#1C2029] text-[#F4F6F8] hover:border-white/[0.18] hover:bg-[#232833]'
                }`}
              >
                <span className="flex items-center gap-1 font-mono-tabular text-sm leading-none">
                  {done && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
                  <span>
                    {size} {habit.unit === 'minutes' ? 'm' : ''}
                  </span>
                </span>
                <span
                  className={`mt-1 text-[11px] leading-none ${
                    done ? 'opacity-80 font-medium' : 'text-[#98A2B3]'
                  }`}
                >
                  {blockCount > 1 ? t.blockLabel(idx + 1) : done ? t.done : t.checkOff}
                </span>
              </button>
            );
          })}
        </div>

        {/* Integrated Block Timer for Minutes-Based Habits */}
        {habit.unit === 'minutes' && (
          <div className="mt-4 border-t border-white/[0.08] pt-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[#98A2B3]">
                  {isTimerRunning
                    ? t.timerRunning
                    : isTimerStarted
                      ? t.timerPaused
                      : blockCount > 1
                        ? t.blockTimerLabel(Math.round(defaultDurationSec / 60))
                        : t.goalTimerLabel(Math.round(defaultDurationSec / 60))}
                </p>
                <p
                  className="mt-0.5 font-mono-tabular text-2xl font-semibold tracking-tight text-[#F4F6F8]"
                  style={isTimerRunning ? { color: accentColor } : undefined}
                >
                  {formatTimerClock(remainingSec)}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isTimerRunning ? (
                  <button
                    type="button"
                    onClick={() => onTimerPause(habit.id)}
                    style={{ backgroundColor: accentColor, color: accentInk }}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-transform active:scale-[0.97] whitespace-nowrap shrink-0"
                  >
                    <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>{t.pause}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onTimerStart(habit.id, defaultDurationSec)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-[#1C2029] px-4 text-sm font-semibold text-[#F4F6F8] transition-colors hover:bg-[#262B37] active:scale-[0.97] whitespace-nowrap shrink-0"
                  >
                    <Play
                      className="h-4 w-4 fill-current"
                      style={{ color: accentColor }}
                      aria-hidden="true"
                    />
                    <span>{isTimerStarted ? t.resume : t.start}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onTimerReset(habit.id)}
                  disabled={!timer}
                  aria-label={`Reset timer — ${habit.name}`}
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.1] bg-[#1C2029] text-[#D0D5DD] transition-colors hover:bg-[#262B37] hover:text-[#F4F6F8] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {(isTimerRunning || isTimerStarted) && (
              <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full w-full origin-left rounded-full transition-transform duration-200"
                  style={{
                    transform: `scaleX(${timerRatio})`,
                    backgroundColor: accentColor,
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Complete Entire Daily Goal Action */}
      <div className="mt-4 border-t border-white/[0.06] pt-3">
        <button
          type="button"
          onClick={() => onToggleAll(habit.id)}
          className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-transform duration-150 active:scale-[0.98] whitespace-nowrap ${
            progress.isComplete
              ? 'border border-white/[0.12] bg-transparent text-[#98A2B3] hover:bg-white/[0.05] hover:text-[#F4F6F8]'
              : 'bg-white/[0.07] text-[#F4F6F8] hover:bg-white/[0.12]'
          }`}
        >
          {progress.isComplete ? (
            <>
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.completedUndo}</span>
            </>
          ) : (
            <>
              <CheckCheck
                className="h-4 w-4"
                style={{ color: accentColor }}
                aria-hidden="true"
              />
              <span>{t.completeAllGoal}</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
};
