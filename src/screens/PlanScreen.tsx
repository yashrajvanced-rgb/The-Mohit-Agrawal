import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Plus,
  GripVertical,
  AlertTriangle,
  Pencil,
  Check,
  Play,
  Clock,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Undo2,
  Bell,
  GraduationCap,
  Copy,
  Lightbulb,
  SkipForward,
  CheckCircle2,
  Repeat,
  ChevronDown,
  ChevronUp,
  Target,
} from 'lucide-react';
import type {
  ExamCountdown,
  FocusSession,
  Habit,
  PlanActivityStatus,
  PlannerCategory,
  Reminder,
  Subject,
  Task,
} from '../types';
import {
  addDays,
  formatDurationCompact,
  formatShortDate,
  formatTime12h,
  formatTimeDisplay,
  getTodayStr,
  isHabitScheduledForDate,
  priorityLabel,
  taskOccursOnDate,
} from '../utils';
import {
  findAvailableSlots,
  getDayPlanDashboard,
  getSmartPlannerSuggestions,
  getTaskCategory,
  getTaskDurationMinutes,
  getTaskStatusOnDate,
  getWeeklyPlanSummary,
  isTaskMissedOnDate,
  layoutTimelineBlocks,
  PLANNER_CATEGORY_COLORS,
  type PlannerSuggestion,
} from '../plannerEngine';
import { CurvedHeader, EmptyState, IconTile, PillButton, SegmentedPill, SoftCard } from '../components/ui';
import { PlanBlockModal } from '../components/PlanBlockModal';

interface PlanScreenProps {
  tasks: Task[];
  subjects: Subject[];
  habits: Habit[];
  sessions: FocusSession[];
  exams: ExamCountdown[];
  reminders: Reminder[];
  onToggleTask: (id: string, dateStr?: string) => void;
  onSetTaskStatus: (id: string, dateStr: string, status: PlanActivityStatus) => void;
  onRescheduleTaskTime: (id: string, newStartHHMM: string, durationMinutes?: number) => void;
  onAddTask: (task: Task) => void;
  onUpdateTask: (id: string, patch: Partial<Task>) => void;
  onUpdateSingleOccurrence: (originalTask: Task, occurrenceDate: string, replacementTask: Task) => void;
  onDuplicateTask: (task: Task) => void;
  onDeleteTask: (task: Task, scope: 'single' | 'series', occurrenceDate: string) => void;
  onQuickAddTask: (title: string, date: string) => void;
  onMoveTaskToDate: (id: string, newDate: string) => void;
  onEditTask: (task: Task) => void;
  onStartFocusForTask: (task: Task, dateStr?: string) => void;
  onOpenQuickAdd: (tab: 'task' | 'exam', time?: string, date?: string) => void;
  onOpenReminders: () => void;
  onOpenHabits?: () => void;
  routineSummary?: { name: string; count: number; studyMinutes: number } | null;
  onOpenRoutine?: () => void;
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) => i);
const HOUR_HEIGHT_PX = 62;
const QUICK_DURATIONS = [30, 60, 90];

function getWeekStart(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  return addDays(dateStr, diffToMon);
}

function getStatusBadge(status: PlanActivityStatus, isMissed: boolean): { label: string; color: string; bg: string } | null {
  if (status === 'completed') return { label: 'Completed', color: 'var(--habits)', bg: 'var(--habits-tint)' };
  if (status === 'skipped') return { label: 'Skipped', color: 'var(--text-secondary)', bg: 'var(--surface-raised)' };
  if (status === 'started') return { label: 'Started', color: 'var(--primary)', bg: 'var(--primary-soft)' };
  if (status === 'rescheduled') return { label: 'Rescheduled', color: 'var(--money)', bg: 'var(--money-tint)' };
  if (isMissed) return { label: 'Past due', color: 'var(--error)', bg: 'var(--error-soft)' };
  return null;
}

