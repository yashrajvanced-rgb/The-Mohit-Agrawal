import type {
  FocusEngineMode,
  FocusPhase,
  FocusSession,
  FocusSessionStatus,
  FocusTimerState,
  PendingFocusCompletion,
  Settings,
  Subject,
} from './types';
import { addDays, formatDateKey, generateId, getLastNDays, getTodayStr } from './utils';

export const DEFAULT_POMODORO_CONFIG = {
  pomodoroMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  roundsBeforeLongBreak: 4,
} as const;

export const CUSTOM_FOCUS_PRESETS = [15, 25, 45, 60, 90] as const;

/** Maximum believable single focus segment delta to guard against huge forward system-clock jumps. */
export const MAX_CLOCK_JUMP_MS = 12 * 60 * 60 * 1000;

/**
 * Remaining countdown time computed strictly from wall-clock `endAt` timestamp.
 * Clamped to [0, total] so backwards/forwards clock jumps never produce NaN or negative values.
 */
export function computeLeftMs(timer: FocusTimerState, now: number): number {
  const total = Math.max(60_000, timer.minutes * 60_000);
  if (timer.endAt !== null) {
    const raw = timer.endAt - now;
    if (!Number.isFinite(raw)) return total;
    return Math.max(0, Math.min(total, raw));
  }
  if (timer.pausedLeft > 0) {
    return Math.max(0, Math.min(total, timer.pausedLeft));
  }
  return total;
}

/**
 * Elapsed stopwatch time computed strictly from timestamps (excludes all paused intervals).
 */
export function computeElapsedMs(timer: FocusTimerState, now: number): number {
  const base = Number.isFinite(timer.elapsedPausedMs) && timer.elapsedPausedMs > 0 ? timer.elapsedPausedMs : 0;
  if (timer.startedAt === null) return base;
  const delta = now - timer.startedAt;
  if (!Number.isFinite(delta) || delta <= 0) return base;
  return base + Math.min(delta, MAX_CLOCK_JUMP_MS);
}

/**
 * Active focused duration in ms (strictly excludes all paused intervals and guards against clock jumps).
 * Falls back cleanly for legacy persisted timers that lack `activeAccumulatedMs` / `lastResumedAt`.
 */
export function computeActiveFocusMs(timer: FocusTimerState, now: number): number {
  if (timer.mode === 'stopwatch') {
    return computeElapsedMs(timer, now);
  }

  const total = Math.max(60_000, timer.minutes * 60_000);
  const hasNewFields = typeof timer.activeAccumulatedMs === 'number' || typeof timer.lastResumedAt === 'number';

  if (!hasNewFields) {
    // Legacy compatibility: derive from countdown remaining
    return Math.max(0, total - computeLeftMs(timer, now));
  }

  const accumulated =
    typeof timer.activeAccumulatedMs === 'number' && Number.isFinite(timer.activeAccumulatedMs) && timer.activeAccumulatedMs > 0
      ? timer.activeAccumulatedMs
      : 0;

  let runningPart = 0;
  if (timer.endAt !== null && typeof timer.lastResumedAt === 'number' && Number.isFinite(timer.lastResumedAt)) {
    // Cap active time at scheduled endAt so a tab left open overnight never counts 8 hours of a 25m Pomodoro
    const effectiveNow = Math.min(now, timer.endAt);
    const delta = effectiveNow - timer.lastResumedAt;
    if (delta > 0) {
      runningPart = Math.min(delta, MAX_CLOCK_JUMP_MS);
    }
  }

  return Math.max(0, Math.min(total, accumulated + runningPart));
}

/**
 * Returns true if the device clock appears to have jumped backward relative to the running timer anchor.
 */
export function detectBackwardClockJump(timer: FocusTimerState, now: number): boolean {
  if (timer.mode === 'stopwatch' && timer.startedAt !== null) {
    return now + 5000 < timer.startedAt;
  }
  if (timer.endAt !== null && typeof timer.lastResumedAt === 'number') {
    return now + 5000 < timer.lastResumedAt;
  }
  return false;
}

