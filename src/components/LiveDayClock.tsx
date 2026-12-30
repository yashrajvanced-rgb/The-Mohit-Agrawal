import { memo, useEffect, useState } from 'react';
import {
  calculateDayProgress,
  formatDurationAccessible,
  formatDurationHoursMins,
  formatLocalTimeWithSeconds,
  msUntilNextSecond,
} from '../dayClock';

/**
 * Isolated, lifecycle-aware Live 24-Hour Day Clock for the Home Screen.
 *
 * - Owns its own state so per-second updates never re-render TodayScreen.
 * - Uses the system clock as the single source of truth (no drifting counters).
 * - Aligns ticks to wall-clock second boundaries with a single timeout.
 * - Pauses automatically when the tab/app is hidden and refreshes immediately
 *   on foreground resume, window focus, or pageshow.
 */
export const LiveDayClock = memo(function LiveDayClock() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    let timeoutId: number | null = null;
    let disposed = false;

    const clearTimer = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const scheduleNextTick = () => {
      clearTimer();
      if (disposed || document.visibilityState === 'hidden') return;
      timeoutId = window.setTimeout(() => {
        if (disposed || document.visibilityState === 'hidden') return;
        setNow(new Date());
        scheduleNextTick();
      }, msUntilNextSecond(Date.now()));
    };

    const syncNowAndResume = () => {
      if (disposed) return;
      if (document.visibilityState === 'hidden') {
        clearTimer();
        return;
      }
      setNow(new Date());
      scheduleNextTick();
    };

    syncNowAndResume();

    document.addEventListener('visibilitychange', syncNowAndResume);
    window.addEventListener('focus', syncNowAndResume);
    window.addEventListener('pageshow', syncNowAndResume);

    return () => {
      disposed = true;
      clearTimer();
      document.removeEventListener('visibilitychange', syncNowAndResume);
      window.removeEventListener('focus', syncNowAndResume);
      window.removeEventListener('pageshow', syncNowAndResume);
    };
  }, []);

  const snapshot = calculateDayProgress(now);
  const currentTimeText = formatLocalTimeWithSeconds(now);
  const elapsedCompact = formatDurationHoursMins(snapshot.elapsedParts);
  const remainingCompact = formatDurationHoursMins(snapshot.remainingParts);
  const elapsedAccessible = formatDurationAccessible(snapshot.elapsedParts);
  const remainingAccessible = formatDurationAccessible(snapshot.remainingParts);
  const roundedPctValue = Number(snapshot.progressPercent.toFixed(1));
  const summaryAccessible = `${snapshot.progressLabel} of today completed. ${elapsedAccessible} elapsed, ${remainingAccessible} remaining.`;
  const isoTime = `${snapshot.localDateKey}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  const accentTextColor = 'color-mix(in srgb, var(--primary) 72%, var(--text-main))';

  return (
    <section
      aria-label="Live 24-hour day clock"
      className="rounded-[20px] px-4 py-3 border border-[var(--border)] space-y-2 min-w-0"
      style={{
        backgroundColor: 'var(--surface)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] shrink-0"
            style={{ color: accentTextColor }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: 'var(--primary)' }}
              aria-hidden="true"
            />
            Live Day
          </span>
          <time
            dateTime={isoTime}
            className="font-display text-[19px] sm:text-[21px] font-bold leading-tight tracking-[-0.015em] tabular-nums whitespace-nowrap"
            style={{ color: 'var(--text-main)' }}
            aria-label={`Current local time ${currentTimeText}`}
          >
            {currentTimeText}
          </time>
        </div>

        <p
          className="text-[11px] sm:text-[12px] font-semibold tabular-nums leading-snug"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span className="font-bold" style={{ color: accentTextColor }}>
            {snapshot.progressLabel}
          </span>{' '}
          <span className="uppercase tracking-[0.04em] text-[10px] sm:text-[11px]">
            of today completed
          </span>
        </p>
      </div>

      <div
        className="w-full h-[5px] rounded-full overflow-hidden"
        style={{ backgroundColor: 'var(--surface-raised)' }}
        role="progressbar"
        aria-label="Current day progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={roundedPctValue}
        aria-valuetext={summaryAccessible}
      >
        <div
          className="h-full rounded-full transition-[width] duration-300 ease-out"
          style={{
            width: `${snapshot.progressPercent}%`,
            background: 'linear-gradient(90deg, var(--primary) 0%, var(--accent) 100%)',
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[12px] font-medium tabular-nums min-w-0">
        <span style={{ color: 'var(--text-secondary)' }} aria-hidden="true">
          {elapsedCompact} elapsed · {remainingCompact} remaining
        </span>
        <span className="sr-only">{summaryAccessible}</span>
      </div>
    </section>
  );
});
