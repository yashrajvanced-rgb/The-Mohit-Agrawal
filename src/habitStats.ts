import type { Habit, HabitCategory } from './types';
import { addDays, daysBetween, formatDateKey, getLastNDays, getTodayStr, isHabitScheduledForDate } from './utils';

export const HABIT_CATEGORIES: readonly HabitCategory[] = [
  'Study',
  'Reading',
  'Revision',
  'Health',
  'Personal Growth',
  'Productivity',
  'Daily Routine',
  'Other',
];

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function parseDateLocal(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Returns the Monday of the local calendar week containing `dateStr` (YYYY-MM-DD).
 */
export function getWeekStartMonday(dateStr: string): string {
  const dt = parseDateLocal(dateStr);
  const dow = dt.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  return addDays(dateStr, offsetToMonday);
}

export function isHabitCompletedOnDate(habit: Habit, dateStr: string): boolean {
  const val = habit.logs[dateStr] ?? 0;
  return Number.isFinite(val) && val >= habit.targetValue;
}

/**
 * Earliest meaningful tracking date for a habit — never fabricates earlier missed days.
 */
export function getHabitStartBound(habit: Habit, todayStr: string = getTodayStr()): string {
  const logDates = Object.keys(habit.logs)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= todayStr && (habit.logs[d] ?? 0) > 0)
    .sort();
  const createdKey =
    typeof habit.createdAt === 'number' && Number.isFinite(habit.createdAt)
      ? formatDateKey(new Date(habit.createdAt))
      : undefined;

  if (logDates.length > 0 && createdKey) {
    return logDates[0] < createdKey ? logDates[0] : createdKey;
  }
  return logDates[0] || createdKey || todayStr;
}

export function getHabitStreakUnit(habit: Habit): 'd' | 'w' {
  return habit.scheduleType === 'weekly' && Boolean(habit.weeklyTarget && habit.weeklyTarget > 0)
    ? 'w'
    : 'd';
}

function countWeekCompletions(habit: Habit, weekMonday: string, maxDate: string): number {
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const dStr = addDays(weekMonday, i);
    if (dStr > maxDate) break;
    if (isHabitCompletedOnDate(habit, dStr)) count += 1;
  }
  return count;
}

/**
 * Accurate current streak:
 * - For weekly-frequency habits (e.g. 3x/week), counts consecutive calendar weeks meeting `weeklyTarget`.
 *   Current week never prematurely breaks last week's streak while still in progress.
 * - For daily/weekdays/custom habits, counts consecutive scheduled days completed.
 *   Unscheduled days never break the streak; future days are never counted.
 */