export function isTimerRunning(timer: FocusTimerState): boolean {
  return timer.mode === 'stopwatch' ? timer.startedAt !== null : timer.endAt !== null;
}

export function isTimerIdle(timer: FocusTimerState): boolean {
  return timer.mode === 'stopwatch'
    ? timer.startedAt === null && (timer.elapsedPausedMs ?? 0) === 0
    : timer.endAt === null && (timer.pausedLeft ?? 0) === 0;
}

/**
 * Starts or resumes the timer using epoch timestamps as the single source of truth.
 */
export function startOrResumeTimer(timer: FocusTimerState, now: number): FocusTimerState {
  const isFirstStart = isTimerIdle(timer);
  const sessionId = !isFirstStart && timer.sessionId ? timer.sessionId : generateId();
  const sessionStartedAt =
    !isFirstStart && typeof timer.sessionStartedAt === 'number' && timer.sessionStartedAt > 0
      ? timer.sessionStartedAt
      : now;

  if (timer.mode === 'stopwatch') {
    if (timer.startedAt !== null) return timer;
    return {
      ...timer,
      sessionId,
      sessionStartedAt,
      startedAt: now,
      lastResumedAt: now,
      activeAccumulatedMs: isFirstStart ? 0 : timer.elapsedPausedMs ?? 0,
      pausedCount: isFirstStart ? 0 : timer.pausedCount ?? 0,
    };
  }

  if (timer.endAt !== null) return timer;
  const remaining = isFirstStart
    ? Math.max(60_000, timer.minutes * 60_000)
    : Math.max(1000, computeLeftMs(timer, now));

  return {
    ...timer,
    sessionId,
    sessionStartedAt,
    endAt: now + remaining,
    pausedLeft: 0,
    lastResumedAt: now,
    activeAccumulatedMs: isFirstStart ? 0 : timer.activeAccumulatedMs ?? 0,
    pausedCount: isFirstStart ? 0 : timer.pausedCount ?? 0,
  };
}

/**
 * Pauses the timer and freezes exact active elapsed ms (so paused time is never counted).
 */
export function pauseTimer(timer: FocusTimerState, now: number): FocusTimerState {
  if (timer.mode === 'stopwatch') {
    if (timer.startedAt === null) return timer;
    const elapsed = computeElapsedMs(timer, now);
    return {
      ...timer,
      startedAt: null,
      lastResumedAt: null,
      elapsedPausedMs: elapsed,
      activeAccumulatedMs: elapsed,
      pausedCount: (timer.pausedCount ?? 0) + 1,
    };
  }

  if (timer.endAt === null) return timer;
  const activeMs = computeActiveFocusMs(timer, now);
  const remaining = Math.max(1000, computeLeftMs(timer, now));
  return {
    ...timer,
    endAt: null,
    lastResumedAt: null,
    pausedLeft: remaining,
    activeAccumulatedMs: activeMs,
    pausedCount: (timer.pausedCount ?? 0) + 1,
  };
}

/**
 * Resets timer to clean idle state while preserving user's chosen subject/task/mode preferences.
 */
export function resetTimerToIdle(timer: FocusTimerState, minutesOverride?: number): FocusTimerState {
  return {
    ...timer,
    minutes: minutesOverride !== undefined ? Math.max(1, Math.min(180, Math.round(minutesOverride))) : timer.minutes,
    endAt: null,
    pausedLeft: 0,
    startedAt: null,
    elapsedPausedMs: 0,
    lastResumedAt: null,
    activeAccumulatedMs: 0,
    sessionId: null,
    sessionStartedAt: null,
    pausedCount: 0,
  };
}

export interface PomodoroNextPhase {
  nextPhase: FocusPhase;
  nextCycle: number;
  nextMinutes: number;
  isLongBreak: boolean;
}

/**
 * Calculates the next Pomodoro phase deterministically using configured roundsBeforeLongBreak.
 */
