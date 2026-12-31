import type {
  Habit,
  Reminder,
  ReminderPriority,
  ReminderRepeat,
  ReminderStatus,
  Task,
} from './types';
import { addDays, formatDateKey, getTodayStr, isHabitScheduledForDate, taskOccursOnDate } from './utils';

const VALID_HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const VALID_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function isValidReminderTime(hhmm?: string): hhmm is string {
  return typeof hhmm === 'string' && VALID_HHMM.test(hhmm);
}

export function getReminderStatus(r: Reminder): ReminderStatus {
  if (r.status === 'completed' || r.status === 'dismissed' || r.status === 'active') return r.status;
  return 'active';
}

export function getReminderPriority(r: Reminder): ReminderPriority {
  if (r.priority === 'high' || r.priority === 'low' || r.priority === 'normal') return r.priority;
  return 'normal';
}

export function isReminderActiveOnDate(r: Reminder, dateStr: string, habits?: Habit[]): boolean {
  if (!r.enabled) return false;
  if (getReminderStatus(r) !== 'active') return false;

  // Respect linked habit's scheduled weekdays if still present
  if (r.linkedHabitId && habits) {
    const linked = habits.find((h) => h.id === r.linkedHabitId);
    if (linked && (linked.archived || !isHabitScheduledForDate(linked, dateStr))) {
      return false;
    }
  }

  if (r.repeat === 'none') {
    const targetDate = r.date && VALID_DATE.test(r.date) ? r.date : undefined;
    if (targetDate) return targetDate === dateStr;
    // Legacy one-time reminder without explicit date: active until triggered/completed
    return !r.lastTriggeredDate || r.lastTriggeredDate === dateStr;
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();

  if (r.repeat === 'daily') return true;
  if (r.repeat === 'weekdays') return dow >= 1 && dow <= 5;
  if (r.repeat === 'custom') {
    if (!Array.isArray(r.days) || r.days.length === 0) return false;
    return r.days.includes(dow);
  }
  return false;
}

export function formatReminderRepeatLabel(r: Reminder): string {
  if (r.repeat === 'none') return r.date ? `Once (${r.date})` : 'Once';
  if (r.repeat === 'daily') return 'Daily';
  if (r.repeat === 'weekdays') return 'Weekdays';
  if (r.repeat === 'custom') {
    if (!Array.isArray(r.days) || r.days.length === 0) return 'Custom';
    return r.days
      .slice()
      .sort((a, b) => a - b)
      .map((d) => DAY_LABELS[d] ?? '')
      .filter(Boolean)
      .join(', ');
  }
  return 'Once';
}

/**
 * Computes the next wall-clock epoch timestamp when this reminder should fire.
 * DST-safe: constructs local calendar dates via `new Date(y, m-1, d, h, min, 0, 0)`.
 */
export function getNextReminderTriggerMs(
  r: Reminder,
  nowMs: number,
  habits?: Habit[]
): number | null {
  if (!r.enabled || getReminderStatus(r) !== 'active') return null;
  if (typeof r.snoozedUntil === 'number' && Number.isFinite(r.snoozedUntil) && r.snoozedUntil > 0) {
    return r.snoozedUntil;
  }
  if (!isValidReminderTime(r.time)) return null;

  const [h, m] = r.time.split(':').map(Number);
  const todayStr = formatDateKey(new Date(nowMs));

  for (let offset = 0; offset <= 14; offset++) {
    const candidateDate = addDays(todayStr, offset);
    if (!isReminderActiveOnDate(r, candidateDate, habits)) continue;
    // Skip today if already triggered today
    if (candidateDate === todayStr && r.lastTriggeredDate === todayStr) continue;
    const [y, mo, d] = candidateDate.split('-').map(Number);
    const ts = new Date(y, mo - 1, d, h, m, 0, 0).getTime();
    if (ts >= nowMs - 59_000) {
      return ts;
    }
  }

  return null;
}

/**
 * Checks if a reminder is due right now (supports snooze, exact HH:MM, DST/date/timezone changes, and one-time protection).
 */
export function isReminderDueNow(
  r: Reminder,
  nowMs: number,
  todayStr: string,
  hhmm: string,
  habits?: Habit[]
): boolean {
  if (!r.enabled || getReminderStatus(r) !== 'active') return false;

  // Snooze fires once when clock reaches snoozedUntil
  if (typeof r.snoozedUntil === 'number' && Number.isFinite(r.snoozedUntil) && r.snoozedUntil > 0) {
    return nowMs >= r.snoozedUntil;
  }

  if (r.lastTriggeredDate === todayStr) return false;
  if (!isReminderActiveOnDate(r, todayStr, habits)) return false;
  if (!isValidReminderTime(r.time)) return false;
  return r.time === hhmm;
}

/**
 * Builds an updated reminder for a snooze action (replaces any prior snooze, preserves original time/repeat).
 */
export function applySnooze(r: Reminder, nowMs: number, targetMsOrMinutes: { minutes?: number; targetMs?: number }): Reminder {
  const snoozedUntil =
    typeof targetMsOrMinutes.targetMs === 'number' && Number.isFinite(targetMsOrMinutes.targetMs)
      ? Math.max(nowMs + 60_000, targetMsOrMinutes.targetMs)
      : nowMs + Math.max(1, Math.min(24 * 60, targetMsOrMinutes.minutes ?? 10)) * 60_000;

  return {
    ...r,
    enabled: true,
    status: 'active',
    snoozedUntil,
    snoozeCount: (r.snoozeCount ?? 0) + 1,
  };
}

/**
 * Marks a reminder triggered (one-time reminders become 'completed' on next dismissal or stay guarded against repeating tomorrow).
 */
export function markReminderTriggered(r: Reminder, todayStr: string): Reminder {
  return {
    ...r,
    snoozedUntil: null,
    lastTriggeredDate: todayStr,
  };
}

export function buildCustomSnoozeTimeMs(nowMs: number, hhmm: string): number | null {
  if (!isValidReminderTime(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  const dt = new Date(nowMs);
  const candidate = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), h, m, 0, 0).getTime();
  // If chosen time already passed today, schedule for tomorrow at that time
  if (candidate <= nowMs + 30_000) {
    const tmr = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1, h, m, 0, 0).getTime();
    return tmr;
  }
  return candidate;
}