export function getHabitCurrentStreak(habit: Habit, todayStr: string = getTodayStr()): number {
  const normalizedHabit: Habit = { ...habit, archived: false };

  if (habit.scheduleType === 'weekly' && habit.weeklyTarget && habit.weeklyTarget > 0) {
    const target = habit.weeklyTarget;
    let streakWeeks = 0;
    let weekStart = getWeekStartMonday(todayStr);

    if (countWeekCompletions(normalizedHabit, weekStart, todayStr) >= target) {
      streakWeeks += 1;
    }
    weekStart = addDays(weekStart, -7);

    for (let i = 0; i < 156; i++) {
      if (countWeekCompletions(normalizedHabit, weekStart, todayStr) >= target) {
        streakWeeks += 1;
        weekStart = addDays(weekStart, -7);
      } else {
        break;
      }
    }
    return streakWeeks;
  }

  let streak = 0;
  let cursor = todayStr;
  const startBound = getHabitStartBound(normalizedHabit, todayStr);

  // Today still in progress doesn't break yesterday's active streak
  if (isHabitScheduledForDate(normalizedHabit, cursor) && !isHabitCompletedOnDate(normalizedHabit, cursor)) {
    cursor = addDays(cursor, -1);
  }

  for (let i = 0; i < 730; i++) {
    if (cursor < startBound && !isHabitCompletedOnDate(normalizedHabit, cursor)) {
      break;
    }
    if (!isHabitScheduledForDate(normalizedHabit, cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (isHabitCompletedOnDate(normalizedHabit, cursor)) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Accurate historical best streak strictly up to `todayStr` (never counts future days).
 */
export function getHabitBestStreak(habit: Habit, todayStr: string = getTodayStr()): number {
  const normalizedHabit: Habit = { ...habit, archived: false };
  const completedDates = Object.keys(habit.logs)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= todayStr && isHabitCompletedOnDate(normalizedHabit, d))
    .sort();

  if (completedDates.length === 0) return 0;

  if (habit.scheduleType === 'weekly' && habit.weeklyTarget && habit.weeklyTarget > 0) {
    const target = habit.weeklyTarget;
    let weekStart = getWeekStartMonday(completedDates[0]);
    const endWeekStart = getWeekStartMonday(todayStr);
    let best = 0;
    let current = 0;

    for (let i = 0; i < 260 && weekStart <= endWeekStart; i++) {
      if (countWeekCompletions(normalizedHabit, weekStart, todayStr) >= target) {
        current += 1;
        if (current > best) best = current;
      } else {
        current = 0;
      }
      weekStart = addDays(weekStart, 7);
    }
    return best;
  }

  const start = completedDates[0];
  const span = Math.min(1095, Math.max(0, daysBetween(start, todayStr)) + 1);
  let best = 0;
  let current = 0;

  for (let i = 0; i < span; i++) {
    const dStr = addDays(start, i);
    const done = isHabitCompletedOnDate(normalizedHabit, dStr);
    if (!isHabitScheduledForDate(normalizedHabit, dStr)) {
      continue;
    }
    if (done) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }

  return best;
}

/**
 * Counts distinct calendar days <= todayStr where the habit met its target.
 */
export function getHabitTotalCompletedDays(habit: Habit, todayStr: string = getTodayStr()): number {
  const seen = new Set<string>();
  for (const [dateStr, val] of Object.entries(habit.logs)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || dateStr > todayStr) continue;
    if (typeof val === 'number' && Number.isFinite(val) && val >= habit.targetValue) {
      seen.add(dateStr);
    }
  }
  return seen.size;
}

export interface HabitPeriodStats {
  scheduled: number;
  completed: number;
  rate: number;
}

function computeStatsForWindow(
  habit: Habit,
  dates: string[],
  todayStr: string
): HabitPeriodStats {
  const normalizedHabit: Habit = { ...habit, archived: false };
  const startBound = getHabitStartBound(normalizedHabit, todayStr);

  if (habit.scheduleType === 'weekly' && habit.weeklyTarget && habit.weeklyTarget > 0) {
    const validDates = dates.filter((d) => d <= todayStr && d >= startBound);
    if (validDates.length === 0) return { scheduled: 0, completed: 0, rate: 0 };
    const expected = Math.max(1, Math.round((habit.weeklyTarget * validDates.length) / 7));
    const completed = validDates.filter((d) => isHabitCompletedOnDate(normalizedHabit, d)).length;
    return {
      scheduled: expected,
      completed,
      rate: Math.min(100, Math.round((completed / expected) * 100)),
    };
  }

  let scheduled = 0;
  let completed = 0;
  for (const dStr of dates) {
    if (dStr > todayStr) continue;
    if (dStr < startBound && !isHabitCompletedOnDate(normalizedHabit, dStr)) continue;
    if (!isHabitScheduledForDate(normalizedHabit, dStr)) continue;
    scheduled += 1;
    if (isHabitCompletedOnDate(normalizedHabit, dStr)) completed += 1;
  }

  return {
    scheduled,
    completed,
    rate: scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0,
  };
}

export function getHabitWeeklyStats(habit: Habit, todayStr: string = getTodayStr()): HabitPeriodStats {
  const last7 = getLastNDays(7, todayStr);
  return computeStatsForWindow(habit, last7, todayStr);
}

export function getHabitOverallStats(habit: Habit, todayStr: string = getTodayStr()): HabitPeriodStats {
  const startBound = getHabitStartBound(habit, todayStr);
  const span = Math.min(730, Math.max(0, daysBetween(startBound, todayStr)) + 1);
  const dates: string[] = [];
  for (let i = 0; i < span; i++) {
    dates.push(addDays(startBound, i));
  }
  return computeStatsForWindow(habit, dates, todayStr);
}

export type CalendarDayStatus =
  | 'completed'
  | 'partial'
  | 'missed'
  | 'today_done'
  | 'today_pending'
  | 'future_scheduled'
  | 'unscheduled';

export interface HabitCalendarCell {
  dateStr: string;
  dayNum: number;
  inCurrentMonth: boolean;
  status: CalendarDayStatus;
  value: number;
  scheduled: boolean;
  isFuture: boolean;
  isToday: boolean;
}

export interface HabitMonthCalendar {
  year: number;
  monthIndex: number; // 0..11
  label: string;
  cells: HabitCalendarCell[];
  scheduledCount: number;
  completedCount: number;
  missedCount: number;
  rate: number;
}

export function getMonthCalendar(
  habit: Habit,
  year: number,
  monthIndex: number,
  todayStr: string = getTodayStr()
): HabitMonthCalendar {
  const normalizedHabit: Habit = { ...habit, archived: false };
  const startBound = getHabitStartBound(normalizedHabit, todayStr);
  const firstDay = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const leadingBlanks = firstDay.getDay(); // Sun=0..Sat=6

  const label = firstDay.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const cells: HabitCalendarCell[] = [];

  for (let b = leadingBlanks - 1; b >= 0; b--) {
    const dt = new Date(year, monthIndex, -b);
    const dateStr = formatDateKey(dt);
    cells.push({
      dateStr,
      dayNum: dt.getDate(),
      inCurrentMonth: false,
      status: 'unscheduled',
      value: 0,
      scheduled: false,
      isFuture: dateStr > todayStr,
      isToday: dateStr === todayStr,
    });
  }

  let scheduledCount = 0;
  let completedCount = 0;
  let missedCount = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, monthIndex, day);
    const dateStr = formatDateKey(dt);
    const val = habit.logs[dateStr] ?? 0;
    const done = val >= habit.targetValue;
    const partial = val > 0 && !done;
    const scheduled = isHabitScheduledForDate(normalizedHabit, dateStr);
    const isFuture = dateStr > todayStr;
    const isToday = dateStr === todayStr;

    let status: CalendarDayStatus = 'unscheduled';
    if (isToday) {
      status = done ? 'today_done' : partial ? 'partial' : scheduled ? 'today_pending' : 'unscheduled';
    } else if (isFuture) {
      status = scheduled ? 'future_scheduled' : 'unscheduled';
    } else if (done) {
      status = 'completed';
    } else if (partial) {
      status = 'partial';
    } else if (scheduled && dateStr >= startBound) {
      status = 'missed';
    }

    if (!isFuture && scheduled && (dateStr >= startBound || done)) {
      scheduledCount += 1;
      if (done) completedCount += 1;
      else if (!isToday) missedCount += 1;
    }

    cells.push({
      dateStr,
      dayNum: day,
      inCurrentMonth: true,
      status,
      value: val,
      scheduled,
      isFuture,
      isToday,
    });
  }

  const trailing = (7 - (cells.length % 7)) % 7;
  for (let t = 1; t <= trailing; t++) {
    const dt = new Date(year, monthIndex + 1, t);
    const dateStr = formatDateKey(dt);
    cells.push({
      dateStr,
      dayNum: dt.getDate(),
      inCurrentMonth: false,
      status: 'unscheduled',
      value: 0,
      scheduled: false,
      isFuture: dateStr > todayStr,
      isToday: dateStr === todayStr,
    });
  }

  return {
    year,
    monthIndex,
    label,
    cells,
    scheduledCount,
    completedCount,
    missedCount,
    rate: scheduledCount > 0 ? Math.round((completedCount / scheduledCount) * 100) : 0,
  };
}

