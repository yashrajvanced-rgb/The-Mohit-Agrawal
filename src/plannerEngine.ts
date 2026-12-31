import type {
  FocusSession,
  PlanActivityStatus,
  PlannerCategory,
  RepeatRule,
  Subject,
  Task,
} from './types';
import { addDays, getTodayStr, taskOccursOnDate, timeToMinutes } from './utils';

export const PLANNER_CATEGORIES: PlannerCategory[] = [
  'Study',
  'Revision',
  'Classes',
  'Break',
  'Personal',
  'Exercise',
  'Other',
];

export const PLANNER_CATEGORY_COLORS: Record<PlannerCategory, string> = {
  Study: '#7664D8',
  Revision: '#A99AF5',
  Classes: '#5FA8D3',
  Break: '#69B8A3',
  Personal: '#F2A8BE',
  Exercise: '#F2CF82',
  Other: '#8C88A6',
};

const VALID_HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidHHMM(value?: string): value is string {
  return typeof value === 'string' && VALID_HHMM.test(value);
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getTaskCategory(task: Task): PlannerCategory {
  if (task.category && PLANNER_CATEGORIES.includes(task.category)) return task.category;
  if (task.tag === 'Revision') return 'Revision';
  if (task.tag === 'Break') return 'Break';
  if (task.tag === 'Exercise') return 'Exercise';
  if (task.tag === 'Personal') return 'Personal';
  return 'Study';
}

export function getTaskDurationMinutes(task: Task): number {
  if (isValidHHMM(task.time) && isValidHHMM(task.endTime)) {
    const diff = timeToMinutes(task.endTime) - timeToMinutes(task.time);
    if (diff >= 5) return diff;
  }
  if (typeof task.plannedMinutes === 'number' && Number.isFinite(task.plannedMinutes) && task.plannedMinutes >= 5) {
    return Math.round(task.plannedMinutes);
  }
  return 60;
}

export function getTaskTimeBounds(task: Task): { start: number; end: number } | null {
  if (!isValidHHMM(task.time)) return null;
  const start = timeToMinutes(task.time);
  const duration = getTaskDurationMinutes(task);
  const end = isValidHHMM(task.endTime) ? timeToMinutes(task.endTime) : Math.min(1440, start + duration);
  return { start, end };
}

/**
 * Returns the real status of a task/block on a given date.
 * Never marks unfinished items completed just because their scheduled time passed.
 */
export function getTaskStatusOnDate(task: Task, dateStr: string): PlanActivityStatus {
  if (task.repeat !== 'none' && task.statusByDate && task.statusByDate[dateStr]) {
    return task.statusByDate[dateStr];
  }
  if (task.planStatus) {
    if (task.done && task.planStatus !== 'completed') return 'completed';
    if (!task.done && task.planStatus === 'completed') return 'planned';
    return task.planStatus;
  }
  return task.done ? 'completed' : 'planned';
}

export function isTaskMissedOnDate(
  task: Task,
  dateStr: string,
  todayStr: string,
  nowMinutesOfDay: number
): boolean {
  const status = getTaskStatusOnDate(task, dateStr);
  if (status === 'completed' || status === 'skipped') return false;
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;
  const bounds = getTaskTimeBounds(task);
  if (!bounds) return false;
  return nowMinutesOfDay >= bounds.end;
}

export interface AvailableSlot {
  startTime: string;
  endTime: string;
  startMin: number;
  endMin: number;
  durationMinutes: number;
}

/**
 * Finds real available unscheduled gaps across a day (default 06:00–23:00 for smart suggestions,
 * or 00:00–24:00 when scanning the full 24h timeline).
 */
export function findAvailableSlots(
  tasksForDate: Task[],
  durationNeededMinutes: number,
  options?: { excludeTaskId?: string; minStartMin?: number; maxEndMin?: number; maxResults?: number }
): AvailableSlot[] {
  const minStart = options?.minStartMin ?? 6 * 60;
  const maxEnd = options?.maxEndMin ?? 23 * 60;
  const needed = Math.max(15, Math.round(durationNeededMinutes));
  const maxResults = options?.maxResults ?? 4;

  const busy: { start: number; end: number }[] = [];
  for (const t of tasksForDate) {
    if (options?.excludeTaskId && t.id === options.excludeTaskId) continue;
    const status = t.planStatus ?? (t.done ? 'completed' : 'planned');
    if (status === 'skipped') continue;
    const b = getTaskTimeBounds(t);
    if (!b || b.end <= b.start) continue;
    busy.push({ start: Math.max(minStart, b.start), end: Math.min(maxEnd, b.end) });
  }

  busy.sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const seg of busy) {
    if (seg.end <= seg.start) continue;
    const last = merged[merged.length - 1];
    if (last && seg.start <= last.end) {
      last.end = Math.max(last.end, seg.end);
    } else {
      merged.push({ ...seg });
    }
  }

  const slots: AvailableSlot[] = [];
  let cursor = minStart;

  const pushGap = (gapStart: number, gapEnd: number) => {
    if (gapEnd - gapStart < needed) return;
    // Snap slot start cleanly to next 15-min boundary if needed
    const snappedStart = Math.ceil(gapStart / 15) * 15;
    if (gapEnd - snappedStart >= needed && slots.length < maxResults) {
      slots.push({
        startMin: snappedStart,
        endMin: snappedStart + needed,
        startTime: minutesToHHMM(snappedStart),
        endTime: minutesToHHMM(snappedStart + needed),
        durationMinutes: needed,
      });
    }
  };

  for (const seg of merged) {
    if (slots.length >= maxResults) break;
    if (seg.start > cursor) pushGap(cursor, seg.start);
    cursor = Math.max(cursor, seg.end);
  }
  if (slots.length < maxResults && maxEnd > cursor) {
    pushGap(cursor, maxEnd);
  }

  return slots;
}