export type ReminderCenterTab = 'today' | 'upcoming' | 'completed' | 'disabled';

export interface LinkedReminderItem {
  id: string;
  source: 'habit' | 'planner';
  title: string;
  time: string;
  detail: string;
  sourceId: string;
}

/**
 * Returns read-only summaries of active reminders configured on existing Habits and Planner tasks
 * so the Reminder Center stays unified without duplicating records.
 */
export function getLinkedModuleReminders(
  habits: Habit[],
  tasks: Task[],
  dateStr = getTodayStr()
): LinkedReminderItem[] {
  const items: LinkedReminderItem[] = [];

  for (const h of habits) {
    if (h.archived || !h.reminderEnabled || !isValidReminderTime(h.reminderTime)) continue;
    const dow = new Date(`${dateStr}T12:00:00`).getDay();
    const days = Array.isArray(h.reminderDays) && h.reminderDays.length > 0 ? h.reminderDays : null;
    const activeToday = days ? days.includes(dow) : isHabitScheduledForDate(h, dateStr);
    if (!activeToday) continue;
    items.push({
      id: `link-habit-${h.id}`,
      source: 'habit',
      title: h.title,
      time: h.reminderTime,
      detail: 'Habit reminder',
      sourceId: h.id,
    });
  }

  for (const t of tasks) {
    if (!t.reminderEnabled || !isValidReminderTime(t.reminderTime)) continue;
    if (t.done || t.planStatus === 'skipped') continue;
    if (!taskOccursOnDate(t, dateStr)) continue;
    items.push({
      id: `link-task-${t.id}`,
      source: 'planner',
      title: t.title,
      time: t.reminderTime,
      detail: t.time ? `Planner block (${t.time})` : 'Task reminder',
      sourceId: t.id,
    });
  }

  return items.sort((a, b) => a.time.localeCompare(b.time));
}