export interface AggregateCalendarCell {
  dateStr: string;
  dayNum: number;
  inCurrentMonth: boolean;
  scheduledCount: number;
  completedCount: number;
  isToday: boolean;
  isFuture: boolean;
  status: 'all_done' | 'partial' | 'missed' | 'today_pending' | 'future_scheduled' | 'unscheduled';
}

export interface AggregateMonthCalendar {
  year: number;
  monthIndex: number;
  label: string;
  cells: AggregateCalendarCell[];
  totalScheduled: number;
  totalCompleted: number;
  rate: number;
}

export function getAggregateMonthCalendar(
  habits: Habit[],
  year: number,
  monthIndex: number,
  todayStr: string = getTodayStr()
): AggregateMonthCalendar {
  const active = habits.filter((h) => !h.archived);
  const firstDay = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const leadingBlanks = firstDay.getDay();
  const label = firstDay.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const bounds = new Map(active.map((h) => [h.id, getHabitStartBound(h, todayStr)]));

  const cells: AggregateCalendarCell[] = [];
  for (let b = leadingBlanks - 1; b >= 0; b--) {
    const dt = new Date(year, monthIndex, -b);
    const dateStr = formatDateKey(dt);
    cells.push({
      dateStr,
      dayNum: dt.getDate(),
      inCurrentMonth: false,
      scheduledCount: 0,
      completedCount: 0,
      isToday: dateStr === todayStr,
      isFuture: dateStr > todayStr,
      status: 'unscheduled',
    });
  }

  let totalScheduled = 0;
  let totalCompleted = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, monthIndex, day);
    const dateStr = formatDateKey(dt);
    const isToday = dateStr === todayStr;
    const isFuture = dateStr > todayStr;

    let scheduledCount = 0;
    let completedCount = 0;
    let anyHistoricalActive = false;

    for (const h of active) {
      const startBound = bounds.get(h.id) ?? todayStr;
      const done = isHabitCompletedOnDate(h, dateStr);
      const sched = isHabitScheduledForDate(h, dateStr);

      if (isFuture) {
        if (sched) scheduledCount += 1;
      } else {
        if (dateStr >= startBound || done) {
          if (sched) {
            scheduledCount += 1;
            anyHistoricalActive = true;
            if (done) completedCount += 1;
          } else if (done) {
            completedCount += 1;
          }
        }
      }
    }

    if (!isFuture) {
      totalScheduled += scheduledCount;
      totalCompleted += Math.min(scheduledCount, completedCount);
    }

    let status: AggregateCalendarCell['status'] = 'unscheduled';
    if (isFuture) {
      status = scheduledCount > 0 ? 'future_scheduled' : 'unscheduled';
    } else if (isToday) {
      status =
        scheduledCount === 0
          ? completedCount > 0
            ? 'all_done'
            : 'unscheduled'
          : completedCount >= scheduledCount
            ? 'all_done'
            : completedCount > 0
              ? 'partial'
              : 'today_pending';
    } else if (anyHistoricalActive) {
      status =
        completedCount >= scheduledCount
          ? 'all_done'
          : completedCount > 0
            ? 'partial'
            : 'missed';
    }

    cells.push({
      dateStr,
      dayNum: day,
      inCurrentMonth: true,
      scheduledCount,
      completedCount,
      isToday,
      isFuture,
      status,
    });
  }

  const trailing = (7 - (cells.length % 7)) % 7;
  for (let t = 1; t <= trailing; t++) {
    const dt = new Date(year, monthIndex + 1, t);
    const dateStr = formatDateKey(dt);
    cells.push({
      dateStr,
      dayNum: dt.getDate(),
      inCurrentMonth: false,
      scheduledCount: 0,
      completedCount: 0,
      isToday: dateStr === todayStr,
      isFuture: dateStr > todayStr,
      status: 'unscheduled',
    });
  }

  return {
    year,
    monthIndex,
    label,
    cells,
    totalScheduled,
    totalCompleted,
    rate: totalScheduled > 0 ? Math.round((totalCompleted / totalScheduled) * 100) : 0,
  };
}

