import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Square, CheckCircle2, X, Volume2, VolumeX, RotateCcw } from 'lucide-react';
import type { FocusEngineMode, FocusSession, FocusTimerState, Subject, Task } from '../types';
import { formatShortDate, getLastNDays, getTodayStr } from '../utils';

interface FocusScreenProps {
  timer: FocusTimerState;
  leftMs: number;
  elapsedMs: number;
  tasks: Task[];
  sessions: FocusSession[];
  subjects: Subject[];
  dailyGoalMinutes: number;
  pomodoroMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  roundsBeforeLongBreak: number;
  soundEnabled: boolean;
  celebrateCount: number;
  reducedMotion: boolean;
  onSetMode: (mode: FocusEngineMode) => void;
  onSetMinutes: (minutes: number) => void;
  onToggleSound: () => void;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onFinish: () => void;
  onStartBreak: () => void;
  onSelectTask: (task: Task | null) => void;
  onMarkTaskDone: (taskId: string) => void;
  onChangeDailyGoal: (goalMinutes: number) => void;
  onRemoveSession: (sessionId: string) => void;
}

const PURPLE_TOP = '#181238';
const PURPLE_BOTTOM = '#322470';
const GOLD = '#F2CF82';
const LAVENDER = '#A99AF5';
const CONFETTI_COLORS = [GOLD, LAVENDER, '#7AD6B3', '#F2A8BE'];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPoint(
  p1: [number, number],
  p2: [number, number],
  t: number
): [number, number] {
  return [lerp(p1[0], p2[0], t), lerp(p1[1], p2[1], t)];
}

/**
 * Custom icon matching FocusPage.kt:
 * a Play triangle that smoothly morphs into two vertical Pause bars.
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
    const duration = 220;

    const step = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      // Slight springy ease-out settle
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

  const toPath = (
    play: [number, number][],
    pause: [number, number][]
  ): string => {
    const pts = play.map((p, i) => lerpPoint(p, pause[i], t));
    return (
      pts
        .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`)
        .join(' ') + ' Z'
    );
  };

  // Normalized in 32x32 viewBox matching PlayButton in FocusPage.kt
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
      aria-label={running ? 'Pause' : 'Start'}
      className="focus-ring w-[88px] h-[88px] rounded-full bg-[#A99AF5] flex items-center justify-center shadow-[0_14px_32px_-8px_rgba(11,10,20,0.62)] transition-transform duration-150 ease-out active:scale-[0.89] hover:scale-[1.03] cursor-pointer"
    >
      <svg viewBox="0 0 32 32" className="w-8 h-8" aria-hidden="true">
        <path d={leftShape} fill="#161130" />
        <path d={rightShape} fill="#161130" />
      </svg>
    </button>
  );
}

/**
 * 60-tick radial dial with glowing Sun handle.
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
      className={`focus-ring rounded-full relative w-[280px] h-[280px] sm:w-[300px] sm:h-[300px] flex items-center justify-center select-none ${
        editable ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
      style={{ touchAction: editable ? 'none' : 'auto' }}
    >
      {/* Subtle breathing aura while running */}
      {running && !reducedMotion && (
        <div
          aria-hidden="true"
          className="absolute inset-8 rounded-full pointer-events-none"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.08)',
            animation: 'taaraDialBreathe 4s ease-in-out infinite',
          }}
        />
      )}

      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        {/* Outer hairline guide ring */}
        <circle
          cx={center}
          cy={center}
          r={handleRadius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.16)"
          strokeWidth={1.25}
        />

        {/* 60 ticks */}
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

        {/* Glowing gold handle */}
        <circle cx={handleX} cy={handleY} r={14} fill={GOLD} opacity={0.3} />
        <circle cx={handleX} cy={handleY} r={8} fill={GOLD} />
      </svg>

      <div className="relative z-10 pointer-events-none text-center">{children}</div>
    </div>
  );
}

/**
 * One-shot 70-particle confetti burst when a focus block finishes naturally.
 */