export type ScheduleConflictKind = 'invalid_time' | 'out_of_day' | 'overlap' | 'duplicate';

export interface ScheduleConflict {
  kind: ScheduleConflictKind;
  message: string;
  conflictingTaskId?: string;
  conflictingTitle?: string;
  blocking: boolean; // true = invalid/impossible time, false = user may confirm intentional overlap
}

export interface ConflictCheckResult {
  conflicts: ScheduleConflict[];
  suggestedSlots: AvailableSlot[];
  longBlockWarning: string | null;
}

/**
 * Detects invalid start/end times, out-of-day times, overlaps, and duplicate scheduled activities.
 * Suggests real available alternative slots without overwriting anything.
 */
export function detectScheduleConflicts(
  candidate: {
    id?: string;
    title: string;
    date: string;
    startTime?: string;
    endTime?: string;
    category?: PlannerCategory;
  },
  existingTasks: Task[]
): ConflictCheckResult {
  const conflicts: ScheduleConflict[] = [];
  let longBlockWarning: string | null = null;

  if (!candidate.startTime) {
    return { conflicts, suggestedSlots: [], longBlockWarning };
  }

  if (!isValidHHMM(candidate.startTime)) {
    conflicts.push({
      kind: 'invalid_time',
      message: 'Start time must be a valid 24-hour time (HH:MM).',
      blocking: true,
    });
    return { conflicts, suggestedSlots: [], longBlockWarning };
  }

  if (candidate.endTime && !isValidHHMM(candidate.endTime)) {
    conflicts.push({
      kind: 'invalid_time',
      message: 'End time must be a valid 24-hour time (HH:MM).',
      blocking: true,
    });
    return { conflicts, suggestedSlots: [], longBlockWarning };
  }

  const startMin = timeToMinutes(candidate.startTime);
  const endMin = candidate.endTime ? timeToMinutes(candidate.endTime) : startMin + 60;

  if (candidate.endTime && endMin <= startMin) {
    conflicts.push({
      kind: 'invalid_time',
      message: 'End time must be later than start time.',
      blocking: true,
    });
    return { conflicts, suggestedSlots: [], longBlockWarning };
  }

  if (endMin > 24 * 60 || startMin >= 24 * 60) {
    conflicts.push({
      kind: 'out_of_day',
      message: 'This activity extends past midnight (outside the selected day). Split it across two days or shorten its duration.',
      blocking: true,
    });
    return { conflicts, suggestedSlots: [], longBlockWarning };
  }

  const duration = endMin - startMin;
  if (duration > 120 && (candidate.category === 'Study' || candidate.category === 'Revision' || !candidate.category)) {
    longBlockWarning = `${duration}m is a long uninterrupted study block. Consider adding a 10–15m break halfway through.`;
  }

  const sameDayTasks = existingTasks.filter((t) => {
    if (candidate.id && t.id === candidate.id) return false;
    return taskOccursOnDate(t, candidate.date);
  });

  const normalizedTitle = candidate.title.trim().toLowerCase();

  for (const other of sameDayTasks) {
    if (getTaskStatusOnDate(other, candidate.date) === 'skipped') continue;
    const ob = getTaskTimeBounds(other);
    if (!ob) continue;

    const overlaps = startMin < ob.end && ob.start < endMin;
    const sameTitle = normalizedTitle.length > 0 && other.title.trim().toLowerCase() === normalizedTitle;

    if (sameTitle && (startMin === ob.start || overlaps)) {
      conflicts.push({
        kind: 'duplicate',
        message: `Duplicate activity: "${other.title}" is already scheduled at ${other.time}–${minutesToHHMM(ob.end)}.`,
        conflictingTaskId: other.id,
        conflictingTitle: other.title,
        blocking: false,
      });
    } else if (overlaps) {
      conflicts.push({
        kind: 'overlap',
        message: `Overlaps with "${other.title}" (${other.time}–${minutesToHHMM(ob.end)}).`,
        conflictingTaskId: other.id,
        conflictingTitle: other.title,
        blocking: false,
      });
    }
  }

  const suggestedSlots =
    conflicts.length > 0
      ? findAvailableSlots(sameDayTasks, Math.min(180, Math.max(15, duration)), {
          excludeTaskId: candidate.id,
          minStartMin: 6 * 60,
          maxEndMin: 23 * 60,
          maxResults: 3,
        })
      : [];

  return { conflicts, suggestedSlots, longBlockWarning };
}

