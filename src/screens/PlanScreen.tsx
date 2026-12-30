import { useEffect, useMemo, useState } from 'react';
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
} from 'lucide-react';
import type { ExamCountdown, Reminder, Subject, Task } from '../types';
import {
  addDays,
  formatShortDate,
  formatTime12h,
  formatTimeDisplay,
  getOverlappingTaskIds,
  getTodayStr,
  priorityLabel,
  taskOccursOnDate,
  timeToMinutes,
} from '../utils';
import { CurvedHeader, EmptyState, IconTile, PillButton, SegmentedPill, SoftCard } from '../components/ui';

interface PlanScreenProps {
  tasks: Task[];
  subjects: Subject[];
  exams: ExamCountdown[];
  reminders: Reminder[];
  onToggleTask: (id: string) => void;
  onRescheduleTaskTime: (id: string, newStartHHMM: string, durationMinutes?: number) => void;
  onQuickAddTask: (title: string, date: string) => void;
  onMoveTaskToDate: (id: string, newDate: string) => void;
  onEditTask: (task: Task) => void;
  onStartFocusForTask: (task: Task) => void;
  onOpenQuickAdd: (tab: 'task' | 'exam', time?: string, date?: string) => void;
  onOpenReminders: () => void;
  routineSummary?: { name: string; count: number; studyMinutes: number } | null;
  onOpenRoutine?: () => void;
}

const PLAN_HOURS = Array.from({ length: 16 }, (_, i) => i + 7);
const QUICK_DURATIONS = [30, 60, 90];

function getWeekStart(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  return addDays(dateStr, diffToMon);
}

function getRailTone(index: number) {
  const tones = [
    { bg: 'var(--primary-tint)', color: 'var(--primary)' },
    { bg: 'var(--habits-tint)', color: 'var(--habits)' },
    { bg: 'var(--planner-tint)', color: 'var(--planner)' },
    { bg: 'var(--notes-tint)', color: 'var(--notes)' },
    { bg: 'var(--money-tint)', color: 'var(--money)' },
  ];
  return tones[index % tones.length];
}

function getTaskDurationMinutes(task: Task): number {
  if (task.time && task.endTime) {
    const diff = timeToMinutes(task.endTime) - timeToMinutes(task.time);
    if (diff >= 15) return diff;
  }
  return task.plannedMinutes ?? 60;
}

