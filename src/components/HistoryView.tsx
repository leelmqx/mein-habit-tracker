import React from 'react';
import { Check } from 'lucide-react';
import type { LanguageCode, TranslationStrings } from '../i18n/translations';
import type { Habit, HabitCategory, HabitLogs } from '../types';
import {
  formatScheduleSummary,
  formatShortDate,
  getContrastInk,
  getDayNumber,
  getHabitDayProgress,
  getHabitStreak,
  getLastNDaysKeys,
  getOverallStreak,
  getTodayKey,
  getWeekdayShort,
  hexWithAlpha,
  isHabitScheduledOnDate,
  resolveCategory,
} from '../utils/habits';
import { MonthCalendar } from './MonthCalendar';

interface HistoryViewProps {
  habits: Habit[];
  logs: HabitLogs;
  categories: HabitCategory[];
  selectedDate: string;
  lang: LanguageCode;
  t: TranslationStrings;
  onSelectDate: (dateKey: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  habits,
  logs,
  categories,
  selectedDate,
  lang,
  t,
  onSelectDate,
}) => {
  const todayKey = getTodayKey();
  const last7Days = getLastNDaysKeys(7, todayKey);
  const overallStreak = getOverallStreak(habits, logs, todayKey);

  // Compute 7-day daily completion stats strictly over habits scheduled on each day
  const dailyStats = last7Days.map((dateKey) => {
    const dueHabits = habits.filter((h) => isHabitScheduledOnDate(h, dateKey));
    if (dueHabits.length === 0) {
      return { dateKey, pct: 0, completedHabits: 0, totalHabits: 0 };
    }
    let sumPct = 0;
    let completedHabits = 0;
    for (const habit of dueHabits) {
      const p = getHabitDayProgress(habit, logs, dateKey);
      sumPct += p.percentage;
      if (p.isComplete) completedHabits += 1;
    }
    return {
      dateKey,
      pct: Math.round(sumPct / dueHabits.length),
      completedHabits,
      totalHabits: dueHabits.length,
    };
  });

  const scheduledDays = dailyStats.filter((d) => d.totalHabits > 0);
  const avg7DayPct =
    scheduledDays.length > 0
      ? Math.round(scheduledDays.reduce((acc, d) => acc + d.pct, 0) / scheduledDays.length)
      : 0;

  const totalCompletedGoals7d = dailyStats.reduce((acc, d) => acc + d.completedHabits, 0);
  const totalPossibleGoals7d = dailyStats.reduce((acc, d) => acc + d.totalHabits, 0);

  const habitStreaks = habits.map((habit) => ({
    habit,
    streak: getHabitStreak(habit, logs, todayKey),
  }));

  const bestSingleStreak = habitStreaks.reduce(
    (max, item) => Math.max(max, item.streak.best),
    overallStreak.best
  );

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#F4F6F8] [text-wrap:balance]">
          {t.historyTitle}
        </h1>
        <p className="mt-1 text-sm text-[#98A2B3]">{t.historySubtitle}</p>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-4 sm:p-5">
          <p className="text-xs text-[#98A2B3]">{t.overallStreakLabel}</p>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#C4F82A]">
            {overallStreak.current}{' '}
            <span className="font-sans text-sm font-medium text-[#D0D5DD]">
              {overallStreak.current === 1 ? t.daySingular : t.dayPlural}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-4 sm:p-5">
          <p className="text-xs text-[#98A2B3]">{t.avg7Days}</p>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F4F6F8]">
            {avg7DayPct}%
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-4 sm:p-5">
          <p className="text-xs text-[#98A2B3]">{t.plannedGoals7d}</p>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F4F6F8]">
            {totalCompletedGoals7d}
            <span className="text-base font-medium text-[#98A2B3]">/{totalPossibleGoals7d}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-4 sm:p-5">
          <p className="text-xs text-[#98A2B3]">{t.longestStreak}</p>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F4F6F8]">
            {bestSingleStreak}{' '}
            <span className="font-sans text-sm font-medium text-[#98A2B3]">
              {bestSingleStreak === 1 ? t.daySingular : t.dayPlural}
            </span>
          </p>
        </div>
      </div>

      {/* Interactive Monthly Calendar + 7-Day Bar Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MonthCalendar
          habits={habits}
          logs={logs}
          categories={categories}
          selectedDate={selectedDate}
          lang={lang}
          t={t}
          onSelectDate={onSelectDate}
        />

        {/* 7-Day Daily Completion Bar Chart */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#14171D] p-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-base font-semibold text-[#F4F6F8]">{t.last7Days}</h2>
            <span className="text-xs text-[#98A2B3]">{t.tapToOpen}</span>
          </div>

          <div className="mt-5 grid grid-cols-7 gap-2 sm:gap-3">
            {dailyStats.map((day) => {
              const isToday = day.dateKey === todayKey;
              const hasDue = day.totalHabits > 0;
              const barHeightPct = hasDue ? Math.max(day.pct > 0 ? 10 : 4, day.pct) : 4;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => onSelectDate(day.dateKey)}
                  aria-label={`${getWeekdayShort(day.dateKey, lang)} ${getDayNumber(day.dateKey)}: ${
                    hasDue ? `${day.pct}%` : '–'
                  }`}
                  className="group flex flex-col items-center rounded-xl py-2 transition-colors hover:bg-white/[0.05] active:scale-[0.97]"
                >
                  <span className="font-mono-tabular text-[11px] font-medium text-[#98A2B3] group-hover:text-[#F4F6F8]">
                    {hasDue ? `${day.pct}%` : '·'}
                  </span>
                  <div className="mt-2 flex h-32 w-full max-w-[34px] items-end rounded-lg bg-[#0B0D10] p-1">
                    <div
                      className={`w-full rounded-md transition-transform duration-200 ${
                        !hasDue
                          ? 'bg-white/[0.04]'
                          : day.pct === 100
                            ? 'bg-[#C4F82A]'
                            : day.pct > 0
                              ? 'bg-[#C4F82A]/50'
                              : 'bg-white/[0.08]'
                      }`}
                      style={{ height: `${barHeightPct}%` }}
                    />
                  </div>
                  <span
                    className={`mt-2 text-xs font-medium ${
                      isToday ? 'text-[#C4F82A]' : 'text-[#D0D5DD]'
                    }`}
                  >
                    {getWeekdayShort(day.dateKey, lang)}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#98A2B3]">
                    {getDayNumber(day.dateKey)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Per-Habit 7-Day Matrix & Streaks */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[#F4F6F8]">{t.habitsInDetail}</h2>

        {habits.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-6 text-center text-sm text-[#98A2B3]">
            {t.historyNoHabits}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {habitStreaks.map(({ habit, streak }) => {
              const category = resolveCategory(habit.accent, categories);
              const ink = getContrastInk(category.color);
              return (
                <div
                  key={habit.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-[#F4F6F8]">
                        {habit.name}
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[#98A2B3]">
                        <span className="font-medium" style={{ color: category.color }}>
                          {category.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatScheduleSummary(habit, t, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{t.fromDate(formatShortDate(habit.createdAt, lang))}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#98A2B3] shrink-0 tabular-nums">
                      <span
                        className="font-semibold text-[#D0D5DD]"
                        style={streak.current > 0 ? { color: category.color } : undefined}
                      >
                        {t.streakLabel}: {streak.current}
                        {t.dayShort}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t.bestShort}: {streak.best}
                        {t.dayShort}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">
                    {last7Days.map((dateKey) => {
                      const scheduled = isHabitScheduledOnDate(habit, dateKey);
                      const p = getHabitDayProgress(habit, logs, dateKey);
                      const isToday = dateKey === todayKey;

                      const cellStyle = !scheduled
                        ? undefined
                        : p.isComplete
                          ? {
                              backgroundColor: category.color,
                              color: ink,
                              borderColor: 'transparent',
                            }
                          : p.completedBlocks > 0
                            ? {
                                backgroundColor: hexWithAlpha(category.color, '22'),
                                borderColor: hexWithAlpha(category.color, '66'),
                              }
                            : undefined;

                      return (
                        <button
                          key={dateKey}
                          type="button"
                          onClick={() => onSelectDate(dateKey)}
                          aria-label={`${habit.name} — ${getWeekdayShort(dateKey, lang)} ${getDayNumber(
                            dateKey
                          )}: ${
                            !scheduled
                              ? '–'
                              : `${p.completedBlocks}/${p.totalBlocks}`
                          }`}
                          style={cellStyle}
                          className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border transition-transform active:scale-[0.95] ${
                            !scheduled
                              ? 'border-white/[0.04] bg-[#0B0D10]/50 text-[#475467]'
                              : p.isComplete
                                ? 'font-semibold'
                                : p.completedBlocks > 0
                                  ? 'text-[#F4F6F8]'
                                  : isToday
                                    ? 'border-white/[0.18] bg-[#1C2029] text-[#98A2B3]'
                                    : 'border-white/[0.06] bg-[#0B0D10] text-[#667085]'
                          }`}
                        >
                          <span className="text-[11px] leading-none">
                            {getWeekdayShort(dateKey, lang)}
                          </span>
                          <span className="mt-1.5 flex h-4 items-center justify-center font-mono-tabular text-[11px] leading-none">
                            {!scheduled ? (
                              '·'
                            ) : p.isComplete ? (
                              <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                            ) : p.completedBlocks > 0 ? (
                              `${p.completedBlocks}/${p.totalBlocks}`
                            ) : (
                              '–'
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
