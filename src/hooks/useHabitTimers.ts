import { useCallback, useEffect, useRef, useState } from 'react';
import type { HabitTimerState } from '../types';
import { primeAudioContext } from '../utils/audio';

interface UseHabitTimersOptions {
  onComplete: (habitId: string) => void;
}

export function useHabitTimers({ onComplete }: UseHabitTimersOptions) {
  const [timers, setTimers] = useState<Record<string, HabitTimerState>>({});
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const hasRunningTimer = Object.values(timers).some((t) => t.isRunning);

  useEffect(() => {
    if (!hasRunningTimer) return;

    const interval = window.setInterval(() => {
      const now = Date.now();
      const finishedIds: string[] = [];

      setTimers((prev) => {
        let changed = false;
        const next: Record<string, HabitTimerState> = { ...prev };

        for (const [id, timer] of Object.entries(prev)) {
          if (!timer.isRunning || timer.endTimeMs === null) continue;
          const remaining = Math.max(0, (timer.endTimeMs - now) / 1000);
          if (remaining <= 0) {
            finishedIds.push(id);
            delete next[id];
            changed = true;
          } else {
            const rounded = Math.ceil(remaining);
            if (rounded !== timer.remainingSec) {
              next[id] = { ...timer, remainingSec: rounded };
              changed = true;
            }
          }
        }

        return changed ? next : prev;
      });

      for (const id of finishedIds) {
        onCompleteRef.current(id);
      }
    }, 200);

    return () => window.clearInterval(interval);
  }, [hasRunningTimer]);

  const startOrResume = useCallback((habitId: string, defaultDurationSec: number) => {
    primeAudioContext();
    setTimers((prev) => {
      const existing = prev[habitId];
      const durationSec = existing ? existing.durationSec : Math.max(1, defaultDurationSec);
      const remainingSec = existing ? Math.max(1, existing.remainingSec) : durationSec;
      return {
        ...prev,
        [habitId]: {
          habitId,
          durationSec,
          remainingSec,
          isRunning: true,
          endTimeMs: Date.now() + remainingSec * 1000,
        },
      };
    });
  }, []);

  const pause = useCallback((habitId: string) => {
    setTimers((prev) => {
      const existing = prev[habitId];
      if (!existing || !existing.isRunning) return prev;
      const remainingSec = existing.endTimeMs
        ? Math.max(1, Math.ceil((existing.endTimeMs - Date.now()) / 1000))
        : existing.remainingSec;
      return {
        ...prev,
        [habitId]: {
          ...existing,
          remainingSec,
          isRunning: false,
          endTimeMs: null,
        },
      };
    });
  }, []);

  const reset = useCallback((habitId: string) => {
    setTimers((prev) => {
      if (!(habitId in prev)) return prev;
      const next = { ...prev };
      delete next[habitId];
      return next;
    });
  }, []);

  return {
    timers,
    startOrResume,
    pause,
    reset,
    activeCount: Object.values(timers).filter((t) => t.isRunning).length,
  };
}