export function getNextPomodoroPhase(
  currentPhase: FocusPhase,
  currentCycle: number,
  settings: Pick<
    Settings,
    'pomodoroMinutes' | 'shortBreakMinutes' | 'longBreakMinutes' | 'roundsBeforeLongBreak'
  >
): PomodoroNextPhase {
  const rounds = Math.max(2, Math.min(12, Math.round(settings.roundsBeforeLongBreak || 4)));
  const focusMins = Math.max(1, Math.min(180, Math.round(settings.pomodoroMinutes || 25)));
  const shortMins = Math.max(1, Math.min(60, Math.round(settings.shortBreakMinutes || 5)));
  const longMins = Math.max(1, Math.min(90, Math.round(settings.longBreakMinutes || 15)));

  if (currentPhase === 'focus') {
    const isLongBreak = currentCycle >= rounds;
    return {
      nextPhase: isLongBreak ? 'longBreak' : 'shortBreak',
      nextCycle: currentCycle,
      nextMinutes: isLongBreak ? longMins : shortMins,
      isLongBreak,
    };
  }

  return {
    nextPhase: 'focus',
    nextCycle: currentPhase === 'longBreak' || currentCycle >= rounds ? 1 : currentCycle + 1,
    nextMinutes: focusMins,
    isLongBreak: false,
  };
}

/**
 * Builds a PendingFocusCompletion record from a finishing/ended/recovered timer state.
 * Never fabricates duration: strictly uses timestamp-derived active focus duration.
 */
export function buildPendingCompletion(
  timer: FocusTimerState,
  now: number,
  options: {
    completedNaturally: boolean;
    recovered: boolean;
    tag: string;
  }
): PendingFocusCompletion {
  const isSw = timer.mode === 'stopwatch';
  const activeMs = options.recovered && !isSw
    ? Math.max(computeActiveFocusMs(timer, timer.endAt ?? now), 0)
    : computeActiveFocusMs(timer, now);

  const scheduledEnd = !isSw && timer.endAt !== null ? timer.endAt : now;
  const endedAt = options.recovered && !isSw ? scheduledEnd : Math.min(now, Math.max(scheduledEnd, now));
  const startedAt =
    typeof timer.sessionStartedAt === 'number' && timer.sessionStartedAt > 0 && timer.sessionStartedAt <= endedAt
      ? timer.sessionStartedAt
      : Math.max(0, endedAt - activeMs);

  const status: FocusSessionStatus = options.recovered
    ? 'interrupted'
    : options.completedNaturally || (isSw && activeMs >= 60_000)
      ? 'completed'
      : 'ended_early';

  return {
    id: timer.sessionId || generateId(),
    date: formatDateKey(new Date(endedAt)),
    startedAt,
    endedAt: options.recovered && !isSw && timer.endAt ? timer.endAt : now,
    activeDurationMs: activeMs,
    mode: timer.mode,
    phase: timer.phase,
    subjectId: timer.subjectId ?? null,
    taskId: timer.taskId,
    taskTitle: timer.taskTitle,
    topic: timer.topic?.trim() || undefined,
    notes: timer.sessionNote?.trim() || undefined,
    tag: options.tag || 'Study',
    pausedCount: timer.pausedCount ?? 0,
    status,
    completedNaturally: options.completedNaturally,
    recovered: options.recovered,
    cycleAtStart: timer.cycle,
  };
}

/**
 * Converts a confirmed PendingFocusCompletion into a persisted FocusSession.
 */
export function pendingToFocusSession(
  pending: PendingFocusCompletion,
  overrides?: { notes?: string; topic?: string; subjectId?: string | null; status?: FocusSessionStatus }
): FocusSession {
  const durationSeconds = Math.max(0, Math.round(pending.activeDurationMs / 1000));
  const durationMinutes = Math.max(1, Math.round((pending.activeDurationMs / 60_000) * 10) / 10);
  const finalStatus = overrides?.status ?? pending.status;
  const finalSubjectId =
    overrides && 'subjectId' in overrides
      ? overrides.subjectId || undefined
      : pending.subjectId || undefined;
  const finalTopic =
    overrides && 'topic' in overrides ? overrides.topic?.trim() || undefined : pending.topic?.trim() || undefined;
  const finalNotes =
    overrides && 'notes' in overrides ? overrides.notes?.trim() || undefined : pending.notes?.trim() || undefined;

  return {
    id: pending.id,
    date: pending.date,
    startedAt: pending.startedAt,
    endedAt: pending.endedAt,
    durationMinutes,
    durationSeconds,
    tag: pending.tag || 'Study',
    subjectId: finalSubjectId,
    topic: finalTopic,
    notes: finalNotes,
    taskId: pending.taskId,
    goal: pending.taskTitle.trim() || finalTopic || 'Focus',
    mode: pending.mode,
    status: finalStatus,
    pausedCount: pending.pausedCount,
    completed: finalStatus === 'completed',
  };
}

