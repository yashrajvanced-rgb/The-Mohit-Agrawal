import type {
  ExamCountdown,
  FocusSession,
  Habit,
  Note,
  QuizAttempt,
  QuizQuestion,
  RevisionItem,
  Subject,
  Task,
} from '../types';
import {
  addDays,
  daysBetween,
  extractWikiLinks,
  formatDurationCompact,
  formatTimeDisplay,
  generateId,
  getHabitStreak,
  getLastNDays,
  isHabitScheduledForDate,
  taskOccursOnDate,
  timeToMinutes,
} from '../utils';

export const DEFAULT_REVISION_INTERVALS = [1, 3, 7, 14, 30];

export type RevisionRating = 'hard' | 'good' | 'easy';

export interface DueRevisionsResult {
  overdue: RevisionItem[];
  dueToday: RevisionItem[];
  upcoming: RevisionItem[];
  dueCount: number;
}

export interface RevisionCompletionResult {
  item: RevisionItem;
  duplicatePrevented: boolean;
  intervalUsed: number;
}

export interface SuggestedBlock {
  id: string;
  sourceType: 'task' | 'revision';
  sourceId: string;
  title: string;
  subjectId?: string;
  priority: 1 | 2 | 3;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  durationMinutes: number;
  selected: boolean;
  reason: string;
  score: number;
  isExistingSlot?: boolean;
}

export interface SmartPlanResult {
  blocks: SuggestedBlock[];
  totalPlannedMinutes: number;
  availableMinutes: number;
  unscheduledCount: number;
  conflictsAvoided: number;
  summary: string;
}

export interface HabitInsightItem {
  habit: Habit;
  weeklyPct: number;
  previousWeeklyPct: number;
  monthlyPct: number;
  weeklyScheduled: number;
  weeklyCompleted: number;
  monthlyScheduled: number;
  monthlyCompleted: number;
  trend: 'up' | 'steady' | 'down' | 'insufficient';
  streak: number;
  missedDates: string[]; // YYYY-MM-DD in last 7 days
  suggestion: string;
}

export interface HabitIntelligenceResult {
  hasData: boolean;
  overallWeeklyPct: number;
  overallMonthlyPct: number;
  overallTrend: 'up' | 'steady' | 'down' | 'insufficient';
  missedThisWeekCount: number;
  items: HabitInsightItem[];
  suggestions: string[];
}

export interface FocusSubjectStat {
  subjectId: string;
  name: string;
  color: string;
  minutes: number;
  sessions: number;
  sharePct: number;
}

export interface FocusDayPattern {
  dayIndex: number; // 0=Sun..6=Sat
  label: string;
  minutes: number;
  sessions: number;
}

export interface FocusIntelligenceResult {
  hasData: boolean;
  totalMinutes: number;
  last7DaysMinutes: number;
  sessionCount: number;
  avgSessionMinutes: number;
  completionRatePct: number;
  bySubject: FocusSubjectStat[];
  byDayOfWeek: FocusDayPattern[];
  peakHourWindow: string | null; // e.g. "09:00 – 11:00"
  peakDayLabel: string | null;
  recentSessions: FocusSession[];
  suggestions: string[];
}

export interface NoteSearchResult {
  note: Note;
  score: number;
  snippet: string;
  matchedFields: ('title' | 'tag' | 'subject' | 'content')[];
}

export interface RelatedNoteResult {
  note: Note;
  score: number;
  reasons: string[];
}

export interface ExtractedQuestion {
  id: string;
  prompt: string;
  suggestedAnswer: string;
  sourceLine: number;
}

export interface GradedQuestionResult {
  questionId: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
}

export interface QuizGradeResult {
  attempt: QuizAttempt;
  scorePct: number;
  results: GradedQuestionResult[];
}

export interface TodayIntelligenceSummary {
  recommendation: string;
  priorityTask: Task | null;
  dueRevisionsCount: number;
  overdueRevisionsCount: number;
  habitInsight: string;
  focusInsight: string;
  hasRealInsights: boolean;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'about', 'into',
  'have', 'will', 'what', 'when', 'where', 'which', 'their', 'there', 'been',
  'more', 'some', 'such', 'only', 'also', 'than', 'then', 'they', 'them',
  'very', 'just', 'like', 'note', 'notes', 'study', 'chapter', 'unit', 'page',
  'are', 'was', 'were', 'not', 'but', 'can', 'how', 'why', 'who', 'did',
]);

function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function tokenizeKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
    )
  );
}

// =============================================================================
// 1. REVISION INTELLIGENCE (Transparent configurable spaced repetition)
// =============================================================================

export function parseIntervalsInput(raw: string): number[] {
  const parsed = raw
    .split(/[,\s]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365)
    .map((n) => Math.round(n));
  const uniqueSorted = Array.from(new Set(parsed)).sort((a, b) => a - b);
  return uniqueSorted.length > 0 ? uniqueSorted : [...DEFAULT_REVISION_INTERVALS];
}