export interface HabitDashboardInsights {
  activeCount: number;
  totalCompletedHabitDays: number;
  weeklyConsistencyPct: number;
  previousWeekConsistencyPct: number | null;
  weeklyDeltaPct: number | null;
  mostConsistentHabit: { habit: Habit; rate: number; scheduled: number } | null;
  highestStreakHabit: { habit: Habit; streak: number; unit: 'd' | 'w' } | null;
  mostCompletedHabit: { habit: Habit; totalDays: number } | null;
  bestDayOfWeek: { dayName: string; rate: number; sampleCount: number } | null;
}

/**
 * Strictly factual insights computed from real stored logs.
 * Returns null for metrics lacking sufficient history rather than inventing numbers.
 */
export function getHabitDashboardInsights(
  habits: Habit[],
  todayStr: string = getTodayStr()
): HabitDashboardInsights {
  const active = habits.filter((h) => !h.archived);
  const last7 = getLastNDays(7, todayStr);
  const prev7 = getLastNDays(7, addDays(todayStr, -7));

  let totalCompletedHabitDays = 0;
  let last7Scheduled = 0;
  let last7Completed = 0;
  let prev7Scheduled = 0;
  let prev7Completed = 0;

  let mostConsistentHabit: HabitDashboardInsights['mostConsistentHabit'] = null;
  let highestStreakHabit: HabitDashboardInsights['highestStreakHabit'] = null;
  let mostCompletedHabit: HabitDashboardInsights['mostCompletedHabit'] = null;

  const weekdayBuckets = Array.from({ length: 7 }, () => ({ scheduled: 0, completed: 0 }));

  for (const habit of active) {
    const totalDays = getHabitTotalCompletedDays(habit, todayStr);
    totalCompletedHabitDays += totalDays;

    if (totalDays > 0 && (!mostCompletedHabit || totalDays > mostCompletedHabit.totalDays)) {
      mostCompletedHabit = { habit, totalDays };
    }

    const curWeek = computeStatsForWindow(habit, last7, todayStr);
    last7Scheduled += curWeek.scheduled;
    last7Completed += curWeek.completed;

    const priorWeek = computeStatsForWindow(habit, prev7, todayStr);
    prev7Scheduled += priorWeek.scheduled;
    prev7Completed += priorWeek.completed;

    const overall = getHabitOverallStats(habit, todayStr);
    if (
      overall.scheduled >= 3 &&
      (!mostConsistentHabit ||
        overall.rate > mostConsistentHabit.rate ||
        (overall.rate === mostConsistentHabit.rate && overall.scheduled > mostConsistentHabit.scheduled))
    ) {
      mostConsistentHabit = { habit, rate: overall.rate, scheduled: overall.scheduled };
    }

    const streak = getHabitCurrentStreak(habit, todayStr);
    const unit = getHabitStreakUnit(habit);
    const normalizedStreak = unit === 'w' ? streak * (habit.weeklyTarget ?? 1) : streak;
    const prevNormalized = highestStreakHabit
      ? highestStreakHabit.unit === 'w'
        ? highestStreakHabit.streak * (highestStreakHabit.habit.weeklyTarget ?? 1)
        : highestStreakHabit.streak
      : -1;
    if (streak > 0 && normalizedStreak > prevNormalized) {
      highestStreakHabit = { habit, streak, unit };
    }

    const startBound = getHabitStartBound(habit, todayStr);
    const last28 = getLastNDays(28, todayStr);
    for (const dStr of last28) {
      if (dStr < startBound || !isHabitScheduledForDate(habit, dStr)) continue;
      const dow = parseDateLocal(dStr).getDay();
      weekdayBuckets[dow].scheduled += 1;
      if (isHabitCompletedOnDate(habit, dStr)) weekdayBuckets[dow].completed += 1;
    }
  }

  const weeklyConsistencyPct =
    last7Scheduled > 0 ? Math.min(100, Math.round((last7Completed / last7Scheduled) * 100)) : 0;

  // Only report week-over-week change when the prior week had at least 3 scheduled slots
  const hasSufficientPrior = prev7Scheduled >= 3 && last7Scheduled >= 3;
  const previousWeekConsistencyPct = hasSufficientPrior
    ? Math.min(100, Math.round((prev7Completed / prev7Scheduled) * 100))
    : null;
  const weeklyDeltaPct =
    previousWeekConsistencyPct !== null ? weeklyConsistencyPct - previousWeekConsistencyPct : null;

  let bestDayOfWeek: HabitDashboardInsights['bestDayOfWeek'] = null;
  for (let dow = 0; dow < 7; dow++) {
    const b = weekdayBuckets[dow];
    if (b.scheduled < 2) continue;
    const rate = Math.round((b.completed / b.scheduled) * 100);
    if (
      rate > 0 &&
      (!bestDayOfWeek || rate > bestDayOfWeek.rate || (rate === bestDayOfWeek.rate && b.scheduled > bestDayOfWeek.sampleCount))
    ) {
      bestDayOfWeek = { dayName: WEEKDAY_FULL[dow], rate, sampleCount: b.scheduled };
    }
  }

  return {
    activeCount: active.length,
    totalCompletedHabitDays,
    weeklyConsistencyPct,
    previousWeekConsistencyPct,
    weeklyDeltaPct,
    mostConsistentHabit,
    highestStreakHabit,
    mostCompletedHabit,
    bestDayOfWeek,
  };
}