export interface TimelinePositionedBlock {
  task: Task;
  startMin: number;
  endMin: number;
  durationMinutes: number;
  lane: number;
  laneCount: number;
  hasOverlap: boolean;
}

/**
 * Assigns side-by-side lanes for overlapping blocks on the 24-hour timeline so nothing visually covers another block.
 */
export function layoutTimelineBlocks(tasksForDate: Task[]): TimelinePositionedBlock[] {
  const raw = tasksForDate
    .map((task) => {
      const b = getTaskTimeBounds(task);
      if (!b) return null;
      return {
        task,
        startMin: b.start,
        endMin: Math.max(b.start + 15, Math.min(1440, b.end)),
        durationMinutes: getTaskDurationMinutes(task),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const positioned: TimelinePositionedBlock[] = [];

  // Process connected overlap clusters
  let i = 0;
  while (i < raw.length) {
    const cluster = [raw[i]];
    let clusterEnd = raw[i].endMin;
    let j = i + 1;
    while (j < raw.length && raw[j].startMin < clusterEnd) {
      cluster.push(raw[j]);
      clusterEnd = Math.max(clusterEnd, raw[j].endMin);
      j += 1;
    }

    const laneEnds: number[] = [];
    const assigned: { item: typeof raw[number]; lane: number }[] = [];
    for (const item of cluster) {
      let lane = laneEnds.findIndex((end) => end <= item.startMin);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(item.endMin);
      } else {
        laneEnds[lane] = item.endMin;
      }
      assigned.push({ item, lane });
    }

    const laneCount = Math.max(1, laneEnds.length);
    for (const a of assigned) {
      positioned.push({
        ...a.item,
        lane: a.lane,
        laneCount,
        hasOverlap: cluster.length > 1,
      });
    }

    i = j;
  }

  return positioned;
}

export interface DayPlanDashboard {
  totalCount: number;
  scheduledCount: number;
  unscheduledCount: number;
  completedCount: number;
  startedCount: number;
  skippedCount: number;
  rescheduledCount: number;
  remainingCount: number;
  totalScheduledMinutes: number;
  availableUnscheduledMinutes: number; // out of 24h (1440m)
  completionPct: number;
  currentActivity: Task | null;
  nextActivity: Task | null;
}

/**
 * Computes real daily planner dashboard statistics strictly from stored schedule records.
 */
export function getDayPlanDashboard(
  tasks: Task[],
  dateStr: string,
  todayStr: string,
  nowMinutesOfDay: number
): DayPlanDashboard {
  const dayTasks = tasks.filter((t) => taskOccursOnDate(t, dateStr));
  let scheduledCount = 0;
  let completedCount = 0;
  let startedCount = 0;
  let skippedCount = 0;
  let rescheduledCount = 0;
  let remainingCount = 0;
  let totalScheduledMinutes = 0;

  let currentActivity: Task | null = null;
  let nextActivity: Task | null = null;
  let nextStartMin = Infinity;

  for (const t of dayTasks) {
    const status = getTaskStatusOnDate(t, dateStr);
    const bounds = getTaskTimeBounds(t);
    if (bounds) {
      scheduledCount += 1;
      if (status !== 'skipped') {
        totalScheduledMinutes += Math.max(0, bounds.end - bounds.start);
      }
    }

    if (status === 'completed') {
      completedCount += 1;
    } else if (status === 'skipped') {
      skippedCount += 1;
    } else {
      remainingCount += 1;
      if (status === 'started') startedCount += 1;
      if (status === 'rescheduled' || t.rescheduledFrom) rescheduledCount += 1;
    }

    if (dateStr === todayStr && bounds && status !== 'completed' && status !== 'skipped') {
      if (nowMinutesOfDay >= bounds.start && nowMinutesOfDay < bounds.end && !currentActivity) {
        currentActivity = t;
      } else if (bounds.start > nowMinutesOfDay && bounds.start < nextStartMin) {
        nextStartMin = bounds.start;
        nextActivity = t;
      }
    }
  }

  const actionableTotal = dayTasks.length - skippedCount;
  const completionPct = actionableTotal > 0 ? Math.round((completedCount / actionableTotal) * 100) : 0;

  return {
    totalCount: dayTasks.length,
    scheduledCount,
    unscheduledCount: dayTasks.length - scheduledCount,
    completedCount,
    startedCount,
    skippedCount,
    rescheduledCount,
    remainingCount,
    totalScheduledMinutes,
    availableUnscheduledMinutes: Math.max(0, 1440 - totalScheduledMinutes),
    completionPct,
    currentActivity,
    nextActivity,
  };
}

export interface WeeklyDaySummary {
  dateStr: string;
  weekday: string;
  dayNum: number;
  isToday: boolean;
  plannedStudyMinutes: number;
  importantCount: number; // priority 1
  totalCount: number;
  completedCount: number;
  unscheduledCount: number;
}

export function getWeeklyPlanSummary(
  tasks: Task[],
  weekStartStr: string,
  todayStr: string
): WeeklyDaySummary[] {
  return Array.from({ length: 7 }, (_, i) => {
    const dateStr = addDays(weekStartStr, i);
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dayTasks = tasks.filter((t) => taskOccursOnDate(t, dateStr));
    let plannedStudyMinutes = 0;
    let importantCount = 0;
    let completedCount = 0;
    let unscheduledCount = 0;

    for (const t of dayTasks) {
      const status = getTaskStatusOnDate(t, dateStr);
      if (status === 'completed') completedCount += 1;
      if (t.priority === 1 && status !== 'completed' && status !== 'skipped') importantCount += 1;
      if (!t.time) unscheduledCount += 1;
      else if (status !== 'skipped') {
        const cat = getTaskCategory(t);
        if (cat === 'Study' || cat === 'Revision' || cat === 'Classes') {
          plannedStudyMinutes += getTaskDurationMinutes(t);
        }
      }
    }

    return {
      dateStr,
      weekday: dt.toLocaleDateString(undefined, { weekday: 'short' }),
      dayNum: d,
      isToday: dateStr === todayStr,
      plannedStudyMinutes,
      importantCount,
      totalCount: dayTasks.length,
      completedCount,
      unscheduledCount,
    };
  });
}

export interface PlannerSuggestion {
  id: string;
  kind: 'unscheduled_task' | 'low_subject' | 'overload' | 'add_break';
  title: string;
  detail: string;
  actionLabel?: string;
  taskId?: string;
  suggestedStart?: string;
  suggestedEnd?: string;
  subjectId?: string;
}

/**
 * Generates strictly local, rule-based scheduling suggestions (never modifies schedule without confirmation).
 */
export function getSmartPlannerSuggestions(
  tasks: Task[],
  subjects: Subject[],
  sessions: FocusSession[],
  dateStr: string,
  todayStr: string,
  nowMinutesOfDay: number
): PlannerSuggestion[] {
  const suggestions: PlannerSuggestion[] = [];
  const dayTasks = tasks.filter((t) => taskOccursOnDate(t, dateStr));
  const minStart = dateStr === todayStr ? Math.max(6 * 60, Math.ceil(nowMinutesOfDay / 30) * 30) : 8 * 60;

  // 1. Unscheduled tasks needing a time slot
  const unscheduled = dayTasks
    .filter((t) => !t.time && getTaskStatusOnDate(t, dateStr) !== 'completed' && getTaskStatusOnDate(t, dateStr) !== 'skipped')
    .sort((a, b) => a.priority - b.priority);

  for (const task of unscheduled.slice(0, 2)) {
    const dur = Math.min(120, Math.max(30, getTaskDurationMinutes(task)));
    const slots = findAvailableSlots(dayTasks, dur, { minStartMin: minStart, maxEndMin: 22 * 60, maxResults: 1 });
    if (slots.length > 0) {
      suggestions.push({
        id: `unsched-${task.id}`,
        kind: 'unscheduled_task',
        title: `Schedule "${task.title}"`,
        detail: `Unscheduled ${dur}m task · Open slot at ${slots[0].startTime}–${slots[0].endTime}.`,
        actionLabel: `Place at ${slots[0].startTime}`,
        taskId: task.id,
        suggestedStart: slots[0].startTime,
        suggestedEnd: slots[0].endTime,
      });
    }
  }

  // 2. Overloaded day warning (> 8h planned)
  const scheduledActive = dayTasks.filter((t) => Boolean(t.time) && getTaskStatusOnDate(t, dateStr) !== 'skipped');
  const totalMins = scheduledActive.reduce((sum, t) => sum + getTaskDurationMinutes(t), 0);
  if (totalMins > 480) {
    suggestions.push({
      id: `overload-${dateStr}`,
      kind: 'overload',
      title: 'Heavy schedule today',
      detail: `${Math.round((totalMins / 60) * 10) / 10}h planned. Consider moving a low-priority block to tomorrow to prevent burnout.`,
    });
  }

  // 3. Long consecutive study blocks (> 90m) without a break
  const sortedStudy = scheduledActive
    .filter((t) => {
      const cat = getTaskCategory(t);
      return cat === 'Study' || cat === 'Revision';
    })
    .map((t) => ({ task: t, bounds: getTaskTimeBounds(t)! }))
    .filter((x) => Boolean(x.bounds))
    .sort((a, b) => a.bounds.start - b.bounds.start);

  for (const item of sortedStudy) {
    const dur = item.bounds.end - item.bounds.start;
    if (dur >= 105) {
      const breakStart = Math.min(23 * 60 + 40, item.bounds.end);
      const hasBreakNearby = dayTasks.some((other) => {
        if (getTaskCategory(other) !== 'Break') return false;
        const ob = getTaskTimeBounds(other);
        return ob && Math.abs(ob.start - item.bounds.end) <= 15;
      });
      if (!hasBreakNearby) {
        suggestions.push({
          id: `break-${item.task.id}`,
          kind: 'add_break',
          title: `Add a break after "${item.task.title}"`,
          detail: `${dur}m study block with no break scheduled after it. Suggesting 15m rest at ${minutesToHHMM(breakStart)}.`,
          actionLabel: 'Add 15m break',
          suggestedStart: minutesToHHMM(breakStart),
          suggestedEnd: minutesToHHMM(Math.min(23 * 60 + 59, breakStart + 15)),
        });
        break;
      }
    }
  }

  // 4. Subjects with less planned & studied time over the past 7 days
  if (subjects.length >= 2) {
    const weekStart = addDays(todayStr, -6);
    const subjMinutes = new Map<string, number>();
    for (const s of subjects) subjMinutes.set(s.id, 0);

    for (const sess of sessions) {
      if (sess.subjectId && subjMinutes.has(sess.subjectId) && sess.date >= weekStart && sess.date <= todayStr) {
        subjMinutes.set(sess.subjectId, (subjMinutes.get(sess.subjectId) ?? 0) + sess.durationMinutes);
      }
    }
    for (const t of tasks) {
      if (t.subjectId && subjMinutes.has(t.subjectId) && taskOccursOnDate(t, dateStr)) {
        subjMinutes.set(t.subjectId, (subjMinutes.get(t.subjectId) ?? 0) + getTaskDurationMinutes(t));
      }
    }

    const sorted = Array.from(subjMinutes.entries()).sort((a, b) => a[1] - b[1]);
    const lowest = sorted[0];
    const highest = sorted[sorted.length - 1];
    if (lowest && highest && highest[1] >= 60 && lowest[1] < highest[1] * 0.35) {
      const subj = subjects.find((s) => s.id === lowest[0]);
      if (subj) {
        const slots = findAvailableSlots(dayTasks, 45, { minStartMin: minStart, maxEndMin: 22 * 60, maxResults: 1 });
        suggestions.push({
          id: `subj-${subj.id}`,
          kind: 'low_subject',
          title: `${subj.name} has less time this week`,
          detail: `${Math.round(lowest[1])}m vs ${Math.round(highest[1])}m on your top subject.${slots[0] ? ` Suggested slot: ${slots[0].startTime}.` : ''}`,
          actionLabel: slots[0] ? `Schedule 45m` : undefined,
          subjectId: subj.id,
          suggestedStart: slots[0]?.startTime,
          suggestedEnd: slots[0]?.endTime,
        });
      }
    }
  }

  return suggestions;
}

export function isPlannerReminderDue(
  task: Task,
  dateStr: string,
  hhmm: string
): boolean {
  if (!task.reminderEnabled || !task.reminderTime) return false;
  if (!taskOccursOnDate(task, dateStr)) return false;
  const status = getTaskStatusOnDate(task, dateStr);
  if (status === 'completed' || status === 'skipped') return false;
  return task.reminderTime === hhmm;
}

export function sanitizeTasks(raw: unknown): Task[] {
  if (!Array.isArray(raw)) return [];
  const validRepeats = new Set<RepeatRule>(['none', 'daily', 'weekdays', 'weekly', 'custom']);
  const validStatuses = new Set<PlanActivityStatus>(['planned', 'started', 'completed', 'skipped', 'rescheduled']);
  const seen = new Set<string>();
  const out: Task[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Partial<Task>;
    if (typeof t.id !== 'string' || !t.id.trim() || seen.has(t.id)) continue;
    if (typeof t.title !== 'string') continue;
    if (typeof t.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) continue;

    seen.add(t.id);
    const repeat: RepeatRule = t.repeat && validRepeats.has(t.repeat) ? t.repeat : 'none';
    const category: PlannerCategory | undefined =
      t.category && PLANNER_CATEGORIES.includes(t.category) ? t.category : undefined;
    const planStatus: PlanActivityStatus | undefined =
      t.planStatus && validStatuses.has(t.planStatus) ? t.planStatus : undefined;

    const statusByDate: Record<string, PlanActivityStatus> | undefined =
      t.statusByDate && typeof t.statusByDate === 'object'
        ? Object.fromEntries(
            Object.entries(t.statusByDate).filter(
              ([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'string' && validStatuses.has(v as PlanActivityStatus)
            )
          ) as Record<string, PlanActivityStatus>
        : undefined;

    const customDays = Array.isArray(t.customDays)
      ? Array.from(
          new Set(t.customDays.filter((d) => typeof d === 'number' && d >= 0 && d <= 6).map((d) => Math.floor(d)))
        ).sort((a, b) => a - b)
      : undefined;

    const repeatExceptions = Array.isArray(t.repeatExceptions)
      ? Array.from(new Set(t.repeatExceptions.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))))
      : undefined;

    out.push({
      ...t,
      id: t.id,
      title: t.title,
      date: t.date,
      time: isValidHHMM(t.time) ? t.time : undefined,
      endTime: isValidHHMM(t.endTime) ? t.endTime : undefined,
      plannedMinutes:
        typeof t.plannedMinutes === 'number' && Number.isFinite(t.plannedMinutes) && t.plannedMinutes >= 5
          ? Math.round(t.plannedMinutes)
          : undefined,
      priority: t.priority === 1 || t.priority === 2 || t.priority === 3 ? t.priority : 2,
      repeat,
      customDays: customDays && customDays.length > 0 ? customDays : undefined,
      repeatExceptions: repeatExceptions && repeatExceptions.length > 0 ? repeatExceptions : undefined,
      done: Boolean(t.done),
      planStatus,
      statusByDate: statusByDate && Object.keys(statusByDate).length > 0 ? statusByDate : undefined,
      category,
      reminderEnabled: Boolean(t.reminderEnabled),
      reminderTime: isValidHHMM(t.reminderTime) ? t.reminderTime : undefined,
    });
  }

  return out;
}

export function getPlannerTodayStr(): string {
  return getTodayStr();
}