export function categorizeReminders(
  reminders: Reminder[],
  todayStr: string,
  searchQuery: string,
  habits?: Habit[]
): Record<ReminderCenterTab, Reminder[]> {
  const q = searchQuery.trim().toLowerCase();
  const buckets: Record<ReminderCenterTab, Reminder[]> = {
    today: [],
    upcoming: [],
    completed: [],
    disabled: [],
  };

  for (const r of reminders) {
    if (q) {
      const hay = `${r.title} ${r.description ?? ''}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const status = getReminderStatus(r);
    if (status === 'completed' || status === 'dismissed') {
      buckets.completed.push(r);
      continue;
    }
    if (!r.enabled) {
      buckets.disabled.push(r);
      continue;
    }

    const activeSnooze = typeof r.snoozedUntil === 'number' && r.snoozedUntil > 0;
    const isToday = activeSnooze
      ? formatDateKey(new Date(r.snoozedUntil!)) === todayStr
      : isReminderActiveOnDate(r, todayStr, habits);

    if (isToday) {
      buckets.today.push(r);
    } else {
      buckets.upcoming.push(r);
    }
  }

  const byPriorityThenTime = (a: Reminder, b: Reminder) => {
    const rank = { high: 0, normal: 1, low: 2 };
    const pa = rank[getReminderPriority(a)];
    const pb = rank[getReminderPriority(b)];
    if (a.time !== b.time) return a.time.localeCompare(b.time);
    return pa - pb;
  };

  buckets.today.sort(byPriorityThenTime);
  buckets.upcoming.sort(byPriorityThenTime);
  buckets.completed.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  buckets.disabled.sort(byPriorityThenTime);

  return buckets;
}

export function sanitizeReminders(raw: unknown): Reminder[] {
  if (!Array.isArray(raw)) return [];
  const validRepeats = new Set<ReminderRepeat>(['none', 'daily', 'weekdays', 'custom']);
  const validPriorities = new Set<ReminderPriority>(['low', 'normal', 'high']);
  const validStatuses = new Set<ReminderStatus>(['active', 'completed', 'dismissed']);
  const seen = new Set<string>();
  const out: Reminder[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<Reminder>;
    if (typeof r.id !== 'string' || !r.id.trim() || seen.has(r.id)) continue;
    if (typeof r.title !== 'string' || !r.title.trim()) continue;
    if (!isValidReminderTime(r.time)) continue;

    seen.add(r.id);
    const repeat: ReminderRepeat = r.repeat && validRepeats.has(r.repeat) ? r.repeat : 'none';
    const days = Array.isArray(r.days)
      ? Array.from(new Set(r.days.filter((d) => typeof d === 'number' && d >= 0 && d <= 6).map((d) => Math.floor(d)))).sort((a, b) => a - b)
      : undefined;

    out.push({
      id: r.id,
      title: r.title,
      description: typeof r.description === 'string' && r.description.trim() ? r.description.trim() : undefined,
      date: typeof r.date === 'string' && VALID_DATE.test(r.date) ? r.date : undefined,
      time: r.time,
      repeat,
      days: days && days.length > 0 ? days : undefined,
      priority: r.priority && validPriorities.has(r.priority) ? r.priority : 'normal',
      status: r.status && validStatuses.has(r.status) ? r.status : 'active',
      completedAt: typeof r.completedAt === 'number' && Number.isFinite(r.completedAt) ? r.completedAt : null,
      enabled: Boolean(r.enabled),
      subjectId: typeof r.subjectId === 'string' && r.subjectId.trim() ? r.subjectId : undefined,
      linkedTaskId: typeof r.linkedTaskId === 'string' && r.linkedTaskId.trim() ? r.linkedTaskId : undefined,
      linkedHabitId: typeof r.linkedHabitId === 'string' && r.linkedHabitId.trim() ? r.linkedHabitId : undefined,
      focusMinutes:
        typeof r.focusMinutes === 'number' && Number.isFinite(r.focusMinutes) && r.focusMinutes >= 1
          ? Math.min(180, Math.round(r.focusMinutes))
          : undefined,
      snoozedUntil:
        typeof r.snoozedUntil === 'number' && Number.isFinite(r.snoozedUntil) && r.snoozedUntil > 0
          ? r.snoozedUntil
          : null,
      snoozeCount:
        typeof r.snoozeCount === 'number' && Number.isFinite(r.snoozeCount) && r.snoozeCount >= 0
          ? Math.round(r.snoozeCount)
          : 0,
      lastTriggeredDate:
        typeof r.lastTriggeredDate === 'string' && VALID_DATE.test(r.lastTriggeredDate)
          ? r.lastTriggeredDate
          : undefined,
      createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : undefined,
    });
  }

  return out;
}

export function getNotificationPermissionState(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/**
 * Computes the earliest upcoming timeout delay (capped safely to avoid 32-bit timer overflow).
 */
export function getNextScheduledDelayMs(
  reminders: Reminder[],
  nowMs: number,
  habits?: Habit[]
): { reminder: Reminder; delayMs: number } | null {
  const MAX_TIMEOUT_MS = 24 * 60 * 60 * 1000;
  let best: { reminder: Reminder; triggerMs: number } | null = null;

  for (const r of reminders) {
    const nextMs = getNextReminderTriggerMs(r, nowMs, habits);
    if (nextMs === null) continue;
    if (nextMs < nowMs - 5_000) continue;
    if (!best || nextMs < best.triggerMs) {
      best = { reminder: r, triggerMs: nextMs };
    }
  }

  if (!best) return null;
  const delayMs = Math.max(0, Math.min(MAX_TIMEOUT_MS, best.triggerMs - nowMs));
  return { reminder: best.reminder, delayMs };
}