/**
 * Deduplicates by stable session ID so retries/double-clicks/reloads never create duplicate records.
 */
export function upsertUniqueSession(sessions: FocusSession[], incoming: FocusSession): FocusSession[] {
  if (sessions.some((s) => s.id === incoming.id)) {
    return sessions;
  }
  return [...sessions, incoming];
}

export function sanitizeSessions(raw: unknown): FocusSession[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const validStatuses = new Set<FocusSessionStatus>(['completed', 'ended_early', 'interrupted']);
  const result: FocusSession[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<FocusSession>;
    if (typeof s.id !== 'string' || !s.id.trim() || seen.has(s.id)) continue;
    if (typeof s.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) continue;
    const durationMinutes =
      typeof s.durationMinutes === 'number' && Number.isFinite(s.durationMinutes) && s.durationMinutes >= 0
        ? s.durationMinutes
        : 0;
    const startedAt = typeof s.startedAt === 'number' && Number.isFinite(s.startedAt) && s.startedAt >= 0 ? s.startedAt : 0;
    const endedAt =
      typeof s.endedAt === 'number' && Number.isFinite(s.endedAt) && s.endedAt >= startedAt ? s.endedAt : startedAt;
    const status: FocusSessionStatus =
      typeof s.status === 'string' && validStatuses.has(s.status as FocusSessionStatus)
        ? (s.status as FocusSessionStatus)
        : s.completed
          ? 'completed'
          : 'ended_early';

    seen.add(s.id);
    result.push({
      id: s.id,
      date: s.date,
      startedAt,
      endedAt,
      durationMinutes,
      durationSeconds:
        typeof s.durationSeconds === 'number' && Number.isFinite(s.durationSeconds) && s.durationSeconds >= 0
          ? Math.round(s.durationSeconds)
          : undefined,
      tag: typeof s.tag === 'string' && s.tag.trim() ? s.tag : 'Study',
      subjectId: typeof s.subjectId === 'string' && s.subjectId.trim() ? s.subjectId : undefined,
      topic: typeof s.topic === 'string' && s.topic.trim() ? s.topic.trim() : undefined,
      notes: typeof s.notes === 'string' && s.notes.trim() ? s.notes.trim() : undefined,
      taskId: typeof s.taskId === 'string' ? s.taskId : null,
      goal: typeof s.goal === 'string' ? s.goal : undefined,
      mode: typeof s.mode === 'string' ? s.mode : undefined,
      status,
      pausedCount:
        typeof s.pausedCount === 'number' && Number.isFinite(s.pausedCount) && s.pausedCount >= 0
          ? Math.round(s.pausedCount)
          : undefined,
      completed: Boolean(s.completed),
    });
  }
  return result;
}

