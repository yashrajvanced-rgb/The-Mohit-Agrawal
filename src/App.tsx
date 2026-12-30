import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck2,
  CalendarDays,
  Timer,
  BookOpen,
  BarChart3,
  Settings as SettingsIcon,
  Plus,
  Undo2,
  X,
  Pause,
  Play,
  Square,
  Search,
  CheckCircle2,
  Flame,
  Bell,
  Clock,
} from 'lucide-react';
import type {
  AppData,
  ExamCountdown,
  FocusEngineMode,
  FocusSession,
  FocusTimerState,
  Habit,
  NavTab,
  Note,
  Reminder,
  Settings,
  Subject,
  Task,
  UndoEntry,
  RevisionItem,
  Flashcard,
  QuizSet,
  QuizQuestion,
  QuizAttempt,
  Routine,
  RoutineActivity,
  RoutineImageDesign,
  RoutineStatus,
} from './types';
import { clearAppData, createEmptyAppData, loadAppData, saveAppData } from './storage';
import { playCompletionChime, triggerHaptic } from './audio';
import {
  addDays,
  computeFocusStreak,
  formatTimerClock,
  generateId,
  getTodayStr,
} from './utils';
import { TaaraMark } from './components/TaaraMark';
import { Onboarding } from './components/Onboarding';
import { QuickAddSheet, type QuickAddTab } from './components/QuickAddSheet';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { RemindersModal } from './components/RemindersModal';
import { HabitsScreen } from './components/HabitTracker';
import { TodayScreen } from './screens/TodayScreen';
import { PlanScreen } from './screens/PlanScreen';
import { FocusScreen } from './screens/FocusScreen';
import { NotesScreen } from './screens/NotesScreen';
import { InsightsScreen } from './screens/InsightsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { IntelligenceScreen, type IntelligenceTab } from './screens/IntelligenceScreen';
import { RoutineArchitectScreen } from './screens/RoutineArchitectScreen';
import { BottomBar } from './components/BottomBar';
import { localIntelligenceProvider } from './intelligence/provider';
import type { SuggestedBlock } from './intelligence/engine';
import {
  buildRoutineSchedule,
  getCurrentAndNextActivity,
  getDayOfWeekFromDate,
} from './routine/engine';

const RAIL_NAV: { id: Exclude<NavTab, 'settings'>; label: string; icon: typeof Timer; shortcut: string }[] = [
  { id: 'today', label: 'Today', icon: CalendarCheck2, shortcut: '1' },
  { id: 'plan', label: 'Plan', icon: CalendarDays, shortcut: '2' },
  { id: 'focus', label: 'Focus', icon: Timer, shortcut: '3' },
  { id: 'notes', label: 'Notes', icon: BookOpen, shortcut: '4' },
  { id: 'progress', label: 'Progress', icon: BarChart3, shortcut: '5' },
];

function computeLeftMs(timer: FocusTimerState, now: number): number {
  const total = timer.minutes * 60_000;
  if (timer.endAt !== null) {
    return Math.max(0, Math.min(total, timer.endAt - now));
  }
  if (timer.pausedLeft > 0) {
    return Math.max(0, Math.min(total, timer.pausedLeft));
  }
  return total;
}

