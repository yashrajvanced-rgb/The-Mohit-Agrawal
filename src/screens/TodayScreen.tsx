import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Menu,
  Play,
  ListTodo,
  Clock,
  Check,
  SlidersHorizontal,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  MoreVertical,
  Target,
  Timer,
  NotebookPen,
  BarChart3,
  CalendarClock,
  CalendarDays,
  Search,
  Settings as SettingsIcon,
  Sun,
  Moon,
  BookOpen,
  PenLine,
  GraduationCap,
  Footprints,
  Trash2,
  ArrowRight,
  AlertTriangle,
  GripVertical,
  X,
  Pencil,
  Bell,
  Sparkles,
  RotateCcw,
  Image as ImageIcon,
} from 'lucide-react';
import type { ExamCountdown, FocusSession, Habit, NavTab, Subject, Task, ThemeMode } from '../types';
import type { TodayIntelligenceSummary } from '../intelligence/engine';
import type { IntelligenceTab } from './IntelligenceScreen';
import type { RoutineLiveStatus } from '../routine/engine';
import {
  addDays,
  computeFocusStreak,
  formatDurationCompact,
  formatShortDate,
  formatTimeDisplay,
  getGreeting,
  getOverlappingTaskIds,
  getTodayStr,
  taskOccursOnDate,
  timeToMinutes,
} from '../utils';
import { DynamicHeroEnvironment } from '../components/DynamicHeroEnvironment';
import { LiveDayClock } from '../components/LiveDayClock';
import { DailyMotivationCard } from '../components/DailyMotivationCard';
import {
  TicketCountdownCard,
  TICKET_ROSE_PALETTE,
  TICKET_TEAL_PALETTE,
} from '../components/TicketCountdownCard';
import { HabitHomeSection } from '../components/HabitTracker';

interface TodayScreenProps {
  tasks: Task[];
  habits: Habit[];
  sessions: FocusSession[];
  subjects: Subject[];
  exams: ExamCountdown[];
  displayName: string;
  remindersCount: number;
  isFocusing: boolean;
  dailyTargetMinutes: number;
  restDayPerWeek: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (tab: NavTab) => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
  onOpenReminders: () => void;
  onOpenHabitsScreen: (detailHabitId?: string, openAdd?: boolean) => void;
  onStartFocusForTask: (task?: Task) => void;
  onToggleTask: (id: string) => void;
  onPostponeTask: (id: string) => void;
  onRescheduleTaskTime: (id: string, newStartHHMM: string) => void;
  onDeleteTask: (id: string) => void;
  onLogHabit: (habitId: string, date: string, value: number) => void;
  onDeleteHabit: (id: string) => void;
  onDeleteExam: (id: string) => void;
  onOpenQuickAdd: (tab: 'task' | 'habit' | 'exam' | 'note', time?: string) => void;
  onEditTask?: (task: Task) => void;
  onEditHabit?: (habit: Habit) => void;
  openHabitsSignal?: boolean;
  onClearOpenHabitsSignal?: () => void;
  intelligenceSummary: TodayIntelligenceSummary;
  onOpenIntelligence: (tab?: IntelligenceTab) => void;
  activeRoutineName?: string | null;
  routineLive?: RoutineLiveStatus | null;
  onOpenRoutine: (openImageExport?: boolean) => void;
}

type TaskFilter = 'all' | 'active' | 'done';

const TIMELINE_HOURS = Array.from({ length: 16 }, (_, i) => i + 7);

function getTaskTone(task: Task, index: number) {
  const tag = (task.tag ?? '').toLowerCase();
  const title = task.title.toLowerCase();

  if (task.done) {
    return {
      bg: 'var(--habits-tint)',
      color: 'var(--habits)',
      icon: title.includes('walk') || title.includes('stretch') ? Footprints : Check,
    };
  }
  if (tag.includes('read') || title.includes('read')) {
    return { bg: 'var(--planner-tint)', color: 'var(--planner)', icon: BookOpen };
  }
  if (tag.includes('writ') || title.includes('essay') || title.includes('note')) {
    return { bg: 'var(--money-tint)', color: 'var(--money)', icon: PenLine };
  }
  if (tag.includes('revis') || tag.includes('exam') || title.includes('exam') || title.includes('test')) {
    return { bg: 'var(--notes-tint)', color: 'var(--notes)', icon: GraduationCap };
  }

  const cycle = [
    { bg: 'var(--habits-tint)', color: 'var(--habits)', icon: Footprints },
    { bg: 'var(--primary-tint)', color: 'var(--primary)', icon: Clock },
    { bg: 'var(--planner-tint)', color: 'var(--planner)', icon: BookOpen },
    { bg: 'var(--notes-tint)', color: 'var(--notes)', icon: GraduationCap },
  ];
  return cycle[index % cycle.length];
}

function formatRangeShort(start?: string, end?: string, plannedMinutes?: number): string {
  if (!start) {
    return plannedMinutes ? `${plannedMinutes} min focus` : 'Anytime today';
  }
  const startLabel = formatTimeDisplay(start).toLowerCase();
  if (end) return `${startLabel} – ${formatTimeDisplay(end).toLowerCase()}`;
  return startLabel;
}

function parseLocalDateAt9AM(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 9, 0, 0);
}

function isTaskCurrentlyActive(task: Task, now: Date): boolean {
  if (!task.time || task.done) return false;
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const startMins = timeToMinutes(task.time);
  const endMins = task.endTime ? timeToMinutes(task.endTime) : startMins + (task.plannedMinutes ?? 60);
  return nowMins >= startMins && nowMins < endMins;
}