export function sanitizePendingCompletion(raw: unknown): PendingFocusCompletion | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<PendingFocusCompletion>;
  if (typeof p.id !== 'string' || !p.id.trim()) return null;
  if (typeof p.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return null;
  if (typeof p.activeDurationMs !== 'number' || !Number.isFinite(p.activeDurationMs) || p.activeDurationMs < 0) return null;
  const validModes: FocusEngineMode[] = ['dial', 'pomodoro', 'stopwatch', 'custom'];
  const validPhases: FocusPhase[] = ['focus', 'shortBreak', 'longBreak'];
  const validStatuses: FocusSessionStatus[] = ['completed', 'ended_early', 'interrupted'];
  return {
    id: p.id,
    date: p.date,
    startedAt: typeof p.startedAt === 'number' && Number.isFinite(p.startedAt) ? p.startedAt : 0,
    endedAt: typeof p.endedAt === 'number' && Number.isFinite(p.endedAt) ? p.endedAt : 0,
    activeDurationMs: p.activeDurationMs,
    mode: p.mode && validModes.includes(p.mode) ? p.mode : 'pomodoro',
    phase: p.phase && validPhases.includes(p.phase) ? p.phase : 'focus',
    subjectId: typeof p.subjectId === 'string' && p.subjectId.trim() ? p.subjectId : null,
    taskId: typeof p.taskId === 'string' ? p.taskId : null,
    taskTitle: typeof p.taskTitle === 'string' ? p.taskTitle : '',
    topic: typeof p.topic === 'string' && p.topic.trim() ? p.topic.trim() : undefined,
    notes: typeof p.notes === 'string' && p.notes.trim() ? p.notes.trim() : undefined,
    tag: typeof p.tag === 'string' && p.tag.trim() ? p.tag : 'Study',
    pausedCount: typeof p.pausedCount === 'number' && Number.isFinite(p.pausedCount) && p.pausedCount >= 0 ? Math.round(p.pausedCount) : 0,
    status: p.status && validStatuses.includes(p.status) ? p.status : 'completed',
    completedNaturally: Boolean(p.completedNaturally),
    recovered: Boolean(p.recovered),
    cycleAtStart: typeof p.cycleAtStart === 'number' && p.cycleAtStart >= 1 ? Math.round(p.cycleAtStart) : 1,
  };
}

// --- Analytics Engine (strictly from real stored records) ---

export interface FocusDashboardStats {
  todayMinutes: number;
  todayCompletedSessions: number;
  todayTotalSessions: number;
  weekMinutes: number;
  weekSessions: number;
  monthMinutes: number;
  monthSessions: number;
  averageSessionMinutes: number; // average across valid stored focus sessions (all-time)
  longestCompletedMinutes: number; // longest session with completed status
  totalSessions: number;
  totalMinutes: number;
}

export function getSessionEffectiveStatus(s: FocusSession): FocusSessionStatus {
  if (s.status) return s.status;
  return s.completed ? 'completed' : 'ended_early';
}

export function getFocusDashboardStats(
  sessions: FocusSession[],
  todayStr = getTodayStr()
): FocusDashboardStats {
  const valid = sessions.filter((s) => s.durationMinutes >= 1 && s.date <= todayStr);
  const weekSet = new Set(getLastNDays(7, todayStr));
  const monthSet = new Set(getLastNDays(30, todayStr));

  let todayMinutes = 0;
  let todayCompletedSessions = 0;
  let todayTotalSessions = 0;
  let weekMinutes = 0;
  let weekSessions = 0;
  let monthMinutes = 0;
  let monthSessions = 0;
  let totalMinutes = 0;
  let longestCompletedMinutes = 0;

  for (const s of valid) {
    const mins = s.durationMinutes;
    const st = getSessionEffectiveStatus(s);
    totalMinutes += mins;

    if (s.date === todayStr) {
      todayMinutes += mins;
      todayTotalSessions += 1;
      if (st === 'completed') todayCompletedSessions += 1;
    }
    if (weekSet.has(s.date)) {
      weekMinutes += mins;
      weekSessions += 1;
    }
    if (monthSet.has(s.date)) {
      monthMinutes += mins;
      monthSessions += 1;
    }
    if (st === 'completed' && mins > longestCompletedMinutes) {
      longestCompletedMinutes = mins;
    }
  }

  return {
    todayMinutes: Math.round(todayMinutes),
    todayCompletedSessions,
    todayTotalSessions,
    weekMinutes: Math.round(weekMinutes),
    weekSessions,
    monthMinutes: Math.round(monthMinutes),
    monthSessions,
    averageSessionMinutes: valid.length > 0 ? Math.round(totalMinutes / valid.length) : 0,
    longestCompletedMinutes: Math.round(longestCompletedMinutes),
    totalSessions: valid.length,
    totalMinutes: Math.round(totalMinutes),
  };
}

export type FocusAnalyticsRange = 'week' | 'month' | 'all';

