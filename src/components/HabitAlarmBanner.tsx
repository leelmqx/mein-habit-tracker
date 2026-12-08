import React from 'react';
import { BellRing, Check, Clock, X } from 'lucide-react';
import type { ActiveHabitAlarm } from '../hooks/useHabitReminders';
import type { TranslationStrings } from '../i18n/translations';
import type { Habit, HabitCategory } from '../types';
import { getContrastInk, resolveCategory } from '../utils/habits';

interface HabitAlarmBannerProps {
  alarms: ActiveHabitAlarm[];
  habits: Habit[];
  categories: HabitCategory[];
  t: TranslationStrings;
  onComplete: (habitId: string) => void;
  onSnooze: (habitId: string) => void;
  onDismiss: (habitId: string) => void;
}

export const HabitAlarmBanner: React.FC<HabitAlarmBannerProps> = ({
  alarms,
  habits,
  categories,
  t,
  onComplete,
  onSnooze,
  onDismiss,
}) => {
  if (alarms.length === 0) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="mb-5 space-y-3"
    >
      {alarms.map((alarm) => {
        const habit = habits.find((h) => h.id === alarm.habitId);
        if (!habit) return null;
        const category = resolveCategory(habit.accent, categories);
        const ctaInk = getContrastInk(category.color);

        return (
          <div
            key={alarm.habitId}
            style={{ borderColor: `${category.color}88` }}
            className="rounded-2xl border-2 bg-[#161B23] p-4 shadow-2xl sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  style={{
                    backgroundColor: `${category.color}22`,
                    color: category.color,
                  }}
                  className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                  aria-hidden="true"
                >
                  <BellRing className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold">
                    <span style={{ color: category.color }}>{t.alarmBannerLabel}</span>
                    <span className="text-[#98A2B3]" aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-[#D0D5DD]">
                      {alarm.triggeredAtTime}
                    </span>
                    <span className="text-[#98A2B3]" aria-hidden="true">·</span>
                    <span className="text-[#98A2B3]">{category.name}</span>
                  </p>
                  <h2 className="mt-1 truncate text-base font-bold text-[#F4F6F8] sm:text-lg">
                    {habit.name}
                  </h2>
                  {habit.note && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#D0D5DD]">
                      {habit.note}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDismiss(habit.id)}
                aria-label={t.alarmDismissBtn}
                className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-white/[0.08] hover:text-[#F4F6F8]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => onComplete(habit.id)}
                style={{ backgroundColor: category.color, color: ctaInk }}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-transform hover:brightness-105 active:scale-[0.98] whitespace-nowrap"
              >
                <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                <span>{t.alarmCompleteBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => onSnooze(habit.id)}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-[#1C2029] px-4 text-sm font-semibold text-[#F4F6F8] transition-colors hover:bg-[#262B37] active:scale-[0.98] whitespace-nowrap"
              >
                <Clock className="h-4 w-4 text-[#C4F82A]" aria-hidden="true" />
                <span>{t.alarmSnoozeBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => onDismiss(habit.id)}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-transparent px-4 text-sm font-medium text-[#D0D5DD] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8] active:scale-[0.98] whitespace-nowrap"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>{t.alarmDismissBtn}</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