export function PlanScreen({
  tasks,
  subjects,
  habits,
  sessions,
  exams,
  reminders,
  onToggleTask,
  onSetTaskStatus,
  onRescheduleTaskTime,
  onAddTask,
  onUpdateTask,
  onUpdateSingleOccurrence,
  onDuplicateTask,
  onDeleteTask,
  onQuickAddTask,
  onMoveTaskToDate,
  onStartFocusForTask,
  onOpenReminders,
  onOpenHabits,
  routineSummary,
  onOpenRoutine,
}: PlanScreenProps) {
  const todayStr = getTodayStr();
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('day');
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverHour, setDragOverHour] = useState<number | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(true);
  const [now, setNow] = useState(() => new Date());

  // Time-block modal state (edits existing Task model directly)
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [modalEditingTask, setModalEditingTask] = useState<Task | null>(null);
  const [modalInitialTime, setModalInitialTime] = useState('');
  const [modalInitialSubject, setModalInitialSubject] = useState('');
  const [modalInitialCategory, setModalInitialCategory] = useState<PlannerCategory>('Study');
  const [modalInitialTitle, setModalInitialTitle] = useState('');

  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const scrolledOnceRef = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const nowMinutesOfDay = now.getHours() * 60 + now.getMinutes();

  // Auto-scroll 24h timeline gently to current hour (or 7 AM) once on mount
  useEffect(() => {
    if (scrolledOnceRef.current || viewMode !== 'day') return;
    const el = timelineScrollRef.current;
    if (!el) return;
    const targetHour = selectedDate === todayStr ? Math.max(0, now.getHours() - 2) : 7;
    el.scrollTop = targetHour * HOUR_HEIGHT_PX;
    scrolledOnceRef.current = true;
  }, [viewMode, selectedDate, todayStr, now]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const weekStart = useMemo(
    () => addDays(getWeekStart(todayStr), weekOffset * 7),
    [todayStr, weekOffset]
  );

  const weeklySummary = useMemo(
    () => getWeeklyPlanSummary(tasks, weekStart, todayStr),
    [tasks, weekStart, todayStr]
  );

  const weekRangeLabel = useMemo(() => {
    const end = addDays(weekStart, 6);
    return `${formatShortDate(weekStart)} – ${formatShortDate(end)}`;
  }, [weekStart]);

  const dayTasks = useMemo(
    () =>
      tasks
        .filter((t) => taskOccursOnDate(t, selectedDate))
        .sort((a, b) => {
          if (a.time && b.time) return a.time.localeCompare(b.time);
          if (a.time) return -1;
          if (b.time) return 1;
          return a.priority - b.priority;
        }),
    [tasks, selectedDate]
  );

  const scheduled = useMemo(() => dayTasks.filter((t) => Boolean(t.time)), [dayTasks]);
  const unscheduled = useMemo(() => dayTasks.filter((t) => !t.time), [dayTasks]);

  const dashboard = useMemo(
    () => getDayPlanDashboard(tasks, selectedDate, todayStr, nowMinutesOfDay),
    [tasks, selectedDate, todayStr, nowMinutesOfDay]
  );

  const positionedBlocks = useMemo(() => layoutTimelineBlocks(scheduled), [scheduled]);
  const overlapCount = useMemo(
    () => positionedBlocks.filter((b) => b.hasOverlap && getTaskStatusOnDate(b.task, selectedDate) !== 'skipped').length,
    [positionedBlocks, selectedDate]
  );

  const missedRecoveryItems = useMemo(
    () =>
      scheduled.filter((t) => isTaskMissedOnDate(t, selectedDate, todayStr, nowMinutesOfDay)),
    [scheduled, selectedDate, todayStr, nowMinutesOfDay]
  );

  const suggestions = useMemo(
    () =>
      getSmartPlannerSuggestions(tasks, subjects, sessions, selectedDate, todayStr, nowMinutesOfDay),
    [tasks, subjects, sessions, selectedDate, todayStr, nowMinutesOfDay]
  );

  // Linked compact Habits summary (does not duplicate full habit list)
  const scheduledHabitsSummary = useMemo(() => {
    const active = habits.filter((h) => !h.archived && isHabitScheduledForDate(h, selectedDate));
    const done = active.filter((h) => (h.logs[selectedDate] ?? 0) >= h.targetValue).length;
    return { total: active.length, done };
  }, [habits, selectedDate]);

  const nextFreeSlot = useMemo(() => {
    const minStart = selectedDate === todayStr ? Math.max(6 * 60, Math.ceil(nowMinutesOfDay / 15) * 15) : 9 * 60;
    return findAvailableSlots(dayTasks, 60, { minStartMin: minStart, maxEndMin: 23 * 60, maxResults: 1 })[0] ?? null;
  }, [dayTasks, selectedDate, todayStr, nowMinutesOfDay]);

  const selectedLabel =
    selectedDate === todayStr ? `Today · ${formatShortDate(selectedDate)}` : formatShortDate(selectedDate);

  const openNewBlock = (time = '', opts?: { subjectId?: string; category?: PlannerCategory; title?: string }) => {
    setModalEditingTask(null);
    setModalInitialTime(time);
    setModalInitialSubject(opts?.subjectId ?? '');
    setModalInitialCategory(opts?.category ?? 'Study');
    setModalInitialTitle(opts?.title ?? '');
    setBlockModalOpen(true);
  };

  const openEditBlock = (task: Task) => {
    setModalEditingTask(task);
    setModalInitialTime(task.time ?? '');
    setBlockModalOpen(true);
  };

  const handleApplySuggestion = (s: PlannerSuggestion) => {
    if (s.kind === 'unscheduled_task' && s.taskId && s.suggestedStart) {
      onRescheduleTaskTime(s.taskId, s.suggestedStart, 60);
      return;
    }
    if (s.kind === 'add_break' && s.suggestedStart) {
      openNewBlock(s.suggestedStart, { category: 'Break', title: 'Short break' });
      return;
    }
    if (s.kind === 'low_subject' && s.subjectId && s.suggestedStart) {
      const subj = subjectMap.get(s.subjectId);
      openNewBlock(s.suggestedStart, {
        category: 'Study',
        subjectId: s.subjectId,
        title: subj ? `${subj.name} study session` : 'Study session',
      });
    }
  };

  const handleShiftWeek = (delta: number) => {
    setWeekOffset((w) => w + delta);
    setSelectedDate(addDays(selectedDate, delta * 7));
  };

  const handleJumpToday = () => {
    setWeekOffset(0);
    setMonthOffset(0);
    setSelectedDate(todayStr);
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    onQuickAddTask(trimmed, selectedDate);
    setQuickTitle('');
  };

  const viewingToday = selectedDate === todayStr;

  const monthData = useMemo(() => {
    const [ty, tm] = todayStr.split('-').map(Number);
    const first = new Date(ty, tm - 1 + monthOffset, 1);
    const year = first.getFullYear();
    const monthIdx = first.getMonth();
    const label = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const startDayMon = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const cells: {
      dateStr: string;
      dayNum: number;
      inMonth: boolean;
      taskCount: number;
      doneCount: number;
      examTitle?: string;
      isToday: boolean;
    }[] = [];
    const totalCells = Math.ceil((startDayMon + daysInMonth) / 7) * 7;
    for (let i = 0; i < totalCells; i++) {
      const dt = new Date(year, monthIdx, 1 - startDayMon + i);
      const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const dayList = tasks.filter((t) => taskOccursOnDate(t, dateStr));
      const exam = exams.find((e) => e.date === dateStr);
      cells.push({
        dateStr,
        dayNum: dt.getDate(),
        inMonth: dt.getMonth() === monthIdx,
        taskCount: dayList.length,
        doneCount: dayList.filter((t) => getTaskStatusOnDate(t, dateStr) === 'completed').length,
        examTitle: exam?.title,
        isToday: dateStr === todayStr,
      });
    }
    return { label, cells };
  }, [todayStr, monthOffset, tasks, exams]);

  const upcomingExams = useMemo(
    () => exams.filter((e) => e.date >= todayStr).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3),
    [exams, todayStr]
  );

  const activeReminders = useMemo(
    () => reminders.filter((r) => r.enabled).sort((a, b) => a.time.localeCompare(b.time)).slice(0, 4),
    [reminders]
  );

  return (
    <CurvedHeader
      tone="violet"
      title="Plan"
      subtitle={`${selectedLabel} · ${dashboard.completedCount} of ${dashboard.totalCount} done · ${formatDurationCompact(dashboard.totalScheduledMinutes)} scheduled`}
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <SegmentedPill
            tone="violet"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { id: 'day', label: 'Day' },
              { id: 'week', label: 'Week' },
              { id: 'month', label: 'Month' },
            ]}
          />
          <PillButton tone="violet" onClick={() => openNewBlock(nextFreeSlot?.startTime ?? '09:00')}>
            <Plus size={16} strokeWidth={2.5} />
            New block
          </PillButton>
        </div>
      }
    >
      {/* Smart Today Planning Dashboard (real schedule data only) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SoftCard className="p-4 border border-[var(--border)]">
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            {viewingToday ? 'Current activity' : 'Scheduled'}
          </div>
          <div className="font-display text-[16px] font-bold mt-1 truncate" style={{ color: 'var(--text-main)' }}>
            {viewingToday
              ? dashboard.currentActivity?.title ?? 'Free time right now'
              : `${dashboard.scheduledCount} block${dashboard.scheduledCount === 1 ? '' : 's'}`}
          </div>
          <div className="text-[11px] mt-1 tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
            {viewingToday && dashboard.nextActivity
              ? `Next: ${dashboard.nextActivity.title} (${formatTimeDisplay(dashboard.nextActivity.time!)})`
              : viewingToday
                ? 'No more blocks queued'
                : `${formatDurationCompact(dashboard.totalScheduledMinutes)} total`}
          </div>
        </SoftCard>

        <SoftCard className="p-4 border border-[var(--border)]">
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Plan completion
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-display text-[22px] font-bold tabular-nums" style={{ color: 'var(--primary)' }}>
              {dashboard.completionPct}%
            </span>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {dashboard.completedCount} done · {dashboard.remainingCount} left
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full overflow-hidden mt-2 bg-[var(--surface-raised)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${dashboard.completionPct}%`,
                backgroundColor: 'var(--primary)',
              }}
            />
          </div>
        </SoftCard>

        <SoftCard className="p-4 border border-[var(--border)]">
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Time balance (24h)
          </div>
          <div className="font-display text-[19px] font-bold tabular-nums mt-1">
            {formatDurationCompact(dashboard.totalScheduledMinutes)}
          </div>
          <div className="text-[11px] mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {formatDurationCompact(dashboard.availableUnscheduledMinutes)} unscheduled
          </div>
        </SoftCard>

        {/* Linked Habits & Routine summary card (never duplicates full lists) */}
        <SoftCard className="p-4 border border-[var(--border)] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Linked modules
            </span>
            {onOpenHabits && (
              <button
                type="button"
                onClick={onOpenHabits}
                className="focus-ring text-[11px] font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                style={{ color: 'var(--habits)' }}
              >
                <Target size={11} />
                {scheduledHabitsSummary.done}/{scheduledHabitsSummary.total} habits
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={onOpenRoutine}
              disabled={!onOpenRoutine}
              className="focus-ring text-xs font-bold truncate hover:underline cursor-pointer text-left"
              style={{ color: 'var(--text-main)' }}
            >
              {routineSummary ? routineSummary.name : 'Open Day Architect'}
            </button>
            {routineSummary && (
              <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--text-secondary)' }}>
                {routineSummary.count}b
              </span>
            )}
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            {activeReminders.length} active reminder{activeReminders.length === 1 ? '' : 's'}
          </div>
        </SoftCard>
      </div>

      {/* Unfinished / Recovery banner — never auto-completes or silently moves */}
      {missedRecoveryItems.length > 0 && viewMode === 'day' && (
        <SoftCard className="p-4 border border-[var(--error)]/40 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--error)' }}>
              <AlertTriangle size={15} />
              <span>
                {missedRecoveryItems.length} unfinished past-time activit{missedRecoveryItems.length === 1 ? 'y' : 'ies'}
              </span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Nothing is auto-completed
            </span>
          </div>
          <div className="space-y-2">
            {missedRecoveryItems.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{item.title}</div>
                  <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {item.time ? formatTimeDisplay(item.time) : ''}
                    {item.endTime ? ` – ${formatTimeDisplay(item.endTime)}` : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetTaskStatus(item.id, selectedDate, 'completed')}
                    className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--habits-tint)] cursor-pointer"
                    style={{ color: 'var(--habits)' }}
                  >
                    Complete
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetTaskStatus(item.id, selectedDate, 'skipped')}
                    className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--surface-raised)] cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Skip
                  </button>
                  {nextFreeSlot && viewingToday && (
                    <button
                      type="button"
                      onClick={() => {
                        onRescheduleTaskTime(item.id, nextFreeSlot.startTime, getTaskDurationMinutes(item));
                        onSetTaskStatus(item.id, selectedDate, 'rescheduled');
                      }}
                      className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--violet-tint)] cursor-pointer tabular-nums"
                      style={{ color: 'var(--violet)' }}
                    >
                      Move to {nextFreeSlot.startTime}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onMoveTaskToDate(item.id, addDays(selectedDate, 1))}
                    className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[var(--border)] cursor-pointer"
                  >
                    Tomorrow
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SoftCard>
      )}

      {/* Rule-based local Smart Suggestions (never changes schedule without tap) */}
      {suggestions.length > 0 && viewMode === 'day' && (
        <SoftCard className="p-4 border border-[var(--border)] space-y-2.5">
          <button
            type="button"
            onClick={() => setSuggestionsOpen((v) => !v)}
            className="focus-ring w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Lightbulb size={16} style={{ color: 'var(--money)' }} />
              <span className="text-xs font-bold">
                Suggestions · {suggestions.length}
              </span>
              <span className="text-[11px] hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>
                Rule-based local planning · Tap only to apply
              </span>
            </div>
            {suggestionsOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {suggestionsOpen && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
              {suggestions.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-start justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{s.title}</div>
                    <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {s.detail}
                    </p>
                  </div>
                  {s.actionLabel && (
                    <button
                      type="button"
                      onClick={() => handleApplySuggestion(s)}
                      className="focus-ring px-2.5 py-1.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer"
                      style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
                    >
                      {s.actionLabel}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </SoftCard>
      )}

      {/* Month Calendar View */}
      {viewMode === 'month' && (
        <SoftCard className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="font-display text-lg font-bold">{monthData.label}</div>
            <div className="flex items-center gap-1.5">
              {monthOffset !== 0 && (
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="focus-ring min-h-[34px] px-3 rounded-full text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--violet-tint)', color: 'var(--violet)' }}
                >
                  Today
                </button>
              )}
              <button
                type="button"
                onClick={() => setMonthOffset((m) => m - 1)}
                aria-label="Previous month"
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => setMonthOffset((m) => m + 1)}
                aria-label="Next month"
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {monthData.cells.map((cell) => {
              const selected = selectedDate === cell.dateStr;
              const allDone = cell.taskCount > 0 && cell.doneCount === cell.taskCount;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.dateStr);
                    setViewMode('day');
                  }}
                  className={`focus-ring min-h-[60px] sm:min-h-[70px] p-1.5 rounded-2xl border flex flex-col items-start justify-between text-left transition cursor-pointer ${cell.inMonth ? '' : 'opacity-35'}`}
                  style={{
                    backgroundColor: selected
                      ? 'var(--violet)'
                      : cell.isToday
                        ? 'var(--violet-tint)'
                        : 'var(--surface-raised)',
                    borderColor: selected ? 'var(--violet)' : cell.examTitle ? 'var(--accent)' : 'transparent',
                    color: selected ? '#FFFFFF' : 'var(--text-main)',
                  }}
                >
                  <span className="text-xs font-bold tabular-nums">{cell.dayNum}</span>
                  <div className="w-full space-y-0.5">
                    {cell.examTitle && (
                      <div className="text-[9px] font-semibold truncate px-1 py-0.5 rounded bg-[var(--accent-soft)]" style={{ color: selected ? '#FFFFFF' : 'var(--accent)' }}>
                        {cell.examTitle}
                      </div>
                    )}
                    {cell.taskCount > 0 && (
                      <div className="flex items-center gap-1 text-[10px] font-semibold tabular-nums">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: selected ? '#FFFFFF' : allDone ? 'var(--habits)' : 'var(--violet)' }}
                        />
                        <span>{cell.doneCount}/{cell.taskCount}</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </SoftCard>
      )}

      {/* Week Strip + Weekly Overview Cards */}
      {viewMode !== 'month' && (
        <SoftCard className="p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="text-sm font-bold tabular-nums">{weekRangeLabel}</div>
            <div className="flex items-center gap-1.5">
              {(weekOffset !== 0 || selectedDate !== todayStr) && (
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="focus-ring min-h-[34px] px-3 rounded-full text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--violet-tint)', color: 'var(--violet)' }}
                >
                  Today
                </button>
              )}
              <button
                type="button"
                onClick={() => handleShiftWeek(-1)}
                aria-label="Previous week"
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => handleShiftWeek(1)}
                aria-label="Next week"
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2" role="tablist" aria-label="Days of the week">
            {weeklySummary.map((day) => {
              const active = selectedDate === day.dateStr;
              const remaining = Math.max(0, day.totalCount - day.completedCount);
              return (
                <button
                  key={day.dateStr}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedDate(day.dateStr)}
                  className="focus-ring min-h-[68px] rounded-[18px] py-2 px-1 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer border"
                  style={{
                    backgroundColor: active ? 'var(--violet)' : day.isToday ? 'var(--violet-tint)' : 'transparent',
                    borderColor: active || day.isToday ? 'var(--violet)' : 'transparent',
                    color: active ? '#FFFFFF' : day.isToday ? 'var(--violet)' : 'var(--text-main)',
                  }}
                >
                  <span className="text-[11px] font-medium opacity-80">{day.weekday}</span>
                  <span className="font-display text-[17px] font-bold tabular-nums leading-none">{day.dayNum}</span>
                  <span className="text-[10px] font-semibold tabular-nums h-3 leading-none opacity-85">
                    {day.totalCount > 0 && remaining === 0 ? '✓' : remaining > 0 ? remaining : ''}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Detailed Weekly Planner grid (Mon–Sun) when in Week mode */}
          {viewMode === 'week' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2 pt-2 border-t border-[var(--border)]">
              {weeklySummary.map((day) => (
                <button
                  key={day.dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(day.dateStr);
                    setViewMode('day');
                  }}
                  className="focus-ring rounded-2xl p-3 border text-left space-y-1.5 transition hover:border-[var(--primary)] cursor-pointer"
                  style={{
                    backgroundColor: day.dateStr === selectedDate ? 'var(--primary-tint)' : 'var(--bg)',
                    borderColor: day.isToday ? 'var(--violet)' : 'var(--border)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{day.weekday} {day.dayNum}</span>
                    {day.isToday && (
                      <span className="text-[10px] font-semibold" style={{ color: 'var(--violet)' }}>Today</span>
                    )}
                  </div>
                  <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {formatDurationCompact(day.plannedStudyMinutes)} study
                  </div>
                  <div className="flex flex-wrap gap-1 text-[10px] font-semibold tabular-nums">
                    <span style={{ color: 'var(--habits)' }}>{day.completedCount}/{day.totalCount} done</span>
                    {day.importantCount > 0 && (
                      <span style={{ color: 'var(--error)' }}>· {day.importantCount} high</span>
                    )}
                    {day.unscheduledCount > 0 && (
                      <span style={{ color: 'var(--text-secondary)' }}>· {day.unscheduledCount} flex</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </SoftCard>
      )}

      {/* Main Day Timeline + Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Scrollable 24-Hour Timeline with side-by-side overlap lanes */}
        <SoftCard className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-[var(--border)] flex-wrap">
            <div className="flex items-center gap-3">
              <IconTile icon={CalendarDays} tone="violet" size="sm" />
              <div>
                <h2 className="font-display text-lg font-bold">24-hour timeline</h2>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Tap any hour to add · Drag to reschedule · Overlaps sit side-by-side
                </p>
              </div>
            </div>
            {overlapCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--error)' }}>
                <AlertTriangle size={14} />
                {overlapCount} overlapping
              </span>
            )}
          </div>

          <div
            ref={timelineScrollRef}
            className="relative overflow-y-auto pr-1"
            style={{ maxHeight: '620px' }}
          >
            <div className="relative" style={{ height: `${24 * HOUR_HEIGHT_PX}px` }}>
              {/* Hourly rows (drop targets & tap-to-create) */}
              {HOURS_24.map((hour) => {
                const hhStr = `${String(hour).padStart(2, '0')}:00`;
                const isDropTarget = dragOverHour === hour;
                return (
                  <div
                    key={hour}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverHour(hour);
                    }}
                    onDragLeave={() => setDragOverHour((p) => (p === hour ? null : p))}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
                      if (id) onRescheduleTaskTime(id, hhStr);
                      setDraggedTaskId(null);
                      setDragOverHour(null);
                    }}
                    className="absolute left-0 right-0 flex border-t border-[var(--border)]/65 transition-colors"
                    style={{
                      top: `${hour * HOUR_HEIGHT_PX}px`,
                      height: `${HOUR_HEIGHT_PX}px`,
                      backgroundColor: isDropTarget ? 'var(--violet-tint)' : undefined,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => openNewBlock(hhStr)}
                      className="focus-ring w-16 shrink-0 text-right pr-2.5 pt-1 text-[11px] font-semibold tabular-nums cursor-pointer hover:text-[var(--primary)]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {formatTimeDisplay(hhStr)}
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewBlock(hhStr)}
                      aria-label={`Add block at ${formatTimeDisplay(hhStr)}`}
                      className="flex-1 h-full text-left px-2 text-[11px] text-transparent hover:text-[var(--text-secondary)]/70 transition-colors cursor-pointer"
                    >
                      + Add at {formatTimeDisplay(hhStr)}
                    </button>
                  </div>
                );
              })}

              {/* Live current-time indicator line */}
              {viewingToday && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-14 right-1 z-20 flex items-center"
                  style={{ top: `${(nowMinutesOfDay / 60) * HOUR_HEIGHT_PX}px` }}
                >
                  <span className="w-2.5 h-2.5 rounded-full -ml-1" style={{ backgroundColor: 'var(--error)' }} />
                  <span className="flex-1 h-[2px]" style={{ backgroundColor: 'var(--error)' }} />
                </div>
              )}

              {/* Positioned scheduled blocks (lane layout prevents visual overlap) */}
              <div className="absolute top-0 bottom-0 left-16 right-1 pointer-events-none">
                {positionedBlocks.map(({ task, startMin, endMin, durationMinutes, lane, laneCount, hasOverlap }) => {
                  const topPx = (startMin / 60) * HOUR_HEIGHT_PX + 2;
                  const heightPx = Math.max(46, ((endMin - startMin) / 60) * HOUR_HEIGHT_PX - 4);
                  const widthPct = 100 / laneCount;
                  const leftPct = lane * widthPct;
                  const cat = getTaskCategory(task);
                  const catColor = PLANNER_CATEGORY_COLORS[cat];
                  const subj = task.subjectId ? subjectMap.get(task.subjectId) : undefined;
                  const status = getTaskStatusOnDate(task, selectedDate);
                  const isMissed = isTaskMissedOnDate(task, selectedDate, todayStr, nowMinutesOfDay);
                  const badge = getStatusBadge(status, isMissed);
                  const isDone = status === 'completed';
                  const isSkipped = status === 'skipped';
                  const compact = heightPx < 74;

                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        e.dataTransfer.setData('text/plain', task.id);
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDragOverHour(null);
                      }}
                      className="pointer-events-auto absolute rounded-2xl border p-2 sm:p-2.5 overflow-hidden flex flex-col justify-between cursor-grab active:cursor-grabbing transition-shadow hover:shadow-md"
                      style={{
                        top: `${topPx}px`,
                        height: `${heightPx}px`,
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        backgroundColor: hasOverlap && !isSkipped
                          ? 'color-mix(in srgb, var(--error) 14%, var(--surface))'
                          : isSkipped
                            ? 'var(--surface-raised)'
                            : `color-mix(in srgb, ${subj?.accentColor ?? catColor} 16%, var(--surface))`,
                        borderColor: hasOverlap && !isSkipped ? 'var(--error)' : (subj?.accentColor ?? catColor),
                        opacity: isSkipped ? 0.62 : 1,
                        zIndex: 10 + lane,
                      }}
                    >
                      <div className="flex items-start justify-between gap-1.5 min-w-0">
                        <div className="flex items-start gap-1.5 min-w-0">
                          <GripVertical size={13} className="shrink-0 mt-0.5 hidden sm:block opacity-45" />
                          <button
                            type="button"
                            onClick={() => onToggleTask(task.id, selectedDate)}
                            aria-label={isDone ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
                            className="focus-ring w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 cursor-pointer"
                            style={{
                              borderColor: isDone ? 'var(--habits)' : catColor,
                              backgroundColor: isDone ? 'var(--habits)' : 'transparent',
                              color: '#FFFFFF',
                            }}
                          >
                            {isDone && <Check size={11} strokeWidth={3} />}
                          </button>
                          <div className="min-w-0">
                            <div className={`text-xs sm:text-[13px] font-bold truncate ${isDone || isSkipped ? 'line-through opacity-75' : ''}`}>
                              {task.title}
                            </div>
                            <div className="text-[10px] sm:text-[11px] tabular-nums truncate flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                              <span>{task.time ? formatTimeDisplay(task.time) : ''} · {durationMinutes}m</span>
                              {subj && <span>· {subj.name}</span>}
                              {task.topic && <span className="hidden sm:inline">· {task.topic}</span>}
                              {task.repeat !== 'none' && <Repeat size={10} className="shrink-0" />}
                              {task.reminderEnabled && <Bell size={10} className="shrink-0" style={{ color: 'var(--accent)' }} />}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {badge && !compact && (
                            <span
                              className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold hidden sm:inline-flex"
                              style={{ backgroundColor: badge.bg, color: badge.color }}
                            >
                              {badge.label}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditBlock(task)}
                            aria-label={`Edit ${task.title}`}
                            className="focus-ring w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Pencil size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartFocusForTask(task, selectedDate)}
                            aria-label={`Start focus for ${task.title}`}
                            className="focus-ring h-6 px-2 rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            style={{ backgroundColor: catColor, color: '#FFFFFF' }}
                          >
                            <Play size={9} fill="currentColor" />
                            <span className="hidden sm:inline">Focus</span>
                          </button>
                        </div>
                      </div>

                      {!compact && (
                        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                          <div className="flex items-center gap-1">
                            {QUICK_DURATIONS.map((dur) => (
                              <button
                                key={dur}
                                type="button"
                                onClick={() => task.time && onRescheduleTaskTime(task.id, task.time, dur)}
                                className="focus-ring px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums cursor-pointer"
                                style={{
                                  backgroundColor: durationMinutes === dur ? catColor : 'var(--surface)',
                                  color: durationMinutes === dur ? '#FFFFFF' : 'var(--text-secondary)',
                                }}
                              >
                                {dur}m
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-1">
                            {!isDone && !isSkipped && (
                              <button
                                type="button"
                                onClick={() => onSetTaskStatus(task.id, selectedDate, 'skipped')}
                                title="Skip"
                                className="focus-ring p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                <SkipForward size={11} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDuplicateTask(task)}
                              title="Duplicate"
                              className="focus-ring p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <Copy size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRescheduleTaskTime(task.id, '')}
                              title="Move to Anytime"
                              className="focus-ring p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <Undo2 size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveTaskToDate(task.id, addDays(selectedDate, 1))}
                              title="Move to tomorrow"
                              className="focus-ring p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <ArrowRight size={11} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </SoftCard>

        {/* Flexible Anytime Tasks + Linked Exams & Reminders Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <SoftCard className="space-y-4">
            <div className="flex items-center gap-3">
              <IconTile icon={Clock} tone="purple" size="sm" />
              <div>
                <h2 className="font-display text-lg font-bold">Anytime</h2>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Unscheduled tasks for {formatShortDate(selectedDate)}
                </p>
              </div>
            </div>

            <form onSubmit={handleQuickAddSubmit} className="flex gap-2">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Quick add task..."
                aria-label="Quick add task for selected date"
                className="focus-ring flex-1 min-h-[42px] px-3.5 rounded-[14px] text-sm border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              />
              <button
                type="submit"
                disabled={!quickTitle.trim()}
                aria-label="Add task"
                className="focus-ring w-[42px] h-[42px] rounded-[14px] flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
                style={{ backgroundColor: 'var(--violet)', color: '#FFFFFF' }}
              >
                <Plus size={18} strokeWidth={2.4} />
              </button>
            </form>

            {unscheduled.length === 0 ? (
              <EmptyState
                tone="violet"
                icon={CheckCircle2}
                title="No unscheduled tasks"
                description="Everything for this day has a time slot, or add a flexible task above."
              />
            ) : (
              <div className="space-y-2.5">
                {unscheduled.map((task) => {
                  const subj = task.subjectId ? subjectMap.get(task.subjectId) : undefined;
                  const status = getTaskStatusOnDate(task, selectedDate);
                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        e.dataTransfer.setData('text/plain', task.id);
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDragOverHour(null);
                      }}
                      className="p-3 rounded-[18px] border border-[var(--border)] space-y-2 cursor-grab active:cursor-grabbing"
                      style={{ backgroundColor: 'var(--bg)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className={`text-sm font-semibold truncate ${status === 'completed' ? 'line-through opacity-70' : ''}`}>
                            {task.title}
                          </p>
                          <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {priorityLabel(task.priority)}
                            {subj ? ` · ${subj.name}` : ''}
                            {task.topic ? ` · ${task.topic}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditBlock(task)}
                            aria-label={`Edit ${task.title}`}
                            className="focus-ring w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartFocusForTask(task, selectedDate)}
                            aria-label={`Focus on ${task.title}`}
                            className="focus-ring w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
                            style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
                          >
                            <Play size={12} fill="currentColor" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {nextFreeSlot && (
                          <button
                            type="button"
                            onClick={() => onRescheduleTaskTime(task.id, nextFreeSlot.startTime, 60)}
                            className="focus-ring min-h-[30px] px-3 rounded-full text-[11px] font-semibold cursor-pointer tabular-nums"
                            style={{ backgroundColor: 'var(--violet-tint)', color: 'var(--violet)' }}
                          >
                            Place at {formatTimeDisplay(nextFreeSlot.startTime)}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SoftCard>

          {/* Upcoming Exams & Study Reminders (linked summaries) */}
          <SoftCard className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <IconTile icon={GraduationCap} tone="amber" size="sm" />
                <h2 className="font-display text-base font-bold">Exams &amp; reminders</h2>
              </div>
              <button
                type="button"
                onClick={onOpenReminders}
                className="focus-ring text-xs font-semibold hover:opacity-80 cursor-pointer"
                style={{ color: 'var(--primary)' }}
              >
                Manage
              </button>
            </div>

            {upcomingExams.length === 0 && activeReminders.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Add an exam countdown or reminder to keep deadlines visible alongside your plan.
              </p>
            ) : (
              <div className="space-y-2">
                {upcomingExams.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{ex.title}</p>
                      <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        Exam · {formatShortDate(ex.date)}
                      </p>
                    </div>
                  </div>
                ))}
                {activeReminders.map((rm) => (
                  <div
                    key={rm.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate flex items-center gap-1.5">
                        <Bell size={11} style={{ color: 'var(--accent)' }} />
                        {rm.title}
                      </p>
                      <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {formatTime12h(rm.time)} · {rm.repeat === 'none' ? 'Once' : rm.repeat}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SoftCard>
        </div>
      </div>

      {/* Single shared Task-backed time-block modal (zero duplicate planner records) */}
      <PlanBlockModal
        open={blockModalOpen}
        dateStr={selectedDate}
        initialTime={modalInitialTime}
        initialSubjectId={modalInitialSubject}
        initialCategory={modalInitialCategory}
        initialTitle={modalInitialTitle}
        editingTask={modalEditingTask}
        allTasks={tasks}
        subjects={subjects}
        onClose={() => setBlockModalOpen(false)}
        onSaveNew={onAddTask}
        onUpdateSeries={onUpdateTask}
        onUpdateSingleOccurrence={onUpdateSingleOccurrence}
        onDuplicate={onDuplicateTask}
        onDelete={onDeleteTask}
      />
    </CurvedHeader>
  );
}