export function TodayScreen({
  tasks,
  habits,
  sessions,
  subjects,
  exams,
  displayName,
  remindersCount,
  isFocusing,
  dailyTargetMinutes,
  restDayPerWeek,
  theme,
  onToggleTheme,
  onNavigate,
  onOpenSettings,
  onOpenSearch,
  onOpenReminders,
  onOpenHabitsScreen,
  onStartFocusForTask,
  onToggleTask,
  onPostponeTask,
  onRescheduleTaskTime,
  onDeleteTask,
  onLogHabit,
  onDeleteHabit,
  onDeleteExam,
  onOpenQuickAdd,
  onEditTask,
  openHabitsSignal,
  onClearOpenHabitsSignal,
  intelligenceSummary,
  onOpenIntelligence,
  activeRoutineName,
  routineLive,
  onOpenRoutine,
}: TodayScreenProps) {
  const [now, setNow] = useState(() => new Date());
  const [menuOpen, setMenuOpen] = useState(false);
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [quickExpanded, setQuickExpanded] = useState(true);
  const [timelineModalOpen, setTimelineModalOpen] = useState(false);
  const [openTaskMenuId, setOpenTaskMenuId] = useState<string | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverHour, setDragOverHour] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openHabitsSignal) {
      onOpenHabitsScreen();
      onClearOpenHabitsSignal?.();
    }
  }, [openHabitsSignal, onOpenHabitsScreen, onClearOpenHabitsSignal]);

  // Live 1-second clock for ticket countdowns and active task status dot
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Close header menu when clicking outside
  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const todayStr = getTodayStr();
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const headerDateLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const todayMinutes = useMemo(
    () =>
      Math.round(
        sessions
          .filter((s) => s.date === todayStr && s.durationMinutes >= 1)
          .reduce((sum, s) => sum + s.durationMinutes, 0)
      ),
    [sessions, todayStr]
  );

  const { streak: focusStreak } = useMemo(
    () => computeFocusStreak(sessions, dailyTargetMinutes, restDayPerWeek, todayStr),
    [sessions, dailyTargetMinutes, restDayPerWeek, todayStr]
  );

  const greetingLabel = useMemo(() => getGreeting(), []);

  const focusGoalPct = Math.min(
    100,
    dailyTargetMinutes > 0 ? Math.round((todayMinutes / dailyTargetMinutes) * 100) : 0
  );

  const initials = useMemo(() => {
    const parts = (displayName || 'S').trim().split(/\s+/);
    return (parts[0]?.[0] ?? 'S').toUpperCase() + (parts[1]?.[0] ?? '').toUpperCase();
  }, [displayName]);

  const todayTasks = useMemo(
    () =>
      tasks
        .filter((t) => taskOccursOnDate(t, todayStr))
        .sort((a, b) => {
          if (a.done !== b.done) return a.done ? 1 : -1;
          if (a.time && b.time) return a.time.localeCompare(b.time);
          if (a.time) return -1;
          if (b.time) return 1;
          return a.priority - b.priority;
        }),
    [tasks, todayStr]
  );

  const doneCount = todayTasks.filter((t) => t.done).length;
  const totalCount = todayTasks.length;
  const taskProgress = totalCount > 0 ? doneCount / totalCount : Math.min(1, dailyTargetMinutes > 0 ? todayMinutes / dailyTargetMinutes : 0);

  const filteredTasks = useMemo(() => {
    if (filter === 'active') return todayTasks.filter((t) => !t.done);
    if (filter === 'done') return todayTasks.filter((t) => t.done);
    return todayTasks;
  }, [todayTasks, filter]);

  const heroTask = useMemo(() => {
    const activeNow = todayTasks.find((t) => isTaskCurrentlyActive(t, now));
    if (activeNow) return activeNow;
    return todayTasks.find((t) => !t.done) ?? null;
  }, [todayTasks, now]);

  const heroIsLive = heroTask ? isTaskCurrentlyActive(heroTask, now) : false;

  const overlappingIds = useMemo(() => getOverlappingTaskIds(todayTasks), [todayTasks]);

  const scheduledByHour = useMemo(() => {
    const map = new Map<number, Task[]>();
    for (const h of TIMELINE_HOURS) map.set(h, []);
    for (const task of todayTasks) {
      if (!task.time) continue;
      const hour = Number(task.time.split(':')[0]);
      if (map.has(hour)) map.get(hour)!.push(task);
    }
    return map;
  }, [todayTasks]);

  // Two ticket countdown cards: show upcoming real exams first, fill remaining slots with clickable defaults
  const upcomingExams = useMemo(
    () =>
      exams
        .filter((e) => e.date >= todayStr)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [exams, todayStr]
  );

  const ticketSlots = useMemo(() => {
    const slot1 = upcomingExams[0]
      ? {
          id: upcomingExams[0].id,
          title: upcomingExams[0].title,
          target: parseLocalDateAt9AM(upcomingExams[0].date),
          isPlaceholder: false,
        }
      : {
          id: 'placeholder-1',
          title: 'Next exam',
          target: parseLocalDateAt9AM(addDays(todayStr, 14)),
          isPlaceholder: true,
        };

    const slot2 = upcomingExams[1]
      ? {
          id: upcomingExams[1].id,
          title: upcomingExams[1].title,
          target: parseLocalDateAt9AM(upcomingExams[1].date),
          isPlaceholder: false,
        }
      : {
          id: 'placeholder-2',
          title: 'Study milestone',
          target: parseLocalDateAt9AM(addDays(todayStr, 30)),
          isPlaceholder: true,
        };

    return [
      { ...slot1, palette: TICKET_ROSE_PALETTE, variant: 'rose' as const },
      { ...slot2, palette: TICKET_TEAL_PALETTE, variant: 'teal' as const },
    ];
  }, [upcomingExams, todayStr]);

  const quickTools = [
    {
      id: 'habits',
      label: 'Habits',
      icon: Target,
      bg: 'var(--habits-tint)',
      color: 'var(--habits)',
      onClick: () => onOpenHabitsScreen(),
    },
    {
      id: 'focus',
      label: 'Focus',
      icon: Timer,
      bg: 'var(--primary-tint)',
      color: 'var(--primary)',
      onClick: () => onNavigate('focus'),
    },
    {
      id: 'plan',
      label: 'Plan',
      icon: CalendarDays,
      bg: 'var(--money-tint)',
      color: 'var(--money)',
      onClick: () => onNavigate('plan'),
    },
    {
      id: 'notes',
      label: 'Notes',
      icon: NotebookPen,
      bg: 'var(--notes-tint)',
      color: 'var(--notes)',
      onClick: () => onNavigate('notes'),
    },
    {
      id: 'progress',
      label: 'Progress',
      icon: BarChart3,
      bg: 'var(--planner-tint)',
      color: 'var(--planner)',
      onClick: () => onNavigate('progress'),
    },
    {
      id: 'reminders',
      label: remindersCount > 0 ? `Reminders (${remindersCount})` : 'Reminders',
      icon: Bell,
      bg: 'var(--violet-tint)',
      color: 'var(--violet)',
      onClick: onOpenReminders,
    },
    {
      id: 'search',
      label: 'Search',
      icon: Search,
      bg: 'var(--peach-tint)',
      color: 'var(--peach)',
      onClick: onOpenSearch,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: SettingsIcon,
      bg: 'var(--teal-tint)',
      color: 'var(--teal)',
      onClick: onOpenSettings,
    },
  ];

  const visibleTools = quickExpanded ? quickTools : quickTools.slice(0, 4);

  const cycleFilter = () => {
    setFilter((prev) => (prev === 'all' ? 'active' : prev === 'active' ? 'done' : 'all'));
  };

  return (
    <div className="relative -mx-5 sm:-mx-7 lg:-mx-10 -mt-6 px-5 sm:px-7 lg:px-10 pt-6 pb-8 animate-screen-in">
      {/* 1. Lavender header backdrop with two large soft curved waves */}
      <div
        className="pointer-events-none absolute top-0 left-0 right-0 h-[310px] overflow-hidden"
        aria-hidden="true"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, var(--primary-tint) 0%, var(--primary-tint) 48%, var(--bg) 100%)',
          }}
        />
        <svg
          viewBox="0 0 1200 310"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          {/* Back large soft curve */}
          <path
            d="M0 198 C290 112, 690 282, 1200 108 L1200 310 L0 310 Z"
            fill="var(--wave-a)"
          />
          {/* Front sweeping soft curve */}
          <path
            d="M0 248 C360 296, 740 162, 1200 220 L1200 310 L0 310 Z"
            fill="var(--wave-b)"
          />
          {/* Subtle fade band at bottom so waves dissolve smoothly into canvas */}
          <rect x="0" y="250" width="1200" height="60" fill="url(#taara-wave-fade)" />
          <defs>
            <linearGradient id="taara-wave-fade" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--bg)" stopOpacity="0" />
              <stop offset="100%" stopColor="var(--bg)" stopOpacity="1" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Foreground stacked sections */}
      <div className="relative z-10 max-w-4xl mx-auto space-y-5">
        {/* 2. DM Sans "Today" (32px bold on phone, 34px on sm+), balanced action row at 360px */}
        <header className="flex items-start justify-between gap-3 pt-1">
          <div className="min-w-0 flex-1">
            <h1
              className="font-display font-bold tracking-[-0.025em] leading-[38px] text-[30px] sm:text-[34px] sm:leading-[40px]"
              style={{ color: 'var(--text-main)' }}
            >
              Today
            </h1>
            <p
              className="text-[13px] sm:text-[14px] font-medium mt-0.5 leading-snug truncate"
              style={{ color: 'var(--text-secondary)' }}
            >
              {greetingLabel} · {headerDateLabel}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 pt-0.5 relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => onOpenIntelligence('overview')}
              aria-label="Open Study Assistant (offline)"
              title="Study Assistant · Offline"
              className="hidden sm:flex focus-ring motion-press w-11 h-11 rounded-[14px] items-center justify-center border border-[var(--border)] cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                color: 'var(--accent)',
              }}
            >
              <Sparkles size={19} strokeWidth={2.1} />
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={`Profile and settings for ${displayName}`}
              title={`${displayName} · Profile & Settings`}
              className="hidden sm:flex focus-ring motion-press w-11 h-11 rounded-[14px] items-center justify-center text-sm font-bold border border-[var(--border)] cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                color: 'var(--accent)',
              }}
            >
              {initials}
            </button>

            <button
              type="button"
              onClick={onOpenReminders}
              aria-label="Open reminders and notifications"
              title="Reminders"
              className="focus-ring motion-press relative w-11 h-11 rounded-[14px] flex items-center justify-center border border-[var(--border)] cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                color: 'var(--text-main)',
              }}
            >
              <Bell size={19} strokeWidth={2.1} />
              {remindersCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenQuickAdd('task')}
              aria-label="Add task"
              className="focus-ring motion-press w-11 h-11 rounded-[14px] flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              <Plus size={21} strokeWidth={2.4} />
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Open menu"
              aria-expanded={menuOpen}
              className="focus-ring motion-press w-11 h-11 rounded-[14px] flex items-center justify-center border border-[var(--border)] cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                color: 'var(--text-main)',
              }}
            >
              <Menu size={20} strokeWidth={2.2} />
            </button>

            {menuOpen && (
              <div
                className="absolute right-0 top-[54px] w-60 rounded-[20px] p-2 border border-[var(--border-strong)] z-50 animate-screen-in"
                style={{
                  backgroundColor: 'var(--surface)',
                  boxShadow: 'var(--shadow-elevated)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="focus-ring w-full min-h-[48px] px-3 rounded-[14px] flex items-center gap-3 text-left hover:bg-[var(--surface-raised)] mb-1 cursor-pointer"
                >
                  <span
                    className="w-8 h-8 rounded-[10px] flex items-center justify-center text-xs font-bold shrink-0"
                    style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--accent)' }}
                  >
                    {initials}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold truncate text-[var(--text-main)]">
                      {displayName}
                    </span>
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      Profile &amp; Settings
                    </span>
                  </span>
                </button>
                <div className="my-1 border-t border-[var(--border)]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenRoutine(false);
                  }}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-3 text-sm font-medium hover:bg-[var(--surface-raised)]"
                >
                  <CalendarClock size={17} style={{ color: 'var(--primary)' }} />
                  Day Architect
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenIntelligence('overview');
                  }}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-3 text-sm font-medium hover:bg-[var(--surface-raised)]"
                >
                  <Sparkles size={17} style={{ color: 'var(--primary)' }} />
                  Study Assistant
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSearch();
                  }}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-3 text-sm font-medium hover:bg-[var(--surface-raised)]"
                >
                  <Search size={17} style={{ color: 'var(--text-secondary)' }} />
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenQuickAdd('exam');
                  }}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-3 text-sm font-medium hover:bg-[var(--surface-raised)]"
                >
                  <CalendarClock size={17} style={{ color: 'var(--notes)' }} />
                  Add countdown
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenHabitsScreen(undefined, true);
                  }}
                  className="focus-ring motion-press w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-3 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                >
                  <Target size={17} style={{ color: 'var(--habits)' }} />
                  Add habit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenReminders();
                  }}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-3 text-sm font-medium hover:bg-[var(--surface-raised)]"
                >
                  <Bell size={17} style={{ color: 'var(--money)' }} />
                  Reminders
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleTheme();
                  }}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-3 text-sm font-medium hover:bg-[var(--surface-raised)]"
                >
                  {theme === 'dark' ? (
                    <Sun size={17} style={{ color: 'var(--accent)' }} />
                  ) : (
                    <Moon size={17} style={{ color: 'var(--primary)' }} />
                  )}
                  {theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
                </button>
              </div>
            )}
          </div>
        </header>

        {/* 3. Dusk forest-pathway scenic hero card */}
        <section
          className="relative rounded-[20px] overflow-hidden min-h-[224px] flex flex-col justify-between p-6 border border-white/10"
          style={{
            backgroundColor: 'var(--hero-sky-b)',
          }}
        >
          <DynamicHeroEnvironment />

          <div className="relative z-10 max-w-[70%] sm:max-w-[64%] space-y-2.5">
            <div className="inline-flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: heroIsLive ? '#5FBF91' : '#E8B45A',
                  boxShadow: heroIsLive
                    ? '0 0 0 4px rgba(95, 191, 145, 0.25)'
                    : '0 0 0 4px rgba(232, 180, 90, 0.24)',
                }}
              />
              <span className="text-[12px] font-semibold tracking-[0.04em] uppercase text-[#F4F1FA]/95">
                {heroTask ? (heroIsLive ? 'In progress' : 'Up next') : 'All clear'}
              </span>
            </div>

            <h2
              className="font-display text-[24px] sm:text-[30px] font-bold leading-tight text-[#F4F1FA] tracking-[-0.02em]"
              style={{ textWrap: 'balance' }}
            >
              {heroTask ? heroTask.title : 'Your day is open'}
            </h2>

            <p className="inline-flex items-center gap-2 text-[14px] font-medium text-[#F4F1FA]/88 tabular-nums flex-wrap">
              <Clock size={15} strokeWidth={2.2} className="shrink-0 opacity-90" />
              <span>
                {heroTask
                  ? `${formatRangeShort(heroTask.time, heroTask.endTime, heroTask.plannedMinutes)} · ${todayMinutes}/${dailyTargetMinutes}m today`
                  : `${todayMinutes} / ${dailyTargetMinutes} min focused today`}
              </span>
            </p>
          </div>

          <div className="relative z-10 flex items-center gap-3 mt-5 flex-wrap">
            <button
              type="button"
              onClick={() => onStartFocusForTask(heroTask ?? undefined)}
              className="focus-ring motion-press min-h-[48px] px-6 rounded-[14px] bg-[#F4F1FA] text-[#1B1726] text-[14px] font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Play size={16} fill="currentColor" strokeWidth={2} />
              {isFocusing ? 'Continue focus' : 'Start focus'}
            </button>

            <button
              type="button"
              onClick={() => setTimelineModalOpen(true)}
              className="focus-ring motion-press min-h-[48px] px-5 rounded-[14px] text-[#F4F1FA] text-[14px] font-semibold inline-flex items-center gap-2 border border-white/22 backdrop-blur-md whitespace-nowrap cursor-pointer"
              style={{ backgroundColor: 'rgba(11, 9, 18, 0.56)' }}
            >
              <ListTodo size={16} strokeWidth={2.1} />
              Timeline
            </button>
          </div>
        </section>

        {/* Live 24-Hour Day Clock (isolated, lifecycle-aware) */}
        <LiveDayClock />

        {/* Daily learning overview — compact open summary strip */}
        <section
          aria-label="Daily learning overview"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1 py-1"
        >
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold tabular-nums">
              <span style={{ color: 'var(--text-secondary)' }}>Daily focus progress</span>
              <span style={{ color: 'var(--accent)' }}>
                {formatDurationCompact(todayMinutes)} / {formatDurationCompact(dailyTargetMinutes)} ({focusGoalPct}%)
              </span>
            </div>
            <div
              className="h-2 w-full rounded-full overflow-hidden"
              style={{ backgroundColor: 'var(--surface-raised)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${focusGoalPct}%`,
                  background: 'linear-gradient(90deg, var(--primary) 0%, var(--accent) 100%)',
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0 tabular-nums">
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="focus-ring motion-press text-left cursor-pointer"
            >
              <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                Streak
              </div>
              <div className="text-[15px] font-bold" style={{ color: 'var(--text-main)' }}>
                {focusStreak}d
              </div>
            </button>
            <div className="h-7 w-px bg-[var(--border)]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onNavigate('focus')}
              className="focus-ring motion-press text-left cursor-pointer"
            >
              <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                Sessions
              </div>
              <div className="text-[15px] font-bold" style={{ color: 'var(--text-main)' }}>
                {sessions.filter((s) => s.date === todayStr && s.durationMinutes >= 1).length} today
              </div>
            </button>
          </div>
        </section>

        {/* Daily Motivation Code 2.0 (isolated, self-persisting) */}
        <DailyMotivationCard />

        {/* Compact Arthovate Study Intelligence Summary Card */}
        <section
          aria-label="Study Intelligence summary"
          className="rounded-[20px] p-4 sm:p-5 border border-[var(--border)] space-y-3.5"
          style={{
            backgroundColor: 'var(--surface)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span
                className="w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
                aria-hidden="true"
              >
                <Sparkles size={18} strokeWidth={2.2} />
              </span>
              <div className="min-w-0 space-y-0.5">
                <div
                  className="text-[11px] font-bold uppercase tracking-[0.06em]"
                  style={{ color: 'var(--primary)' }}
                >
                  Study Intelligence · Offline
                </div>
                <p
                  className="text-[14px] font-semibold leading-snug"
                  style={{ color: 'var(--text-main)' }}
                >
                  {intelligenceSummary.recommendation}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenIntelligence('overview')}
              className="focus-ring motion-press min-h-[44px] px-4 rounded-[14px] text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              Open Study Assistant
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
            <button
              type="button"
              onClick={() => onOpenIntelligence('revision')}
              className="focus-ring text-left rounded-[14px] px-3 py-2.5 border border-[var(--border)] cursor-pointer hover:opacity-90"
              style={{ backgroundColor: 'var(--surface)' }}
            >
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                <RotateCcw size={12} />
                Revision due
              </div>
              <div className="font-bold tabular-nums mt-0.5" style={{ color: intelligenceSummary.dueRevisionsCount > 0 ? 'var(--notes)' : 'var(--text-main)' }}>
                {intelligenceSummary.dueRevisionsCount}
                {intelligenceSummary.overdueRevisionsCount > 0 ? ` (${intelligenceSummary.overdueRevisionsCount} late)` : ''}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenIntelligence('plan')}
              className="focus-ring text-left rounded-[14px] px-3 py-2.5 border border-[var(--border)] cursor-pointer hover:opacity-90 min-w-0"
              style={{ backgroundColor: 'var(--surface)' }}
            >
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Priority task
              </div>
              <div className="font-bold truncate mt-0.5" style={{ color: 'var(--text-main)' }}>
                {intelligenceSummary.priorityTask ? intelligenceSummary.priorityTask.title : 'All clear'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenIntelligence('habits')}
              className="focus-ring text-left rounded-[14px] px-3 py-2.5 border border-[var(--border)] cursor-pointer hover:opacity-90 min-w-0"
              style={{ backgroundColor: 'var(--surface)' }}
            >
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Habit insight
              </div>
              <div className="font-bold truncate tabular-nums mt-0.5" style={{ color: 'var(--text-main)' }}>
                {intelligenceSummary.habitInsight}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenIntelligence('focus')}
              className="focus-ring text-left rounded-[14px] px-3 py-2.5 border border-[var(--border)] cursor-pointer hover:opacity-90 min-w-0"
              style={{ backgroundColor: 'var(--surface)' }}
            >
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Focus insight
              </div>
              <div className="font-bold truncate tabular-nums mt-0.5" style={{ color: 'var(--text-main)' }}>
                {intelligenceSummary.focusInsight}
              </div>
            </button>
          </div>
        </section>

        {/* Compact Personal Day Architect Card */}
        <section
          aria-label="Personal Day Architect"
          className="rounded-[20px] p-4 sm:p-5 border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
          style={{
            backgroundColor: 'var(--surface)',
          }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <span
              className="w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
              aria-hidden="true"
            >
              <CalendarClock size={19} strokeWidth={2.2} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-bold uppercase tracking-[0.06em]" style={{ color: 'var(--primary)' }}>
                {activeRoutineName ? `Day Architect · ${activeRoutineName}` : 'Day Architect'}
              </div>
              {routineLive && routineLive.totalCount > 0 ? (
                <>
                  <p className="text-[14px] font-semibold truncate" style={{ color: 'var(--text-main)' }}>
                    {routineLive.current
                      ? `Now: ${routineLive.current.title}`
                      : routineLive.next
                        ? `Next: ${routineLive.next.title} (${formatTimeDisplay(routineLive.next.startTime)})`
                        : 'All routine blocks complete'}
                  </p>
                  <p className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {routineLive.completedCount}/{routineLive.totalCount} done ({routineLive.progressPct}%)
                    {routineLive.current && routineLive.next
                      ? ` · Next: ${routineLive.next.title}`
                      : ''}
                  </p>
                </>
              ) : (
                <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                  Describe your day in English or Hinglish to build a full 24-hour routine & poster image.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {activeRoutineName && (
              <button
                type="button"
                onClick={() => onOpenRoutine(true)}
                className="focus-ring motion-press min-h-[38px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border border-[var(--border)] cursor-pointer"
                style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
              >
                <ImageIcon size={14} />
                Save as Image
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenRoutine(false)}
              className="focus-ring motion-press min-h-[38px] px-4 rounded-full text-[12px] font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--primary-tint)',
                color: 'var(--primary)',
              }}
            >
              {activeRoutineName ? 'Open Routine' : 'Build Routine'}
            </button>
          </div>
        </section>

        {/* Compact Habit Tracker Section */}
        <HabitHomeSection
          habits={habits}
          onToggleComplete={(habit, date) => {
            const cur = habit.logs[date] ?? 0;
            const next = cur >= habit.targetValue ? 0 : habit.targetValue;
            onLogHabit(habit.id, date, next);
          }}
          onOpenDetails={(habit) => onOpenHabitsScreen(habit.id)}
          onOpenAdd={() => onOpenHabitsScreen(undefined, true)}
          onViewAll={() => onOpenHabitsScreen()}
        />

        {/* 4. "Your day" with green progress bar and white task rows with tinted icon tiles and check circles */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2
              className="font-display text-[22px] font-bold tracking-[-0.015em]"
              style={{ color: 'var(--text-main)' }}
            >
              Your day
            </h2>

            <div className="flex items-center gap-1.5">
              <span
                className="text-[13px] font-medium tabular-nums mr-1"
                style={{
                  color:
                    totalCount > 0 && doneCount === totalCount
                      ? 'var(--habits)'
                      : 'var(--text-secondary)',
                }}
              >
                {totalCount > 0 && doneCount === totalCount
                  ? `All ${totalCount} done`
                  : `${doneCount} of ${totalCount} done`}
              </span>
              <button
                type="button"
                onClick={cycleFilter}
                title={`Filter: ${filter}`}
                aria-label={`Filter tasks (${filter})`}
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] transition-colors"
                style={{
                  color: filter === 'all' ? 'var(--text-secondary)' : 'var(--primary)',
                  backgroundColor: filter === 'all' ? 'transparent' : 'var(--primary-tint)',
                }}
              >
                <ArrowUpDown size={16} />
              </button>
              <button
                type="button"
                onClick={() => setTimelineModalOpen(true)}
                aria-label="Open schedule timeline"
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] transition-colors"
                style={{ color: 'var(--text-secondary)' }}
              >
                <SlidersHorizontal size={16} />
              </button>
            </div>
          </div>

          {/* Green progress bar */}
          <div
            className="w-full h-2 rounded-full overflow-hidden"
            style={{ backgroundColor: 'rgba(18, 107, 78, 0.14)' }}
            role="progressbar"
            aria-valuenow={Math.round(taskProgress * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Daily progress"
          >
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${Math.round(taskProgress * 100)}%`,
                backgroundColor: 'var(--habits)',
              }}
            />
          </div>

          {/* White task rows */}
          <div className="space-y-3 pt-1">
            {filteredTasks.length === 0 ? (
              <div
                className="rounded-[22px] p-5 flex items-center justify-between gap-4"
                style={{
                  backgroundColor: 'var(--surface)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--habits-tint)',
                      color: 'var(--habits)',
                    }}
                  >
                    <Check size={22} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <p
                      className="text-[15px] font-semibold"
                      style={{ color: 'var(--text-main)' }}
                    >
                      {filter === 'all' ? 'Nothing planned yet' : `No ${filter} tasks`}
                    </p>
                    <p
                      className="text-[13px] truncate"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {filter === 'all'
                        ? 'Tap + to add a task or study block.'
                        : 'Switch filter to see the rest of your day.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => (filter === 'all' ? onOpenQuickAdd('task') : setFilter('all'))}
                  className="focus-ring min-h-[40px] px-4 rounded-full text-[13px] font-semibold shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--primary-tint)',
                    color: 'var(--primary)',
                  }}
                >
                  {filter === 'all' ? 'Add task' : 'Show all'}
                </button>
              </div>
            ) : (
              filteredTasks.map((task, idx) => {
                const tone = getTaskTone(task, idx);
                const TileIcon = tone.icon;
                const subj = task.subjectId ? subjectMap.get(task.subjectId) : undefined;
                return (
                  <div
                    key={task.id}
                    className="group rounded-[22px] px-4 py-3.5 flex items-center gap-3.5 transition-transform duration-150"
                    style={{
                      backgroundColor: 'var(--surface)',
                      boxShadow: 'var(--shadow-card)',
                    }}
                  >
                    {/* Tinted icon tile */}
                    <button
                      type="button"
                      onClick={() => onStartFocusForTask(task)}
                      aria-label={`Focus on ${task.title}`}
                      className="focus-ring w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 transition-transform active:scale-95"
                      style={{
                        backgroundColor: tone.bg,
                        color: tone.color,
                      }}
                    >
                      <TileIcon size={21} strokeWidth={2} />
                    </button>

                    {/* Title & subtitle */}
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-[16px] font-semibold truncate leading-snug ${
                          task.done ? 'line-through opacity-80' : ''
                        }`}
                        style={{
                          color: task.done ? 'var(--habits)' : 'var(--text-main)',
                        }}
                      >
                        {task.title}
                      </p>
                      <p
                        className="text-[13px] tabular-nums truncate mt-0.5"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {formatRangeShort(task.time, task.endTime, task.plannedMinutes)}
                        {task.done
                          ? ' · Completed'
                          : subj
                            ? ` · ${subj.name}`
                            : ''}
                        {!task.done && task.priority === 1 ? ' · High' : ''}
                        {!task.done && task.repeat !== 'none' ? ` · ${task.repeat}` : ''}
                      </p>
                    </div>

                    {/* Desktop hover actions + always-reachable mobile menu */}
                    <div className="flex items-center gap-0.5 relative shrink-0">
                      <div className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        {onEditTask && (
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            title="Edit task"
                            aria-label={`Edit ${task.title}`}
                            className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                        {!task.done && (
                          <button
                            type="button"
                            onClick={() => onPostponeTask(task.id)}
                            title={`Move to ${formatShortDate(addDays(todayStr, 1))}`}
                            aria-label={`Postpone ${task.title} to tomorrow`}
                            className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <ArrowRight size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          aria-label={`Delete ${task.title}`}
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setOpenTaskMenuId((cur) => (cur === task.id ? null : task.id))}
                        aria-label={`More actions for ${task.title}`}
                        className="focus-ring motion-press sm:hidden w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <MoreVertical size={17} />
                      </button>

                      {openTaskMenuId === task.id && (
                        <div
                          className="absolute right-0 top-11 w-44 rounded-[18px] p-1.5 border border-[var(--border-strong)] z-40 animate-screen-in"
                          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTaskMenuId(null);
                              onStartFocusForTask(task);
                            }}
                            className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)]"
                          >
                            <Play size={14} style={{ color: 'var(--primary)' }} />
                            Focus
                          </button>
                          {onEditTask && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenTaskMenuId(null);
                                onEditTask(task);
                              }}
                              className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)]"
                            >
                              <Pencil size={14} style={{ color: 'var(--text-secondary)' }} />
                              Edit
                            </button>
                          )}
                          {!task.done && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenTaskMenuId(null);
                                onPostponeTask(task.id);
                              }}
                              className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)]"
                            >
                              <ArrowRight size={14} style={{ color: 'var(--text-secondary)' }} />
                              Tomorrow
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenTaskMenuId(null);
                              onDeleteTask(task.id);
                            }}
                            className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--error-soft)]"
                            style={{ color: 'var(--error)' }}
                          >
                            <Trash2 size={14} />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Check circle with animated checkmark draw */}
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-label={task.done ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
                      className="focus-ring motion-press w-11 h-11 -mr-1.5 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors duration-200 border-[2.4px] ${
                          task.done ? 'motion-check-pop' : ''
                        }`}
                        style={{
                          borderColor: task.done ? 'var(--habits)' : tone.color,
                          backgroundColor: task.done ? 'var(--habits)' : 'transparent',
                          color: '#FFFFFF',
                        }}
                      >
                        {task.done && (
                          <svg
                            viewBox="0 0 24 24"
                            className="w-4 h-4"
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
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* 5. Two ticket-style countdown cards with coloured date stub, perforated edge & Days/Hrs/Min/Sec boxes */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1" aria-label="Countdowns">
          {ticketSlots.map((slot) => (
            <TicketCountdownCard
              key={slot.id}
              title={slot.title}
              targetDate={slot.target}
              now={now}
              palette={slot.palette}
              variant={slot.variant}
              isPlaceholder={slot.isPlaceholder}
              onPress={() => onOpenQuickAdd('exam')}
              onRemove={slot.isPlaceholder ? undefined : () => onDeleteExam(slot.id)}
            />
          ))}
        </section>

        {/* 6. "Quick access" grid, 4 x 2, each tool with its own pastel colour */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <h2
              className="font-display text-[22px] font-bold tracking-[-0.015em]"
              style={{ color: 'var(--text-main)' }}
            >
              Quick access
            </h2>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setQuickExpanded((v) => !v)}
                className="focus-ring min-h-[36px] px-2.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1 hover:bg-[var(--primary-tint)] transition-colors"
                style={{ color: 'var(--primary)' }}
              >
                <span>{quickExpanded ? 'Show less' : 'Show all'}</span>
                {quickExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Manage settings"
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <MoreVertical size={17} />
              </button>
            </div>
          </div>

          <div
            className="rounded-[20px] p-4 sm:p-5 grid grid-cols-4 gap-x-2 gap-y-4 border border-[var(--border)]"
            style={{ backgroundColor: 'var(--surface)' }}
          >
            {visibleTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={tool.onClick}
                  className="focus-ring motion-press rounded-[16px] py-1.5 px-1 flex flex-col items-center gap-1.5 hover:bg-[var(--surface-raised)]/60 transition-colors cursor-pointer"
                >
                  <span
                    className="w-[48px] h-[48px] rounded-[14px] flex items-center justify-center"
                    style={{
                      backgroundColor: tool.bg,
                      color: tool.color,
                    }}
                  >
                    <Icon size={22} strokeWidth={2} />
                  </span>
                  <span
                    className="text-[12px] font-semibold text-center leading-tight truncate max-w-full"
                    style={{ color: 'var(--text-main)' }}
                  >
                    {tool.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Hourly Timeline Modal Sheet (accessible from Hero pill & Your day) */}
      {timelineModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center backdrop-blur-[2px] p-0 sm:p-4 motion-modal-backdrop"
          style={{ backgroundColor: 'var(--scrim)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Daily timeline"
          onClick={() => setTimelineModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-2xl rounded-t-[24px] sm:rounded-[20px] max-h-[86vh] overflow-y-auto p-5 space-y-4 motion-sheet-panel sm:motion-modal-panel border border-[var(--border-strong)]"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="w-10 h-10 rounded-[14px] flex items-center justify-center"
                  style={{ backgroundColor: 'var(--planner-tint)', color: 'var(--planner)' }}
                >
                  <CalendarClock size={20} />
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold">Timeline</h3>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Drag blocks to reschedule, or tap an hour to plan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTimelineModalOpen(false)}
                aria-label="Close timeline"
                className="focus-ring w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-0">
              {TIMELINE_HOURS.map((hour, hIdx) => {
                const items = scheduledByHour.get(hour) ?? [];
                const hhStr = `${String(hour).padStart(2, '0')}:00`;
                const hourLabel = formatTimeDisplay(hhStr);
                const isDropTarget = dragOverHour === hour;
                const hasItems = items.length > 0;
                const railColor = hasItems
                  ? getTaskTone(items[0], hIdx).color
                  : 'var(--border-strong)';
                const railTint = hasItems
                  ? getTaskTone(items[0], hIdx).bg
                  : 'var(--surface-raised)';
                const isNowHour = now.getHours() === hour;
                const nowMinutePct = Math.min(92, Math.max(8, (now.getMinutes() / 60) * 100));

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
                    className="relative flex items-stretch gap-3 min-h-[52px] rounded-2xl px-1 transition-colors"
                    style={isDropTarget ? { backgroundColor: 'var(--primary-tint)' } : undefined}
                  >
                    {isNowHour && (
                      <div
                        className="pointer-events-none absolute left-16 right-2 flex items-center z-10"
                        style={{ top: `${nowMinutePct}%` }}
                        aria-hidden="true"
                      >
                        <span className="w-2.5 h-2.5 rounded-full -ml-1" style={{ backgroundColor: 'var(--error)' }} />
                        <span className="flex-1 h-[2px]" style={{ backgroundColor: 'var(--error)', opacity: 0.65 }} />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setTimelineModalOpen(false);
                        onOpenQuickAdd('task', hhStr);
                      }}
                      className="focus-ring w-16 shrink-0 text-right text-xs font-bold tabular-nums pt-3.5 pr-1"
                      style={{ color: hasItems ? 'var(--text-main)' : 'var(--text-secondary)' }}
                    >
                      {hourLabel}
                    </button>

                    {/* Colored vertical time rail with dots */}
                    <div className="relative w-5 flex flex-col items-center shrink-0" aria-hidden="true">
                      <div
                        className="w-[3px] flex-1 rounded-full"
                        style={{ backgroundColor: hIdx === 0 ? 'transparent' : railColor, opacity: hasItems ? 0.45 : 0.35 }}
                      />
                      <span
                        className="w-3 h-3 rounded-full shrink-0 my-1 transition-transform"
                        style={{
                          backgroundColor: hasItems ? railColor : 'var(--border-strong)',
                          boxShadow: hasItems ? `0 0 0 4px ${railTint}` : 'none',
                        }}
                      />
                      <div
                        className="w-[3px] flex-1 rounded-full"
                        style={{ backgroundColor: hIdx === TIMELINE_HOURS.length - 1 ? 'transparent' : railColor, opacity: hasItems ? 0.45 : 0.35 }}
                      />
                    </div>

                    <div className="flex-1 min-w-0 py-1.5 flex items-center">
                      {items.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setTimelineModalOpen(false);
                            onOpenQuickAdd('task', hhStr);
                          }}
                          className="focus-ring w-full min-h-[38px] rounded-[14px] text-left px-3.5 text-xs font-medium text-transparent hover:text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] transition-colors"
                        >
                          + Plan at {hourLabel}
                        </button>
                      ) : (
                        <div className="w-full space-y-2">
                          {items.map((task, tIdx) => {
                            const isOverlap = overlappingIds.has(task.id);
                            const tone = getTaskTone(task, hIdx + tIdx);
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
                                className="p-3.5 rounded-[18px] border flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing"
                                style={{
                                  backgroundColor: isOverlap ? 'var(--error-soft)' : tone.bg,
                                  borderColor: isOverlap ? 'var(--error)' : 'transparent',
                                }}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <GripVertical size={15} style={{ color: 'var(--text-secondary)' }} />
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
                                    <p className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                                      {formatRangeShort(task.time, task.endTime, task.plannedMinutes)}
                                      {subj ? ` · ${subj.name}` : ''}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {onEditTask && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTimelineModalOpen(false);
                                        onEditTask(task);
                                      }}
                                      aria-label={`Edit ${task.title}`}
                                      className="focus-ring motion-press w-10 h-10 rounded-full flex items-center justify-center bg-[var(--surface)]/80 hover:bg-[var(--surface)] cursor-pointer"
                                      style={{ color: 'var(--text-secondary)' }}
                                    >
                                      <Pencil size={14} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTimelineModalOpen(false);
                                      onStartFocusForTask(task);
                                    }}
                                    className="focus-ring motion-press min-h-[38px] px-3.5 rounded-full text-xs font-bold shrink-0 cursor-pointer"
                                    style={{ backgroundColor: tone.color, color: '#FFFFFF' }}
                                  >
                                    Focus
                                  </button>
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
          </div>
        </div>
      )}
    </div>
  );
}