function Confetti({
  trigger,
  reducedMotion,
}: {
  trigger: number;
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (trigger <= 0 || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const startTime = performance.now();
    const duration = 1600;
    let rafId = 0;

    const draw = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / duration);
      // FastOutSlowIn-like ease
      const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < 70; i++) {
        const angle = i * 2.4;
        const reach = width * (0.25 + (i % 7) * 0.08) * t;
        const x = width / 2 + Math.cos(angle) * reach;
        const y = height * 0.3 + Math.sin(angle) * reach + height * 0.35 * t * t;
        const r = 3 + (i % 4);
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = CONFETTI_COLORS[i % 4];
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (rawT < 1) {
        rafId = requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [trigger, reducedMotion]);

  if (trigger <= 0 || reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-50"
    />
  );
}

export function FocusScreen({
  timer,
  leftMs,
  elapsedMs,
  tasks,
  sessions,
  subjects,
  dailyGoalMinutes,
  pomodoroMinutes,
  shortBreakMinutes,
  longBreakMinutes,
  roundsBeforeLongBreak,
  soundEnabled,
  celebrateCount,
  reducedMotion,
  onSetMode,
  onSetMinutes,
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
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [customInput, setCustomInput] = useState(String(timer.minutes));

  useEffect(() => {
    setCustomInput(String(timer.minutes));
  }, [timer.minutes]);

  const isStopwatch = timer.mode === 'stopwatch';
  const running = isStopwatch ? timer.startedAt !== null : timer.endAt !== null;
  const idle = isStopwatch
    ? timer.startedAt === null && timer.elapsedPausedMs === 0
    : timer.endAt === null && timer.pausedLeft === 0;
  const totalMs = Math.max(60_000, timer.minutes * 60_000);

  const displayMs = isStopwatch ? elapsedMs : leftMs;
  const totalSec = isStopwatch ? Math.floor(displayMs / 1000) : Math.ceil(displayMs / 1000);
  const hh = Math.floor(totalSec / 3600);
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  const readout = hh > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;

  const headerTitle = isStopwatch
    ? running
      ? 'Deep flow'
      : !idle
        ? 'Paused'
        : 'Open stopwatch'
    : timer.onBreak
      ? timer.phase === 'longBreak'
        ? 'Long break'
        : 'Short break'
      : running
        ? 'Stay with it'
        : !idle
          ? 'Paused'
          : timer.mode === 'pomodoro'
            ? `Pomodoro · ${timer.cycle}/${roundsBeforeLongBreak}`
            : timer.mode === 'custom'
              ? 'Custom session'
              : 'Set your focus';

  const todayStr = getTodayStr();
  const last7Days = useMemo(() => getLastNDays(7, todayStr), [todayStr]);

  const todayLog = useMemo(
    () =>
      sessions
        .filter((s) => s.date === todayStr && s.durationMinutes >= 1)
        .slice()
        .reverse(),
    [sessions, todayStr]
  );

  const todayMinutes = useMemo(
    () => Math.round(todayLog.reduce((sum, s) => sum + s.durationMinutes, 0)),
    [todayLog]
  );

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);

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
    ? ((totalSec % 3600) / 3600) || (idle ? 0 : 0.02)
    : idle
      ? Math.min(1, timer.minutes / 120)
      : totalMs > 0
        ? leftMs / totalMs
        : 0;

  return (
    <div className="relative -mx-5 sm:-mx-7 lg:-mx-10 -mt-6 animate-screen-in">
      {/* Curved Arthovate purple canopy header */}
      <section
        className="rounded-b-[40px] px-5 sm:px-8 pt-6 pb-9 flex flex-col items-center text-center shadow-[0_18px_44px_-16px_rgba(11,10,20,0.68)]"
        style={{
          background: running
            ? `linear-gradient(180deg, #0B0A14 0%, ${PURPLE_TOP} 48%, ${PURPLE_BOTTOM} 100%)`
            : `linear-gradient(180deg, ${PURPLE_TOP} 0%, ${PURPLE_BOTTOM} 100%)`,
          transition: reducedMotion ? 'none' : 'background 800ms ease',
        }}
      >
        {/* Mode switcher + sound toggle */}
        <div className="w-full max-w-md flex items-center justify-between gap-2 mb-5">
          <div className="flex-1 grid grid-cols-4 gap-1 p-1 rounded-full bg-black/30 border border-white/10">
            {MODES.map((m) => {
              const active = timer.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!idle}
                  onClick={() => onSetMode(m.id)}
                  className="focus-ring py-1.5 rounded-full text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  style={{
                    backgroundColor: active ? LAVENDER : 'transparent',
                    color: active ? '#161130' : 'rgba(245, 242, 255, 0.72)',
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

        <h1
          key={headerTitle}
          className="font-display text-[26px] sm:text-[30px] font-bold text-[#F1F4EF] tracking-[-0.02em] leading-tight"
        >
          {headerTitle}
        </h1>
        <p className="text-[14px] text-[#F1F4EF]/75 mt-1 max-w-md truncate">
          {timer.taskTitle.trim() || 'No task selected'}
        </p>

        {timer.mode === 'pomodoro' && (
          <p className="text-[11px] font-medium text-[#D2B879] mt-1 tabular-nums">
            {pomodoroMinutes}m focus · {shortBreakMinutes}m short · {longBreakMinutes}m long break
          </p>
        )}

        <div className="mt-4">
          <Dial
            fraction={dialFraction}
            running={running}
            editable={idle && !isStopwatch && timer.mode !== 'pomodoro'}
            reducedMotion={reducedMotion}
            onPick={(mins) => {
              if (mins !== timer.minutes) onSetMinutes(mins);
            }}
          >
            <div className={`font-display ${hh > 0 ? 'text-[44px]' : 'text-[56px]'} font-bold text-[#F1F4EF] leading-none tabular-nums tracking-[-0.02em]`}>
              {readout}
            </div>
            <div className="text-[13px] font-medium text-[#F1F4EF]/75 mt-2">
              {isStopwatch
                ? idle
                  ? 'counts up from 00:00'
                  : 'elapsed time'
                : idle
                  ? timer.mode === 'pomodoro'
                    ? 'ready to focus'
                    : 'drag the ring'
                  : 'remaining'}
            </div>
            {!isStopwatch && (
              <div className="text-[11px] font-medium text-[#F1F4EF]/55 mt-1 tabular-nums">
                {idle ? `Ends ~${estimatedEndTime}` : `Ends at ${estimatedEndTime}`}
              </div>
            )}
          </Dial>
        </div>

        {/* Inline custom duration control when Custom mode is idle */}
        {timer.mode === 'custom' && idle && (
          <div className="mt-3 flex items-center gap-2 bg-black/25 border border-white/10 rounded-full px-3 py-1.5">
            <span className="text-xs text-[#F1F4EF]/75">Minutes</span>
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
              className="w-16 px-2 py-1 rounded-full bg-white/10 text-center text-sm font-bold text-white tabular-nums focus-ring"
            />
          </div>
        )}

        {/* Round controls row */}
        <div className="mt-6 flex items-center justify-center gap-6">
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
              onClick={() => onSetMinutes(Math.max(5, timer.minutes - 5))}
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
              aria-label="End and save"
              className="focus-ring w-14 h-14 rounded-full flex items-center justify-center text-[#F1F4EF] transition-all duration-150 active:scale-[0.88] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.14)' }}
            >
              <Square size={20} fill="currentColor" strokeWidth={0} />
            </button>
          )}
        </div>

        {timer.onBreak && !idle && (
          <button
            type="button"
            onClick={onFinish}
            className="focus-ring mt-4 min-h-[36px] px-4 rounded-full text-xs font-semibold text-[#F1F4EF]/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Skip break
          </button>
        )}
      </section>

      {/* Body content */}
      <div className="max-w-4xl mx-auto px-5 sm:px-7 py-6 space-y-5">
        {idle && (
          <section className="space-y-3">
            <h2
              className="font-display text-[20px] font-bold tracking-[-0.015em]"
              style={{ color: 'var(--text-main)' }}
            >
              Working on
            </h2>

            {unfinishedTasks.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                Add a task on Today to link it here.
              </p>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {unfinishedTasks.map((task) => {
                  const selected = timer.taskId === task.id;
                  const subjName = task.subjectId ? subjectMap.get(task.subjectId) : undefined;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onSelectTask(selected ? null : task)}
                      className="focus-ring min-h-[42px] px-4 rounded-xl text-sm font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-2"
                      style={{
                        backgroundColor: selected ? 'var(--primary-tint)' : 'var(--surface)',
                        borderColor: selected ? 'var(--primary)' : 'var(--border)',
                        color: selected ? 'var(--primary)' : 'var(--text-main)',
                      }}
                    >
                      <span>{task.title}</span>
                      {subjName && (
                        <span className="text-[11px] font-normal opacity-65">· {subjName}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-3 flex-wrap pt-1">
              {timer.taskId && (
                <button
                  type="button"
                  onClick={() => onMarkTaskDone(timer.taskId!)}
                  className="focus-ring min-h-[40px] px-3 rounded-full text-sm font-semibold hover:bg-[var(--primary-tint)] transition-colors cursor-pointer"
                  style={{ color: 'var(--primary)' }}
                >
                  Mark this task done
                </button>
              )}

              {todayLog.length > 0 && (
                <button
                  type="button"
                  onClick={onStartBreak}
                  className="focus-ring min-h-[42px] px-5 rounded-full text-sm font-semibold border transition-colors hover:bg-[var(--surface-raised)] cursor-pointer"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-main)',
                  }}
                >
                  Start a 5 minute break
                </button>
              )}
            </div>
          </section>
        )}

        {/* Daily Goal & 7-Day Week Card */}
        <section
          className="rounded-[24px] p-5 sm:p-6 space-y-5 border border-[var(--border)]"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2
                className="font-display text-[15px] font-bold"
                style={{ color: 'var(--text-main)' }}
              >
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
                className="focus-ring min-h-[40px] px-3 rounded-full text-sm font-semibold hover:bg-[var(--primary-tint)] transition-colors tabular-nums cursor-pointer"
                style={{ color: 'var(--primary)' }}
              >
                -30
              </button>
              <button
                type="button"
                onClick={() => onChangeDailyGoal(Math.min(720, dailyGoalMinutes + 30))}
                className="focus-ring min-h-[40px] px-3 rounded-full text-sm font-semibold hover:bg-[var(--primary-tint)] transition-colors tabular-nums cursor-pointer"
                style={{ color: 'var(--primary)' }}
              >
                +30
              </button>
            </div>
          </div>

          {/* Animated Sage progress bar */}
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
                transition: reducedMotion ? 'none' : 'width 900ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          </div>

          {/* 7-day Week bar chart with dashed daily goal line */}
          <div className="space-y-2">
            {selectedBar && (
              <div className="text-xs font-semibold tabular-nums text-right" style={{ color: 'var(--primary)' }}>
                {selectedBar.shortDate}: {selectedBar.total} min
                {selectedBar.total >= dailyGoalMinutes ? ' · Goal met' : ''}
              </div>
            )}
            <div className="relative h-[132px] pt-4 pb-6" aria-label="Past 7 days focus minutes">
              {/* Dashed daily goal target line */}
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
                          transition: reducedMotion ? 'none' : 'height 500ms cubic-bezier(0.34, 1.56, 0.64, 1), background-color 180ms ease',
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
            <h2
              className="font-display text-[15px] font-bold px-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              Today&apos;s log · {todayLog.length} {todayLog.length === 1 ? 'session' : 'sessions'}
            </h2>
            {todayLog.map((entry) => {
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
                  <CheckCircle2 size={20} style={{ color: LAVENDER }} className="shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-semibold truncate">
                      {entry.goal || entry.tag || 'Focus'}
                    </div>
                    <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {startLabel} – {endLabel}
                      {entry.tag ? ` · ${entry.tag}` : ''}
                    </div>
                  </div>
                  <span className="text-[14px] font-bold tabular-nums shrink-0">
                    {Math.round(entry.durationMinutes)} min
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveSession(entry.id)}
                    aria-label={`Remove session ${entry.goal || entry.tag || 'Focus'}`}
                    className="focus-ring w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] shrink-0 cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            })}
          </section>
        )}
      </div>

      <Confetti trigger={celebrateCount} reducedMotion={reducedMotion} />
    </div>
  );
}
