import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Habit, HabitCategory, HabitLogs } from '../types';
import {
  formatMonthYear,
  getDayNumber,
  getHabitDayProgress,
  getMonthCalendarCells,
  getTodayKey,
  getWeekdayShortByIndex,
  isHabitScheduledOnDate,
  parseDateKey,
  resolveCategory,
  WEEKDAY_ORDER,
} from '../utils/habits';

interface MonthCalendarProps {
  habits: Habit[];
  logs: HabitLogs;
  categories: HabitCategory[];
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
}

export const MonthCalendar: React.FC<MonthCalendarProps> = ({
  habits,
  logs,
  categories,
  selectedDate,
  onSelectDate,
}) => {
  const todayKey = getTodayKey();
  const initialDate = parseDateKey(selectedDate);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    const d = parseDateKey(selectedDate);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }, [selectedDate]);

  const cells = getMonthCalendarCells(viewYear, viewMonth);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const todayDate = parseDateKey(todayKey);
  const isCurrentMonth =
    viewYear === todayDate.getFullYear() && viewMonth === todayDate.getMonth();

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#14171D] p-4 sm:p-5">
      {/* Month Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handlePrevMonth}
          aria-label="Vorheriger Monat"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#1C2029] text-[#D0D5DD] transition-colors hover:bg-[#262B37] hover:text-[#F4F6F8] active:scale-[0.96]"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold tracking-tight text-[#F4F6F8]">
            {formatMonthYear(viewYear, viewMonth)}
          </h2>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => {
                setViewYear(todayDate.getFullYear());
                setViewMonth(todayDate.getMonth());
                onSelectDate(todayKey);
              }}
              className="text-xs font-medium text-[#C4F82A] underline underline-offset-4 hover:brightness-110 whitespace-nowrap"
            >
              Heute
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleNextMonth}
          aria-label="Nächster Monat"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#1C2029] text-[#D0D5DD] transition-colors hover:bg-[#262B37] hover:text-[#F4F6F8] active:scale-[0.96]"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Weekday Column Labels (Mo..So) */}
      <div className="mt-4 grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_ORDER.map((dayIdx) => (
          <span key={dayIdx} className="py-1 text-[11px] font-medium text-[#98A2B3]">
            {getWeekdayShortByIndex(dayIdx)}
          </span>
        ))}
      </div>

      {/* Day Grid */}
      <div className="mt-1 grid grid-cols-7 gap-1.5">
        {cells.map(({ dateKey, inMonth }) => {
          const isSelected = dateKey === selectedDate;
          const isToday = dateKey === todayKey;
          const dueHabits = habits.filter((h) => isHabitScheduledOnDate(h, dateKey));

          const dueCount = dueHabits.length;
          const completedCount = dueHabits.filter(
            (h) => getHabitDayProgress(h, logs, dateKey).isComplete
          ).length;

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => onSelectDate(dateKey)}
              aria-pressed={isSelected}
              aria-label={`${getDayNumber(dateKey)}. ${formatMonthYear(
                parseDateKey(dateKey).getFullYear(),
                parseDateKey(dateKey).getMonth()
              )}: ${completedCount} von ${dueCount} Habits erledigt`}
              className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition-colors active:scale-[0.96] ${
                isSelected
                  ? 'border-[#C4F82A] bg-[#C4F82A] text-[#0B0D10] font-semibold'
                  : isToday
                    ? 'border-[#C4F82A]/50 bg-[#1C2029] text-[#F4F6F8]'
                    : inMonth
                      ? 'border-white/[0.06] bg-[#0B0D10] text-[#D0D5DD] hover:border-white/[0.16] hover:bg-[#1C2029]'
                      : 'border-transparent bg-transparent text-[#475467] hover:bg-white/[0.03]'
              }`}
            >
              <span className="font-mono-tabular text-xs leading-none">
                {getDayNumber(dateKey)}
              </span>

              {/* Scheduled Habit Indicators (only from each habit's creation date onwards) */}
              <div className="mt-1.5 flex h-1.5 items-center justify-center gap-0.5">
                {dueHabits.slice(0, 4).map((habit) => {
                  const cat = resolveCategory(habit.accent, categories);
                  const done = getHabitDayProgress(habit, logs, dateKey).isComplete;
                  return (
                    <span
                      key={habit.id}
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isSelected
                          ? '#0B0D10'
                          : cat.color,
                        opacity: done ? 1 : isSelected ? 0.4 : 0.38,
                      }}
                    />
                  );
                })}
                {dueHabits.length > 4 && (
                  <span
                    aria-hidden="true"
                    className={`h-1 w-1 rounded-full ${
                      isSelected ? 'bg-[#0B0D10]/70' : 'bg-[#98A2B3]'
                    }`}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Subtle Unboxed Legend */}
      <p className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#98A2B3]">
        <span>Neue Habits erscheinen ab ihrem Erstellungsdatum.</span>
        <span>Heller Punkt = erledigt · Dezenter Punkt = geplant</span>
      </p>
    </div>
  );
};
