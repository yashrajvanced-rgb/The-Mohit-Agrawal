import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Target,
  BookOpen,
  Brain,
  Flame,
  Clock,
  Droplet,
  Dumbbell,
  Music,
  PenLine,
  Sun,
  Moon,
  Heart,
  Code2,
  Coffee,
  Plus,
  ChevronRight,
  ArrowLeft,
  MoreVertical,
  Bell,
  BellOff,
  Archive,
  ArchiveRestore,
  Trash2,
  Pencil,
  ArrowUp,
  ArrowDown,
  X,
  CalendarDays,
  GripVertical,
  Minus,
} from 'lucide-react';
import type { Habit, Subject } from '../types';
import {
  createId,
  formatShortDate,
  formatTimeDisplay,
  getHabitBestStreak,
  getHabitCompletionRate,
  getHabitScheduleLabel,
  getHabitStreak,
  getLastNDays,
  getTodayStr,
  isHabitScheduledForDate,
} from '../utils';
import { CurvedHeader, EmptyState, IconTile, PillButton, SegmentedPill, SoftCard } from './ui';

export const HABIT_ICON_OPTIONS: { id: string; label: string; icon: typeof Target }[] = [
  { id: 'target', label: 'Target', icon: Target },
  { id: 'book', label: 'Reading', icon: BookOpen },
  { id: 'brain', label: 'Study', icon: Brain },
  { id: 'flame', label: 'Streak', icon: Flame },
  { id: 'clock', label: 'Timer', icon: Clock },
  { id: 'droplet', label: 'Hydrate', icon: Droplet },
  { id: 'dumbbell', label: 'Move', icon: Dumbbell },
  { id: 'pen', label: 'Write', icon: PenLine },
  { id: 'code', label: 'Code', icon: Code2 },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'sun', label: 'Morning', icon: Sun },
  { id: 'moon', label: 'Evening', icon: Moon },
  { id: 'heart', label: 'Care', icon: Heart },
  { id: 'coffee', label: 'Break', icon: Coffee },
];

export const HABIT_COLORS = [
  '#7664D8', // Primary purple
  '#A99AF5', // Light violet
  '#56B898', // Calm teal-mint
  '#E6B86A', // Warm gold
  '#DF7FA0', // Soft rose
  '#6BA8E5', // Sky blue
  '#E28A6B', // Warm peach
  '#7DC8B8', // Seafoam
];

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function getHabitIcon(iconId?: string) {
  const match = HABIT_ICON_OPTIONS.find((item) => item.id === iconId);
  return match?.icon ?? Target;
}

