import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Minus,
  Plus,
  Square,
  CheckCircle2,
  X,
  Volume2,
  VolumeX,
  RotateCcw,
  SlidersHorizontal,
  Clock,
  BarChart3,
  History,
  BookOpen,
  Award,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Layers,
  Filter,
} from 'lucide-react';
import type {
  FocusEngineMode,
  FocusSession,
  FocusSessionStatus,
  FocusTimerState,
  Subject,
  Task,
} from '../types';
import { formatDurationCompact, formatShortDate, getLastNDays, getTodayStr } from '../utils';
import {
  CUSTOM_FOCUS_PRESETS,
  DEFAULT_POMODORO_CONFIG,
  filterSessionHistory,
  formatExactDuration,
  getFocusDashboardStats,
  getSessionEffectiveStatus,
  getSessionModeLabel,
  getSessionStatusLabel,
  getSubjectBreakdown,
  isTimerIdle,
  isTimerRunning,
  type FocusAnalyticsRange,
} from '../focusEngine';
import { EmptyState, SegmentedPill } from '../components/ui';

interface FocusScreenProps {
  timer: FocusTimerState;
  leftMs: number;
  elapsedMs: number;
  activeFocusMs: number;
  clockWarning: boolean;
  tasks: Task[];
  sessions: FocusSession[];
  subjects: Subject[];
  dailyGoalMinutes: number;
  pomodoroMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  roundsBeforeLongBreak: number;
  soundEnabled: boolean;
  reducedMotion: boolean;
  onSetMode: (mode: FocusEngineMode) => void;
  onSetMinutes: (minutes: number) => void;
  onUpdatePomodoroConfig: (patch: {
    pomodoroMinutes?: number;
    shortBreakMinutes?: number;
    longBreakMinutes?: number;
    roundsBeforeLongBreak?: number;
  }) => void;
  onSetSubject: (subjectId: string | null) => void;
  onSetTopic: (topic: string) => void;
  onSetSessionNote: (note: string) => void;
  onToggleSound: () => void;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onFinish: () => void;
  onStartBreak: (minutes?: number, isLong?: boolean) => void;
  onSelectTask: (task: Task | null) => void;
  onMarkTaskDone: (taskId: string) => void;
  onChangeDailyGoal: (goalMinutes: number) => void;
  onRemoveSession: (sessionId: string) => void;
}

type FocusBodyTab = 'session' | 'analytics' | 'history';

const PURPLE_TOP = '#120E24';
const PURPLE_BOTTOM = '#241A47';
const FOREST_BOTTOM = '#12261F';
const GOLD = '#E8B45A';
const LAVENDER = '#B3A0FF';
const UNASSIGNED_COLOR = '#8F88A3';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPoint(p1: [number, number], p2: [number, number], t: number): [number, number] {
  return [lerp(p1[0], p2[0], t), lerp(p1[1], p2[1], t)];
}

/**
 * Play triangle that smoothly morphs into two vertical Pause bars.
 */
function PlayPauseMorphButton({
  running,
  reducedMotion,
  onClick,
}: {
  running: boolean;
  reducedMotion: boolean;
  onClick: () => void;
}) {
  const [t, setT] = useState(running ? 1 : 0);
  const animRef = useRef<number | null>(null);
  const tRef = useRef(running ? 1 : 0);

  useEffect(() => {
    const target = running ? 1 : 0;
    if (reducedMotion) {
      tRef.current = target;
      setT(target);
      return;
    }
    const startVal = tRef.current;
    const startTime = performance.now();
    const duration = 200;

    const step = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const val = lerp(startVal, target, eased);
      tRef.current = val;
      setT(val);
      if (elapsed < 1) {
        animRef.current = requestAnimationFrame(step);
      }
    };
    animRef.current = requestAnimationFrame(step);
    return () => {
      if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    };
  }, [running, reducedMotion]);

  const toPath = (play: [number, number][], pause: [number, number][]): string => {
    const pts = play.map((p, i) => lerpPoint(p, pause[i], t));
    return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`).join(' ') + ' Z';
  };

  const leftShape = toPath(
    [
      [4.8, 0],
      [18.24, 8],
      [18.24, 24],
      [4.8, 32],
    ],
    [
      [3.84, 0],
      [12.8, 0],
      [12.8, 32],
      [3.84, 32],
    ]
  );

  const rightShape = toPath(
    [
      [18.24, 8],
      [32, 16],
      [32, 16],
      [18.24, 24],
    ],
    [
      [19.2, 0],
      [28.16, 0],
      [28.16, 32],
      [19.2, 32],
    ]
  );

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={running ? 'Pause session' : 'Start session'}
      className="focus-ring w-[88px] h-[88px] rounded-full bg-[#B3A0FF] flex items-center justify-center transition-transform duration-150 ease-out active:scale-[0.94] hover:scale-[1.03] cursor-pointer"
      style={{ boxShadow: '0 12px 28px -8px rgba(11, 9, 18, 0.58)' }}
    >
      <svg viewBox="0 0 32 32" className="w-8 h-8" aria-hidden="true">
        <path d={leftShape} fill="#15121F" />
        <path d={rightShape} fill="#15121F" />
      </svg>
    </button>
  );
}

/**
 * 60-tick radial dial with glowing gold handle.
 * Drag or tap anywhere on the ring while idle to choose 5..120 minutes.
 */
function Dial({
  fraction,
  running,
  editable,
  reducedMotion,
  onPick,
  children,
}: {
  fraction: number;
  running: boolean;
  editable: boolean;
  reducedMotion: boolean;
  onPick: (minutes: number) => void;
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const size = 280;
  const center = size / 2;
  const radius = center - 20;

  const pickFromEvent = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let angle = (Math.atan2(clientX - cx, cy - clientY) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    const raw = (angle / 360) * 120;
    const snapped = Math.round(raw / 5) * 5;
    const clamped = Math.max(5, Math.min(120, snapped));
    onPick(clamped);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editable) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    pickFromEvent(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editable || !draggingRef.current) return;
    pickFromEvent(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const clampedFraction = Math.max(0, Math.min(1, fraction));
  const handleAngle = clampedFraction * 2 * Math.PI;
  const handleRadius = radius + 10;
  const handleX = center + Math.sin(handleAngle) * handleRadius;
  const handleY = center - Math.cos(handleAngle) * handleRadius;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!editable) return;
    const current = Math.round(fraction * 120);
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onPick(Math.min(120, Math.max(5, Math.round((current + 5) / 5) * 5)));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onPick(Math.min(120, Math.max(5, Math.round((current - 5) / 5) * 5)));
    }
  };

  return (
    <div
      ref={containerRef}
      role={editable ? 'slider' : undefined}
      tabIndex={editable ? 0 : undefined}
      aria-label={editable ? 'Focus duration in minutes' : undefined}
      aria-valuemin={editable ? 5 : undefined}
      aria-valuemax={editable ? 120 : undefined}
      aria-valuenow={editable ? Math.round(clampedFraction * 120) : undefined}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`focus-ring rounded-full relative w-[276px] h-[276px] sm:w-[296px] sm:h-[296px] flex items-center justify-center select-none ${
        editable ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
      style={{ touchAction: editable ? 'none' : 'auto' }}
    >
      {running && !reducedMotion && (
        <div
          aria-hidden="true"
          className="absolute inset-8 rounded-full pointer-events-none"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.07)',
            animation: 'taaraDialBreathe 4s ease-in-out infinite',
          }}
        />
      )}

      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={handleRadius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.16)"
          strokeWidth={1.25}
        />

        {Array.from({ length: 60 }, (_, i) => {
          const angle = (i / 60) * 2 * Math.PI;
          const lit = i / 60 < clampedFraction;
          const innerR = radius - (lit ? 16 : 10);
          const x1 = center + Math.sin(angle) * innerR;
          const y1 = center - Math.cos(angle) * innerR;
          const x2 = center + Math.sin(angle) * radius;
          const y2 = center - Math.cos(angle) * radius;
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={lit ? GOLD : 'rgba(241, 244, 239, 0.22)'}
              strokeWidth={4}
              strokeLinecap="round"
              style={{ transition: reducedMotion ? 'none' : 'stroke 160ms ease' }}
            />
          );
        })}

        <circle cx={handleX} cy={handleY} r={13} fill={GOLD} opacity={0.28} />
        <circle cx={handleX} cy={handleY} r={7.5} fill={GOLD} />
      </svg>

      <div className="relative z-10 pointer-events-none text-center px-6">{children}</div>
    </div>
  );
}