export function createRevisionItem(params: {
  id?: string;
  title: string;
  subjectId?: string;
  noteId?: string;
  intervals?: number[];
  startDate: string; // YYYY-MM-DD
  dueImmediately?: boolean;
  reminderTime?: string;
  reminderEnabled?: boolean;
  now?: number;
}): RevisionItem {
  const intervals =
    params.intervals && params.intervals.length > 0
      ? [...params.intervals].filter((n) => n >= 1).map((n) => Math.round(n)).sort((a, b) => a - b)
      : [...DEFAULT_REVISION_INTERVALS];
  const safeIntervals = intervals.length > 0 ? intervals : [...DEFAULT_REVISION_INTERVALS];
  const nextReviewDate = params.dueImmediately
    ? params.startDate
    : addDays(params.startDate, safeIntervals[0]);

  return {
    id: params.id ?? generateId(),
    title: params.title.trim(),
    subjectId: params.subjectId || undefined,
    noteId: params.noteId || undefined,
    intervals: safeIntervals,
    stage: 0,
    nextReviewDate,
    reminderTime: params.reminderTime || undefined,
    reminderEnabled: Boolean(params.reminderEnabled && params.reminderTime),
    history: [],
    createdAt: params.now ?? Date.now(),
  };
}

export function getDueRevisions(revisions: RevisionItem[], todayStr: string): DueRevisionsResult {
  const overdue: RevisionItem[] = [];
  const dueToday: RevisionItem[] = [];
  const upcoming: RevisionItem[] = [];

  for (const item of revisions) {
    if (item.nextReviewDate < todayStr) overdue.push(item);
    else if (item.nextReviewDate === todayStr) dueToday.push(item);
    else upcoming.push(item);
  }

  overdue.sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  dueToday.sort((a, b) => a.title.localeCompare(b.title));
  upcoming.sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));

  return {
    overdue,
    dueToday,
    upcoming,
    dueCount: overdue.length + dueToday.length,
  };
}

export function computeNextRevisionState(
  item: RevisionItem,
  rating: RevisionRating,
  dateStr: string
): { nextStage: number; intervalDays: number; nextReviewDate: string } {
  const intervals =
    item.intervals.length > 0 ? item.intervals : DEFAULT_REVISION_INTERVALS;
  const maxStage = intervals.length - 1;
  const currentStage = Math.max(0, Math.min(maxStage, item.stage));

  let nextStage = currentStage;
  let intervalDays = intervals[currentStage];

  if (rating === 'hard') {
    // Transparent rule: Hard resets back to stage 0 (earliest interval) to reinforce recall
    nextStage = 0;
    intervalDays = intervals[0];
  } else if (rating === 'good') {
    // Good uses the current stage interval and advances one stage
    intervalDays = intervals[currentStage];
    nextStage = Math.min(maxStage, currentStage + 1);
  } else {
    // Easy jumps two stages forward (clamped to max stage) and uses that interval
    const targetStage = Math.min(maxStage, currentStage + 1);
    intervalDays = intervals[targetStage];
    nextStage = Math.min(maxStage, targetStage + 1);
  }

  return {
    nextStage,
    intervalDays,
    nextReviewDate: addDays(dateStr, intervalDays),
  };
}

export function completeRevision(
  item: RevisionItem,
  rating: RevisionRating,
  dateStr: string
): RevisionCompletionResult {
  // Duplicate-completion prevention: never record two entries for the same item on the same date
  const alreadyCompletedToday = item.history.some((entry) => entry.date === dateStr);
  if (alreadyCompletedToday) {
    return {
      item,
      duplicatePrevented: true,
      intervalUsed: 0,
    };
  }

  const { nextStage, intervalDays, nextReviewDate } = computeNextRevisionState(item, rating, dateStr);

  const updated: RevisionItem = {
    ...item,
    stage: nextStage,
    nextReviewDate,
    history: [
      ...item.history,
      {
        date: dateStr,
        rating,
        intervalUsed: intervalDays,
      },
    ],
  };

  return {
    item: updated,
    duplicatePrevented: false,
    intervalUsed: intervalDays,
  };
}

export function rescheduleRevision(item: RevisionItem, newDateStr: string): RevisionItem {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newDateStr)) return item;
  return {
    ...item,
    nextReviewDate: newDateStr,
  };
}

// =============================================================================
// 2. SMART DAILY PLANNER (Deterministic, editable, never mutates inputs)
// =============================================================================

interface OccupiedRange {
  start: number;
  end: number;
}

function findNextFreeSlot(
  earliestStart: number,
  duration: number,
  occupied: OccupiedRange[],
  dayEnd: number
): { start: number; end: number; conflictsAvoided: number } | null {
  let cursor = earliestStart;
  let conflictsAvoided = 0;

  while (cursor + duration <= dayEnd) {
    const conflict = occupied.find((r) => cursor < r.end && cursor + duration > r.start);
    if (!conflict) {
      return { start: cursor, end: cursor + duration, conflictsAvoided };
    }
    conflictsAvoided += 1;
    // Leave a 10-minute breather between existing scheduled blocks and newly suggested ones
    cursor = conflict.end + 10;
  }
  return null;
}

