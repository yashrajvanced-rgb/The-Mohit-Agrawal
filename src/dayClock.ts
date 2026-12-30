export interface DurationParts {
  hours: number;
  minutes: number;
  seconds: number;
}

export interface DayBounds {
  startOfDayMs: number;
  nextStartOfDayMs: number;
}

export interface DayProgressSnapshot {
  nowMs: number;
  localDateKey: string;
  startOfDayMs: number;
  nextStartOfDayMs: number;
  totalDayMs: number;
  elapsedMs: number;
  remainingMs: number;
  progressRatio: number;
  progressPercent: number;
  progressLabel: string;
  elapsedParts: DurationParts;
  remainingParts: DurationParts;
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the exact start of the given local calendar day and the exact start
 * of the next local calendar day using calendar-aware Date construction.
 * Handles 23-hour / 25-hour DST transition days without assuming 86,400,000 ms.
 */
export function getLocalDayBounds(now: Date): DayBounds {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const startOfDayMs = new Date(y, m, d, 0, 0, 0, 0).getTime();
  const nextStartOfDayMs = new Date(y, m, d + 1, 0, 0, 0, 0).getTime();
  return { startOfDayMs, nextStartOfDayMs };
}

function splitSeconds(totalSeconds: number): DurationParts {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { hours, minutes, seconds };
}

/**
 * Computes live 24-hour day progress purely from the supplied system time.
 * Clamps elapsed, remaining, and percentage so negative or >100% values can never occur.
 * Guarantees elapsedParts + remainingParts equals the local calendar day's whole-second duration.
 */
export function calculateDayProgress(now: Date, overrideBounds?: DayBounds): DayProgressSnapshot {
  const nowMs = now.getTime();
  const bounds = overrideBounds ?? getLocalDayBounds(now);
  const startOfDayMs = bounds.startOfDayMs;
  const nextStartOfDayMs = bounds.nextStartOfDayMs;
  const totalDayMs = Math.max(1, nextStartOfDayMs - startOfDayMs);

  const elapsedMs = Math.min(totalDayMs, Math.max(0, nowMs - startOfDayMs));
  const remainingMs = Math.max(0, totalDayMs - elapsedMs);

  const progressRatio = Math.min(1, Math.max(0, elapsedMs / totalDayMs));
  const progressPercent = Math.min(100, Math.max(0, progressRatio * 100));
  const progressLabel = `${progressPercent.toFixed(1)}%`;

  const totalWholeSeconds = Math.max(0, Math.round(totalDayMs / 1000));
  const elapsedWholeSeconds = Math.min(
    totalWholeSeconds,
    Math.max(0, Math.floor(elapsedMs / 1000))
  );
  const remainingWholeSeconds = Math.max(0, totalWholeSeconds - elapsedWholeSeconds);

  return {
    nowMs,
    localDateKey: formatLocalDateKey(now),
    startOfDayMs,
    nextStartOfDayMs,
    totalDayMs,
    elapsedMs,
    remainingMs,
    progressRatio,
    progressPercent,
    progressLabel,
    elapsedParts: splitSeconds(elapsedWholeSeconds),
    remainingParts: splitSeconds(remainingWholeSeconds),
  };
}

/**
 * Formats duration compactly for UI display, e.g. "11h 55m" or "12h 04m".
 */
export function formatDurationHoursMins(parts: DurationParts): string {
  return `${parts.hours}h ${String(parts.minutes).padStart(2, '0')}m`;
}

/**
 * Formats full accessible duration string with seconds for screen readers.
 */
export function formatDurationAccessible(parts: DurationParts): string {
  const h = parts.hours === 1 ? '1 hour' : `${parts.hours} hours`;
  const m = parts.minutes === 1 ? '1 minute' : `${parts.minutes} minutes`;
  const s = parts.seconds === 1 ? '1 second' : `${parts.seconds} seconds`;
  return `${h}, ${m}, ${s}`;
}

/**
 * Formats current local time respecting the device/browser 12-hour or 24-hour preference.
 */
export function formatLocalTimeWithSeconds(date: Date, locale?: string): string {
  return date.toLocaleTimeString(locale, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Computes milliseconds until the next whole wall-clock second boundary,
 * ensuring the UI updates cleanly right after each second ticks over.
 */
export function msUntilNextSecond(nowMs: number): number {
  const remainder = ((nowMs % 1000) + 1000) % 1000;
  return Math.max(16, 1000 - remainder + 8);
}
