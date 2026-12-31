import type { ExamCountdown, FocusSession, Habit, Note, Task } from './types';

export function getTodayStr(): string {
  return formatDateKey(new Date());
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatDateKey(dt);
}

export function daysBetween(fromStr: string, toStr: string): number {
  const [fy, fm, fd] = fromStr.split('-').map(Number);
  const [ty, tm, td] = toStr.split('-').map(Number);
  const a = new Date(fy, fm - 1, fd).getTime();
  const b = new Date(ty, tm - 1, td).getTime();
  return Math.round((b - a) / 86400000);
}

export function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatReadableDate(dateStr?: string): string {
  const dt = dateStr
    ? (() => {
        const [y, m, d] = dateStr.split('-').map(Number);
        return new Date(y, m - 1, d);
      })()
    : new Date();
  return dt.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDurationCompact(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  if (rounded < 60) return `${rounded}m`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatTimerClock(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function generateId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function formatTimeDisplay(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function taskOccursOnDate(task: Task, dateStr: string): boolean {
  if (task.repeatExceptions && task.repeatExceptions.includes(dateStr)) return false;
  if (task.date === dateStr) return true;
  if (task.date > dateStr) return false;
  if (task.repeat === 'daily') return true;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dayOfWeek = new Date(y, m - 1, d).getDay();
  if (task.repeat === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
  if (task.repeat === 'weekly') {
    const [sy, sm, sd] = task.date.split('-').map(Number);
    return dayOfWeek === new Date(sy, sm - 1, sd).getDay();
  }
  if (task.repeat === 'custom' && Array.isArray(task.customDays) && task.customDays.length > 0) {
    return task.customDays.includes(dayOfWeek);
  }
  return false;
}

export function getOverlappingTaskIds(tasks: Task[]): Set<string> {
  const scheduled = tasks
    .filter((t) => Boolean(t.time))
    .map((t) => {
      const start = timeToMinutes(t.time!);
      const end = t.endTime ? Math.max(start + 15, timeToMinutes(t.endTime)) : start + (t.plannedMinutes ?? 60);
      return { id: t.id, start, end };
    });

  const overlaps = new Set<string>();
  for (let i = 0; i < scheduled.length; i++) {
    for (let j = i + 1; j < scheduled.length; j++) {
      if (scheduled[i].start < scheduled[j].end && scheduled[j].start < scheduled[i].end) {
        overlaps.add(scheduled[i].id);
        overlaps.add(scheduled[j].id);
      }
    }
  }
  return overlaps;
}

export function isHabitScheduledForDate(habit: Habit, dateStr: string): boolean {
  if (habit.archived) return false;
  if (habit.scheduleType === 'weekly' && habit.weeklyTarget && habit.weeklyTarget > 0) return true;
  if (habit.schedule === 'daily') return true;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  if (habit.schedule === 'weekdays') return dow >= 1 && dow <= 5;
  return habit.schedule.includes(dow);
}

export function getHabitScheduleLabel(habit: Habit): string {
  if (habit.scheduleType === 'weekly' && habit.weeklyTarget) {
    return `${habit.weeklyTarget}× / week`;
  }
  if (habit.schedule === 'daily') return 'Every day';
  if (habit.schedule === 'weekdays') return 'Weekdays';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  if (!Array.isArray(habit.schedule) || habit.schedule.length === 0) return 'Every day';
  return habit.schedule
    .slice()
    .sort((a, b) => a - b)
    .map((d) => days[d] ?? '')
    .filter(Boolean)
    .join(', ');
}

export function getHabitStreak(habit: Habit, referenceDate: string): number {
  let streak = 0;
  let cursor = referenceDate;
  if (isHabitScheduledForDate(habit, cursor) && (habit.logs[cursor] ?? 0) < habit.targetValue) {
    cursor = addDays(cursor, -1);
  }
  for (let i = 0; i < 365; i++) {
    if (habit.scheduleType === 'weekly' && habit.weeklyTarget) {
      if ((habit.logs[cursor] ?? 0) >= habit.targetValue) {
        streak += 1;
        cursor = addDays(cursor, -1);
        continue;
      }
      if (streak === 0 && i === 0) {
        cursor = addDays(cursor, -1);
        continue;
      }
      break;
    }
    if (!isHabitScheduledForDate(habit, cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if ((habit.logs[cursor] ?? 0) >= habit.targetValue) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

export function getHabitBestStreak(habit: Habit, referenceDate: string): number {
  const logDates = Object.keys(habit.logs).filter((d) => (habit.logs[d] ?? 0) >= habit.targetValue);
  if (logDates.length === 0) return 0;
  logDates.sort();
  let best = 0;
  let current = 0;
  const start = logDates[0];
  const end = referenceDate >= logDates[logDates.length - 1] ? referenceDate : logDates[logDates.length - 1];
  const span = Math.min(730, Math.max(0, daysBetween(start, end)) + 1);
  for (let i = 0; i < span; i++) {
    const dStr = addDays(start, i);
    const completed = (habit.logs[dStr] ?? 0) >= habit.targetValue;
    if (completed) {
      current += 1;
      if (current > best) best = current;
    } else if (isHabitScheduledForDate({ ...habit, archived: false }, dStr) && habit.scheduleType !== 'weekly') {
      current = 0;
    } else if (habit.scheduleType === 'weekly') {
      current = 0;
    }
  }
  return best;
}

export function getHabitCompletionRate(habit: Habit, days = 30, referenceDate = getTodayStr()): number {
  const windowDates = getLastNDays(days, referenceDate);
  const earliestLog = Object.keys(habit.logs).sort()[0];
  const createdKey = habit.createdAt ? formatDateKey(new Date(habit.createdAt)) : undefined;
  const startBound = earliestLog && createdKey
    ? earliestLog < createdKey ? earliestLog : createdKey
    : earliestLog || createdKey || referenceDate;

  let scheduled = 0;
  let completed = 0;
  for (const dStr of windowDates) {
    if (dStr < startBound && (habit.logs[dStr] ?? 0) === 0) continue;
    if (!isHabitScheduledForDate({ ...habit, archived: false }, dStr)) continue;
    scheduled += 1;
    if ((habit.logs[dStr] ?? 0) >= habit.targetValue) completed += 1;
  }
  if (scheduled === 0) return 0;
  return Math.round((completed / scheduled) * 100);
}

// Focus streak counting days meeting target, allowing 1 rest day per calendar week
export function computeFocusStreak(
  sessions: FocusSession[],
  dailyTargetMinutes: number,
  allowWeeklyRestDay: boolean,
  todayStr = getTodayStr()
): { streak: number; restDayUsedThisWeek: boolean } {
  const byDate = new Map<string, number>();
  for (const s of sessions) {
    if (s.durationMinutes < 1) continue;
    byDate.set(s.date, (byDate.get(s.date) ?? 0) + s.durationMinutes);
  }

  const getWeekKey = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const startOfYear = new Date(y, 0, 1);
    const weekNum = Math.ceil(((dt.getTime() - startOfYear.getTime()) / 86400000 + startOfYear.getDay() + 1) / 7);
    return `${y}-W${weekNum}`;
  };

  let streak = 0;
  const restUsedByWeek = new Map<string, boolean>();
  let cursor = todayStr;

  // If today hasn't met target yet, check starting from yesterday without counting today as missed
  if ((byDate.get(cursor) ?? 0) < dailyTargetMinutes) {
    cursor = addDays(cursor, -1);
  }

  for (let i = 0; i < 365; i++) {
    const mins = byDate.get(cursor) ?? 0;
    const wk = getWeekKey(cursor);
    if (mins >= dailyTargetMinutes) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else if (allowWeeklyRestDay && !restUsedByWeek.get(wk)) {
      restUsedByWeek.set(wk, true);
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  return {
    streak,
    restDayUsedThisWeek: Boolean(restUsedByWeek.get(getWeekKey(todayStr))),
  };
}

export function getNextExam(exams: ExamCountdown[], todayStr = getTodayStr()): { exam: ExamCountdown; daysLeft: number } | null {
  const upcoming = exams
    .filter((e) => e.date >= todayStr)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (upcoming.length === 0) return null;
  return { exam: upcoming[0], daysLeft: daysBetween(todayStr, upcoming[0].date) };
}

export function extractWikiLinks(content: string): string[] {
  const matches = new Set<string>();
  const regex = /\[\[([^\[\]]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null) {
    const target = m[1].trim();
    if (target) matches.add(target);
  }
  return Array.from(matches);
}

export function getBacklinksForNote(note: Note, allNotes: Note[]): Note[] {
  const targetTitle = note.title.trim().toLowerCase();
  if (!targetTitle) return [];
  return allNotes.filter((other) => {
    if (other.id === note.id) return false;
    return extractWikiLinks(other.content).some((lnk) => lnk.toLowerCase() === targetTitle);
  });
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function priorityLabel(priority: 1 | 2 | 3): string {
  if (priority === 1) return 'High';
  if (priority === 2) return 'Medium';
  return 'Low';
}

export function getLastNDays(count: number, endDateStr = getTodayStr()): string[] {
  const list: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    list.push(addDays(endDateStr, -i));
  }
  return list;
}

export function createId(prefix?: string): string {
  return prefix ? `${prefix}-${generateId()}` : generateId();
}

export function formatDuration(totalMinutes: number): string {
  return formatDurationCompact(totalMinutes);
}

export function formatTime12h(hhmm: string): string {
  return formatTimeDisplay(hhmm);
}