export function AnimatedHabitCheck({
  checked,
  color = '#7664D8',
  onClick,
  ariaLabel,
  size = 'md',
}: {
  checked: boolean;
  color?: string;
  onClick: () => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}) {
  const box = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';
  const circle = size === 'sm' ? 'w-6 h-6' : 'w-7 h-7';
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={ariaLabel}
      aria-pressed={checked}
      className={`focus-ring motion-press ${box} rounded-full flex items-center justify-center shrink-0 cursor-pointer`}
    >
      <span
        className={`${circle} rounded-full flex items-center justify-center border-[2.2px] transition-colors duration-200 ${
          checked ? 'motion-check-pop' : ''
        }`}
        style={{
          borderColor: checked ? color : `color-mix(in srgb, ${color} 68%, var(--border-strong))`,
          backgroundColor: checked ? color : 'transparent',
          color: '#FFFFFF',
        }}
      >
        {checked && (
          <svg
            viewBox="0 0 24 24"
            className="w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" className="motion-check-stroke" />
          </svg>
        )}
      </span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Compact Home Section                                                       */
/* -------------------------------------------------------------------------- */

interface HabitHomeSectionProps {
  habits: Habit[];
  onToggleComplete: (habit: Habit, date: string) => void;
  onOpenDetails: (habit: Habit) => void;
  onOpenAdd: () => void;
  onViewAll: () => void;
}

export function HabitHomeSection({
  habits,
  onToggleComplete,
  onOpenDetails,
  onOpenAdd,
  onViewAll,
}: HabitHomeSectionProps) {
  const todayStr = getTodayStr();

  const activeHabits = useMemo(
    () =>
      habits
        .filter((h) => !h.archived)
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [habits]
  );

  const todayHabits = useMemo(
    () => activeHabits.filter((h) => isHabitScheduledForDate(h, todayStr)),
    [activeHabits, todayStr]
  );

  const completedToday = useMemo(
    () => todayHabits.filter((h) => (h.logs[todayStr] ?? 0) >= h.targetValue).length,
    [todayHabits, todayStr]
  );

  const totalToday = todayHabits.length;
  const pct = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;
  const preview = (todayHabits.length > 0 ? todayHabits : activeHabits).slice(0, 4);

  return (
    <section className="space-y-3" aria-label="Habit Tracker">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2
            className="font-display text-[21px] font-bold tracking-[-0.015em]"
            style={{ color: 'var(--text-main)' }}
          >
            Habit Tracker
          </h2>
          <p className="text-[12px] font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {totalToday > 0
              ? `${completedToday} of ${totalToday} completed today · ${pct}%`
              : activeHabits.length > 0
                ? 'No habits scheduled today'
                : 'Build calm daily consistency'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAdd}
            className="focus-ring motion-press min-h-[36px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: 'var(--primary-tint)',
              color: 'var(--accent)',
            }}
          >
            <Plus size={14} strokeWidth={2.5} />
            Add Habit
          </button>
          <button
            type="button"
            onClick={onViewAll}
            className="focus-ring motion-press min-h-[36px] px-2.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-0.5 cursor-pointer hover:bg-[var(--surface-raised)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            View All
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* Compact animated completion indicator */}
      {totalToday > 0 && (
        <div
          className="w-full h-1.5 rounded-full overflow-hidden"
          style={{ backgroundColor: 'var(--surface-raised)' }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Daily habits completion"
        >
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg, var(--primary) 0%, var(--accent) 100%)',
            }}
          />
        </div>
      )}

      {preview.length === 0 ? (
        <div
          className="rounded-[22px] p-4 flex items-center justify-between gap-3 border border-[var(--border)]"
          style={{ backgroundColor: 'var(--surface)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--accent)' }}
            >
              <Target size={19} />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold truncate">Start your first habit</p>
              <p className="text-[12px] truncate" style={{ color: 'var(--text-secondary)' }}>
                Track reading, revision, or daily practice.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdd}
            className="focus-ring motion-press min-h-[38px] px-4 rounded-full text-[12px] font-bold shrink-0 cursor-pointer"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
          >
            Add
          </button>
        </div>
      ) : (
        <div
          className="rounded-[22px] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          {preview.map((habit) => {
            const val = habit.logs[todayStr] ?? 0;
            const done = val >= habit.targetValue;
            const streak = getHabitStreak(habit, todayStr);
            const color = habit.color || '#7664D8';
            const Icon = getHabitIcon(habit.icon);
            return (
              <div
                key={habit.id}
                className="motion-row px-3.5 py-2.5 flex items-center gap-3 hover:bg-[var(--surface-raised)]/55"
              >
                <button
                  type="button"
                  onClick={() => onOpenDetails(habit)}
                  className="focus-ring flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <span
                    className="w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`,
                      color,
                    }}
                  >
                    <Icon size={18} strokeWidth={2.1} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[14px] font-semibold truncate transition-opacity ${
                        done ? 'line-through opacity-75' : ''
                      }`}
                    >
                      {habit.title}
                    </div>
                    <div
                      className="text-[11px] tabular-nums truncate mt-0.5 flex items-center gap-1.5"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span>
                        {val}/{habit.targetValue} {habit.unit}
                      </span>
                      {streak > 0 && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5 font-semibold" style={{ color }}>
                            <Flame size={11} />
                            {streak}d
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                <AnimatedHabitCheck
                  checked={done}
                  color={color}
                  size="sm"
                  onClick={() => onToggleComplete(habit, todayStr)}
                  ariaLabel={done ? `Uncheck ${habit.title}` : `Complete ${habit.title}`}
                />
              </div>
            );
          })}
          {todayHabits.length > 4 && (
            <button
              type="button"
              onClick={onViewAll}
              className="focus-ring w-full py-2.5 text-[12px] font-semibold text-center hover:bg-[var(--surface-raised)] cursor-pointer transition-colors"
              style={{ color: 'var(--accent)' }}
            >
              Show {todayHabits.length - 4} more habit{todayHabits.length - 4 === 1 ? '' : 's'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Full Dedicated Habit Tracker Screen                                        */
/* -------------------------------------------------------------------------- */

interface HabitsScreenProps {
  habits: Habit[];
  subjects: Subject[];
  onBack: () => void;
  onAddHabit: (habit: Habit) => void;
  onUpdateHabit: (id: string, patch: Partial<Habit>) => void;
  onDeleteHabit: (id: string) => void;
  onLogHabit: (habitId: string, date: string, value: number) => void;
  onReorderHabits: (orderedIds: string[]) => void;
  openAddSignal?: boolean;
  onClearAddSignal?: () => void;
  initialDetailHabitId?: string | null;
  onClearInitialDetail?: () => void;
}

export function HabitsScreen({
  habits,
  subjects,
  onBack,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
  onLogHabit,
  onReorderHabits,
  openAddSignal = false,
  onClearAddSignal,
  initialDetailHabitId = null,
  onClearInitialDetail,
}: HabitsScreenProps) {
  const todayStr = getTodayStr();
  const [filter, setFilter] = useState<'active' | 'archived'>('active');
  const [formOpen, setFormOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [detailsHabitId, setDetailsHabitId] = useState<string | null>(null);
  const [reminderHabitId, setReminderHabitId] = useState<string | null>(null);
  const [confirmDeleteHabit, setConfirmDeleteHabit] = useState<Habit | null>(null);
  const [confirmArchiveHabit, setConfirmArchiveHabit] = useState<Habit | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  useEffect(() => {
    if (openAddSignal) {
      setEditingHabit(null);
      setFormOpen(true);
      onClearAddSignal?.();
    }
  }, [openAddSignal, onClearAddSignal]);

  useEffect(() => {
    if (initialDetailHabitId) {
      setDetailsHabitId(initialDetailHabitId);
      onClearInitialDetail?.();
    }
  }, [initialDetailHabitId, onClearInitialDetail]);

  const activeHabits = useMemo(
    () =>
      habits
        .filter((h) => !h.archived)
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [habits]
  );

  const archivedHabits = useMemo(
    () =>
      habits
        .filter((h) => h.archived)
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [habits]
  );

  const shownHabits = filter === 'active' ? activeHabits : archivedHabits;
  const detailsHabit = detailsHabitId ? habits.find((h) => h.id === detailsHabitId) ?? null : null;
  const reminderHabit = reminderHabitId ? habits.find((h) => h.id === reminderHabitId) ?? null : null;
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const todayScheduled = useMemo(
    () => activeHabits.filter((h) => isHabitScheduledForDate(h, todayStr)),
    [activeHabits, todayStr]
  );

  const completedToday = useMemo(
    () => todayScheduled.filter((h) => (h.logs[todayStr] ?? 0) >= h.targetValue).length,
    [todayScheduled, todayStr]
  );

  const avgRate = useMemo(() => {
    if (activeHabits.length === 0) return 0;
    const sum = activeHabits.reduce((acc, h) => acc + getHabitCompletionRate(h, 30, todayStr), 0);
    return Math.round(sum / activeHabits.length);
  }, [activeHabits, todayStr]);

  const topStreak = useMemo(() => {
    if (activeHabits.length === 0) return 0;
    return Math.max(...activeHabits.map((h) => getHabitStreak(h, todayStr)));
  }, [activeHabits, todayStr]);

  const toggleHabitDate = (habit: Habit, date: string) => {
    const cur = habit.logs[date] ?? 0;
    const next = cur >= habit.targetValue ? 0 : habit.targetValue;
    onLogHabit(habit.id, date, next);
  };

  const stepHabitValue = (habit: Habit, delta: number) => {
    const cur = habit.logs[todayStr] ?? 0;
    const next = Math.max(0, Math.min(habit.targetValue * 4, cur + delta));
    onLogHabit(habit.id, todayStr, next);
  };

  const moveHabit = (habitId: string, dir: -1 | 1) => {
    const list = activeHabits.map((h) => h.id);
    const idx = list.indexOf(habitId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    onReorderHabits(list);
  };

  const handleDropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const list = activeHabits.map((h) => h.id);
    const from = list.indexOf(dragId);
    const to = list.indexOf(targetId);
    if (from < 0 || to < 0) return;
    list.splice(from, 1);
    list.splice(to, 0, dragId);
    onReorderHabits(list);
    setDragId(null);
  };

  const todayPct =
    todayScheduled.length > 0 ? Math.round((completedToday / todayScheduled.length) * 100) : 0;

  return (
    <CurvedHeader
      tone="purple"
      title="Habit Tracker"
      subtitle="Build steady routines backed by real daily completion history."
      actions={
        <>
          <PillButton tone="purple" variant="outline" onClick={onBack}>
            <ArrowLeft size={15} />
            Back
          </PillButton>
          <PillButton
            tone="purple"
            onClick={() => {
              setEditingHabit(null);
              setFormOpen(true);
            }}
          >
            <Plus size={16} strokeWidth={2.4} />
            Add Habit
          </PillButton>
        </>
      }
    >
      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <SoftCard className="p-4 space-y-1">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Today
          </div>
          <div className="font-display text-2xl font-bold tabular-nums">
            {completedToday}/{todayScheduled.length}
          </div>
          <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-raised)' }}>
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${todayPct}%`,
                backgroundColor: 'var(--primary)',
              }}
            />
          </div>
        </SoftCard>

        <SoftCard className="p-4 space-y-1">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Best active streak
          </div>
          <div className="font-display text-2xl font-bold tabular-nums flex items-center gap-1.5">
            <Flame size={19} style={{ color: 'var(--accent)' }} />
            {topStreak}d
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Consecutive days
          </div>
        </SoftCard>

        <SoftCard className="p-4 space-y-1">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            30-day rate
          </div>
          <div className="font-display text-2xl font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
            {avgRate}%
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            From saved logs
          </div>
        </SoftCard>
      </div>

      {/* Filter */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SegmentedPill
          tone="purple"
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setOpenMenuId(null);
          }}
          options={[
            { id: 'active', label: `Active (${activeHabits.length})` },
            { id: 'archived', label: `Archived (${archivedHabits.length})` },
          ]}
        />
        {filter === 'active' && activeHabits.length > 1 && (
          <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Drag handle or use menu to reorder
          </span>
        )}
      </div>

      {/* List */}
      {shownHabits.length === 0 ? (
        <EmptyState
          tone="purple"
          icon={filter === 'active' ? Target : Archive}
          title={filter === 'active' ? 'No habits yet' : 'No archived habits'}
          description={
            filter === 'active'
              ? 'Create a daily, weekday, custom-day, or weekly-frequency habit to track streaks and real progress.'
              : 'Habits you archive are kept safely here along with their complete historical logs.'
          }
          actionLabel={filter === 'active' ? 'Add Habit' : undefined}
          onAction={
            filter === 'active'
              ? () => {
                  setEditingHabit(null);
                  setFormOpen(true);
                }
              : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {shownHabits.map((habit, index) => {
            const val = habit.logs[todayStr] ?? 0;
            const done = val >= habit.targetValue;
            const pct = Math.min(100, Math.round((val / Math.max(1, habit.targetValue)) * 100));
            const streak = getHabitStreak(habit, todayStr);
            const best = getHabitBestStreak(habit, todayStr);
            const color = habit.color || '#7664D8';
            const Icon = getHabitIcon(habit.icon);
            const subj = habit.subjectId ? subjectMap.get(habit.subjectId) : undefined;
            const step = habit.targetType === 'minutes' ? Math.max(5, Math.round(habit.targetValue / 4)) : 1;

            return (
              <div
                key={habit.id}
                draggable={filter === 'active'}
                onDragStart={() => setDragId(habit.id)}
                onDragOver={(e) => {
                  if (filter === 'active') e.preventDefault();
                }}
                onDrop={() => handleDropOn(habit.id)}
                className="motion-row relative rounded-[22px] p-4 border border-[var(--border)] flex flex-col gap-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  boxShadow: 'var(--shadow-card)',
                  opacity: dragId === habit.id ? 0.6 : 1,
                }}
              >
                <div className="flex items-center gap-3">
                  {filter === 'active' && activeHabits.length > 1 && (
                    <span
                      className="hidden sm:flex text-[var(--text-secondary)]/55 cursor-grab shrink-0"
                      aria-hidden="true"
                    >
                      <GripVertical size={17} />
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setDetailsHabitId(habit.id)}
                    className="focus-ring flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <span
                      className="w-11 h-11 rounded-[15px] flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`,
                        color,
                      }}
                    >
                      <Icon size={20} strokeWidth={2.1} />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-[15px] font-bold truncate ${
                            done && !habit.archived ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {habit.title}
                        </span>
                        {habit.reminderEnabled && habit.reminderTime && (
                          <Bell size={13} style={{ color: 'var(--accent)' }} className="shrink-0" />
                        )}
                      </div>
                      <div
                        className="text-[12px] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 tabular-nums"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span>{getHabitScheduleLabel(habit)}</span>
                        {subj && <span>· {subj.name}</span>}
                        <span>
                          · {streak}d streak (best {best}d)
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0 relative">
                    {!habit.archived && (
                      <AnimatedHabitCheck
                        checked={done}
                        color={color}
                        onClick={() => toggleHabitDate(habit, todayStr)}
                        ariaLabel={done ? `Uncheck ${habit.title}` : `Complete ${habit.title}`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setOpenMenuId((cur) => (cur === habit.id ? null : habit.id))}
                      aria-label={`More options for ${habit.title}`}
                      className="focus-ring motion-press w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <MoreVertical size={17} />
                    </button>

                    {openMenuId === habit.id && (
                      <div
                        className="motion-modal-panel absolute right-0 top-11 w-48 rounded-[18px] p-1.5 border border-[var(--border-strong)] z-40"
                        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setDetailsHabitId(habit.id);
                          }}
                          className="focus-ring w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                        >
                          <CalendarDays size={15} style={{ color: 'var(--accent)' }} />
                          Details & history
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setEditingHabit(habit);
                            setFormOpen(true);
                          }}
                          className="focus-ring w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                        >
                          <Pencil size={15} style={{ color: 'var(--text-secondary)' }} />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setReminderHabitId(habit.id);
                          }}
                          className="focus-ring w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                        >
                          <Bell size={15} style={{ color: 'var(--text-secondary)' }} />
                          Reminder
                        </button>
                        {!habit.archived && index > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              moveHabit(habit.id, -1);
                            }}
                            className="focus-ring w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                          >
                            <ArrowUp size={15} style={{ color: 'var(--text-secondary)' }} />
                            Move up
                          </button>
                        )}
                        {!habit.archived && index < shownHabits.length - 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              moveHabit(habit.id, 1);
                            }}
                            className="focus-ring w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                          >
                            <ArrowDown size={15} style={{ color: 'var(--text-secondary)' }} />
                            Move down
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            if (habit.archived) {
                              onUpdateHabit(habit.id, { archived: false });
                            } else {
                              setConfirmArchiveHabit(habit);
                            }
                          }}
                          className="focus-ring w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                        >
                          {habit.archived ? (
                            <>
                              <ArchiveRestore size={15} style={{ color: 'var(--habits)' }} />
                              Restore
                            </>
                          ) : (
                            <>
                              <Archive size={15} style={{ color: 'var(--money)' }} />
                              Archive
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setConfirmDeleteHabit(habit);
                          }}
                          className="focus-ring w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--error-soft)] cursor-pointer"
                          style={{ color: 'var(--error)' }}
                        >
                          <Trash2 size={15} />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Partial logging progress bar & stepper */}
                {!habit.archived && (
                  <div className="flex items-center gap-3">
                    <div
                      className="flex-1 h-1.5 rounded-full overflow-hidden"
                      style={{ backgroundColor: 'var(--surface-raised)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300 ease-out"
                        style={{ width: `${pct}%`, backgroundColor: color }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold tabular-nums shrink-0" style={{ color: 'var(--text-secondary)' }}>
                      {val}/{habit.targetValue} {habit.unit}
                    </span>
                    {habit.targetValue > 1 && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => stepHabitValue(habit, -step)}
                          aria-label={`Decrease ${habit.title}`}
                          disabled={val <= 0}
                          className="focus-ring motion-press w-7 h-7 rounded-full border border-[var(--border)] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                        >
                          <Minus size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => stepHabitValue(habit, step)}
                          aria-label={`Add progress to ${habit.title}`}
                          className="focus-ring motion-press w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
                          style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modals & Sheets */}
      {formOpen && (
        <HabitFormModal
          habit={editingHabit}
          subjects={subjects}
          nextOrder={activeHabits.length}
          onClose={() => {
            setFormOpen(false);
            setEditingHabit(null);
          }}
          onSave={(saved) => {
            if (editingHabit) {
              onUpdateHabit(editingHabit.id, saved);
            } else {
              onAddHabit(saved);
            }
            setFormOpen(false);
            setEditingHabit(null);
          }}
        />
      )}

      {detailsHabit && (
        <HabitDetailsModal
          habit={detailsHabit}
          subject={detailsHabit.subjectId ? subjectMap.get(detailsHabit.subjectId) : undefined}
          onClose={() => setDetailsHabitId(null)}
          onToggleDate={(date) => toggleHabitDate(detailsHabit, date)}
          onOpenEdit={() => {
            setDetailsHabitId(null);
            setEditingHabit(detailsHabit);
            setFormOpen(true);
          }}
          onOpenReminder={() => {
            setDetailsHabitId(null);
            setReminderHabitId(detailsHabit.id);
          }}
          onRequestArchive={() => {
            const h = detailsHabit;
            setDetailsHabitId(null);
            if (h.archived) onUpdateHabit(h.id, { archived: false });
            else setConfirmArchiveHabit(h);
          }}
          onRequestDelete={() => {
            const h = detailsHabit;
            setDetailsHabitId(null);
            setConfirmDeleteHabit(h);
          }}
        />
      )}

      {reminderHabit && (
        <HabitReminderModal
          habit={reminderHabit}
          onClose={() => setReminderHabitId(null)}
          onSave={(enabled, time) => {
            onUpdateHabit(reminderHabit.id, {
              reminderEnabled: enabled,
              reminderTime: time || undefined,
            });
            setReminderHabitId(null);
          }}
        />
      )}

      {confirmDeleteHabit && (
        <HabitConfirmDialog
          title={`Delete "${confirmDeleteHabit.title}"?`}
          message="This removes the habit and its saved history. Consider archiving it instead if you want to keep past logs."
          confirmLabel="Delete habit"
          danger
          onCancel={() => setConfirmDeleteHabit(null)}
          onConfirm={() => {
            onDeleteHabit(confirmDeleteHabit.id);
            setConfirmDeleteHabit(null);
          }}
        />
      )}

      {confirmArchiveHabit && (
        <HabitConfirmDialog
          title={`Archive "${confirmArchiveHabit.title}"?`}
          message="Archived habits leave your daily list while keeping every completed day and streak record safe. You can restore it anytime."
          confirmLabel="Archive"
          onCancel={() => setConfirmArchiveHabit(null)}
          onConfirm={() => {
            onUpdateHabit(confirmArchiveHabit.id, { archived: true });
            setConfirmArchiveHabit(null);
          }}
        />
      )}
    </CurvedHeader>
  );
}

/* -------------------------------------------------------------------------- */
/* 1 & 2. Add Habit Popup / Edit Habit Bottom Sheet                           */
/* -------------------------------------------------------------------------- */

interface HabitFormModalProps {
  habit?: Habit | null;
  subjects: Subject[];
  nextOrder?: number;
  onClose: () => void;
  onSave: (habit: Habit) => void;
}

export function HabitFormModal({
  habit = null,
  subjects,
  nextOrder = 0,
  onClose,
  onSave,
}: HabitFormModalProps) {
  const isEdit = Boolean(habit);
  const [title, setTitle] = useState(habit?.title ?? '');
  const [description, setDescription] = useState(habit?.description ?? '');
  const [icon, setIcon] = useState(habit?.icon ?? 'target');
  const [color, setColor] = useState(habit?.color ?? HABIT_COLORS[0]);
  const [scheduleType, setScheduleType] = useState<'daily' | 'weekdays' | 'custom' | 'weekly'>(() => {
    if (!habit) return 'daily';
    if (habit.scheduleType) return habit.scheduleType;
    if (Array.isArray(habit.schedule)) return 'custom';
    return habit.schedule;
  });
  const [customDays, setCustomDays] = useState<number[]>(
    Array.isArray(habit?.schedule) ? habit!.schedule : [1, 3, 5]
  );
  const [weeklyTarget, setWeeklyTarget] = useState(habit?.weeklyTarget ?? 3);
  const [targetType, setTargetType] = useState<'count' | 'minutes'>(habit?.targetType ?? 'count');
  const [targetValue, setTargetValue] = useState(habit?.targetValue ?? 1);
  const [unit, setUnit] = useState(habit?.unit ?? 'time');
  const [subjectId, setSubjectId] = useState(habit?.subjectId ?? subjects[0]?.id ?? '');
  const [reminderEnabled, setReminderEnabled] = useState(Boolean(habit?.reminderEnabled));
  const [reminderTime, setReminderTime] = useState(habit?.reminderTime ?? '08:30');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleDay = (d: number) => {
    setCustomDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const schedule: Habit['schedule'] =
      scheduleType === 'custom'
        ? customDays.length > 0
          ? customDays
          : 'daily'
        : scheduleType === 'weekly'
          ? 'daily'
          : scheduleType;

    const safeTarget = Math.max(1, Math.min(600, Number(targetValue) || 1));
    const finalUnit = targetType === 'minutes' ? 'min' : unit.trim() || (safeTarget === 1 ? 'time' : 'times');

    onSave({
      id: habit?.id ?? createId('hab'),
      title: cleanTitle,
      description: description.trim() || undefined,
      icon,
      color,
      schedule,
      scheduleType,
      weeklyTarget: scheduleType === 'weekly' ? Math.max(1, Math.min(7, Number(weeklyTarget) || 3)) : undefined,
      targetType,
      targetValue: safeTarget,
      unit: finalUnit,
      subjectId: subjectId || undefined,
      reminderEnabled,
      reminderTime: reminderEnabled ? reminderTime : undefined,
      archived: habit?.archived ?? false,
      order: habit?.order ?? nextOrder,
      createdAt: habit?.createdAt ?? Date.now(),
      logs: habit?.logs ?? {},
    });
  };

  const inputClass =
    'focus-ring w-full min-h-[42px] px-3.5 rounded-[14px] text-sm border border-[var(--border)] bg-[var(--bg)]';

  return (
    <div
      className="motion-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[3px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Edit Habit' : 'Add Habit'}
      onClick={onClose}
    >
      <div
        className="motion-modal-panel w-full sm:max-w-lg rounded-t-[28px] sm:rounded-[28px] max-h-[90vh] overflow-y-auto border border-[var(--border-strong)]"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mt-3 sm:hidden" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--border)]">
          <h2 className="font-display text-lg font-bold">{isEdit ? 'Edit Habit' : 'Add Habit'}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close habit form"
            className="focus-ring motion-press w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Habit name
            </label>
            <input
              autoFocus
              required
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Read 20 pages, Review flashcards"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Description (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short cue or intention"
              className={inputClass}
            />
          </div>

          {/* Icon picker */}
          <div>
            <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
              Icon
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {HABIT_ICON_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = icon === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.label}
                    aria-label={opt.label}
                    onClick={() => setIcon(opt.id)}
                    className="focus-ring motion-press aspect-square rounded-[12px] flex items-center justify-center border cursor-pointer"
                    style={{
                      backgroundColor: active ? `color-mix(in srgb, ${color} 22%, transparent)` : 'var(--bg)',
                      borderColor: active ? color : 'var(--border)',
                      color: active ? color : 'var(--text-secondary)',
                    }}
                  >
                    <Icon size={17} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color picker */}
          <div>
            <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
              Color
            </div>
            <div className="flex flex-wrap gap-2.5">
              {HABIT_COLORS.map((swatch) => {
                const active = color === swatch;
                return (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Choose color ${swatch}`}
                    onClick={() => setColor(swatch)}
                    className="focus-ring motion-press w-8 h-8 rounded-full flex items-center justify-center cursor-pointer border-2"
                    style={{
                      backgroundColor: swatch,
                      borderColor: active ? 'var(--text-main)' : 'transparent',
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Schedule */}
          <div className="space-y-2">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Schedule
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekdays', label: 'Weekdays' },
                  { id: 'custom', label: 'Pick days' },
                  { id: 'weekly', label: 'Weekly' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScheduleType(opt.id)}
                  className="focus-ring motion-press min-h-[38px] rounded-[12px] text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: scheduleType === opt.id ? 'var(--primary-tint)' : 'var(--bg)',
                    borderColor: scheduleType === opt.id ? 'var(--primary)' : 'var(--border)',
                    color: scheduleType === opt.id ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {scheduleType === 'custom' && (
              <div className="grid grid-cols-7 gap-1.5 pt-1">
                {WEEKDAY_LABELS.map((lbl, idx) => {
                  const active = customDays.includes(idx);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className="focus-ring motion-press min-h-[36px] rounded-[11px] text-[11px] font-semibold border cursor-pointer"
                      style={{
                        backgroundColor: active ? color : 'var(--bg)',
                        borderColor: active ? color : 'var(--border)',
                        color: active ? '#FFFFFF' : 'var(--text-secondary)',
                      }}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            )}
            {scheduleType === 'weekly' && (
              <div className="flex items-center justify-between gap-3 pt-1 px-3 py-2.5 rounded-[14px] bg-[var(--bg)] border border-[var(--border)]">
                <span className="text-xs font-medium">Times per week</span>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={weeklyTarget}
                  onChange={(e) => setWeeklyTarget(Number(e.target.value))}
                  className="w-16 min-h-[34px] text-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] text-sm font-bold tabular-nums focus-ring"
                />
              </div>
            )}
          </div>

          {/* Target */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Goal type
              </label>
              <select
                value={targetType}
                onChange={(e) => {
                  const next = e.target.value as 'count' | 'minutes';
                  setTargetType(next);
                  setUnit(next === 'minutes' ? 'min' : 'time');
                }}
                className={inputClass}
              >
                <option value="count">Count</option>
                <option value="minutes">Minutes</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Target
              </label>
              <input
                type="number"
                min={1}
                max={600}
                value={targetValue}
                onChange={(e) => setTargetValue(Number(e.target.value))}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Unit
              </label>
              <input
                type="text"
                value={targetType === 'minutes' ? 'min' : unit}
                disabled={targetType === 'minutes'}
                onChange={(e) => setUnit(e.target.value)}
                className={`${inputClass} disabled:opacity-60`}
              />
            </div>
          </div>

          {/* Subject & optional reminder */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Subject
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className={inputClass}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Preferred reminder
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  aria-label="Enable habit reminder"
                  className="w-4 h-4 accent-[var(--primary)] cursor-pointer shrink-0"
                />
                <input
                  type="time"
                  value={reminderTime}
                  disabled={!reminderEnabled}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className={`${inputClass} disabled:opacity-45`}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2 safe-pb">
            <PillButton tone="purple" variant="outline" onClick={onClose}>
              Cancel
            </PillButton>
            <PillButton tone="purple" type="submit">
              {isEdit ? 'Save changes' : 'Create habit'}
            </PillButton>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Habit Details Sheet                                                     */
/* -------------------------------------------------------------------------- */

function HabitDetailsModal({
  habit,
  subject,
  onClose,
  onToggleDate,
  onOpenEdit,
  onOpenReminder,
  onRequestArchive,
  onRequestDelete,
}: {
  habit: Habit;
  subject?: Subject;
  onClose: () => void;
  onToggleDate: (date: string) => void;
  onOpenEdit: () => void;
  onOpenReminder: () => void;
  onRequestArchive: () => void;
  onRequestDelete: () => void;
}) {
  const todayStr = getTodayStr();
  const last28 = useMemo(() => getLastNDays(28, todayStr), [todayStr]);
  const color = habit.color || '#7664D8';
  const Icon = getHabitIcon(habit.icon);
  const currentStreak = getHabitStreak(habit, todayStr);
  const bestStreak = getHabitBestStreak(habit, todayStr);
  const completionRate = getHabitCompletionRate(habit, 30, todayStr);

  const recentActivity = useMemo(
    () =>
      Object.entries(habit.logs)
        .filter(([, val]) => val > 0)
        .sort((a, b) => b[0].localeCompare(a[0]))
        .slice(0, 8),
    [habit.logs]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="motion-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[3px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${habit.title} details`}
      onClick={onClose}
    >
      <div
        className="motion-modal-panel w-full sm:max-w-lg rounded-t-[28px] sm:rounded-[28px] max-h-[88vh] overflow-y-auto border border-[var(--border-strong)] p-5 space-y-5"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`,
                color,
              }}
            >
              <Icon size={23} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold truncate">{habit.title}</h2>
              <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                {getHabitScheduleLabel(habit)}
                {subject ? ` · ${subject.name}` : ''}
                {habit.archived ? ' · Archived' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="focus-ring motion-press w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] shrink-0 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {habit.description && (
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {habit.description}
          </p>
        )}

        {/* Real Stats */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-center">
            <div className="font-display text-xl font-bold tabular-nums" style={{ color }}>
              {currentStreak}d
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Current
            </div>
          </div>
          <div className="p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-center">
            <div className="font-display text-xl font-bold tabular-nums">{bestStreak}d</div>
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Best streak
            </div>
          </div>
          <div className="p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-center">
            <div className="font-display text-xl font-bold tabular-nums">{completionRate}%</div>
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              30-day rate
            </div>
          </div>
        </div>

        {/* Calendar History (interactive correction) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Calendar history (28 days)
            </h3>
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Tap day to adjust
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {last28.map((dStr) => {
              const val = habit.logs[dStr] ?? 0;
              const done = val >= habit.targetValue;
              const partial = val > 0 && !done;
              const [, , dayNum] = dStr.split('-').map(Number);
              return (
                <button
                  key={dStr}
                  type="button"
                  onClick={() => onToggleDate(dStr)}
                  title={`${dStr}: ${val}/${habit.targetValue} ${habit.unit}`}
                  className="focus-ring motion-press h-10 rounded-[12px] text-xs font-bold tabular-nums border cursor-pointer"
                  style={{
                    backgroundColor: done
                      ? color
                      : partial
                        ? `color-mix(in srgb, ${color} 22%, transparent)`
                        : 'var(--bg)',
                    borderColor: dStr === todayStr ? 'var(--accent)' : 'var(--border)',
                    color: done ? '#FFFFFF' : partial ? color : 'var(--text-secondary)',
                  }}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reminder Config Row */}
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)]">
          <div className="flex items-center gap-2.5 min-w-0">
            {habit.reminderEnabled ? (
              <Bell size={16} style={{ color: 'var(--accent)' }} />
            ) : (
              <BellOff size={16} style={{ color: 'var(--text-secondary)' }} />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold">Reminder</div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                {habit.reminderEnabled && habit.reminderTime
                  ? `Daily at ${formatTimeDisplay(habit.reminderTime)}`
                  : 'Off'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenReminder}
            className="focus-ring motion-press px-3 min-h-[32px] rounded-full text-xs font-semibold border border-[var(--border-strong)] cursor-pointer hover:bg-[var(--surface-raised)]"
          >
            Configure
          </button>
        </div>

        {/* Recent Activity */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Recent activity
          </h3>
          {recentActivity.length === 0 ? (
            <p className="text-xs py-2" style={{ color: 'var(--text-secondary)' }}>
              No completions logged yet. Complete today or tap a calendar day above.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3">
              {recentActivity.map(([date, val]) => (
                <div key={date} className="py-2 flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium">{formatShortDate(date)}</span>
                  <span style={{ color: val >= habit.targetValue ? color : 'var(--text-secondary)' }} className="font-semibold">
                    {val}/{habit.targetValue} {habit.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)] safe-pb">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRequestArchive}
              className="focus-ring motion-press min-h-[38px] px-3.5 rounded-full text-xs font-semibold border border-[var(--border)] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--surface-raised)]"
            >
              {habit.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
              {habit.archived ? 'Restore' : 'Archive'}
            </button>
            <button
              type="button"
              onClick={onRequestDelete}
              className="focus-ring motion-press min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--error-soft)]"
              style={{ color: 'var(--error)' }}
            >
              <Trash2 size={14} />
              Delete
            </button>
          </div>
          <PillButton tone="purple" onClick={onOpenEdit} className="min-h-[38px] px-4 text-xs">
            <Pencil size={13} />
            Edit
          </PillButton>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Reminder Configuration Sheet                                            */
/* -------------------------------------------------------------------------- */

function HabitReminderModal({
  habit,
  onClose,
  onSave,
}: {
  habit: Habit;
  onClose: () => void;
  onSave: (enabled: boolean, time: string) => void;
}) {
  const [enabled, setEnabled] = useState(Boolean(habit.reminderEnabled));
  const [time, setTime] = useState(habit.reminderTime ?? '08:30');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="motion-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[3px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Habit reminder"
      onClick={onClose}
    >
      <div
        className="motion-modal-panel w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] border border-[var(--border-strong)] p-5 space-y-4"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <IconTile icon={Bell} tone="purple" size="sm" />
            <h2 className="font-display text-lg font-bold">Habit Reminder</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminder sheet"
            className="focus-ring motion-press w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Set a gentle in-app reminder for <strong>{habit.title}</strong>. Browser notifications also trigger when enabled in Settings.
        </p>

        <label className="flex items-center justify-between p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] cursor-pointer">
          <span className="text-sm font-semibold">Enable reminder</span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="w-5 h-5 accent-[var(--primary)] cursor-pointer"
          />
        </label>

        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            Reminder time
          </label>
          <input
            type="time"
            value={time}
            disabled={!enabled}
            onChange={(e) => setTime(e.target.value)}
            className="focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm border border-[var(--border)] bg-[var(--bg)] disabled:opacity-45"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1 safe-pb">
          <PillButton tone="purple" variant="outline" onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton tone="purple" onClick={() => onSave(enabled, time)}>
            Save
          </PillButton>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5 & 6. Compact Delete / Archive Confirmation Dialog                        */
/* -------------------------------------------------------------------------- */

function HabitConfirmDialog({
  title,
  message,
  confirmLabel,
  danger = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div
      className="motion-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onCancel}
    >
      <div
        className="motion-modal-panel w-full max-w-sm rounded-[24px] p-5 space-y-4 border border-[var(--border-strong)]"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-display text-lg font-bold">{title}</h2>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {message}
        </p>
        <div className="flex justify-end gap-2.5 pt-1">
          <PillButton tone="purple" variant="outline" onClick={onCancel} className="min-h-[40px] px-4 text-xs">
            Cancel
          </PillButton>
          <button
            type="button"
            onClick={onConfirm}
            className="focus-ring motion-press min-h-[40px] px-5 rounded-full text-xs font-bold text-white cursor-pointer"
            style={{ backgroundColor: danger ? '#B3261E' : 'var(--primary)' }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