export interface SubjectFocusStat {
  subjectId: string | null; // null = Unassigned
  name: string;
  accentColor: string;
  minutes: number;
  sessionCount: number;
  completedCount: number;
  percentage: number; // 0..100 integer share of total minutes in range
}

const UNASSIGNED_COLOR = '#8C88A6';

export function getSubjectBreakdown(
  sessions: FocusSession[],
  subjects: Subject[],
  range: FocusAnalyticsRange,
  todayStr = getTodayStr()
): { items: SubjectFocusStat[]; totalMinutes: number; totalSessions: number } {
  const valid = sessions.filter((s) => s.durationMinutes >= 1 && s.date <= todayStr);
  const windowSet =
    range === 'week'
      ? new Set(getLastNDays(7, todayStr))
      : range === 'month'
        ? new Set(getLastNDays(30, todayStr))
        : null;

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const buckets = new Map<
    string,
    { subjectId: string | null; name: string; accentColor: string; minutes: number; sessionCount: number; completedCount: number }
  >();

  let totalMinutes = 0;
  let totalSessions = 0;

  for (const s of valid) {
    if (windowSet && !windowSet.has(s.date)) continue;
    const matched = s.subjectId ? subjectMap.get(s.subjectId) : undefined;
    const key = matched ? matched.id : '__unassigned__';
    const existing = buckets.get(key) ?? {
      subjectId: matched ? matched.id : null,
      name: matched ? matched.name : 'Unassigned',
      accentColor: matched ? matched.accentColor : UNASSIGNED_COLOR,
      minutes: 0,
      sessionCount: 0,
      completedCount: 0,
    };
    existing.minutes += s.durationMinutes;
    existing.sessionCount += 1;
    if (getSessionEffectiveStatus(s) === 'completed') existing.completedCount += 1;
    buckets.set(key, existing);
    totalMinutes += s.durationMinutes;
    totalSessions += 1;
  }

  const items: SubjectFocusStat[] = Array.from(buckets.values())
    .map((b) => ({
      ...b,
      minutes: Math.round(b.minutes),
      percentage: totalMinutes > 0 ? Math.round((b.minutes / totalMinutes) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes || b.sessionCount - a.sessionCount);

  return {
    items,
    totalMinutes: Math.round(totalMinutes),
    totalSessions,
  };
}

export interface SessionHistoryFilters {
  subjectFilter: 'all' | 'unassigned' | string;
  rangeFilter: 'today' | 'week' | 'month' | 'all';
  statusFilter: 'all' | FocusSessionStatus;
}

export function filterSessionHistory(
  sessions: FocusSession[],
  filters: SessionHistoryFilters,
  todayStr = getTodayStr()
): FocusSession[] {
  const weekStart = addDays(todayStr, -6);
  const monthStart = addDays(todayStr, -29);

  return sessions
    .filter((s) => {
      if (s.durationMinutes < 1) return false;
      if (filters.rangeFilter === 'today' && s.date !== todayStr) return false;
      if (filters.rangeFilter === 'week' && (s.date < weekStart || s.date > todayStr)) return false;
      if (filters.rangeFilter === 'month' && (s.date < monthStart || s.date > todayStr)) return false;

      if (filters.subjectFilter === 'unassigned' && s.subjectId) return false;
      if (
        filters.subjectFilter !== 'all' &&
        filters.subjectFilter !== 'unassigned' &&
        s.subjectId !== filters.subjectFilter
      ) {
        return false;
      }

      if (filters.statusFilter !== 'all' && getSessionEffectiveStatus(s) !== filters.statusFilter) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.endedAt - a.endedAt || b.startedAt - a.startedAt);
}

export function formatExactDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m ${String(s).padStart(2, '0')}s`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function getSessionModeLabel(mode?: string): string {
  switch (mode) {
    case 'pomodoro':
      return 'Pomodoro';
    case 'stopwatch':
      return 'Stopwatch';
    case 'custom':
      return 'Custom';
    case 'manual':
      return 'Manual';
    case 'dial':
    default:
      return 'Focus';
  }
}

export function getSessionStatusLabel(status: FocusSessionStatus): string {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'interrupted':
      return 'Recovered';
    case 'ended_early':
    default:
      return 'Ended early';
  }
}