export function PlanScreen({
  tasks,
  subjects,
  exams,
  reminders,
  onToggleTask,
  onRescheduleTaskTime,
  onQuickAddTask,
  onMoveTaskToDate,
  onEditTask,
  onStartFocusForTask,
  onOpenQuickAdd,
  onOpenReminders,
  routineSummary,
  onOpenRoutine,
}: PlanScreenProps) {
  const todayStr = getTodayStr();
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('week');
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverHour, setDragOverHour] = useState<number | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const weekStart = useMemo(
    () => addDays(getWeekStart(todayStr), weekOffset * 7),
    [todayStr, weekOffset]
  );

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDays(weekStart, i);
      const [y, m, d] = dateStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const dayList = tasks.filter((t) => taskOccursOnDate(t, dateStr));
      const unfinished = dayList.filter((t) => !t.done).length;
      return {
        dateStr,
        weekday: dt.toLocaleDateString(undefined, { weekday: 'short' }),
        dayNum: d,
        count: unfinished,
        allDone: dayList.length > 0 && unfinished === 0,
        isToday: dateStr === todayStr,
      };
    });
  }, [weekStart, todayStr, tasks]);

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
  const overlappingIds = useMemo(() => getOverlappingTaskIds(dayTasks), [dayTasks]);

  const daySummary = useMemo(() => {
    const totalMinutes = scheduled.reduce((sum, t) => sum + getTaskDurationMinutes(t), 0);
    const done = dayTasks.filter((t) => t.done).length;
    return {
      totalTasks: dayTasks.length,
      done,
      scheduledCount: scheduled.length,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
    };
  }, [dayTasks, scheduled]);

  const scheduledByHour = useMemo(() => {
    const map = new Map<number, Task[]>();
    for (const h of PLAN_HOURS) map.set(h, []);
    for (const task of dayTasks) {
      if (!task.time) continue;
      const hour = Number(task.time.split(':')[0]);
      if (map.has(hour)) map.get(hour)!.push(task);
    }
    return map;
  }, [dayTasks]);

  const nextFreeHourStr = useMemo(() => {
    const minHour = selectedDate === todayStr ? Math.max(7, now.getHours() + 1) : 9;
    const free = PLAN_HOURS.find(
      (h) => h >= minHour && (scheduledByHour.get(h)?.length ?? 0) === 0
    );
    const picked = free ?? Math.min(22, minHour);
    return `${String(picked).padStart(2, '0')}:00`;
  }, [selectedDate, todayStr, now, scheduledByHour]);

  const selectedLabel =
    selectedDate === todayStr ? `Today · ${formatShortDate(selectedDate)}` : formatShortDate(selectedDate);

  const handleShiftWeek = (delta: number) => {
    const nextOffset = weekOffset + delta;
    setWeekOffset(nextOffset);
    setSelectedDate(addDays(selectedDate, delta * 7));
  };

  const handleJumpToday = () => {
    setWeekOffset(0);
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
    const startDayMon = (first.getDay() + 6) % 7; // Mon=0..Sun=6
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
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${d}`;
      const dayList = tasks.filter((t) => taskOccursOnDate(t, dateStr));
      const exam = exams.find((e) => e.date === dateStr);
      cells.push({
        dateStr,
        dayNum: dt.getDate(),
        inMonth: dt.getMonth() === monthIdx,
        taskCount: dayList.length,
        doneCount: dayList.filter((t) => t.done).length,
        examTitle: exam?.title,
        isToday: dateStr === todayStr,
      });
    }
    return { label, cells };
  }, [todayStr, monthOffset, tasks, exams]);

  const upcomingExams = useMemo(
    () => exams.filter((e) => e.date >= todayStr).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4),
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
      subtitle={`${selectedLabel} · ${daySummary.done} of ${daySummary.totalTasks} done · ${daySummary.totalHours}h scheduled`}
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
          <PillButton
            tone="violet"
            onClick={() => onOpenQuickAdd('task', undefined, selectedDate)}
          >
            <Plus size={16} strokeWidth={2.5} />
            Add task
          </PillButton>
        </div>
      }
    >
      {/* Day Architect integration strip */}
      {onOpenRoutine && (
        <SoftCard className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[var(--border)]">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
              Personal Day Architect
            </div>
            <p className="text-[13px] font-medium" style={{ color: 'var(--text-main)' }}>
              {routineSummary
                ? `${routineSummary.name} · ${routineSummary.count} blocks today (${Math.round(routineSummary.studyMinutes / 60 * 10) / 10}h study planned)`
                : 'Build a full 24-hour routine with sleep, fixed commitments, study cycles, and image export.'}
            </p>
          </div>
          <PillButton variant="soft" tone="purple" onClick={onOpenRoutine}>
            {routineSummary ? 'Open Routine' : 'Build Routine'}
          </PillButton>
        </SoftCard>
      )}

      {/* Month Calendar View */}
      {viewMode === 'month' && (
        <SoftCard className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="font-display text-lg font-bold" style={{ color: 'var(--text-main)' }}>
              {monthData.label}
            </div>
            <div className="flex items-center gap-1.5">
              {monthOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMonthOffset(0);
                    setSelectedDate(todayStr);
                  }}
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
                style={{ color: 'var(--text-secondary)' }}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => setMonthOffset((m) => m + 1)}
                aria-label="Next month"
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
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
                  className={`focus-ring min-h-[62px] sm:min-h-[72px] p-1.5 rounded-2xl border flex flex-col items-start justify-between text-left transition cursor-pointer ${
                    cell.inMonth ? '' : 'opacity-35'
                  }`}
                  style={{
                    backgroundColor: selected
                      ? 'var(--violet)'
                      : cell.isToday
                        ? 'var(--violet-tint)'
                        : 'var(--surface-raised)',
                    borderColor: selected
                      ? 'var(--violet)'
                      : cell.examTitle
                        ? 'var(--accent)'
                        : 'transparent',
                    color: selected ? '#FFFFFF' : 'var(--text-main)',
                  }}
                >
                  <span className="text-xs font-bold tabular-nums">{cell.dayNum}</span>
                  <div className="w-full space-y-0.5">
                    {cell.examTitle && (
                      <div
                        className="text-[9px] font-semibold truncate px-1 py-0.5 rounded"
                        style={{
                          backgroundColor: selected ? 'rgba(255,255,255,0.2)' : 'var(--accent-soft)',
                          color: selected ? '#FFFFFF' : 'var(--accent)',
                        }}
                      >
                        {cell.examTitle}
                      </div>
                    )}
                    {cell.taskCount > 0 && (
                      <div className="flex items-center gap-1 text-[10px] font-semibold tabular-nums">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            backgroundColor: selected
                              ? '#FFFFFF'
                              : allDone
                                ? 'var(--habits)'
                                : 'var(--violet)',
                          }}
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

      {/* 7-day Week Strip with Prev / Today / Next */}
      {viewMode !== 'month' && (
      <SoftCard className="p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="text-sm font-bold tabular-nums" style={{ color: 'var(--text-main)' }}>
            {weekRangeLabel}
          </div>
          <div className="flex items-center gap-1.5">
            {weekOffset !== 0 && (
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
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() => handleShiftWeek(1)}
              aria-label="Next week"
              className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5" role="tablist" aria-label="Days of the week">
          {weekDays.map((day) => {
            const active = selectedDate === day.dateStr;
            return (
              <button
                key={day.dateStr}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDate(day.dateStr)}
                className="focus-ring min-h-[70px] rounded-[18px] py-2 px-1 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer border"
                style={{
                  backgroundColor: active
                    ? 'var(--violet)'
                    : day.isToday
                      ? 'var(--violet-tint)'
                      : 'transparent',
                  borderColor: active
                    ? 'var(--violet)'
                    : day.isToday
                      ? 'var(--violet)'
                      : 'transparent',
                  color: active
                    ? '#FFFFFF'
                    : day.isToday
                      ? 'var(--violet)'
                      : 'var(--text-main)',
                }}
              >
                <span className="text-[11px] font-medium opacity-80">{day.weekday}</span>
                <span className="font-display text-[18px] font-bold tabular-nums leading-none">
                  {day.dayNum}
                </span>
                <span
                  className="text-[10px] font-semibold tabular-nums h-3 leading-none"
                  style={{
                    opacity: day.count > 0 || day.allDone ? 0.9 : 0,
                    color: day.allDone && !active ? 'var(--habits)' : undefined,
                  }}
                >
                  {day.allDone ? '✓' : day.count > 0 ? `${day.count}` : '0'}
                </span>
              </button>
            );
          })}
        </div>
      </SoftCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Colored Time Rail */}
        <SoftCard className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-[var(--border)] flex-wrap">
            <div className="flex items-center gap-3">
              <IconTile icon={CalendarDays} tone="violet" size="sm" />
              <div>
                <h2 className="font-display text-lg font-bold">Time blocks</h2>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Drag blocks to reschedule or tap any hour to plan
                </p>
              </div>
            </div>
            {overlappingIds.size > 0 && (
              <span
                className="inline-flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: 'var(--error)' }}
              >
                <AlertTriangle size={14} />
                {overlappingIds.size} overlapping
              </span>
            )}
          </div>

          <div className="space-y-0">
            {PLAN_HOURS.map((hour, hIdx) => {
              const items = scheduledByHour.get(hour) ?? [];
              const hhStr = `${String(hour).padStart(2, '0')}:00`;
              const hourLabel = formatTimeDisplay(hhStr);
              const isDropTarget = dragOverHour === hour;
              const hasItems = items.length > 0;
              const tone = getRailTone(hIdx);
              const isNowHour = viewingToday && now.getHours() === hour;
              const nowMinutePct = Math.min(90, Math.max(10, (now.getMinutes() / 60) * 100));

              return (
                <div
                  key={hour}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverHour(hour);
                  }}
                  onDragLeave={() => setDragOverHour((prev) => (prev === hour ? null : prev))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
                    if (id) onRescheduleTaskTime(id, hhStr);
                    setDraggedTaskId(null);
                    setDragOverHour(null);
                  }}
                  className="relative flex items-stretch gap-3 min-h-[54px] rounded-2xl px-1 transition-colors"
                  style={isDropTarget ? { backgroundColor: 'var(--violet-tint)' } : undefined}
                >
                  {isNowHour && (
                    <div
                      className="pointer-events-none absolute left-16 right-2 flex items-center z-10"
                      style={{ top: `${nowMinutePct}%` }}
                      aria-hidden="true"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full -ml-1"
                        style={{ backgroundColor: 'var(--error)' }}
                      />
                      <span
                        className="flex-1 h-[2px]"
                        style={{ backgroundColor: 'var(--error)', opacity: 0.65 }}
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenQuickAdd('task', hhStr, selectedDate)}
                    className="focus-ring w-16 shrink-0 text-right text-xs font-bold tabular-nums pt-3.5 pr-1 cursor-pointer"
                    style={{ color: hasItems ? 'var(--text-main)' : 'var(--text-secondary)' }}
                  >
                    {hourLabel}
                  </button>

                  {/* Vertical time rail */}
                  <div className="relative w-5 flex flex-col items-center shrink-0" aria-hidden="true">
                    <div
                      className="w-[3px] flex-1 rounded-full"
                      style={{
                        backgroundColor: hIdx === 0 ? 'transparent' : hasItems ? tone.color : 'var(--border-strong)',
                        opacity: hasItems ? 0.5 : 0.35,
                      }}
                    />
                    <span
                      className="w-3 h-3 rounded-full shrink-0 my-1"
                      style={{
                        backgroundColor: hasItems ? tone.color : 'var(--border-strong)',
                        boxShadow: hasItems ? `0 0 0 4px ${tone.bg}` : 'none',
                      }}
                    />
                    <div
                      className="w-[3px] flex-1 rounded-full"
                      style={{
                        backgroundColor:
                          hIdx === PLAN_HOURS.length - 1
                            ? 'transparent'
                            : hasItems
                              ? tone.color
                              : 'var(--border-strong)',
                        opacity: hasItems ? 0.5 : 0.35,
                      }}
                    />
                  </div>

                  <div className="flex-1 min-w-0 py-1.5 flex items-center">
                    {items.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => onOpenQuickAdd('task', hhStr, selectedDate)}
                        className="focus-ring w-full min-h-[38px] rounded-[14px] text-left px-3.5 text-xs font-medium text-transparent hover:text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
                      >
                        + Add at {hourLabel}
                      </button>
                    ) : (
                      <div className="w-full space-y-2">
                        {items.map((task) => {
                          const isOverlap = overlappingIds.has(task.id);
                          const subj = task.subjectId ? subjectMap.get(task.subjectId) : undefined;
                          const durationMins = getTaskDurationMinutes(task);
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
                              className="p-3.5 rounded-[18px] border space-y-2 cursor-grab active:cursor-grabbing"
                              style={{
                                backgroundColor: isOverlap ? 'var(--error-soft)' : tone.bg,
                                borderColor: isOverlap ? 'var(--error)' : 'transparent',
                              }}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2 min-w-0">
                                  <GripVertical size={15} className="shrink-0 hidden sm:block" style={{ color: 'var(--text-secondary)' }} />
                                  <button
                                    type="button"
                                    onClick={() => onToggleTask(task.id)}
                                    aria-label={task.done ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
                                    className="focus-ring w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer"
                                    style={{
                                      borderColor: task.done ? 'var(--habits)' : tone.color,
                                      backgroundColor: task.done ? 'var(--habits)' : 'transparent',
                                      color: '#FFFFFF',
                                    }}
                                  >
                                    {task.done && <Check size={13} strokeWidth={3} />}
                                  </button>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className={`text-sm font-bold ${task.done ? 'line-through opacity-70' : ''}`}>
                                        {task.title}
                                      </span>
                                      {isOverlap && (
                                        <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--error)' }}>
                                          <AlertTriangle size={12} />
                                          Overlap
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                                      {task.time ? formatTimeDisplay(task.time) : ''}
                                      {task.endTime ? ` – ${formatTimeDisplay(task.endTime)}` : ''}
                                      {` · ${durationMins}m`}
                                      {` · ${priorityLabel(task.priority)}`}
                                      {subj ? ` · ${subj.name}` : ''}
                                      {task.repeat !== 'none' ? ` · ${task.repeat}` : ''}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onEditTask(task)}
                                    aria-label={`Edit ${task.title}`}
                                    className="focus-ring w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface)]/80 hover:bg-[var(--surface)] cursor-pointer"
                                    style={{ color: 'var(--text-secondary)' }}
                                  >
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onStartFocusForTask(task)}
                                    className="focus-ring min-h-[34px] px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                    style={{ backgroundColor: tone.color, color: '#FFFFFF' }}
                                  >
                                    <Play size={11} fill="currentColor" />
                                    Focus
                                  </button>
                                </div>
                              </div>

                              {/* Quick resize & move row */}
                              <div className="flex items-center justify-between gap-2 flex-wrap pl-0 sm:pl-12 pt-1">
                                <div className="flex items-center gap-1">
                                  {QUICK_DURATIONS.map((dur) => {
                                    const activeDur = durationMins === dur;
                                    return (
                                      <button
                                        key={dur}
                                        type="button"
                                        onClick={() => task.time && onRescheduleTaskTime(task.id, task.time, dur)}
                                        className="focus-ring min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer transition-colors"
                                        style={{
                                          backgroundColor: activeDur ? tone.color : 'rgba(255,255,255,0.6)',
                                          color: activeDur ? '#FFFFFF' : 'var(--text-main)',
                                        }}
                                      >
                                        {dur}m
                                      </button>
                                    );
                                  })}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onRescheduleTaskTime(task.id, '')}
                                    className="focus-ring min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                    style={{ color: 'var(--text-secondary)' }}
                                  >
                                    <Undo2 size={11} />
                                    Anytime
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onMoveTaskToDate(task.id, addDays(selectedDate, 1))}
                                    className="focus-ring min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                    style={{ color: 'var(--text-secondary)' }}
                                  >
                                    Next day
                                    <ArrowRight size={11} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </SoftCard>

        {/* Unscheduled Tasks Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <SoftCard className="space-y-4">
            <div className="flex items-center gap-3">
              <IconTile icon={Clock} tone="purple" size="sm" />
              <div>
                <h2 className="font-display text-lg font-bold">Anytime</h2>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Flexible tasks for {formatShortDate(selectedDate)}
                </p>
              </div>
            </div>

            {/* Inline Quick Add */}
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
                icon={CalendarDays}
                title="No unscheduled tasks"
                description="Everything for this day has a time slot, or add a flexible task above."
              />
            ) : (
              <div className="space-y-2.5">
                {unscheduled.map((task) => {
                  const subj = task.subjectId ? subjectMap.get(task.subjectId) : undefined;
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
                      className="p-3.5 rounded-[18px] border border-[var(--border)] space-y-2.5 cursor-grab active:cursor-grabbing"
                      style={{ backgroundColor: 'var(--bg)' }}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <p className={`text-sm font-semibold truncate ${task.done ? 'line-through opacity-70' : ''}`}>
                            {task.title}
                          </p>
                          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            {priorityLabel(task.priority)}
                            {subj ? ` · ${subj.name}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            aria-label={`Edit ${task.title}`}
                            className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartFocusForTask(task)}
                            aria-label={`Focus on ${task.title}`}
                            className="focus-ring w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                            style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
                          >
                            <Play size={13} fill="currentColor" />
                          </button>
                        </div>
                      </div>

                      {/* One-tap schedule control for touch/mobile */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onRescheduleTaskTime(task.id, nextFreeHourStr, 60)}
                          className="focus-ring min-h-[32px] px-3 rounded-full text-xs font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--violet-tint)', color: 'var(--violet)' }}
                        >
                          Slot at {formatTimeDisplay(nextFreeHourStr)}
                        </button>
                        <select
                          aria-label={`Choose time for ${task.title}`}
                          value=""
                          onChange={(e) => {
                            if (e.target.value) onRescheduleTaskTime(task.id, e.target.value, 60);
                          }}
                          className="focus-ring min-h-[32px] px-2.5 rounded-full text-xs font-medium border border-[var(--border)] cursor-pointer"
                          style={{ backgroundColor: 'var(--surface)' }}
                        >
                          <option value="">Pick hour…</option>
                          {PLAN_HOURS.map((h) => {
                            const val = `${String(h).padStart(2, '0')}:00`;
                            return (
                              <option key={h} value={val}>
                                {formatTimeDisplay(val)}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SoftCard>

          {/* Upcoming Exams & Study Reminders */}
          <SoftCard className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <IconTile icon={GraduationCap} tone="amber" size="sm" />
                <h2 className="font-display text-base font-bold">Exams & reminders</h2>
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
              <p className="text-xs text-[var(--text-secondary)]">
                Add an exam countdown or a study reminder to keep deadlines visible alongside your plan.
              </p>
            ) : (
              <div className="space-y-2.5">
                {upcomingExams.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate text-[var(--text-main)]">{ex.title}</p>
                      <p className="text-[11px] tabular-nums text-[var(--text-secondary)]">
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
                      <p className="text-xs font-semibold truncate text-[var(--text-main)] flex items-center gap-1.5">
                        <Bell size={11} style={{ color: 'var(--accent)' }} />
                        {rm.title}
                      </p>
                      <p className="text-[11px] tabular-nums text-[var(--text-secondary)]">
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
    </CurvedHeader>
  );
}