export function FocusScreen({
  timer,
  leftMs,
  elapsedMs,
  activeFocusMs,
  clockWarning,
  tasks,
  sessions,
  subjects,
  dailyGoalMinutes,
  pomodoroMinutes,
  shortBreakMinutes,
  longBreakMinutes,
  roundsBeforeLongBreak,
  soundEnabled,
  reducedMotion,
  onSetMode,
  onSetMinutes,
  onUpdatePomodoroConfig,
  onSetSubject,
  onSetTopic,
  onSetSessionNote,
  onToggleSound,
  onStart,
  onPause,
  onReset,
  onFinish,
  onStartBreak,
  onSelectTask,
  onMarkTaskDone,
  onChangeDailyGoal,
  onRemoveSession,
}: FocusScreenProps) {
  const [bodyTab, setBodyTab] = useState<FocusBodyTab>('session');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [customInput, setCustomInput] = useState(String(timer.minutes));
  const [pomoConfigOpen, setPomoConfigOpen] = useState(false);

  // Analytics tab state
  const [analyticsRange, setAnalyticsRange] = useState<FocusAnalyticsRange>('week');

  // History tab state
  const [histSubject, setHistSubject] = useState<string>('all');
  const [histRange, setHistRange] = useState<'today' | 'week' | 'month' | 'all'>('week');
  const [histStatus, setHistStatus] = useState<'all' | FocusSessionStatus>('all');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);

  useEffect(() => {
    setCustomInput(String(timer.minutes));
  }, [timer.minutes]);

  const isStopwatch = timer.mode === 'stopwatch';
  const running = isTimerRunning(timer);
  const idle = isTimerIdle(timer);
  const totalMs = Math.max(60_000, timer.minutes * 60_000);

  const displayMs = isStopwatch ? elapsedMs : leftMs;
  const totalSec = isStopwatch ? Math.floor(displayMs / 1000) : Math.ceil(displayMs / 1000);
  const hh = Math.floor(totalSec / 3600);
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  const readout = hh > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;

  const selectedSubject = useMemo(
    () => (timer.subjectId ? subjects.find((s) => s.id === timer.subjectId) ?? null : null),
    [subjects, timer.subjectId]
  );

  const headerStatusLabel = isStopwatch
    ? running
      ? 'Running'
      : !idle
        ? 'Paused'
        : 'Ready'
    : timer.onBreak
      ? running
        ? 'On break'
        : !idle
          ? 'Break paused'
          : 'Break ready'
      : running
        ? 'Focusing'
        : !idle
          ? 'Paused'
          : 'Ready';

  const headerTitle = isStopwatch
    ? running
      ? 'Deep flow'
      : !idle
        ? 'Session paused'
        : 'Open stopwatch'
    : timer.onBreak
      ? timer.phase === 'longBreak'
        ? 'Long break'
        : 'Short break'
      : running
        ? 'Stay with it'
        : !idle
          ? 'Session paused'
          : timer.mode === 'pomodoro'
            ? `Pomodoro · ${timer.cycle}/${roundsBeforeLongBreak}`
            : timer.mode === 'custom'
              ? 'Custom session'
              : 'Set your focus';

  const todayStr = getTodayStr();
  const last7Days = useMemo(() => getLastNDays(7, todayStr), [todayStr]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const dashboardStats = useMemo(
    () => getFocusDashboardStats(sessions, todayStr),
    [sessions, todayStr]
  );

  const subjectBreakdown = useMemo(
    () => getSubjectBreakdown(sessions, subjects, analyticsRange, todayStr),
    [sessions, subjects, analyticsRange, todayStr]
  );

  const historyList = useMemo(
    () =>
      filterSessionHistory(
        sessions,
        { subjectFilter: histSubject, rangeFilter: histRange, statusFilter: histStatus },
        todayStr
      ),
    [sessions, histSubject, histRange, histStatus, todayStr]
  );

  const todayLog = useMemo(
    () =>
      sessions
        .filter((s) => s.date === todayStr && s.durationMinutes >= 1)
        .slice()
        .sort((a, b) => b.endedAt - a.endedAt),
    [sessions, todayStr]
  );

  const todayMinutes = dashboardStats.todayMinutes;

  const weekChartMax = useMemo(() => {
    const totals = last7Days.map((dStr) =>
      Math.round(
        sessions
          .filter((s) => s.date === dStr && s.durationMinutes >= 1)
          .reduce((sum, s) => sum + s.durationMinutes, 0)
      )
    );
    return Math.max(30, dailyGoalMinutes, ...totals);
  }, [last7Days, sessions, dailyGoalMinutes]);

  const weekBars = useMemo(() => {
    return last7Days.map((dStr) => {
      const total = Math.round(
        sessions
          .filter((s) => s.date === dStr && s.durationMinutes >= 1)
          .reduce((sum, s) => sum + s.durationMinutes, 0)
      );
      const [y, m, d] = dStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      return {
        date: dStr,
        label: dt.toLocaleDateString(undefined, { weekday: 'narrow' }),
        shortDate: formatShortDate(dStr),
        total,
        isToday: dStr === todayStr,
        pct: (total / weekChartMax) * 100,
      };
    });
  }, [last7Days, sessions, todayStr, weekChartMax]);

  const goalLineBottomPct = Math.min(100, (dailyGoalMinutes / weekChartMax) * 100);
  const selectedBar = selectedDay ? weekBars.find((b) => b.date === selectedDay) ?? null : null;

  const unfinishedTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);
  const goalPct = Math.min(100, dailyGoalMinutes > 0 ? (todayMinutes / dailyGoalMinutes) * 100 : 0);

  const estimatedEndTime = useMemo(() => {
    const target = running && timer.endAt ? timer.endAt : Date.now() + leftMs;
    return new Date(target).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }, [running, timer.endAt, leftMs]);

  const MODES: { id: FocusEngineMode; label: string }[] = [
    { id: 'dial', label: 'Dial' },
    { id: 'pomodoro', label: 'Pomodoro' },
    { id: 'stopwatch', label: 'Stopwatch' },
    { id: 'custom', label: 'Custom' },
  ];

  const dialFraction = isStopwatch
    ? (totalSec % 3600) / 3600 || (idle ? 0 : 0.02)
    : idle
      ? Math.min(1, timer.minutes / 120)
      : totalMs > 0
        ? leftMs / totalMs
        : 0;

  return (
    <div className="relative -mx-5 sm:-mx-7 lg:-mx-10 -mt-6 animate-screen-in">
      {/* Dusk purple & forest canopy header (expands cleanly when running) */}
      <section
        className={`rounded-b-[32px] px-5 sm:px-8 pt-6 flex flex-col items-center text-center border-b border-white/10 ${
          running ? 'pb-12 min-h-[78vh] justify-center' : 'pb-8'
        }`}
        style={{
          background: timer.onBreak
            ? `linear-gradient(180deg, #0B0912 0%, ${FOREST_BOTTOM} 100%)`
            : running
              ? `linear-gradient(180deg, #0B0912 0%, ${PURPLE_TOP} 52%, ${PURPLE_BOTTOM} 100%)`
              : `linear-gradient(180deg, ${PURPLE_TOP} 0%, ${PURPLE_BOTTOM} 100%)`,
          transition: reducedMotion ? 'none' : 'background 500ms ease, min-height 240ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        }}
      >
        {/* Mode switcher + sound toggle */}
        <div className="w-full max-w-md flex items-center justify-between gap-2 mb-4">
          <div className="flex-1 grid grid-cols-4 gap-1 p-1 rounded-full bg-black/30 border border-white/10">
            {MODES.map((m) => {
              const active = timer.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!idle}
                  onClick={() => {
                    setPomoConfigOpen(false);
                    onSetMode(m.id);
                  }}
                  className="focus-ring py-1.5 rounded-full text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  style={{
                    backgroundColor: active ? LAVENDER : 'transparent',
                    color: active ? '#15121F' : 'rgba(244, 241, 250, 0.74)',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute completion chime' : 'Enable completion chime'}
            title={soundEnabled ? 'Completion chime on' : 'Completion chime off'}
            className="focus-ring w-9 h-9 rounded-full flex items-center justify-center bg-black/30 border border-white/10 text-[#F1F4EF]/85 hover:text-white cursor-pointer shrink-0"
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} className="opacity-65" />}
          </button>
        </div>

        {/* Status pill */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/10 text-[11px] font-semibold text-[#F4F1FA]/92 mb-2">
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor: running
                ? '#5FBF91'
                : !idle
                  ? GOLD
                  : 'rgba(244,241,250,0.55)',
            }}
          />
          <span>{headerStatusLabel}</span>
          {selectedSubject && (
            <>
              <span className="opacity-40">·</span>
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: selectedSubject.accentColor }}
              />
              <span className="max-w-[140px] truncate">{selectedSubject.name}</span>
            </>
          )}
        </div>

        <h1 className="font-display text-[26px] sm:text-[30px] font-bold text-[#F4F1FA] tracking-[-0.02em] leading-tight">
          {headerTitle}
        </h1>
        <p className="text-[13px] text-[#F4F1FA]/75 mt-1 max-w-md truncate">
          {timer.topic?.trim() || timer.taskTitle.trim() || (selectedSubject ? selectedSubject.name : 'Unassigned focus session')}
        </p>

        {/* Pomodoro cycle dots + customize button */}
        {timer.mode === 'pomodoro' && (
          <div className="mt-2.5 flex flex-col items-center gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5" aria-label={`Cycle ${timer.cycle} of ${roundsBeforeLongBreak}`}>
                {Array.from({ length: roundsBeforeLongBreak }, (_, i) => {
                  const idx = i + 1;
                  const active = idx === timer.cycle;
                  const done = idx < timer.cycle || (timer.onBreak && idx === timer.cycle);
                  return (
                    <span
                      key={idx}
                      className="rounded-full transition-all"
                      style={{
                        width: active ? '18px' : '7px',
                        height: '7px',
                        backgroundColor: done ? GOLD : active ? LAVENDER : 'rgba(255,255,255,0.22)',
                      }}
                    />
                  );
                })}
              </div>
              <span className="text-[11px] font-medium text-[#D2B879] tabular-nums">
                {pomodoroMinutes}/{shortBreakMinutes}/{longBreakMinutes}m
              </span>
              {idle && (
                <button
                  type="button"
                  onClick={() => setPomoConfigOpen((v) => !v)}
                  className="focus-ring px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/18 border border-white/10 text-[11px] font-semibold text-[#F1F4EF]/90 inline-flex items-center gap-1 cursor-pointer"
                >
                  <SlidersHorizontal size={11} />
                  <span>Tune</span>
                </button>
              )}
            </div>

            {pomoConfigOpen && idle && (
              <div className="w-full max-w-sm rounded-2xl p-3.5 bg-black/35 border border-white/15 text-left space-y-3 mt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F1F4EF]">Pomodoro settings</span>
                  <button
                    type="button"
                    onClick={() => onUpdatePomodoroConfig({ ...DEFAULT_POMODORO_CONFIG })}
                    className="focus-ring text-[11px] font-semibold text-[#B3A0FF] hover:underline cursor-pointer"
                  >
                    Reset defaults (25/5/15 · 4)
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label htmlFor="pomo-focus-min" className="block text-[10px] text-white/65 mb-1">
                      Focus (m)
                    </label>
                    <input
                      id="pomo-focus-min"
                      type="number"
                      min={1}
                      max={180}
                      value={pomodoroMinutes}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!Number.isNaN(v)) onUpdatePomodoroConfig({ pomodoroMinutes: Math.max(1, Math.min(180, v)) });
                      }}
                      className="focus-ring w-full px-2 py-1.5 rounded-lg bg-white/10 text-white text-xs font-bold tabular-nums border border-white/10"
                    />
                  </div>
                  <div>
                    <label htmlFor="pomo-short-min" className="block text-[10px] text-white/65 mb-1">
                      Short (m)
                    </label>
                    <input
                      id="pomo-short-min"
                      type="number"
                      min={1}
                      max={60}
                      value={shortBreakMinutes}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!Number.isNaN(v)) onUpdatePomodoroConfig({ shortBreakMinutes: Math.max(1, Math.min(60, v)) });
                      }}
                      className="focus-ring w-full px-2 py-1.5 rounded-lg bg-white/10 text-white text-xs font-bold tabular-nums border border-white/10"
                    />
                  </div>
                  <div>
                    <label htmlFor="pomo-long-min" className="block text-[10px] text-white/65 mb-1">
                      Long (m)
                    </label>
                    <input
                      id="pomo-long-min"
                      type="number"
                      min={1}
                      max={90}
                      value={longBreakMinutes}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!Number.isNaN(v)) onUpdatePomodoroConfig({ longBreakMinutes: Math.max(1, Math.min(90, v)) });
                      }}
                      className="focus-ring w-full px-2 py-1.5 rounded-lg bg-white/10 text-white text-xs font-bold tabular-nums border border-white/10"
                    />
                  </div>
                  <div>
                    <label htmlFor="pomo-rounds" className="block text-[10px] text-white/65 mb-1">
                      Cycles
                    </label>
                    <input
                      id="pomo-rounds"
                      type="number"
                      min={2}
                      max={12}
                      value={roundsBeforeLongBreak}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!Number.isNaN(v)) onUpdatePomodoroConfig({ roundsBeforeLongBreak: Math.max(2, Math.min(12, v)) });
                      }}
                      className="focus-ring w-full px-2 py-1.5 rounded-lg bg-white/10 text-white text-xs font-bold tabular-nums border border-white/10"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {clockWarning && (
          <div className="mt-2.5 max-w-md rounded-[14px] px-3 py-1.5 bg-[#E8B45A]/15 border border-[#E8B45A]/35 text-[11px] text-[#E8B45A] inline-flex items-center gap-1.5">
            <AlertTriangle size={12} />
            <span>Device clock changed — elapsed time is safely clamped.</span>
          </div>
        )}

        <div className="mt-3">
          <Dial
            fraction={dialFraction}
            running={running}
            editable={idle && !isStopwatch && timer.mode !== 'pomodoro'}
            reducedMotion={reducedMotion}
            onPick={(mins) => {
              if (mins !== timer.minutes) onSetMinutes(mins);
            }}
          >
            <div
              className={`font-display ${
                hh > 0 ? 'text-[42px] leading-none' : 'text-[60px] sm:text-[64px] leading-[72px]'
              } font-bold text-[#F4F1FA] tabular-nums tracking-[-0.025em]`}
            >
              {readout}
            </div>
            <div className="text-[12px] font-medium text-[#F1F4EF]/75 mt-2">
              {isStopwatch
                ? idle
                  ? 'counts up from 00:00'
                  : 'active elapsed'
                : idle
                  ? timer.mode === 'pomodoro'
                    ? 'ready to focus'
                    : 'drag the ring'
                  : 'remaining'}
            </div>
            {!idle && !timer.onBreak && (timer.pausedCount ?? 0) > 0 && !isStopwatch && (
              <div className="text-[10px] font-medium text-[#F2CF82]/85 mt-1 tabular-nums">
                Active: {formatExactDuration(activeFocusMs)}
              </div>
            )}
            {!isStopwatch && (
              <div className="text-[11px] font-medium text-[#F1F4EF]/55 mt-1 tabular-nums">
                {idle ? `Ends ~${estimatedEndTime}` : `Ends at ${estimatedEndTime}`}
              </div>
            )}
          </Dial>
        </div>

        {/* Custom duration presets + exact input when Custom mode is idle */}
        {timer.mode === 'custom' && idle && (
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 max-w-md">
            {CUSTOM_FOCUS_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSetMinutes(m)}
                className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer border transition-colors"
                style={{
                  backgroundColor: timer.minutes === m ? LAVENDER : 'rgba(0,0,0,0.25)',
                  borderColor: timer.minutes === m ? LAVENDER : 'rgba(255,255,255,0.12)',
                  color: timer.minutes === m ? '#15121F' : 'rgba(244,241,250,0.85)',
                }}
              >
                {m}m
              </button>
            ))}
            <div className="flex items-center gap-1.5 bg-black/25 border border-white/12 rounded-full pl-2.5 pr-1 py-0.5">
              <input
                type="number"
                min={1}
                max={180}
                value={customInput}
                onChange={(e) => {
                  setCustomInput(e.target.value);
                  const parsed = parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 180) {
                    onSetMinutes(parsed);
                  }
                }}
                aria-label="Custom focus duration in minutes"
                className="w-12 py-0.5 rounded-full bg-white/10 text-center text-xs font-bold text-white tabular-nums focus-ring"
              />
              <span className="text-[10px] text-white/65 pr-1.5">min</span>
            </div>
          </div>
        )}

        {/* Controls row */}
        <div className="mt-5 flex items-center justify-center gap-6">
          {isStopwatch ? (
            <button
              type="button"
              disabled={idle}
              onClick={onReset}
              aria-label="Reset stopwatch"
              className="focus-ring w-14 h-14 rounded-full flex items-center justify-center text-[#F1F4EF] transition-all duration-150 active:scale-[0.88] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.14)' }}
            >
              <RotateCcw size={20} strokeWidth={2.3} />
            </button>
          ) : (
            <button
              type="button"
              disabled={!idle}
              onClick={() => onSetMinutes(Math.max(1, timer.minutes - 5))}
              aria-label="Five minutes less"
              className="focus-ring w-14 h-14 rounded-full flex items-center justify-center text-[#F1F4EF] transition-all duration-150 active:scale-[0.88] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.14)' }}
            >
              <Minus size={22} strokeWidth={2.5} />
            </button>
          )}

          <PlayPauseMorphButton
            running={running}
            reducedMotion={reducedMotion}
            onClick={running ? onPause : onStart}
          />

          {idle && !isStopwatch ? (
            <button
              type="button"
              onClick={() => onSetMinutes(Math.min(180, timer.minutes + 5))}
              aria-label="Five minutes more"
              className="focus-ring w-14 h-14 rounded-full flex items-center justify-center text-[#F1F4EF] transition-all duration-150 active:scale-[0.88] cursor-pointer"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.14)' }}
            >
              <Plus size={22} strokeWidth={2.5} />
            </button>
          ) : (
            <button
              type="button"
              disabled={idle}
              onClick={onFinish}
              aria-label={timer.onBreak ? 'End break' : 'End and save session'}
              title={timer.onBreak ? 'End break' : 'End session'}
              className="focus-ring w-14 h-14 rounded-full flex items-center justify-center text-[#F1F4EF] transition-all duration-150 active:scale-[0.88] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.14)' }}
            >
              <Square size={19} fill="currentColor" strokeWidth={0} />
            </button>
          )}
        </div>

        {/* Helpful secondary action when idle/on break */}
        {timer.onBreak && !idle && (
          <button
            type="button"
            onClick={onFinish}
            className="focus-ring mt-3.5 min-h-[36px] px-4 rounded-full text-xs font-semibold text-[#F1F4EF]/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Skip break
          </button>
        )}
        {!idle && !timer.onBreak && (
          <p className="text-[11px] text-[#F1F4EF]/55 mt-3">
            Paused time is excluded from your logged focus duration.
          </p>
        )}
      </section>

      {/* Body content with segmented navigation */}
      <div className="max-w-4xl mx-auto px-5 sm:px-7 py-6 space-y-5">
        <SegmentedPill<FocusBodyTab>
          value={bodyTab}
          onChange={setBodyTab}
          className="w-full"
          options={[
            { id: 'session', label: 'Session', icon: Clock },
            { id: 'analytics', label: 'Analytics', icon: BarChart3 },
            { id: 'history', label: 'History', icon: History },
          ]}
        />

        {/* === TAB 1: SESSION SETUP, GOAL & TODAY'S LOG === */}
        {bodyTab === 'session' && (
          <div className="space-y-5">
            {/* Subject, Topic, and Session Note card */}
            <section
              className="rounded-[24px] p-5 border border-[var(--border)] space-y-4"
              style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen size={17} style={{ color: 'var(--primary)' }} />
                  <h2 className="font-display text-[16px] font-bold" style={{ color: 'var(--text-main)' }}>
                    Study context
                  </h2>
                </div>
                {!idle && (
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Updates current session
                  </span>
                )}
              </div>

              {/* Subject picker (existing saved subjects + Unassigned) */}
              <div className="space-y-2">
                <span className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
                  Subject
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSetSubject(null)}
                    className="focus-ring min-h-[36px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
                    style={{
                      backgroundColor: !timer.subjectId ? 'var(--primary-soft)' : 'var(--bg)',
                      borderColor: !timer.subjectId ? 'var(--primary)' : 'var(--border)',
                      color: !timer.subjectId ? 'var(--primary)' : 'var(--text-secondary)',
                    }}
                  >
                    Unassigned
                  </button>
                  {subjects.map((s) => {
                    const active = timer.subjectId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onSetSubject(active ? null : s.id)}
                        className="focus-ring min-h-[36px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-2"
                        style={{
                          backgroundColor: active
                            ? `color-mix(in srgb, ${s.accentColor} 18%, var(--surface))`
                            : 'var(--bg)',
                          borderColor: active ? s.accentColor : 'var(--border)',
                          color: 'var(--text-main)',
                        }}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: s.accentColor }}
                        />
                        <span>{s.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="focus-topic-input"
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Topic or chapter (optional)
                  </label>
                  <input
                    id="focus-topic-input"
                    type="text"
                    value={timer.topic ?? ''}
                    onChange={(e) => onSetTopic(e.target.value)}
                    placeholder="e.g., Chapter 4: Thermodynamics"
                    maxLength={120}
                    className="focus-ring w-full min-h-[42px] px-3 rounded-xl text-sm border border-[var(--border)]"
                    style={{ backgroundColor: 'var(--bg)', color: 'var(--text-main)' }}
                  />
                </div>
                <div>
                  <label
                    htmlFor="focus-note-input"
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Session note (optional)
                  </label>
                  <input
                    id="focus-note-input"
                    type="text"
                    value={timer.sessionNote ?? ''}
                    onChange={(e) => onSetSessionNote(e.target.value)}
                    placeholder="Goal or reminder for this block"
                    maxLength={240}
                    className="focus-ring w-full min-h-[42px] px-3 rounded-xl text-sm border border-[var(--border)]"
                    style={{ backgroundColor: 'var(--bg)', color: 'var(--text-main)' }}
                  />
                </div>
              </div>

              {/* Link an existing task */}
              {idle && unfinishedTasks.length > 0 && (
                <div className="space-y-2 pt-1 border-t border-[var(--border)]">
                  <span className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
                    Link a task (optional)
                  </span>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {unfinishedTasks.map((task) => {
                      const selected = timer.taskId === task.id;
                      const subj = task.subjectId ? subjectMap.get(task.subjectId) : undefined;
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => onSelectTask(selected ? null : task)}
                          className="focus-ring min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                          style={{
                            backgroundColor: selected ? 'var(--primary-tint)' : 'var(--bg)',
                            borderColor: selected ? 'var(--primary)' : 'var(--border)',
                            color: selected ? 'var(--primary)' : 'var(--text-main)',
                          }}
                        >
                          <span>{task.title}</span>
                          {subj && (
                            <span className="text-[10px] font-normal opacity-70">· {subj.name}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {timer.taskId && (
                      <button
                        type="button"
                        onClick={() => onMarkTaskDone(timer.taskId!)}
                        className="focus-ring min-h-[34px] px-3 rounded-full text-xs font-semibold hover:bg-[var(--primary-tint)] transition-colors cursor-pointer"
                        style={{ color: 'var(--primary)' }}
                      >
                        Mark task done
                      </button>
                    )}
                    {todayLog.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onStartBreak(shortBreakMinutes, false)}
                        className="focus-ring min-h-[34px] px-3.5 rounded-full text-xs font-semibold border transition-colors hover:bg-[var(--surface-raised)] cursor-pointer"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-main)',
                        }}
                      >
                        Start {shortBreakMinutes}m break
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Daily Goal & 7-Day Week Card */}
            <section
              className="rounded-[24px] p-5 sm:p-6 space-y-5 border border-[var(--border)]"
              style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="font-display text-[15px] font-bold" style={{ color: 'var(--text-main)' }}>
                    Daily goal
                  </h2>
                  <div
                    className="font-display text-[24px] font-bold tabular-nums leading-tight mt-0.5"
                    style={{ color: 'var(--primary)' }}
                  >
                    {todayMinutes} of {dailyGoalMinutes} min
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeDailyGoal(Math.max(30, dailyGoalMinutes - 30))}
                    className="focus-ring min-h-[38px] px-3 rounded-full text-sm font-semibold hover:bg-[var(--primary-tint)] transition-colors tabular-nums cursor-pointer"
                    style={{ color: 'var(--primary)' }}
                  >
                    -30
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeDailyGoal(Math.min(720, dailyGoalMinutes + 30))}
                    className="focus-ring min-h-[38px] px-3 rounded-full text-sm font-semibold hover:bg-[var(--primary-tint)] transition-colors tabular-nums cursor-pointer"
                    style={{ color: 'var(--primary)' }}
                  >
                    +30
                  </button>
                </div>
              </div>

              <div
                className="w-full h-2.5 rounded-full overflow-hidden"
                style={{ backgroundColor: 'color-mix(in srgb, var(--primary) 16%, transparent)' }}
                role="progressbar"
                aria-valuenow={Math.round(goalPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Daily focus goal progress"
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${goalPct}%`,
                    background: 'linear-gradient(90deg, var(--primary) 0%, var(--accent) 100%)',
                    transition: reducedMotion ? 'none' : 'width 700ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                />
              </div>

              <div className="space-y-2">
                {selectedBar && (
                  <div className="text-xs font-semibold tabular-nums text-right" style={{ color: 'var(--primary)' }}>
                    {selectedBar.shortDate}: {selectedBar.total} min
                    {selectedBar.total >= dailyGoalMinutes ? ' · Goal met' : ''}
                  </div>
                )}
                <div className="relative h-[132px] pt-4 pb-6" aria-label="Past 7 days focus minutes">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 right-0 border-t border-dashed"
                    style={{
                      bottom: `${24 + Math.round((goalLineBottomPct / 100) * 86)}px`,
                      borderColor: 'color-mix(in srgb, var(--primary) 55%, transparent)',
                    }}
                  />
                  <div className="relative h-full flex items-end justify-between gap-2">
                    {weekBars.map((day) => {
                      const barPx = Math.max(4, Math.round((day.pct / 100) * 86));
                      const isSel = selectedDay === day.date;
                      const hitGoal = day.total >= dailyGoalMinutes;
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => setSelectedDay(isSel ? null : day.date)}
                          className="focus-ring flex-1 h-full flex flex-col items-center justify-end gap-1.5 rounded-xl cursor-pointer"
                        >
                          <span
                            className="text-[11px] font-medium tabular-nums"
                            style={{ color: isSel || day.isToday ? 'var(--primary)' : 'var(--text-secondary)' }}
                          >
                            {day.total}
                          </span>
                          <div
                            className="w-[22px] rounded-full"
                            style={{
                              height: `${barPx}px`,
                              backgroundColor: isSel
                                ? GOLD
                                : hitGoal
                                  ? LAVENDER
                                  : day.isToday
                                    ? 'var(--primary)'
                                    : 'color-mix(in srgb, var(--primary) 30%, transparent)',
                              transition: reducedMotion ? 'none' : 'height 400ms ease, background-color 180ms ease',
                            }}
                          />
                          <span
                            className="text-[12px] font-semibold -mb-6"
                            style={{ color: day.isToday || isSel ? 'var(--primary)' : 'var(--text-secondary)' }}
                          >
                            {day.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Today's session log */}
            {todayLog.length > 0 && (
              <section className="space-y-2.5" aria-label="Today's sessions">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-display text-[15px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                    Today&apos;s sessions · {todayLog.length}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setBodyTab('history')}
                    className="focus-ring text-xs font-semibold hover:underline cursor-pointer"
                    style={{ color: 'var(--primary)' }}
                  >
                    View full history
                  </button>
                </div>
                {todayLog.slice(0, 5).map((entry) => {
                  const subj = entry.subjectId ? subjectMap.get(entry.subjectId) : undefined;
                  const status = getSessionEffectiveStatus(entry);
                  const startLabel = new Date(entry.startedAt).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  });
                  const endLabel = new Date(entry.endedAt).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  });
                  return (
                    <div
                      key={entry.id}
                      className="rounded-[18px] pl-4 pr-2 py-2.5 flex items-center gap-3 border border-[var(--border)]"
                      style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
                    >
                      <CheckCircle2
                        size={19}
                        style={{ color: status === 'completed' ? LAVENDER : 'var(--text-secondary)' }}
                        className="shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-semibold truncate">
                          {entry.topic || entry.goal || subj?.name || 'Focus session'}
                        </div>
                        <div className="text-[11px] tabular-nums flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--text-secondary)' }}>
                          <span>{startLabel} – {endLabel}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: subj?.accentColor ?? UNASSIGNED_COLOR }}
                            />
                            {subj?.name ?? 'Unassigned'}
                          </span>
                          <span>· {getSessionModeLabel(entry.mode)}</span>
                        </div>
                      </div>
                      <span className="text-[13px] font-bold tabular-nums shrink-0">
                        {formatDurationCompact(entry.durationMinutes)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveSession(entry.id)}
                        aria-label={`Remove session ${entry.topic || entry.goal || 'Focus'}`}
                        className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] shrink-0 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        )}

        {/* === TAB 2: SMART FOCUS DASHBOARD & SUBJECT ANALYTICS === */}
        {bodyTab === 'analytics' && (
          <div className="space-y-5">
            {/* Real metrics grid */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                {
                  label: "Today's focus",
                  value: formatDurationCompact(dashboardStats.todayMinutes),
                  sub: `${dashboardStats.todayCompletedSessions} completed`,
                },
                {
                  label: 'Weekly focus',
                  value: formatDurationCompact(dashboardStats.weekMinutes),
                  sub: `${dashboardStats.weekSessions} session${dashboardStats.weekSessions === 1 ? '' : 's'} (7d)`,
                },
                {
                  label: 'Monthly focus',
                  value: formatDurationCompact(dashboardStats.monthMinutes),
                  sub: `${dashboardStats.monthSessions} session${dashboardStats.monthSessions === 1 ? '' : 's'} (30d)`,
                },
                {
                  label: 'Average session',
                  value: dashboardStats.totalSessions > 0 ? formatDurationCompact(dashboardStats.averageSessionMinutes) : '—',
                  sub: `${dashboardStats.totalSessions} total recorded`,
                },
                {
                  label: 'Longest completed',
                  value: dashboardStats.longestCompletedMinutes > 0 ? formatDurationCompact(dashboardStats.longestCompletedMinutes) : '—',
                  sub: 'Completed sessions only',
                  icon: Award,
                },
                {
                  label: 'Today completed',
                  value: String(dashboardStats.todayCompletedSessions),
                  sub:
                    dashboardStats.todayTotalSessions > dashboardStats.todayCompletedSessions
                      ? `${dashboardStats.todayTotalSessions - dashboardStats.todayCompletedSessions} ended early/recovered`
                      : 'All logged today',
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-[20px] p-4 border border-[var(--border)]"
                  style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
                >
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    {stat.label}
                  </div>
                  <div
                    className="font-display text-[22px] sm:text-[24px] font-bold tabular-nums mt-1 leading-tight"
                    style={{ color: 'var(--text-main)' }}
                  >
                    {stat.value}
                  </div>
                  <div className="text-[11px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                    {stat.sub}
                  </div>
                </div>
              ))}
            </div>

            {/* Subject-wise Breakdown */}
            <section
              className="rounded-[24px] p-5 sm:p-6 border border-[var(--border)] space-y-4"
              style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Layers size={18} style={{ color: 'var(--primary)' }} />
                  <div>
                    <h2 className="font-display text-[17px] font-bold">Subject-wise study time</h2>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {subjectBreakdown.totalSessions > 0
                        ? `${formatDurationCompact(subjectBreakdown.totalMinutes)} across ${subjectBreakdown.totalSessions} session${subjectBreakdown.totalSessions === 1 ? '' : 's'}`
                        : 'No stored sessions in this period yet'}
                    </p>
                  </div>
                </div>

                <div className="inline-flex p-1 rounded-full border border-[var(--border)] bg-[var(--surface-raised)] gap-0.5 self-start">
                  {(
                    [
                      { id: 'week', label: '7 days' },
                      { id: 'month', label: '30 days' },
                      { id: 'all', label: 'All time' },
                    ] as const
                  ).map((opt) => {
                    const active = analyticsRange === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAnalyticsRange(opt.id)}
                        className="focus-ring px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--surface)' : 'transparent',
                          color: active ? 'var(--primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {subjectBreakdown.items.length === 0 ? (
                <div className="py-6 text-center space-y-1.5">
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-main)' }}>
                    No focus data for this window
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Complete a session to see real time distribution by subject.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Stacked proportion bar */}
                  <div className="h-3 w-full rounded-full overflow-hidden flex bg-[var(--surface-raised)]" aria-hidden="true">
                    {subjectBreakdown.items.map((item) => (
                      <div
                        key={item.subjectId ?? '__unassigned__'}
                        title={`${item.name}: ${item.percentage}%`}
                        style={{
                          width: `${Math.max(item.percentage, 2)}%`,
                          backgroundColor: item.accentColor,
                        }}
                      />
                    ))}
                  </div>

                  {/* Detailed rows */}
                  <div className="space-y-3">
                    {subjectBreakdown.items.map((item) => (
                      <div key={item.subjectId ?? '__unassigned__'} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.accentColor }}
                            />
                            <span className="font-semibold truncate">{item.name}</span>
                            <span className="text-xs shrink-0" style={{ color: 'var(--text-secondary)' }}>
                              {item.sessionCount} {item.sessionCount === 1 ? 'session' : 'sessions'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                              {item.percentage}%
                            </span>
                            <span className="font-bold">{formatDurationCompact(item.minutes)}</span>
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--surface-raised)]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(item.percentage, 2)}%`,
                              backgroundColor: item.accentColor,
                              transition: reducedMotion ? 'none' : 'width 450ms ease',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* === TAB 3: FULL SESSION HISTORY === */}
        {bodyTab === 'history' && (
          <div className="space-y-4">
            {/* Filters */}
            <div
              className="rounded-[20px] p-3.5 border border-[var(--border)] flex flex-wrap items-center gap-2"
              style={{ backgroundColor: 'var(--surface)' }}
            >
              <Filter size={15} className="ml-1 shrink-0" style={{ color: 'var(--text-secondary)' }} />
              <select
                aria-label="Filter history by range"
                value={histRange}
                onChange={(e) => setHistRange(e.target.value as typeof histRange)}
                className="focus-ring min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border border-[var(--border)] cursor-pointer"
                style={{ backgroundColor: 'var(--bg)', color: 'var(--text-main)' }}
              >
                <option value="today">Today</option>
                <option value="week">Last 7 days</option>
                <option value="month">Last 30 days</option>
                <option value="all">All time</option>
              </select>

              <select
                aria-label="Filter history by subject"
                value={histSubject}
                onChange={(e) => setHistSubject(e.target.value)}
                className="focus-ring min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border border-[var(--border)] cursor-pointer"
                style={{ backgroundColor: 'var(--bg)', color: 'var(--text-main)' }}
              >
                <option value="all">All subjects</option>
                <option value="unassigned">Unassigned</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter history by status"
                value={histStatus}
                onChange={(e) => setHistStatus(e.target.value as typeof histStatus)}
                className="focus-ring min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border border-[var(--border)] cursor-pointer"
                style={{ backgroundColor: 'var(--bg)', color: 'var(--text-main)' }}
              >
                <option value="all">All statuses</option>
                <option value="completed">Completed</option>
                <option value="ended_early">Ended early</option>
                <option value="interrupted">Recovered</option>
              </select>

              <span className="ml-auto text-xs font-semibold tabular-nums pr-1" style={{ color: 'var(--text-secondary)' }}>
                {historyList.length} record{historyList.length === 1 ? '' : 's'}
              </span>
            </div>

            {historyList.length === 0 ? (
              <EmptyState
                icon={History}
                title="No matching sessions"
                description="Completed, ended, and recovered study sessions will appear here with exact timestamps and subject metadata."
              />
            ) : (
              <div className="space-y-2.5">
                {historyList.map((entry) => {
                  const subj = entry.subjectId ? subjectMap.get(entry.subjectId) : undefined;
                  const status = getSessionEffectiveStatus(entry);
                  const expanded = expandedSessionId === entry.id;
                  const startLabel = new Date(entry.startedAt).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  });
                  const endLabel = new Date(entry.endedAt).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  });
                  const durationDisplay = entry.durationSeconds
                    ? formatExactDuration(entry.durationSeconds * 1000)
                    : formatDurationCompact(entry.durationMinutes);

                  return (
                    <div
                      key={entry.id}
                      className="rounded-[20px] border border-[var(--border)] overflow-hidden"
                      style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
                    >
                      <div className="pl-4 pr-2 py-3 flex items-center gap-3">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: subj?.accentColor ?? UNASSIGNED_COLOR }}
                          aria-hidden="true"
                        />
                        <button
                          type="button"
                          onClick={() => setExpandedSessionId(expanded ? null : entry.id)}
                          className="focus-ring flex-1 min-w-0 text-left cursor-pointer rounded-lg"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[14px] font-semibold truncate">
                              {entry.topic || entry.goal || subj?.name || 'Focus session'}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                              style={{
                                backgroundColor:
                                  status === 'completed'
                                    ? 'var(--primary-soft)'
                                    : status === 'interrupted'
                                      ? 'color-mix(in srgb, var(--money) 16%, transparent)'
                                      : 'var(--surface-raised)',
                                color:
                                  status === 'completed'
                                    ? 'var(--primary)'
                                    : status === 'interrupted'
                                      ? 'var(--money)'
                                      : 'var(--text-secondary)',
                              }}
                            >
                              {getSessionStatusLabel(status)}
                            </span>
                          </div>
                          <div className="text-[11px] tabular-nums mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                            {formatShortDate(entry.date)} · {startLabel} – {endLabel} · {subj?.name ?? 'Unassigned'} · {getSessionModeLabel(entry.mode)}
                          </div>
                        </button>

                        <span className="text-[13px] font-bold tabular-nums shrink-0">
                          {durationDisplay}
                        </span>

                        <button
                          type="button"
                          onClick={() => setExpandedSessionId(expanded ? null : entry.id)}
                          aria-label={expanded ? 'Hide details' : 'Show details'}
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] shrink-0 cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </button>

                        <button
                          type="button"
                          onClick={() => onRemoveSession(entry.id)}
                          aria-label={`Remove session ${entry.topic || entry.goal || 'Focus'}`}
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] shrink-0 cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <X size={15} />
                        </button>
                      </div>

                      {expanded && (
                        <div
                          className="px-4 py-3 border-t border-[var(--border)] text-xs space-y-1.5"
                          style={{ backgroundColor: 'var(--bg)', color: 'var(--text-secondary)' }}
                        >
                          <div className="flex flex-wrap gap-x-4 gap-y-1">
                            <span><strong className="text-[var(--text-main)]">Subject:</strong> {subj?.name ?? 'Unassigned'}</span>
                            {entry.topic && (
                              <span><strong className="text-[var(--text-main)]">Topic:</strong> {entry.topic}</span>
                            )}
                            <span><strong className="text-[var(--text-main)]">Mode:</strong> {getSessionModeLabel(entry.mode)}</span>
                            {typeof entry.pausedCount === 'number' && (
                              <span><strong className="text-[var(--text-main)]">Pauses:</strong> {entry.pausedCount}</span>
                            )}
                          </div>
                          {entry.notes && (
                            <p className="text-[var(--text-main)] leading-relaxed pt-1 whitespace-pre-wrap">
                              {entry.notes}
                            </p>
                          )}
                          {!entry.notes && (
                            <p className="italic opacity-75">No session note recorded.</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