export function buildSmartDailyPlan(params: {
  tasks: Task[];
  revisions: RevisionItem[];
  exams: ExamCountdown[];
  subjects?: Subject[];
  availableMinutes: number;
  startHour: number;
  todayStr: string;
}): SmartPlanResult {
  const { tasks, revisions, exams, availableMinutes, startHour, todayStr } = params;
  const clampedAvailable = Math.max(30, Math.min(720, Math.round(availableMinutes)));
  const clampedStartHour = Math.max(5, Math.min(22, Math.round(startHour)));
  const dayStartMin = clampedStartHour * 60;
  const dayEndMin = 23 * 60;

  // Map nearest upcoming exam date per subject
  const nearestExamBySubject = new Map<string, number>();
  for (const exam of exams) {
    if (!exam.subjectId || exam.date < todayStr) continue;
    const days = daysBetween(todayStr, exam.date);
    const prev = nearestExamBySubject.get(exam.subjectId);
    if (prev === undefined || days < prev) nearestExamBySubject.set(exam.subjectId, days);
  }

  // Reserve existing scheduled tasks on todayStr so we never double-book them
  const occupied: OccupiedRange[] = [];
  for (const task of tasks) {
    if (task.done) continue;
    if (!taskOccursOnDate(task, todayStr) || !task.time) continue;
    const start = timeToMinutes(task.time);
    const end = task.endTime
      ? Math.max(start + 15, timeToMinutes(task.endTime))
      : start + (task.plannedMinutes ?? 45);
    occupied.push({ start, end });
  }
  occupied.sort((a, b) => a.start - b.start);

  interface Candidate {
    sourceType: 'task' | 'revision';
    sourceId: string;
    title: string;
    subjectId?: string;
    priority: 1 | 2 | 3;
    durationMinutes: number;
    score: number;
    reason: string;
    existingStart?: string;
    existingEnd?: string;
  }

  const candidates: Candidate[] = [];

  for (const task of tasks) {
    if (task.done) continue;
    const occursToday = taskOccursOnDate(task, todayStr);
    const isOverdue = task.date < todayStr && task.repeat === 'none';
    if (!occursToday && !isOverdue) continue;

    // Skip already-timed today tasks from re-scheduling; they're already locked in the calendar
    if (occursToday && task.time) continue;

    let score = task.priority === 1 ? 100 : task.priority === 2 ? 60 : 30;
    const reasons: string[] = [];

    if (task.priority === 1) reasons.push('High priority');
    else if (task.priority === 2) reasons.push('Medium priority');
    else reasons.push('Low priority');

    if (isOverdue) {
      const overdueDays = daysBetween(task.date, todayStr);
      score += 40 + Math.min(20, overdueDays * 4);
      reasons.push(`Overdue ${overdueDays}d`);
    } else {
      score += 20;
      reasons.push('Due today');
    }

    if (task.subjectId && nearestExamBySubject.has(task.subjectId)) {
      const daysToExam = nearestExamBySubject.get(task.subjectId)!;
      if (daysToExam <= 7) {
        score += 45;
        reasons.push(`Exam in ${daysToExam}d`);
      } else if (daysToExam <= 14) {
        score += 30;
        reasons.push(`Exam in ${daysToExam}d`);
      } else if (daysToExam <= 30) {
        score += 15;
        reasons.push(`Exam in ${daysToExam}d`);
      }
    }

    const dur = Math.max(15, Math.min(120, Math.round(task.plannedMinutes ?? 45)));
    candidates.push({
      sourceType: 'task',
      sourceId: task.id,
      title: task.title,
      subjectId: task.subjectId,
      priority: task.priority,
      durationMinutes: dur,
      score,
      reason: reasons.join(' · '),
    });
  }

  const dueRevs = getDueRevisions(revisions, todayStr);
  for (const rev of [...dueRevs.overdue, ...dueRevs.dueToday]) {
    const isOverdue = rev.nextReviewDate < todayStr;
    let score = 75;
    const reasons = ['Spaced revision due'];
    if (isOverdue) {
      const late = daysBetween(rev.nextReviewDate, todayStr);
      score += 25 + Math.min(15, late * 3);
      reasons.push(`Overdue ${late}d`);
    }
    if (rev.subjectId && nearestExamBySubject.has(rev.subjectId)) {
      const daysToExam = nearestExamBySubject.get(rev.subjectId)!;
      if (daysToExam <= 14) {
        score += 25;
        reasons.push(`Exam in ${daysToExam}d`);
      }
    }
    candidates.push({
      sourceType: 'revision',
      sourceId: rev.id,
      title: `Revise: ${rev.title}`,
      subjectId: rev.subjectId,
      priority: isOverdue ? 1 : 2,
      durationMinutes: 25,
      score,
      reason: reasons.join(' · '),
    });
  }

  candidates.sort((a, b) => b.score - a.score || a.durationMinutes - b.durationMinutes);

  const blocks: SuggestedBlock[] = [];
  let remainingMinutes = clampedAvailable;
  let totalConflictsAvoided = 0;
  let cursor = dayStartMin;
  let unscheduledCount = 0;

  for (const cand of candidates) {
    if (cand.durationMinutes > remainingMinutes) {
      unscheduledCount += 1;
      continue;
    }

    const slot = findNextFreeSlot(cursor, cand.durationMinutes, occupied, dayEndMin);
    if (!slot) {
      unscheduledCount += 1;
      continue;
    }

    totalConflictsAvoided += slot.conflictsAvoided;
    occupied.push({ start: slot.start, end: slot.end });
    occupied.sort((a, b) => a.start - b.start);

    blocks.push({
      id: `sug-${cand.sourceType}-${cand.sourceId}`,
      sourceType: cand.sourceType,
      sourceId: cand.sourceId,
      title: cand.title,
      subjectId: cand.subjectId,
      priority: cand.priority,
      startTime: minutesToHHMM(slot.start),
      endTime: minutesToHHMM(slot.end),
      durationMinutes: cand.durationMinutes,
      selected: true,
      reason: cand.reason,
      score: cand.score,
    });

    remainingMinutes -= cand.durationMinutes;
    // Leave a short 10-min transition gap between suggested study blocks
    cursor = slot.end + 10;
  }

  const totalPlannedMinutes = blocks.reduce((sum, b) => sum + b.durationMinutes, 0);

  let summary = '';
  if (blocks.length === 0) {
    summary =
      candidates.length === 0
        ? 'No unscheduled tasks or due revisions found for today.'
        : 'Available study time is full or conflicts with existing scheduled blocks.';
  } else {
    summary = `Suggested ${blocks.length} study block${blocks.length === 1 ? '' : 's'} totaling ${formatDurationCompact(totalPlannedMinutes)} of ${formatDurationCompact(clampedAvailable)}.`;
    if (totalConflictsAvoided > 0) {
      summary += ` Worked around existing calendar blocks.`;
    }
    if (unscheduledCount > 0) {
      summary += ` ${unscheduledCount} item${unscheduledCount === 1 ? '' : 's'} left for later.`;
    }
  }

  return {
    blocks,
    totalPlannedMinutes,
    availableMinutes: clampedAvailable,
    unscheduledCount,
    conflictsAvoided: totalConflictsAvoided,
    summary,
  };
}