function computeElapsedMs(timer: FocusTimerState, now: number): number {
  const runningPart = timer.startedAt !== null ? Math.max(0, now - timer.startedAt) : 0;
  return timer.elapsedPausedMs + runningPart;
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const [celebrateCount, setCelebrateCount] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [dueReminder, setDueReminder] = useState<Reminder | null>(null);
  const [selectedLibraryNoteId, setSelectedLibraryNoteId] = useState<string | null>(null);

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddTab, setQuickAddTab] = useState<QuickAddTab>('task');
  const [quickAddTime, setQuickAddTime] = useState('');
  const [quickAddDate, setQuickAddDate] = useState<string | undefined>(undefined);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [openHabitsSignal, setOpenHabitsSignal] = useState(false);
  const [habitsPageOpen, setHabitsPageOpen] = useState(false);
  const [habitsAddSignal, setHabitsAddSignal] = useState(false);
  const [habitsInitialDetailId, setHabitsInitialDetailId] = useState<string | null>(null);
  const [intelligencePageOpen, setIntelligencePageOpen] = useState(false);
  const [intelligenceInitialTab, setIntelligenceInitialTab] = useState<IntelligenceTab>('overview');
  const [routinePageOpen, setRoutinePageOpen] = useState(false);
  const [routineOpenImageSignal, setRoutineOpenImageSignal] = useState(false);
  const firedHabitRemindersRef = useRef<Set<string>>(new Set());
  const firedRevisionRemindersRef = useRef<Set<string>>(new Set());
  const firedRoutineRemindersRef = useRef<Set<string>>(new Set());

  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const finishingRef = useRef(false);
  const dataRef = useRef(data);

  useEffect(() => {
    dataRef.current = data;
    saveAppData(data);
  }, [data]);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const showUndo = useCallback((message: string, restore: () => void) => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setToastMessage(null);
    setUndoEntry({ id: generateId(), message, restore });
    undoTimerRef.current = window.setTimeout(() => setUndoEntry(null), 6000);
  }, []);

  // Theme & Accent sync
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark =
        data.settings.theme === 'dark' || (data.settings.theme === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
      root.dataset.accent = data.settings.accentTheme || 'purple';
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [data.settings.theme, data.settings.accentTheme]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${Math.round(data.settings.fontScale * 100)}%`;
  }, [data.settings.fontScale]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', data.settings.reducedMotion);
  }, [data.settings.reducedMotion]);

  // Keep screen awake while a focus session or stopwatch is running
  useEffect(() => {
    if (data.focusTimer.endAt === null && data.focusTimer.startedAt === null) return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock?.request) {
      nav.wakeLock
        .request('screen')
        .then((lock) => {
          wakeLock = lock;
        })
        .catch(() => {});
    }
    return () => {
      wakeLock?.release().catch(() => {});
    };
  }, [data.focusTimer.endAt, data.focusTimer.startedAt]);

  const sendNotification = useCallback(
    (title: string, body: string) => {
      if (
        !data.settings.notificationsEnabled ||
        typeof window === 'undefined' ||
        !('Notification' in window)
      ) {
        return;
      }
      if (Notification.permission === 'granted') {
        try {
          new Notification(title, { body });
        } catch {
          // ignore
        }
      }
    },
    [data.settings.notificationsEnabled]
  );

  // Records real focused minutes >= 1 and advances Pomodoro cycle or resets cleanly to idle.
  const finishFocusSession = useCallback(
    (completedNaturally: boolean) => {
      const prev = dataRef.current;
      const t = prev.focusTimer;
      const now = Date.now();
      const isSw = t.mode === 'stopwatch';
      const total = t.minutes * 60_000;
      const spentMs = isSw ? computeElapsedMs(t, now) : total - computeLeftMs(t, now);
      const spentMinutes = Math.floor(spentMs / 60_000);

      let newSession: FocusSession | null = null;
      if (!t.onBreak && spentMinutes >= 1) {
        const linkedTask = t.taskId ? prev.tasks.find((tk) => tk.id === t.taskId) : undefined;
        newSession = {
          id: generateId(),
          date: getTodayStr(),
          startedAt: now - spentMinutes * 60_000,
          endedAt: now,
          durationMinutes: spentMinutes,
          tag: linkedTask?.tag ?? 'Study',
          subjectId: linkedTask?.subjectId,
          taskId: t.taskId,
          goal: t.taskTitle.trim() || 'Focus',
          mode: t.mode,
          completed: completedNaturally || isSw,
        };
      }

      setData((current) => {
        const ct = current.focusTimer;
        const rounds = Math.max(2, current.settings.roundsBeforeLongBreak);
        const shouldAutoPomoBreak = ct.mode === 'pomodoro' && !ct.onBreak && completedNaturally;
        const isLongBreak = shouldAutoPomoBreak && ct.cycle >= rounds;
        const nextBreakMinutes = isLongBreak
          ? current.settings.longBreakMinutes
          : current.settings.shortBreakMinutes;

        return {
          ...current,
          settings: {
            ...current.settings,
            focusCyclesCompleted:
              newSession && !ct.onBreak
                ? current.settings.focusCyclesCompleted + 1
                : current.settings.focusCyclesCompleted,
          },
          sessions: newSession ? [...current.sessions, newSession] : current.sessions,
          focusTimer: shouldAutoPomoBreak
            ? {
                ...ct,
                onBreak: true,
                phase: isLongBreak ? 'longBreak' : 'shortBreak',
                focusLength: current.settings.pomodoroMinutes,
                minutes: nextBreakMinutes,
                endAt: null,
                pausedLeft: 0,
                startedAt: null,
                elapsedPausedMs: 0,
              }
            : {
                ...ct,
                endAt: null,
                pausedLeft: 0,
                startedAt: null,
                elapsedPausedMs: 0,
                onBreak: false,
                phase: 'focus',
                cycle: ct.mode === 'pomodoro' && ct.onBreak ? (ct.cycle >= rounds ? 1 : ct.cycle + 1) : ct.cycle,
                minutes:
                  ct.mode === 'pomodoro'
                    ? current.settings.pomodoroMinutes
                    : ct.onBreak
                      ? ct.focusLength
                      : ct.minutes,
              },
        };
      });

      if (completedNaturally) {
        triggerHaptic([35, 50, 70], prev.settings.hapticsEnabled);
        playCompletionChime(prev.settings.soundEnabled);
        if (!t.onBreak) {
          setCelebrateCount((c) => c + 1);
          showToast(
            spentMinutes >= 1 ? `Logged ${spentMinutes} min focus session` : 'Focus complete'
          );
          sendNotification(
            'Arthovate Study — Focus complete',
            spentMinutes >= 1 ? `Logged ${spentMinutes} focused minutes.` : 'Session complete.'
          );
        } else {
          showToast('Break finished — ready when you are');
          sendNotification('Arthovate Study — Break finished', 'Ready whenever you are.');
        }
      } else if (newSession) {
        playCompletionChime(prev.settings.soundEnabled);
        showToast(`Saved ${spentMinutes} min session`);
      }
    },
    [sendNotification, showToast]
  );

  // Wall-clock tick loop while timer or stopwatch is running
  useEffect(() => {
    if (data.focusTimer.endAt === null && data.focusTimer.startedAt === null) return;
    const check = () => {
      const now = Date.now();
      setTickNow(now);
      const endAt = dataRef.current.focusTimer.endAt;
      if (endAt !== null && now >= endAt && !finishingRef.current) {
        finishingRef.current = true;
        finishFocusSession(true);
        window.setTimeout(() => {
          finishingRef.current = false;
        }, 300);
      }
    };
    check();
    const id = window.setInterval(check, 200);
    return () => window.clearInterval(id);
  }, [data.focusTimer.endAt, data.focusTimer.startedAt, finishFocusSession]);

  // Live due-reminder checker (checks every 15 seconds while app is open)
  useEffect(() => {
    const checkReminders = () => {
      const now = Date.now();
      const dt = new Date(now);
      const today = getTodayStr();
      const hhmm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
      const dow = dt.getDay();
      const list = dataRef.current.reminders;

      const hit = list.find((r) => {
        if (!r.enabled) return false;
        if (r.snoozedUntil && now >= r.snoozedUntil) return true;
        if (r.lastTriggeredDate === today) return false;
        if (r.repeat === 'weekdays' && (dow === 0 || dow === 6)) return false;
        return r.time === hhmm;
      });

      if (hit) {
        setData((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === hit.id ? { ...r, snoozedUntil: null, lastTriggeredDate: today } : r
          ),
        }));
        setDueReminder(hit);
        playCompletionChime(dataRef.current.settings.soundEnabled);
        triggerHaptic([30, 40, 30], dataRef.current.settings.hapticsEnabled);
        sendNotification('Study reminder — Arthovate', hit.title);
      }

      // Check enabled habit reminders (honest in-app toast + optional browser notification)
      for (const h of dataRef.current.habits) {
        if (h.archived || !h.reminderEnabled || !h.reminderTime) continue;
        const key = `${h.id}:${today}:${h.reminderTime}`;
        if (h.reminderTime === hhmm && !firedHabitRemindersRef.current.has(key)) {
          firedHabitRemindersRef.current.add(key);
          playCompletionChime(dataRef.current.settings.soundEnabled);
          triggerHaptic([25, 35], dataRef.current.settings.hapticsEnabled);
          showToast(`Habit reminder: ${h.title}`);
          sendNotification('Habit reminder — Arthovate', h.title);
          break;
        }
      }
      // Check enabled revision reminders (honest in-app toast + optional browser notification)
      for (const rev of dataRef.current.revisions) {
        if (!rev.reminderEnabled || !rev.reminderTime || rev.nextReviewDate > today) continue;
        const rkey = `${rev.id}:${today}:${rev.reminderTime}`;
        if (rev.reminderTime === hhmm && !firedRevisionRemindersRef.current.has(rkey)) {
          firedRevisionRemindersRef.current.add(rkey);
          playCompletionChime(dataRef.current.settings.soundEnabled);
          triggerHaptic([25, 35], dataRef.current.settings.hapticsEnabled);
          showToast(`Revision due: ${rev.title}`);
          sendNotification('Revision reminder — Arthovate', rev.title);
          break;
        }
      }
      // Check enabled Day Architect routine activity reminders
      const activeR = dataRef.current.routines.find((r) => r.active) ?? dataRef.current.routines[0];
      if (activeR) {
        for (const act of activeR.activities) {
          if (!act.reminderEnabled || !act.reminderTime) continue;
          if (act.days && act.days.length > 0 && !act.days.includes(dow)) continue;
          const akey = `${act.id}:${today}:${act.reminderTime}`;
          if (act.reminderTime === hhmm && !firedRoutineRemindersRef.current.has(akey)) {
            firedRoutineRemindersRef.current.add(akey);
            playCompletionChime(dataRef.current.settings.soundEnabled);
            triggerHaptic([25, 35], dataRef.current.settings.hapticsEnabled);
            showToast(`Routine: ${act.title}`);
            sendNotification('Day Architect — Arthovate', act.title);
            break;
          }
        }
      }
    };
    const id = window.setInterval(checkReminders, 15_000);
    return () => window.clearInterval(id);
  }, [sendNotification, showToast]);

  const isStopwatch = data.focusTimer.mode === 'stopwatch';
  const leftMs = computeLeftMs(data.focusTimer, tickNow);
  const elapsedMs = computeElapsedMs(data.focusTimer, tickNow);
  const totalFocusMs = data.focusTimer.minutes * 60_000;
  const timerRunning = isStopwatch
    ? data.focusTimer.startedAt !== null
    : data.focusTimer.endAt !== null;
  const timerIdle = isStopwatch
    ? data.focusTimer.startedAt === null && data.focusTimer.elapsedPausedMs === 0
    : data.focusTimer.endAt === null && data.focusTimer.pausedLeft === 0;
  const timerProgressPct = isStopwatch
    ? Math.min(100, ((elapsedMs / 1000) % 3600) / 36)
    : totalFocusMs > 0
      ? Math.max(0, Math.min(100, ((totalFocusMs - leftMs) / totalFocusMs) * 100))
      : 0;

  useEffect(() => {
    if (timerRunning) {
      document.title = `${formatTimerClock(isStopwatch ? elapsedMs : leftMs)} · Arthovate`;
    } else {
      document.title = 'Arthovate Study — Focus, Habits, Planning & Notes';
    }
  }, [timerRunning, isStopwatch, elapsedMs, leftMs]);

  const handleStartFocus = useCallback(() => {
    const now = Date.now();
    triggerHaptic(20, dataRef.current.settings.hapticsEnabled);
    setData((prev) => {
      if (prev.focusTimer.mode === 'stopwatch') {
        return {
          ...prev,
          focusTimer: {
            ...prev.focusTimer,
            startedAt: now,
          },
        };
      }
      const remaining = computeLeftMs(prev.focusTimer, now);
      return {
        ...prev,
        focusTimer: {
          ...prev.focusTimer,
          endAt: now + Math.max(1000, remaining),
          pausedLeft: 0,
        },
      };
    });
  }, []);

  const handlePauseFocus = useCallback(() => {
    const now = Date.now();
    triggerHaptic(14, dataRef.current.settings.hapticsEnabled);
    setData((prev) => {
      if (prev.focusTimer.mode === 'stopwatch') {
        return {
          ...prev,
          focusTimer: {
            ...prev.focusTimer,
            startedAt: null,
            elapsedPausedMs: computeElapsedMs(prev.focusTimer, now),
          },
        };
      }
      const remaining = Math.max(1, computeLeftMs(prev.focusTimer, now));
      return {
        ...prev,
        focusTimer: {
          ...prev.focusTimer,
          endAt: null,
          pausedLeft: remaining,
        },
      };
    });
  }, []);

  const handleResetTimer = useCallback(() => {
    triggerHaptic(12, dataRef.current.settings.hapticsEnabled);
    setData((prev) => ({
      ...prev,
      focusTimer: {
        ...prev.focusTimer,
        endAt: null,
        pausedLeft: 0,
        startedAt: null,
        elapsedPausedMs: 0,
      },
    }));
  }, []);

  const handleSetFocusMode = useCallback((mode: FocusEngineMode) => {
    setData((prev) => ({
      ...prev,
      focusTimer: {
        ...prev.focusTimer,
        mode,
        onBreak: false,
        phase: 'focus',
        cycle: 1,
        endAt: null,
        pausedLeft: 0,
        startedAt: null,
        elapsedPausedMs: 0,
        minutes:
          mode === 'pomodoro'
            ? prev.settings.pomodoroMinutes
            : mode === 'dial'
              ? Math.max(5, Math.min(120, Math.round(prev.focusTimer.minutes / 5) * 5))
              : prev.focusTimer.minutes,
      },
    }));
  }, []);

  const openQuickAdd = useCallback((tab: QuickAddTab = 'task', time = '', date?: string) => {
    setEditingTask(null);
    setEditingHabit(null);
    setQuickAddTab(tab);
    setQuickAddTime(time);
    setQuickAddDate(date);
    setQuickAddOpen(true);
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+K search, 1-5 tabs, N quick add, Space play/pause on Focus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      if (searchOpen || quickAddOpen || isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (e.key === '1') {
        setHabitsPageOpen(false);
        setIntelligencePageOpen(false);
        setRoutinePageOpen(false);
        setActiveTab('today');
      } else if (e.key === '2') {
        setHabitsPageOpen(false);
        setIntelligencePageOpen(false);
        setRoutinePageOpen(false);
        setActiveTab('plan');
      } else if (e.key === '3') {
        setHabitsPageOpen(false);
        setIntelligencePageOpen(false);
        setRoutinePageOpen(false);
        setActiveTab('focus');
      } else if (e.key === '4') {
        setHabitsPageOpen(false);
        setIntelligencePageOpen(false);
        setRoutinePageOpen(false);
        setActiveTab('notes');
      } else if (e.key === '5') {
        setHabitsPageOpen(false);
        setIntelligencePageOpen(false);
        setRoutinePageOpen(false);
        setActiveTab('progress');
      }
      else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openQuickAdd(activeTab === 'notes' ? 'note' : 'task');
      } else if (e.key === ' ' && activeTab === 'focus') {
        e.preventDefault();
        const ft = dataRef.current.focusTimer;
        if (ft.endAt !== null || ft.startedAt !== null) handlePauseFocus();
        else handleStartFocus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, quickAddOpen, activeTab, openQuickAdd, handlePauseFocus, handleStartFocus]);

  // Real sidebar today progress & streak
  const todayStr = getTodayStr();
  const todayFocusMinutes = useMemo(
    () =>
      Math.round(
        data.sessions
          .filter((s) => s.date === todayStr && s.durationMinutes >= 1)
          .reduce((sum, s) => sum + s.durationMinutes, 0)
      ),
    [data.sessions, todayStr]
  );

  const sidebarGoalPct = Math.min(
    100,
    data.settings.dailyTargetMinutes > 0
      ? (todayFocusMinutes / data.settings.dailyTargetMinutes) * 100
      : 0
  );

  const { streak: focusStreak } = useMemo(
    () =>
      computeFocusStreak(
        data.sessions,
        data.settings.dailyTargetMinutes,
        data.settings.restDayPerWeek,
        todayStr
      ),
    [data.sessions, data.settings.dailyTargetMinutes, data.settings.restDayPerWeek, todayStr]
  );

  const todayIntelligenceSummary = useMemo(
    () =>
      localIntelligenceProvider.buildTodaySummary({
        tasks: data.tasks,
        habits: data.habits,
        sessions: data.sessions,
        revisions: data.revisions,
        exams: data.exams,
        subjects: data.subjects,
        dailyTargetMinutes: data.settings.dailyTargetMinutes,
        todayStr,
      }),
    [
      data.tasks,
      data.habits,
      data.sessions,
      data.revisions,
      data.exams,
      data.subjects,
      data.settings.dailyTargetMinutes,
      todayStr,
    ]
  );

  const activeRoutine = useMemo(
    () => data.routines.find((r) => r.active) ?? data.routines[0] ?? null,
    [data.routines]
  );
  const todayRoutineSchedule = useMemo(
    () => (activeRoutine ? buildRoutineSchedule(activeRoutine, getDayOfWeekFromDate(todayStr)) : null),
    [activeRoutine, todayStr]
  );
  const todayRoutineLive = useMemo(() => {
    if (!todayRoutineSchedule) return null;
    const nowDt = new Date(tickNow);
    return getCurrentAndNextActivity(
      todayRoutineSchedule,
      todayStr,
      nowDt.getHours() * 60 + nowDt.getMinutes()
    );
  }, [todayRoutineSchedule, todayStr, tickNow]);

  // Settings & Data handlers
  const handleUpdateSettings = (patch: Partial<Settings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  // Focus handlers
  const handleSetFocusMinutes = (minutes: number) => {
    const clamped = Math.max(1, Math.min(180, Math.round(minutes)));
    setData((prev) => ({
      ...prev,
      focusTimer: { ...prev.focusTimer, minutes: clamped },
    }));
  };

  const handleStartBreak = () => {
    const now = Date.now();
    triggerHaptic(18, data.settings.hapticsEnabled);
    setData((prev) => ({
      ...prev,
      focusTimer: {
        ...prev.focusTimer,
        focusLength: prev.focusTimer.minutes,
        onBreak: true,
        minutes: 5,
        endAt: now + 5 * 60_000,
        pausedLeft: 0,
      },
    }));
  };

  const handleSelectFocusTask = (task: Task | null) => {
    setData((prev) => ({
      ...prev,
      focusTimer: {
        ...prev.focusTimer,
        taskId: task ? task.id : null,
        taskTitle: task ? task.title : '',
      },
    }));
  };

  const handleMarkFocusTaskDone = (taskId: string) => {
    triggerHaptic(12, data.settings.hapticsEnabled);
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, done: true } : t)),
      focusTimer: {
        ...prev.focusTimer,
        taskId: null,
        taskTitle: '',
      },
    }));
    showToast('Task marked done');
  };

  const handleRemoveSession = (sessionId: string) => {
    const deleted = data.sessions.find((s) => s.id === sessionId);
    if (!deleted) return;
    setData((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }));
    showUndo(`Removed ${Math.round(deleted.durationMinutes)} min session`, () => {
      setData((prev) => ({ ...prev, sessions: [...prev.sessions, deleted] }));
    });
  };

  // Notes handlers
  const handleCreateNote = (
    title: string,
    content: string,
    tag?: string,
    subjectId?: string
  ): string => {
    const id = generateId();
    const now = Date.now();
    const note: Note = {
      id,
      title,
      content,
      tags: tag ? [tag] : [],
      subjectId,
      color: 'paper',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
    return id;
  };

  const handleDeleteNote = (id: string) => {
    const deleted = data.notes.find((n) => n.id === id);
    if (!deleted) return;
    setData((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== id) }));
    showUndo(`Deleted "${deleted.title || 'Untitled'}"`, () => {
      setData((prev) => ({ ...prev, notes: [deleted, ...prev.notes] }));
    });
  };

  // Task / Habit / Exam handlers
  const handleToggleTask = (id: string) => {
    triggerHaptic(12, data.settings.hapticsEnabled);
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
  };

  const handlePostponeTask = (id: string) => {
    const orig = data.tasks.find((t) => t.id === id);
    if (!orig) return;
    const tomorrow = addDays(getTodayStr(), 1);
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, date: tomorrow } : t)),
    }));
    showUndo(`Moved "${orig.title}" to tomorrow`, () => {
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, date: orig.date } : t)),
      }));
    });
  };

  const handleRescheduleTaskTime = (id: string, newStartHHMM: string, durationMinutes = 60) => {
    if (!newStartHHMM) {
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === id ? { ...t, time: undefined, endTime: undefined } : t
        ),
      }));
      showToast('Moved task to Anytime');
      return;
    }
    const [h, m] = newStartHHMM.split(':').map(Number);
    const totalEnd = Math.min(23 * 60 + 59, h * 60 + m + durationMinutes);
    const endH = Math.floor(totalEnd / 60);
    const endM = totalEnd % 60;
    const newEnd = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, time: newStartHHMM, endTime: newEnd, plannedMinutes: durationMinutes } : t
      ),
    }));
  };

  const handleDeleteTask = (id: string) => {
    const deleted = data.tasks.find((t) => t.id === id);
    if (!deleted) return;
    setData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
    showUndo(`Deleted "${deleted.title}"`, () => {
      setData((prev) => ({ ...prev, tasks: [deleted, ...prev.tasks] }));
    });
  };

  const handleDeleteHabit = (id: string) => {
    const deleted = data.habits.find((h) => h.id === id);
    if (!deleted) return;
    setData((prev) => ({ ...prev, habits: prev.habits.filter((h) => h.id !== id) }));
    showUndo(`Deleted "${deleted.title}"`, () => {
      setData((prev) => ({ ...prev, habits: [...prev.habits, deleted] }));
    });
  };

  const handleUpdateTask = (id: string, patch: Partial<Task>) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  const handleUpdateHabit = (id: string, patch: Partial<Habit>) => {
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }));
  };

  const handleReorderHabits = (orderedIds: string[]) => {
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        orderMap.has(h.id) ? { ...h, order: orderMap.get(h.id) } : h
      ),
    }));
  };

  const handleOpenHabitsScreen = useCallback((detailHabitId?: string, openAdd?: boolean) => {
    setIntelligencePageOpen(false);
    setRoutinePageOpen(false);
    setHabitsInitialDetailId(detailHabitId ?? null);
    setHabitsAddSignal(Boolean(openAdd));
    setHabitsPageOpen(true);
  }, []);

  const handleOpenIntelligence = useCallback((tab: IntelligenceTab = 'overview') => {
    setHabitsPageOpen(false);
    setRoutinePageOpen(false);
    setIntelligenceInitialTab(tab);
    setIntelligencePageOpen(true);
  }, []);

  const handleOpenRoutine = useCallback((openImageExport = false) => {
    setHabitsPageOpen(false);
    setIntelligencePageOpen(false);
    setRoutineOpenImageSignal(openImageExport);
    setRoutinePageOpen(true);
  }, []);

  // Only mutates tasks/schedule after explicit user confirmation inside Smart Daily Planner
  const handleApplySmartPlan = useCallback(
    (blocks: SuggestedBlock[]) => {
      if (blocks.length === 0) return;
      const previousTasks = dataRef.current.tasks;
      const today = getTodayStr();

      setData((prev) => {
        const nextTasks = [...prev.tasks];
        for (const block of blocks) {
          if (block.sourceType === 'task') {
            const idx = nextTasks.findIndex((t) => t.id === block.sourceId);
            if (idx >= 0) {
              nextTasks[idx] = {
                ...nextTasks[idx],
                date: today,
                time: block.startTime,
                endTime: block.endTime,
                plannedMinutes: block.durationMinutes,
              };
            }
          } else {
            // Revision block becomes a scheduled study task only upon confirmation
            nextTasks.unshift({
              id: generateId(),
              title: block.title,
              date: today,
              time: block.startTime,
              endTime: block.endTime,
              plannedMinutes: block.durationMinutes,
              priority: block.priority,
              repeat: 'none',
              done: false,
              tag: 'Revision',
              subjectId: block.subjectId,
            });
          }
        }
        return { ...prev, tasks: nextTasks };
      });

      showUndo(
        `Applied ${blocks.length} planned block${blocks.length === 1 ? '' : 's'} to today`,
        () => {
          setData((prev) => ({ ...prev, tasks: previousTasks }));
        }
      );
    },
    [showUndo]
  );

  const handleAddRevision = (item: RevisionItem) => {
    setData((prev) => ({ ...prev, revisions: [item, ...prev.revisions] }));
  };
  const handleUpdateRevision = (id: string, updated: RevisionItem) => {
    setData((prev) => ({
      ...prev,
      revisions: prev.revisions.map((r) => (r.id === id ? updated : r)),
    }));
  };
  const handleDeleteRevision = (id: string) => {
    const target = data.revisions.find((r) => r.id === id);
    if (!target) return;
    setData((prev) => ({ ...prev, revisions: prev.revisions.filter((r) => r.id !== id) }));
    showUndo(`Deleted revision "${target.title}"`, () => {
      setData((prev) => ({ ...prev, revisions: [target, ...prev.revisions] }));
    });
  };
  const handleAddFlashcard = (card: Flashcard) => {
    setData((prev) => ({ ...prev, flashcards: [card, ...prev.flashcards] }));
  };
  const handleUpdateFlashcard = (id: string, patch: Partial<Flashcard>) => {
    setData((prev) => ({
      ...prev,
      flashcards: prev.flashcards.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };
  const handleDeleteFlashcard = (id: string) => {
    const target = data.flashcards.find((c) => c.id === id);
    if (!target) return;
    setData((prev) => ({ ...prev, flashcards: prev.flashcards.filter((c) => c.id !== id) }));
    showUndo('Deleted flashcard', () => {
      setData((prev) => ({ ...prev, flashcards: [target, ...prev.flashcards] }));
    });
  };
  const handleAddQuizSet = (set: QuizSet) => {
    setData((prev) => ({ ...prev, quizSets: [set, ...prev.quizSets] }));
  };
  const handleDeleteQuizSet = (id: string) => {
    const targetSet = data.quizSets.find((s) => s.id === id);
    const targetQs = data.quizQuestions.filter((q) => q.setId === id);
    if (!targetSet) return;
    setData((prev) => ({
      ...prev,
      quizSets: prev.quizSets.filter((s) => s.id !== id),
      quizQuestions: prev.quizQuestions.filter((q) => q.setId !== id),
      quizAttempts: prev.quizAttempts.filter((a) => a.setId !== id),
    }));
    showUndo(`Deleted quiz set "${targetSet.title}"`, () => {
      setData((prev) => ({
        ...prev,
        quizSets: [targetSet, ...prev.quizSets],
        quizQuestions: [...targetQs, ...prev.quizQuestions],
      }));
    });
  };
  const handleAddQuizQuestion = (question: QuizQuestion) => {
    setData((prev) => ({ ...prev, quizQuestions: [...prev.quizQuestions, question] }));
  };
  const handleDeleteQuizQuestion = (id: string) => {
    setData((prev) => ({
      ...prev,
      quizQuestions: prev.quizQuestions.filter((q) => q.id !== id),
    }));
  };
  const handleRecordQuizAttempt = (attempt: QuizAttempt) => {
    setData((prev) => ({ ...prev, quizAttempts: [attempt, ...prev.quizAttempts] }));
  };

  // Personal Day Architect 2.0 handlers
  const handleSaveRoutine = (routine: Routine) => {
    setData((prev) => {
      const exists = prev.routines.some((r) => r.id === routine.id);
      const next = exists
        ? prev.routines.map((r) => (r.id === routine.id ? { ...routine, active: true } : { ...r, active: false }))
        : [{ ...routine, active: true }, ...prev.routines.map((r) => ({ ...r, active: false }))];
      return { ...prev, routines: next };
    });
  };

  const handleSetRoutineActivityStatus = (
    routineId: string,
    activityId: string,
    dateStr: string,
    status: RoutineStatus
  ) => {
    setData((prev) => {
      const targetRoutine = prev.routines.find((r) => r.id === routineId);
      const targetAct = targetRoutine?.activities.find((a) => a.id === activityId);

      // Update routine activity status override + record history entry
      const nextRoutines = prev.routines.map((r) =>
        r.id !== routineId
          ? r
          : {
              ...r,
              activities: r.activities.map((a) =>
                a.id !== activityId
                  ? a
                  : {
                      ...a,
                      statusOverrides: { ...(a.statusOverrides ?? {}), [dateStr]: status },
                    }
              ),
            }
      );

      // Sync linked habit without double-counting
      const nextHabits =
        targetAct?.linkedHabitId
          ? prev.habits.map((h) => {
              if (h.id !== targetAct.linkedHabitId) return h;
              const currentVal = h.logs[dateStr] ?? 0;
              if (status === 'completed' && currentVal < h.targetValue) {
                return { ...h, logs: { ...h.logs, [dateStr]: h.targetValue } };
              }
              return h;
            })
          : prev.habits;

      const historyEntry = {
        id: generateId(),
        date: dateStr,
        routineId,
        activityId,
        status,
        actualMinutes: status === 'completed' ? targetAct?.durationMinutes : undefined,
        timestamp: Date.now(),
      };

      return {
        ...prev,
        routines: nextRoutines,
        habits: nextHabits,
        routineHistory: [historyEntry, ...prev.routineHistory].slice(0, 400),
      };
    });
    if (status === 'completed') showToast('Marked complete');
    else if (status === 'skipped') showToast('Skipped for today');
  };

  const handleStartFocusForActivity = (act: RoutineActivity) => {
    const mode: FocusEngineMode =
      act.focusMethod === 'stopwatch'
        ? 'stopwatch'
        : act.focusMethod === '25/5' || act.focusMethod === '50/15'
          ? 'pomodoro'
          : 'custom';
    const minutes =
      act.focusMethod === '25/5'
        ? 25
        : act.focusMethod === '50/15'
          ? 50
          : act.focusMethod === 'custom'
            ? Math.max(5, Math.min(180, act.customFocusMinutes ?? 40))
            : Math.min(120, Math.max(15, act.durationMinutes));

    setData((prev) => ({
      ...prev,
      focusTimer: {
        ...prev.focusTimer,
        mode,
        phase: 'focus',
        minutes,
        focusLength: minutes,
        onBreak: false,
        endAt: null,
        pausedLeft: 0,
        startedAt: null,
        elapsedPausedMs: 0,
        taskId: act.linkedTaskId ?? null,
        taskTitle: act.title,
      },
    }));
    setHabitsPageOpen(false);
    setIntelligencePageOpen(false);
    setRoutinePageOpen(false);
    setActiveTab('focus');
  };

  const handleSaveRoutineDesign = (design: RoutineImageDesign) => {
    setData((prev) => ({
      ...prev,
      routineDesigns: [design, ...prev.routineDesigns].slice(0, 20),
    }));
  };

  const handleDeleteRoutineDesign = (id: string) => {
    const target = data.routineDesigns.find((d) => d.id === id);
    if (!target) return;
    setData((prev) => ({
      ...prev,
      routineDesigns: prev.routineDesigns.filter((d) => d.id !== id),
    }));
    showUndo('Removed saved routine design', () => {
      setData((prev) => ({ ...prev, routineDesigns: [target, ...prev.routineDesigns] }));
    });
  };

  const handleAddExam = (exam: ExamCountdown) => {
    setData((prev) => ({ ...prev, exams: [...prev.exams, exam] }));
    showToast(`Added countdown: ${exam.title}`);
  };

  const handleUpdateExam = (id: string, patch: Partial<ExamCountdown>) => {
    setData((prev) => ({
      ...prev,
      exams: prev.exams.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)),
    }));
  };

  const handleStartFocusForTask = (task?: Task) => {
    if (task) {
      setData((prev) => ({
        ...prev,
        focusTimer: {
          ...prev.focusTimer,
          taskId: task.id,
          taskTitle: task.title,
        },
      }));
    }
    setHabitsPageOpen(false);
    setIntelligencePageOpen(false);
    setRoutinePageOpen(false);
    setActiveTab('focus');
  };

  const openEditTask = (task: Task) => {
    setEditingHabit(null);
    setEditingTask(task);
    setQuickAddTab('task');
    setQuickAddOpen(true);
  };

  const openEditHabit = (habit: Habit) => {
    setEditingTask(null);
    setEditingHabit(habit);
    setQuickAddTab('habit');
    setQuickAddOpen(true);
  };

  if (!data.settings.onboardingDone) {
    return (
      <Onboarding
        initialGoal={data.settings.goal}
        initialDailyTarget={data.settings.dailyTargetMinutes}
        onComplete={(cfg) => {
          handleUpdateSettings({
            onboardingDone: true,
            goal: cfg.goal,
            dailyTargetMinutes: cfg.dailyTargetMinutes,
            notificationsEnabled: cfg.notificationsEnabled,
          });
        }}
      />
    );
  }

  const showMiniTimer = !timerIdle && activeTab !== 'focus';
  const miniClock = formatTimerClock(leftMs);
  const ringR = 16;
  const ringC = 2 * Math.PI * ringR;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-main)] flex flex-col md:flex-row">
      {/* Desktop / Tablet Navigation Rail */}
      <aside className="hidden md:flex md:flex-col md:w-20 lg:w-60 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] sticky top-0 h-screen justify-between p-3 lg:p-4 z-20">
        <div className="space-y-5">
          <div className="flex items-center justify-center lg:justify-between gap-2.5 px-2 pt-1">
            <div className="flex items-center gap-2.5">
              <TaaraMark size={26} />
              <span className="hidden lg:inline font-display font-bold text-lg tracking-tight">
                Arthovate
              </span>
            </div>
            {focusStreak > 0 && (
              <span
                title={`${focusStreak}-day focus streak`}
                className="hidden lg:inline-flex items-center gap-1 text-xs font-bold tabular-nums"
                style={{ color: 'var(--money)' }}
              >
                <Flame size={14} />
                {focusStreak}d
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => openQuickAdd(activeTab === 'notes' ? 'note' : 'task')}
            className="btn-primary focus-ring w-full min-h-[46px] flex items-center justify-center gap-2 text-sm whitespace-nowrap cursor-pointer"
          >
            <Plus size={18} />
            <span className="hidden lg:inline">Quick add</span>
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="btn-secondary focus-ring w-full min-h-[40px] flex items-center justify-center lg:justify-between px-3 text-xs text-[var(--text-secondary)] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Search size={15} />
              <span className="hidden lg:inline">Search</span>
            </span>
            <span className="hidden lg:inline text-[10px] opacity-70">⌘K</span>
          </button>

          <nav className="space-y-1" aria-label="Main navigation">
            {RAIL_NAV.map(({ id, label, icon: Icon, shortcut }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setHabitsPageOpen(false);
                    setIntelligencePageOpen(false);
                    setRoutinePageOpen(false);
                    setActiveTab(id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className="focus-ring w-full min-h-[46px] rounded-xl flex items-center justify-center lg:justify-between px-3 text-sm font-semibold transition-colors cursor-pointer group"
                  style={{
                    backgroundColor: active ? 'var(--primary-soft)' : 'transparent',
                    color: active ? 'var(--primary)' : 'var(--text-secondary)',
                  }}
                >
                  <span className="flex items-center gap-3">
                    <Icon size={19} strokeWidth={active ? 2.3 : 1.9} />
                    <span className="hidden lg:inline">{label}</span>
                  </span>
                  <span className="hidden lg:inline text-[10px] font-medium opacity-0 group-hover:opacity-60 transition-opacity tabular-nums">
                    {shortcut}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3">
          {/* Live Daily Focus Ring inside Desktop Rail */}
          <button
            type="button"
            onClick={() => setActiveTab('progress')}
            className="focus-ring hidden lg:flex w-full items-center gap-3 p-3 rounded-2xl border border-[var(--border)] text-left hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
            style={{ backgroundColor: 'var(--bg)' }}
          >
            <div className="relative w-10 h-10 shrink-0">
              <svg viewBox="0 0 40 40" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle cx="20" cy="20" r={ringR} fill="none" stroke="var(--border)" strokeWidth="4" />
                <circle
                  cx="20"
                  cy="20"
                  r={ringR}
                  fill="none"
                  stroke={sidebarGoalPct >= 100 ? 'var(--habits)' : 'var(--primary)'}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringC * (1 - sidebarGoalPct / 100)}
                  className="transition-all duration-500 ease-out"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold tabular-nums">
                {Math.round(sidebarGoalPct)}%
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold tabular-nums truncate">
                {todayFocusMinutes} / {data.settings.dailyTargetMinutes} min
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                {sidebarGoalPct >= 100 ? 'Daily goal hit' : 'Focused today'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setHabitsPageOpen(false);
              setIntelligencePageOpen(false);
              setRoutinePageOpen(false);
              setActiveTab('settings');
            }}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className="focus-ring w-full min-h-[46px] rounded-xl flex items-center justify-center lg:justify-start gap-3 px-3 text-sm font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: activeTab === 'settings' ? 'var(--primary-soft)' : 'transparent',
              color: activeTab === 'settings' ? 'var(--primary)' : 'var(--text-secondary)',
            }}
          >
            <SettingsIcon size={19} />
            <span className="hidden lg:inline">Settings</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-5 sm:px-7 lg:px-10 py-6 pb-32 md:pb-12">
        <div className="max-w-6xl mx-auto">
          {habitsPageOpen ? (
            <HabitsScreen
              habits={data.habits}
              subjects={data.subjects}
              onBack={() => setHabitsPageOpen(false)}
              onAddHabit={(h) => {
                setData((prev) => ({ ...prev, habits: [...prev.habits, h] }));
                showToast(`Added habit "${h.title}"`);
              }}
              onUpdateHabit={(id, patch) => {
                handleUpdateHabit(id, patch);
                if (patch.archived === true) showToast('Habit archived');
                else if (patch.archived === false) showToast('Habit restored');
                else showToast('Habit updated');
              }}
              onDeleteHabit={handleDeleteHabit}
              onLogHabit={(hid, date, val) => {
                triggerHaptic(10, data.settings.hapticsEnabled);
                setData((prev) => ({
                  ...prev,
                  habits: prev.habits.map((h) =>
                    h.id === hid ? { ...h, logs: { ...h.logs, [date]: val } } : h
                  ),
                }));
              }}
              onReorderHabits={handleReorderHabits}
              openAddSignal={habitsAddSignal}
              onClearAddSignal={() => setHabitsAddSignal(false)}
              initialDetailHabitId={habitsInitialDetailId}
              onClearInitialDetail={() => setHabitsInitialDetailId(null)}
            />
          ) : intelligencePageOpen ? (
            <IntelligenceScreen
              initialTab={intelligenceInitialTab}
              tasks={data.tasks}
              habits={data.habits}
              sessions={data.sessions}
              subjects={data.subjects}
              exams={data.exams}
              notes={data.notes}
              revisions={data.revisions}
              flashcards={data.flashcards}
              quizSets={data.quizSets}
              quizQuestions={data.quizQuestions}
              quizAttempts={data.quizAttempts}
              dailyTargetMinutes={data.settings.dailyTargetMinutes}
              onBack={() => setIntelligencePageOpen(false)}
              onStartFocusForTask={handleStartFocusForTask}
              onOpenNote={(noteId) => {
                setIntelligencePageOpen(false);
                setSelectedLibraryNoteId(noteId);
                setActiveTab('notes');
              }}
              onApplySmartPlan={handleApplySmartPlan}
              onAddRevision={handleAddRevision}
              onUpdateRevision={handleUpdateRevision}
              onDeleteRevision={handleDeleteRevision}
              onAddFlashcard={handleAddFlashcard}
              onUpdateFlashcard={handleUpdateFlashcard}
              onDeleteFlashcard={handleDeleteFlashcard}
              onAddQuizSet={handleAddQuizSet}
              onDeleteQuizSet={handleDeleteQuizSet}
              onAddQuizQuestion={handleAddQuizQuestion}
              onDeleteQuizQuestion={handleDeleteQuizQuestion}
              onRecordQuizAttempt={handleRecordQuizAttempt}
              onNotify={showToast}
            />
          ) : routinePageOpen ? (
            <RoutineArchitectScreen
              routines={data.routines}
              routineHistory={data.routineHistory}
              routineDesigns={data.routineDesigns}
              subjects={data.subjects}
              habits={data.habits}
              tasks={data.tasks}
              sessions={data.sessions}
              isDarkTheme={data.settings.theme === 'dark'}
              initialOpenImageModal={routineOpenImageSignal}
              onClearImageModalSignal={() => setRoutineOpenImageSignal(false)}
              onBack={() => setRoutinePageOpen(false)}
              onSaveRoutine={handleSaveRoutine}
              onSetActivityStatus={handleSetRoutineActivityStatus}
              onStartFocusForActivity={handleStartFocusForActivity}
              onSaveDesign={handleSaveRoutineDesign}
              onDeleteDesign={handleDeleteRoutineDesign}
              onNotify={showToast}
            />
          ) : activeTab === 'today' && (
            <TodayScreen
              tasks={data.tasks}
              habits={data.habits}
              sessions={data.sessions}
              subjects={data.subjects}
              exams={data.exams}
              displayName={data.settings.displayName}
              remindersCount={data.reminders.filter((r) => r.enabled).length}
              isFocusing={timerRunning}
              dailyTargetMinutes={data.settings.dailyTargetMinutes}
              restDayPerWeek={data.settings.restDayPerWeek}
              theme={data.settings.theme}
              onToggleTheme={() =>
                handleUpdateSettings({
                  theme: data.settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              onNavigate={(tab) => setActiveTab(tab)}
              onOpenSettings={() => setActiveTab('settings')}
              onOpenSearch={() => setSearchOpen(true)}
              onOpenReminders={() => setRemindersOpen(true)}
              onOpenHabitsScreen={handleOpenHabitsScreen}
              onStartFocusForTask={handleStartFocusForTask}
              onToggleTask={handleToggleTask}
              onPostponeTask={handlePostponeTask}
              onRescheduleTaskTime={(id, hhmm) => handleRescheduleTaskTime(id, hhmm)}
              onDeleteTask={handleDeleteTask}
              onLogHabit={(hid, date, val) => {
                triggerHaptic(10, data.settings.hapticsEnabled);
                setData((prev) => ({
                  ...prev,
                  habits: prev.habits.map((h) =>
                    h.id === hid ? { ...h, logs: { ...h.logs, [date]: val } } : h
                  ),
                }));
              }}
              onDeleteHabit={handleDeleteHabit}
              onDeleteExam={(id) =>
                setData((prev) => ({ ...prev, exams: prev.exams.filter((e) => e.id !== id) }))
              }
              onOpenQuickAdd={openQuickAdd}
              onEditTask={openEditTask}
              onEditHabit={openEditHabit}
              openHabitsSignal={openHabitsSignal}
              onClearOpenHabitsSignal={() => setOpenHabitsSignal(false)}
              intelligenceSummary={todayIntelligenceSummary}
              onOpenIntelligence={handleOpenIntelligence}
              activeRoutineName={activeRoutine?.name ?? null}
              routineLive={todayRoutineLive}
              onOpenRoutine={handleOpenRoutine}
            />
          )}

          {!habitsPageOpen && !intelligencePageOpen && !routinePageOpen && activeTab === 'plan' && (
            <PlanScreen
              tasks={data.tasks}
              subjects={data.subjects}
              exams={data.exams}
              reminders={data.reminders}
              onToggleTask={handleToggleTask}
              onRescheduleTaskTime={handleRescheduleTaskTime}
              onOpenReminders={() => setRemindersOpen(true)}
              routineSummary={
                activeRoutine && todayRoutineSchedule
                  ? {
                      name: activeRoutine.name,
                      count: todayRoutineSchedule.activities.length,
                      studyMinutes: todayRoutineSchedule.plannedStudyMinutes,
                    }
                  : null
              }
              onOpenRoutine={() => handleOpenRoutine(false)}
              onQuickAddTask={(title, date) => {
                const newTask: Task = {
                  id: generateId(),
                  title,
                  date,
                  priority: 2,
                  repeat: 'none',
                  done: false,
                  tag: data.settings.customTags[0] ?? 'Study',
                  subjectId: data.subjects[0]?.id,
                };
                setData((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
                showToast(`Added "${title}"`);
              }}
              onMoveTaskToDate={(id, newDate) => {
                const orig = data.tasks.find((t) => t.id === id);
                if (!orig) return;
                setData((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) => (t.id === id ? { ...t, date: newDate } : t)),
                }));
                showUndo(`Moved "${orig.title}" to ${newDate}`, () => {
                  setData((prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) => (t.id === id ? { ...t, date: orig.date } : t)),
                  }));
                });
              }}
              onEditTask={openEditTask}
              onStartFocusForTask={(t) => handleStartFocusForTask(t)}
              onOpenQuickAdd={(tab, time, date) => openQuickAdd(tab, time ?? '', date)}
            />
          )}

          {!habitsPageOpen && !intelligencePageOpen && !routinePageOpen && activeTab === 'focus' && (
            <FocusScreen
              timer={data.focusTimer}
              leftMs={leftMs}
              elapsedMs={elapsedMs}
              tasks={data.tasks}
              sessions={data.sessions}
              subjects={data.subjects}
              dailyGoalMinutes={data.settings.dailyTargetMinutes}
              pomodoroMinutes={data.settings.pomodoroMinutes}
              shortBreakMinutes={data.settings.shortBreakMinutes}
              longBreakMinutes={data.settings.longBreakMinutes}
              roundsBeforeLongBreak={data.settings.roundsBeforeLongBreak}
              soundEnabled={data.settings.soundEnabled}
              celebrateCount={celebrateCount}
              reducedMotion={data.settings.reducedMotion}
              onSetMode={handleSetFocusMode}
              onSetMinutes={handleSetFocusMinutes}
              onToggleSound={() =>
                handleUpdateSettings({ soundEnabled: !data.settings.soundEnabled })
              }
              onStart={handleStartFocus}
              onPause={handlePauseFocus}
              onReset={handleResetTimer}
              onFinish={() => finishFocusSession(false)}
              onStartBreak={handleStartBreak}
              onSelectTask={handleSelectFocusTask}
              onMarkTaskDone={handleMarkFocusTaskDone}
              onChangeDailyGoal={(goal) =>
                handleUpdateSettings({ dailyTargetMinutes: Math.max(30, Math.min(720, goal)) })
              }
              onRemoveSession={handleRemoveSession}
            />
          )}

          {!habitsPageOpen && !intelligencePageOpen && !routinePageOpen && activeTab === 'notes' && (
            <NotesScreen
              notes={data.notes}
              subjects={data.subjects}
              availableTags={data.settings.customTags}
              initialSelectedNoteId={selectedLibraryNoteId}
              onClearInitialSelected={() => setSelectedLibraryNoteId(null)}
              onCreateNote={handleCreateNote}
              onUpdateNote={(id, patch) =>
                setData((prev) => ({
                  ...prev,
                  notes: prev.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
                }))
              }
              onDuplicateNote={(note) => {
                const now = Date.now();
                const copy: Note = {
                  ...note,
                  id: generateId(),
                  title: `${note.title || 'Untitled note'} (Copy)`,
                  pinned: false,
                  createdAt: now,
                  updatedAt: now,
                  versions: [],
                };
                setData((prev) => ({ ...prev, notes: [copy, ...prev.notes] }));
                showToast('Note duplicated');
                return copy.id;
              }}
              onDeleteNote={handleDeleteNote}
            />
          )}

          {!habitsPageOpen && !intelligencePageOpen && !routinePageOpen && activeTab === 'progress' && (
            <InsightsScreen
              sessions={data.sessions}
              tasks={data.tasks}
              habits={data.habits}
              subjects={data.subjects}
              availableTags={data.settings.customTags}
              dailyTargetMinutes={data.settings.dailyTargetMinutes}
              restDayPerWeek={data.settings.restDayPerWeek}
              onStartFocus={() => setActiveTab('focus')}
              onRemoveSession={handleRemoveSession}
              onLogManualSession={(minutes, tag, subjectId, date, hour) => {
                const [y, m, d] = date.split('-').map(Number);
                const startMs = new Date(y, m - 1, d, hour, 0, 0).getTime();
                setData((prev) => ({
                  ...prev,
                  sessions: [
                    ...prev.sessions,
                    {
                      id: generateId(),
                      date,
                      startedAt: startMs,
                      endedAt: startMs + minutes * 60000,
                      durationMinutes: minutes,
                      tag,
                      subjectId: subjectId || undefined,
                      goal: tag,
                      mode: 'manual',
                      completed: true,
                    },
                  ],
                }));
                showToast(`Logged ${minutes} min session`);
              }}
            />
          )}

          {!habitsPageOpen && !intelligencePageOpen && !routinePageOpen && activeTab === 'settings' && (
            <SettingsScreen
              data={data}
              onUpdateSettings={handleUpdateSettings}
              onAddSubject={(s: Subject) => {
                setData((prev) => ({ ...prev, subjects: [...prev.subjects, s] }));
                showToast(`Added subject "${s.name}"`);
              }}
              onUpdateSubject={(id, patch) =>
                setData((prev) => ({
                  ...prev,
                  subjects: prev.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s)),
                }))
              }
              onRemoveSubject={(id) =>
                setData((prev) => ({
                  ...prev,
                  subjects: prev.subjects.filter((s) => s.id !== id),
                }))
              }
              onAddExam={handleAddExam}
              onUpdateExam={handleUpdateExam}
              onDeleteExam={(id) =>
                setData((prev) => ({
                  ...prev,
                  exams: prev.exams.filter((ex) => ex.id !== id),
                }))
              }
              onOpenReminders={() => setRemindersOpen(true)}
              onImportData={(imported) => {
                setData(imported);
                showToast('Backup restored');
              }}
              onResetAll={() => {
                clearAppData();
                setData({
                  ...createEmptyAppData(),
                  settings: { ...createEmptyAppData().settings, onboardingDone: true },
                });
                showToast('All local data cleared');
              }}
              onReplayOnboarding={() => handleUpdateSettings({ onboardingDone: false })}
            />
          )}
        </div>
      </main>

      {/* Persistent Mini Timer while running/paused on another tab */}
      {showMiniTimer && (
        <div className="fixed left-4 right-4 md:left-auto md:right-6 bottom-[106px] md:bottom-6 z-30 md:w-80 rounded-[20px] overflow-hidden border border-[var(--border-strong)] bg-[var(--surface)]/95 backdrop-blur-md shadow-xl animate-screen-in">
          <div className="h-1 w-full bg-[var(--surface-raised)]">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${timerProgressPct}%`,
                backgroundColor: data.focusTimer.onBreak ? 'var(--habits)' : 'var(--primary)',
              }}
            />
          </div>
          <div className="p-3 flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('focus')}
              className="focus-ring flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <div
                className="w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: data.focusTimer.onBreak ? 'var(--habits-tint)' : 'var(--primary-soft)',
                  color: data.focusTimer.onBreak ? 'var(--habits)' : 'var(--primary)',
                }}
              >
                <Timer size={17} />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold tabular-nums leading-none">
                  {isStopwatch ? formatTimerClock(elapsedMs) : miniClock}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate mt-1">
                  {data.focusTimer.onBreak
                    ? 'Break'
                    : data.focusTimer.taskTitle || 'Focus'}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={timerRunning ? handlePauseFocus : handleStartFocus}
                aria-label={timerRunning ? 'Pause session' : 'Resume session'}
                className="btn-primary focus-ring w-9 h-9 flex items-center justify-center cursor-pointer"
              >
                {timerRunning ? (
                  <Pause size={15} fill="currentColor" />
                ) : (
                  <Play size={15} fill="currentColor" />
                )}
              </button>
              <button
                type="button"
                onClick={() => finishFocusSession(false)}
                aria-label="End and save session"
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] border border-[var(--border)] cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Square size={13} fill="currentColor" strokeWidth={0} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom 5-tab bottom navigation bar with raised center Focus button */}
      <BottomBar
        activeTab={activeTab}
        timerRunning={timerRunning}
        onSelect={(tab) => {
          setHabitsPageOpen(false);
          setIntelligencePageOpen(false);
          setRoutinePageOpen(false);
          setActiveTab(tab);
        }}
      />

      <QuickAddSheet
        open={quickAddOpen}
        initialTab={quickAddTab}
        initialTime={quickAddTime}
        initialDate={quickAddDate}
        editingTask={editingTask}
        editingHabit={editingHabit}
        availableTags={data.settings.customTags}
        subjects={data.subjects}
        onClose={() => {
          setQuickAddOpen(false);
          setEditingTask(null);
          setEditingHabit(null);
          setQuickAddDate(undefined);
        }}
        onAddTask={(t) => {
          setData((prev) => ({ ...prev, tasks: [t, ...prev.tasks] }));
          showToast(`Added "${t.title}"`);
        }}
        onUpdateTask={handleUpdateTask}
        onAddHabit={(h: Habit) => {
          setData((prev) => ({ ...prev, habits: [...prev.habits, h] }));
          showToast(`Added habit "${h.title}"`);
        }}
        onUpdateHabit={handleUpdateHabit}
        onAddExam={handleAddExam}
        onAddNote={(n) => {
          setData((prev) => ({ ...prev, notes: [n, ...prev.notes] }));
          setSelectedLibraryNoteId(n.id);
          setActiveTab('notes');
        }}
      />

      <GlobalSearchModal
        open={searchOpen}
        tasks={data.tasks}
        habits={data.habits}
        notes={data.notes}
        sessions={data.sessions}
        reminders={data.reminders}
        exams={data.exams}
        subjects={data.subjects}
        recentSearches={data.settings.recentSearches}
        onClose={() => setSearchOpen(false)}
        onSelectTask={(t) => handleStartFocusForTask(t)}
        onSelectHabit={() => {
          setActiveTab('today');
          setHabitsPageOpen(true);
        }}
        onSelectNote={(noteId) => {
          setSelectedLibraryNoteId(noteId);
          setActiveTab('notes');
        }}
        onSelectExam={() => setActiveTab('settings')}
        onSelectSession={() => setActiveTab('progress')}
        onSelectReminder={() => setRemindersOpen(true)}
        onSaveSearch={(term) => {
          setData((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              recentSearches: [
                term,
                ...prev.settings.recentSearches.filter((x) => x.toLowerCase() !== term.toLowerCase()),
              ].slice(0, 8),
            },
          }));
        }}
        onClearRecentSearches={() => handleUpdateSettings({ recentSearches: [] })}
      />

      <RemindersModal
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        reminders={data.reminders}
        subjects={data.subjects}
        onSaveReminder={(r) => {
          setData((prev) => ({ ...prev, reminders: [...prev.reminders, r] }));
          showToast(`Reminder set for ${r.time}`);
        }}
        onToggleReminder={(id) =>
          setData((prev) => ({
            ...prev,
            reminders: prev.reminders.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
          }))
        }
        onDeleteReminder={(id) => {
          const target = data.reminders.find((r) => r.id === id);
          if (!target) return;
          setData((prev) => ({ ...prev, reminders: prev.reminders.filter((r) => r.id !== id) }));
          showUndo(`Deleted reminder "${target.title}"`, () => {
            setData((prev) => ({ ...prev, reminders: [...prev.reminders, target] }));
          });
        }}
        onSnoozeReminder={(id, mins) => {
          setData((prev) => ({
            ...prev,
            reminders: prev.reminders.map((r) =>
              r.id === id ? { ...r, snoozedUntil: Date.now() + mins * 60_000 } : r
            ),
          }));
          showToast(`Snoozed ${mins} min`);
        }}
        onStartFocusFromReminder={(r) => {
          setRemindersOpen(false);
          setData((prev) => ({
            ...prev,
            focusTimer: {
              ...prev.focusTimer,
              taskId: null,
              taskTitle: r.title,
              minutes: r.focusMinutes ?? prev.focusTimer.minutes,
              mode: 'dial',
              endAt: null,
              pausedLeft: 0,
              startedAt: null,
              elapsedPausedMs: 0,
            },
          }));
          setActiveTab('focus');
        }}
      />

      {/* Calm In-App Due Study Reminder Banner */}
      {dueReminder && (
        <div
          className="fixed top-4 left-4 right-4 md:left-auto md:right-6 md:w-96 z-50 rounded-2xl p-4 border shadow-2xl animate-screen-in"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--accent)',
          }}
          role="alert"
        >
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Bell size={17} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                Study reminder
              </div>
              <div className="text-sm font-bold text-[var(--text-main)] truncate mt-0.5">
                {dueReminder.title}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => {
                    const r = dueReminder;
                    setDueReminder(null);
                    setData((prev) => ({
                      ...prev,
                      focusTimer: {
                        ...prev.focusTimer,
                        taskId: null,
                        taskTitle: r.title,
                        minutes: r.focusMinutes ?? prev.focusTimer.minutes,
                        mode: 'dial',
                        endAt: Date.now() + (r.focusMinutes ?? prev.focusTimer.minutes) * 60_000,
                        pausedLeft: 0,
                        startedAt: null,
                        elapsedPausedMs: 0,
                      },
                    }));
                    setActiveTab('focus');
                  }}
                  className="btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play size={11} fill="currentColor" />
                  Start focus
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = dueReminder.id;
                    setDueReminder(null);
                    setData((prev) => ({
                      ...prev,
                      reminders: prev.reminders.map((r) =>
                        r.id === id ? { ...r, snoozedUntil: Date.now() + 10 * 60_000 } : r
                      ),
                    }));
                    showToast('Snoozed 10 min');
                  }}
                  className="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--surface-raised)] text-[var(--text-main)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Clock size={11} />
                  Snooze 10m
                </button>
                <button
                  type="button"
                  onClick={() => setDueReminder(null)}
                  className="ml-auto text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Toast Notification */}
      {toastMessage && !undoEntry && (
        <div
          className="fixed left-1/2 -translate-x-1/2 bottom-28 md:bottom-6 z-50 rounded-full px-4 py-2.5 flex items-center gap-2 shadow-xl border animate-screen-in whitespace-nowrap"
          style={{
            backgroundColor: '#1D2135',
            borderColor: 'rgba(241, 242, 250, 0.14)',
            color: '#F1F2FA',
          }}
          role="status"
        >
          <CheckCircle2 size={15} style={{ color: '#4FD1A5' }} />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      )}

      {undoEntry && (
        <div
          className="fixed left-4 right-4 md:left-auto md:right-6 bottom-24 md:bottom-6 z-50 md:min-w-[300px] rounded-2xl px-4 py-3 flex items-center justify-between gap-4 shadow-xl border animate-screen-in"
          style={{
            backgroundColor: '#1D2135',
            borderColor: 'rgba(241, 242, 250, 0.14)',
            color: '#F1F2FA',
          }}
          role="status"
        >
          <span className="text-sm truncate">{undoEntry.message}</span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                undoEntry.restore();
                setUndoEntry(null);
                if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
              }}
              className="focus-ring min-h-[34px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              style={{ color: '#FFC46B' }}
            >
              <Undo2 size={14} />
              Undo
            </button>
            <button
              type="button"
              onClick={() => setUndoEntry(null)}
              aria-label="Dismiss"
              className="focus-ring w-7 h-7 rounded-full flex items-center justify-center text-[#AEB2C9] cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