/**
 * Checks whether a habit reminder should fire right now, respecting archived state,
 * custom `reminderDays`, and falling back to the habit's own scheduled days.
 */
export function isHabitReminderDue(
  habit: Habit,
  dateStr: string,
  hhmm: string,
  dow: number
): boolean {
  if (habit.archived || !habit.reminderEnabled || !habit.reminderTime) return false;
  if (habit.reminderTime !== hhmm) return false;

  if (Array.isArray(habit.reminderDays) && habit.reminderDays.length > 0) {
    return habit.reminderDays.includes(dow);
  }
  return isHabitScheduledForDate(habit, dateStr);
}

export function formatReminderDaysLabel(habit: Habit): string {
  if (!habit.reminderEnabled || !habit.reminderTime) return 'Off';
  if (Array.isArray(habit.reminderDays) && habit.reminderDays.length > 0) {
    if (habit.reminderDays.length === 7) return 'Every day';
    const sorted = habit.reminderDays.slice().sort((a, b) => a - b);
    if (sorted.length === 5 && sorted.join(',') === '1,2,3,4,5') return 'Weekdays';
    return sorted.map((d) => WEEKDAY_SHORT[d] ?? '').filter(Boolean).join(', ');
  }
  if (habit.schedule === 'daily') return 'Every day';
  if (habit.schedule === 'weekdays') return 'Weekdays';
  if (Array.isArray(habit.schedule) && habit.schedule.length > 0) {
    return habit.schedule
      .slice()
      .sort((a, b) => a - b)
      .map((d) => WEEKDAY_SHORT[d] ?? '')
      .filter(Boolean)
      .join(', ');
  }
  return 'Scheduled days';
}