// =============================================================================
// 3. HABIT INTELLIGENCE (Strictly from real completion history)
// =============================================================================

export function analyzeHabits(habits: Habit[], todayStr: string): HabitIntelligenceResult {
  const active = habits.filter((h) => !h.archived);
  if (active.length === 0) {
    return {
      hasData: false,
      overallWeeklyPct: 0,
      overallMonthlyPct: 0,
      overallTrend: 'insufficient',
      missedThisWeekCount: 0,
      items: [],
      suggestions: [],
    };
  }

  const last7 = getLastNDays(7, todayStr);
  const prev7 = getLastNDays(7, addDays(todayStr, -7));
  const last30 = getLastNDays(30, todayStr);

  let totalWeeklySched = 0;
  let totalWeeklyDone = 0;
  let totalPrevWeeklySched = 0;
  let totalPrevWeeklyDone = 0;
  let totalMonthlySched = 0;
  let totalMonthlyDone = 0;
  let missedThisWeekCount = 0;

  const items: HabitInsightItem[] = [];

  for (const habit of active) {
    const earliestLog = Object.keys(habit.logs).sort()[0];
    const hasAnyLog = Boolean(earliestLog);

    let weeklyScheduled = 0;
    let weeklyCompleted = 0;
    const missedDates: string[] = [];
    for (const dStr of last7) {
      if (!isHabitScheduledForDate(habit, dStr)) continue;
      weeklyScheduled += 1;
      const done = (habit.logs[dStr] ?? 0) >= habit.targetValue;
      if (done) weeklyCompleted += 1;
      else if (dStr < todayStr) missedDates.push(dStr);
    }

    let prevWeeklyScheduled = 0;
    let prevWeeklyCompleted = 0;
    for (const dStr of prev7) {
      if (!isHabitScheduledForDate(habit, dStr)) continue;
      prevWeeklyScheduled += 1;
      if ((habit.logs[dStr] ?? 0) >= habit.targetValue) prevWeeklyCompleted += 1;
    }

    let monthlyScheduled = 0;
    let monthlyCompleted = 0;
    for (const dStr of last30) {
      if (!isHabitScheduledForDate(habit, dStr)) continue;
      monthlyScheduled += 1;
      if ((habit.logs[dStr] ?? 0) >= habit.targetValue) monthlyCompleted += 1;
    }

    const weeklyPct = weeklyScheduled > 0 ? Math.round((weeklyCompleted / weeklyScheduled) * 100) : 0;
    const previousWeeklyPct =
      prevWeeklyScheduled > 0 ? Math.round((prevWeeklyCompleted / prevWeeklyScheduled) * 100) : 0;
    const monthlyPct =
      monthlyScheduled > 0 ? Math.round((monthlyCompleted / monthlyScheduled) * 100) : 0;

    let trend: HabitInsightItem['trend'] = 'insufficient';
    if (prevWeeklyCompleted > 0 || (earliestLog && earliestLog <= prev7[prev7.length - 1])) {
      const diff = weeklyPct - previousWeeklyPct;
      if (diff >= 10) trend = 'up';
      else if (diff <= -10) trend = 'down';
      else trend = 'steady';
    }

    const streak = getHabitStreak(habit, todayStr);
    let suggestion = '';
    if (!hasAnyLog) {
      suggestion = `Log your first entry for "${habit.title}" to start building real history.`;
    } else if (weeklyPct >= 85) {
      suggestion = `Strong week (${weeklyPct}%). Keep the current target steady.`;
    } else if (missedDates.length >= 3) {
      const weekdayCounts = new Map<number, number>();
      for (const md of missedDates) {
        const dow = getDayOfWeek(md);
        weekdayCounts.set(dow, (weekdayCounts.get(dow) ?? 0) + 1);
      }
      const worstDow = Array.from(weekdayCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
      const dayNames = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
      suggestion = `Missed ${missedDates.length} scheduled days this week (often ${dayNames[worstDow ?? 0]}). Consider lowering the target or adding a reminder.`;
    } else if (trend === 'down') {
      suggestion = `Down from ${previousWeeklyPct}% to ${weeklyPct}% this week. Pair "${habit.title}" with an existing daily block.`;
    } else if (weeklyPct > 0) {
      suggestion = `At ${weeklyPct}% this week with a ${streak}d streak. One consistent session tomorrow keeps momentum.`;
    } else {
      suggestion = `No completions logged in the past 7 days. Start with a smaller step today.`;
    }

    totalWeeklySched += weeklyScheduled;
    totalWeeklyDone += weeklyCompleted;
    totalPrevWeeklySched += prevWeeklyScheduled;
    totalPrevWeeklyDone += prevWeeklyCompleted;
    totalMonthlySched += monthlyScheduled;
    totalMonthlyDone += monthlyCompleted;
    missedThisWeekCount += missedDates.length;

    items.push({
      habit,
      weeklyPct,
      previousWeeklyPct,
      monthlyPct,
      weeklyScheduled,
      weeklyCompleted,
      monthlyScheduled,
      monthlyCompleted,
      trend,
      streak,
      missedDates,
      suggestion,
    });
  }

  const hasAnyLogsAtAll = active.some((h) => Object.keys(h.logs).some((d) => (h.logs[d] ?? 0) > 0));
  const overallWeeklyPct = totalWeeklySched > 0 ? Math.round((totalWeeklyDone / totalWeeklySched) * 100) : 0;
  const overallPrevWeeklyPct =
    totalPrevWeeklySched > 0 ? Math.round((totalPrevWeeklyDone / totalPrevWeeklySched) * 100) : 0;
  const overallMonthlyPct =
    totalMonthlySched > 0 ? Math.round((totalMonthlyDone / totalMonthlySched) * 100) : 0;

  let overallTrend: HabitIntelligenceResult['overallTrend'] = 'insufficient';
  if (totalPrevWeeklyDone > 0) {
    const diff = overallWeeklyPct - overallPrevWeeklyPct;
    if (diff >= 8) overallTrend = 'up';
    else if (diff <= -8) overallTrend = 'down';
    else overallTrend = 'steady';
  }

  const suggestions: string[] = [];
  if (hasAnyLogsAtAll) {
    const weakest = items
      .filter((i) => i.weeklyScheduled > 0)
      .sort((a, b) => a.weeklyPct - b.weeklyPct)[0];
    const strongest = items
      .filter((i) => i.weeklyCompleted > 0)
      .sort((a, b) => b.weeklyPct - a.weeklyPct)[0];
    if (strongest && strongest.weeklyPct >= 75) {
      suggestions.push(`Best consistency: "${strongest.habit.title}" at ${strongest.weeklyPct}% this week.`);
    }
    if (weakest && weakest.weeklyPct < 60 && (!strongest || weakest.habit.id !== strongest.habit.id)) {
      suggestions.push(
        `Focus area: "${weakest.habit.title}" is at ${weakest.weeklyPct}% (${weakest.missedDates.length} missed days this week).`
      );
    }
    if (missedThisWeekCount === 0 && overallWeeklyPct > 0) {
      suggestions.push('Zero missed scheduled days so far this week.');
    }
  } else {
    suggestions.push('Log at least one habit completion to unlock weekly trends and missed-day analysis.');
  }

  return {
    hasData: hasAnyLogsAtAll,
    overallWeeklyPct,
    overallMonthlyPct,
    overallTrend,
    missedThisWeekCount,
    items,
    suggestions,
  };
}

// =============================================================================
// 4. FOCUS INTELLIGENCE (Strictly from real recorded focus sessions)
// =============================================================================

export function analyzeFocus(
  sessions: FocusSession[],
  subjects: Subject[],
  dailyTargetMinutes: number,
  todayStr: string
): FocusIntelligenceResult {
  const valid = sessions.filter((s) => s.durationMinutes >= 1);
  if (valid.length === 0) {
    return {
      hasData: false,
      totalMinutes: 0,
      last7DaysMinutes: 0,
      sessionCount: 0,
      avgSessionMinutes: 0,
      completionRatePct: 0,
      bySubject: [],
      byDayOfWeek: [],
      peakHourWindow: null,
      peakDayLabel: null,
      recentSessions: [],
      suggestions: [],
    };
  }

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const last7Set = new Set(getLastNDays(7, todayStr));

  let totalMinutes = 0;
  let last7DaysMinutes = 0;
  let completedCount = 0;

  const subjectTotals = new Map<string, { name: string; color: string; minutes: number; sessions: number }>();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayTotals = Array.from({ length: 7 }, (_, i) => ({
    dayIndex: i,
    label: dayNames[i],
    minutes: 0,
    sessions: 0,
  }));
  const twoHourBuckets = new Array<number>(12).fill(0);

  for (const s of valid) {
    const mins = Math.round(s.durationMinutes);
    totalMinutes += mins;
    if (last7Set.has(s.date)) last7DaysMinutes += mins;
    if (s.completed) completedCount += 1;

    const subj = s.subjectId ? subjectMap.get(s.subjectId) : undefined;
    const key = subj ? subj.id : `tag:${s.tag || 'General'}`;
    const existing = subjectTotals.get(key) ?? {
      name: subj ? subj.name : s.tag || 'General',
      color: subj ? subj.accentColor : '#7664D8',
      minutes: 0,
      sessions: 0,
    };
    existing.minutes += mins;
    existing.sessions += 1;
    subjectTotals.set(key, existing);

    const dow = getDayOfWeek(s.date);
    dayTotals[dow].minutes += mins;
    dayTotals[dow].sessions += 1;

    if (s.startedAt) {
      const hr = new Date(s.startedAt).getHours();
      if (hr >= 0 && hr < 24) {
        twoHourBuckets[Math.floor(hr / 2)] += mins;
      }
    }
  }

  const bySubject: FocusSubjectStat[] = Array.from(subjectTotals.entries())
    .map(([subjectId, v]) => ({
      subjectId,
      name: v.name,
      color: v.color,
      minutes: v.minutes,
      sessions: v.sessions,
      sharePct: totalMinutes > 0 ? Math.round((v.minutes / totalMinutes) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const orderedDays = [1, 2, 3, 4, 5, 6, 0].map((idx) => dayTotals[idx]);
  const peakDay = orderedDays.slice().sort((a, b) => b.minutes - a.minutes)[0];
  const peakDayLabel = peakDay && peakDay.minutes > 0 ? peakDay.label : null;

  let bestBucketIdx = -1;
  let bestBucketMins = 0;
  twoHourBuckets.forEach((m, idx) => {
    if (m > bestBucketMins) {
      bestBucketMins = m;
      bestBucketIdx = idx;
    }
  });
  const peakHourWindow =
    bestBucketIdx >= 0
      ? `${formatTimeDisplay(`${String(bestBucketIdx * 2).padStart(2, '0')}:00`)} – ${formatTimeDisplay(`${String((bestBucketIdx * 2 + 2) % 24).padStart(2, '0')}:00`)}`
      : null;

  const avgSessionMinutes = Math.round(totalMinutes / valid.length);
  const completionRatePct = Math.round((completedCount / valid.length) * 100);

  const recentSessions = valid
    .slice()
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(0, 8);

  const suggestions: string[] = [];
  if (peakHourWindow) {
    suggestions.push(`Most of your recorded focus happens during ${peakHourWindow}. Protect that window for hard subjects.`);
  }
  if (avgSessionMinutes < 20) {
    suggestions.push(`Average session is ${avgSessionMinutes}m. Try grouping two 25m Pomodoro blocks for deeper work.`);
  } else if (avgSessionMinutes >= 65) {
    suggestions.push(`Average session is ${avgSessionMinutes}m. Adding a 5–10m break helps sustain recall.`);
  } else {
    suggestions.push(`Balanced session length (${avgSessionMinutes}m avg) with ${completionRatePct}% completed naturally.`);
  }

  const avgDailyLast7 = Math.round(last7DaysMinutes / 7);
  if (dailyTargetMinutes > 0 && avgDailyLast7 < dailyTargetMinutes) {
    suggestions.push(
      `Averaged ${formatDurationCompact(avgDailyLast7)}/day over the last 7 days vs ${formatDurationCompact(dailyTargetMinutes)} target.`
    );
  } else if (dailyTargetMinutes > 0 && avgDailyLast7 >= dailyTargetMinutes) {
    suggestions.push(
      `Averaging ${formatDurationCompact(avgDailyLast7)}/day — meeting your ${formatDurationCompact(dailyTargetMinutes)} daily goal.`
    );
  }

  if (bySubject.length >= 2 && bySubject[0].sharePct >= 65) {
    suggestions.push(
      `${bySubject[0].name} takes ${bySubject[0].sharePct}% of study time. Schedule a block for ${bySubject[bySubject.length - 1].name} if needed.`
    );
  }

  return {
    hasData: true,
    totalMinutes,
    last7DaysMinutes,
    sessionCount: valid.length,
    avgSessionMinutes,
    completionRatePct,
    bySubject,
    byDayOfWeek: orderedDays,
    peakHourWindow,
    peakDayLabel,
    recentSessions,
    suggestions,
  };
}

// =============================================================================
// 5. NOTES INTELLIGENCE (Weighted local search, related discovery, extraction)
// =============================================================================

export function searchNotesLocal(
  notes: Note[],
  subjects: Subject[],
  query: string
): NoteSearchResult[] {
  const activeNotes = notes.filter((n) => !n.trashedAt);
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return activeNotes
      .slice()
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
      .map((note) => ({
        note,
        score: note.pinned ? 1 : 0,
        snippet: note.content.trim().slice(0, 140),
        matchedFields: [],
      }));
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const subjectMap = new Map(subjects.map((s) => [s.id, s.name.toLowerCase()]));
  const results: NoteSearchResult[] = [];

  for (const note of activeNotes) {
    const titleLower = note.title.toLowerCase();
    const contentLower = note.content.toLowerCase();
    const tagsLower = note.tags.map((t) => t.toLowerCase());
    const subjLower = note.subjectId ? subjectMap.get(note.subjectId) ?? '' : '';

    let score = 0;
    const matchedFields = new Set<'title' | 'tag' | 'subject' | 'content'>();
    let allTokensMatched = true;

    for (const token of tokens) {
      let tokenMatched = false;
      if (titleLower === token) {
        score += 14;
        matchedFields.add('title');
        tokenMatched = true;
      } else if (titleLower.includes(token)) {
        score += 8;
        matchedFields.add('title');
        tokenMatched = true;
      }

      if (tagsLower.some((t) => t.includes(token))) {
        score += 6;
        matchedFields.add('tag');
        tokenMatched = true;
      }

      if (subjLower && subjLower.includes(token)) {
        score += 5;
        matchedFields.add('subject');
        tokenMatched = true;
      }

      if (contentLower.includes(token)) {
        const occurrences = Math.min(4, contentLower.split(token).length - 1);
        score += 2 * occurrences;
        matchedFields.add('content');
        tokenMatched = true;
      }

      if (!tokenMatched) allTokensMatched = false;
    }

    if (score === 0 || (!allTokensMatched && tokens.length > 1 && score < 6)) continue;
    if (note.pinned) score += 0.5;

    // Build snippet centered on first match in content
    let snippet = note.content.trim().slice(0, 140);
    const matchIdx = contentLower.indexOf(tokens[0]);
    if (matchIdx >= 0) {
      const start = Math.max(0, matchIdx - 45);
      const end = Math.min(note.content.length, matchIdx + 95);
      snippet = (start > 0 ? '…' : '') + note.content.slice(start, end).trim() + (end < note.content.length ? '…' : '');
    }

    results.push({
      note,
      score,
      snippet,
      matchedFields: Array.from(matchedFields),
    });
  }

  return results.sort((a, b) => b.score - a.score || b.note.updatedAt - a.note.updatedAt);
}

export function discoverRelatedNotes(targetNote: Note, allNotes: Note[]): RelatedNoteResult[] {
  const targetTitleLower = targetNote.title.trim().toLowerCase();
  const targetLinks = new Set(extractWikiLinks(targetNote.content).map((l) => l.toLowerCase()));
  const targetTags = new Set(targetNote.tags.map((t) => t.toLowerCase()));
  const targetKeywords = new Set(tokenizeKeywords(`${targetNote.title} ${targetNote.content}`));

  const results: RelatedNoteResult[] = [];

  for (const other of allNotes) {
    if (other.id === targetNote.id || other.trashedAt) continue;

    let score = 0;
    const reasons: string[] = [];

    const otherTitleLower = other.title.trim().toLowerCase();
    const otherLinks = new Set(extractWikiLinks(other.content).map((l) => l.toLowerCase()));

    if (otherTitleLower && targetLinks.has(otherTitleLower)) {
      score += 10;
      reasons.push('Linked from this note');
    }
    if (targetTitleLower && otherLinks.has(targetTitleLower)) {
      score += 10;
      reasons.push('Links back here');
    }
    if (targetNote.subjectId && other.subjectId === targetNote.subjectId) {
      score += 6;
      reasons.push('Same subject');
    }

    const sharedTags = other.tags.filter((t) => targetTags.has(t.toLowerCase()));
    if (sharedTags.length > 0) {
      score += sharedTags.length * 4;
      reasons.push(`Shared tag${sharedTags.length > 1 ? 's' : ''}: ${sharedTags.slice(0, 2).join(', ')}`);
    }

    const otherKeywords = tokenizeKeywords(`${other.title} ${other.content}`);
    const sharedKeywords = otherKeywords.filter((kw) => targetKeywords.has(kw));
    if (sharedKeywords.length >= 2) {
      score += Math.min(6, sharedKeywords.length);
      reasons.push(`Shared terms: ${sharedKeywords.slice(0, 3).join(', ')}`);
    }

    if (score >= 4) {
      results.push({ note: other, score, reasons });
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 6);
}

export function extractQuestionsFromNote(note: Note): ExtractedQuestion[] {
  const lines = note.content.split(/\r?\n/);
  const extracted: ExtractedQuestion[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('#')) continue;

    const qPrefixMatch = raw.match(/^(?:[-*]\s*)?(?:Q(?:uestion)?\s*\d*\s*[:.)]\s*)(.+)$/i);
    const isExplicitQuestion = Boolean(qPrefixMatch);
    const endsWithQuestion = raw.endsWith('?') && raw.length >= 8 && raw.length <= 240;

    if (!isExplicitQuestion && !endsWithQuestion) continue;

    const prompt = (qPrefixMatch ? qPrefixMatch[1] : raw.replace(/^[-*]\s*/, '')).trim();
    if (!prompt) continue;

    let suggestedAnswer = '';
    const nextRaw = (lines[i + 1] ?? '').trim();
    const ansMatch = nextRaw.match(/^(?:[-*]\s*)?(?:A(?:nswer)?\s*[:.)]\s*)(.+)$/i);
    if (ansMatch) {
      suggestedAnswer = ansMatch[1].trim();
    }

    extracted.push({
      id: `${note.id}-q-${i}`,
      prompt,
      suggestedAnswer,
      sourceLine: i + 1,
    });
  }

  return extracted;
}

// =============================================================================
// 6. QUIZ GRADING (Manual question sets, self-test tracking)
// =============================================================================

export function gradeQuizAttempt(
  setId: string,
  questions: QuizQuestion[],
  answers: Record<string, string>,
  dateStr: string,
  now = Date.now()
): QuizGradeResult {
  const results: GradedQuestionResult[] = [];
  const missedQuestionIds: string[] = [];
  let correct = 0;

  for (const q of questions) {
    const userAnswer = answers[q.id] ?? '';
    const isCorrect =
      normalizeText(userAnswer).length > 0 &&
      normalizeText(userAnswer) === normalizeText(q.correctAnswer);
    if (isCorrect) correct += 1;
    else missedQuestionIds.push(q.id);

    results.push({
      questionId: q.id,
      userAnswer,
      correctAnswer: q.correctAnswer,
      isCorrect,
    });
  }

  const total = questions.length;
  const scorePct = total > 0 ? Math.round((correct / total) * 100) : 0;

  const attempt: QuizAttempt = {
    id: generateId(),
    setId,
    date: dateStr,
    completedAt: now,
    total,
    correct,
    missedQuestionIds,
    answers: { ...answers },
  };

  return { attempt, scorePct, results };
}

// =============================================================================
// 7. TODAY SCREEN SUMMARY
// =============================================================================

export function buildTodayIntelligenceSummary(params: {
  tasks: Task[];
  habits: Habit[];
  sessions: FocusSession[];
  revisions: RevisionItem[];
  exams: ExamCountdown[];
  subjects: Subject[];
  dailyTargetMinutes: number;
  todayStr: string;
}): TodayIntelligenceSummary {
  const { tasks, habits, sessions, revisions, exams, subjects, dailyTargetMinutes, todayStr } = params;

  const pendingToday = tasks
    .filter((t) => !t.done && (taskOccursOnDate(t, todayStr) || (t.date < todayStr && t.repeat === 'none')))
    .sort((a, b) => {
      const aOverdue = a.date < todayStr ? 0 : 1;
      const bOverdue = b.date < todayStr ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.time && b.time) return a.time.localeCompare(b.time);
      return 0;
    });
  const priorityTask = pendingToday[0] ?? null;

  const dueRevs = getDueRevisions(revisions, todayStr);
  const habitAnalysis = analyzeHabits(habits, todayStr);
  const focusAnalysis = analyzeFocus(sessions, subjects, dailyTargetMinutes, todayStr);

  const upcomingExam = exams
    .filter((e) => e.date >= todayStr)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const examDays = upcomingExam ? daysBetween(todayStr, upcomingExam.date) : null;

  let recommendation = 'Add a study task, habit, or revision item to generate your daily plan.';
  if (dueRevs.overdue.length > 0) {
    recommendation = `Clear ${dueRevs.overdue.length} overdue revision${dueRevs.overdue.length === 1 ? '' : 's'} first to protect recall.`;
  } else if (priorityTask) {
    recommendation = `Start with "${priorityTask.title}" (${priorityTask.priority === 1 ? 'High' : priorityTask.priority === 2 ? 'Medium' : 'Low'} priority)${examDays !== null && examDays <= 14 ? ` — ${upcomingExam!.title} in ${examDays}d` : ''}.`;
  } else if (dueRevs.dueToday.length > 0) {
    recommendation = `${dueRevs.dueToday.length} spaced revision${dueRevs.dueToday.length === 1 ? ' is' : 's are'} scheduled for review today.`;
  } else if (pendingToday.length === 0 && (tasks.length > 0 || focusAnalysis.hasData)) {
    recommendation = 'Today’s task queue is clear. Review flashcards or plan tomorrow’s block.';
  }

  const habitInsight = habitAnalysis.hasData
    ? `${habitAnalysis.overallWeeklyPct}% weekly · ${habitAnalysis.overallMonthlyPct}% monthly${habitAnalysis.missedThisWeekCount > 0 ? ` (${habitAnalysis.missedThisWeekCount} missed)` : ''}`
    : 'No habit logs yet';

  const focusInsight = focusAnalysis.hasData
    ? `${focusAnalysis.avgSessionMinutes}m avg · ${formatDurationCompact(focusAnalysis.last7DaysMinutes)} past 7d`
    : 'No focus sessions recorded yet';

  return {
    recommendation,
    priorityTask,
    dueRevisionsCount: dueRevs.dueCount,
    overdueRevisionsCount: dueRevs.overdue.length,
    habitInsight,
    focusInsight,
    hasRealInsights: Boolean(priorityTask || dueRevs.dueCount > 0 || habitAnalysis.hasData || focusAnalysis.hasData),
  };
}
