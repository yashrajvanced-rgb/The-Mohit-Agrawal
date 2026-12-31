import { useMemo, useState } from 'react';
import {
  Play,
  Plus,
  X,
  Clock,
  Target,
  Star,
  Flame,
  BarChart3,
  PieChart,
  CalendarDays,
  Download,
  Trash2,
  History,
  Award,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { FocusSession, Habit, Subject, Task } from '../types';
import {
  addDays,
  computeFocusStreak,
  downloadTextFile,
  formatDurationCompact,
  formatShortDate,
  getLastNDays,
  getTodayStr,
  isHabitScheduledForDate,
} from '../utils';
import {
  CurvedHeader,
  EmptyState,
  IconTile,
  PillButton,
  SegmentedPill,
  SoftCard,
  type ModuleTone,
} from '../components/ui';

interface InsightsScreenProps {
  sessions: FocusSession[];
  tasks: Task[];
  habits: Habit[];
  subjects: Subject[];
  availableTags: string[];
  dailyTargetMinutes: number;
  restDayPerWeek: boolean;
  onStartFocus: () => void;
  onRemoveSession: (sessionId: string) => void;
  onLogManualSession: (
    minutes: number,
    tag: string,
    subjectId: string,
    date: string,
    hour: number
  ) => void;
}

type RangeMode = 'day' | 'week' | 'month' | 'year';

const DONUT_COLORS = ['#7655E0', '#B3A0FF', '#5FBF91', '#E8B45A', '#8EC0F0', '#EFA3BA'];

const STUDY_MILESTONES = [
  { id: 'first', label: 'First focus', minMinutes: 1 },
  { id: '1h', label: '1 hour', minMinutes: 60 },
  { id: '5h', label: '5 hours', minMinutes: 300 },
  { id: '15h', label: '15 hours', minMinutes: 900 },
  { id: '30h', label: '30 hours', minMinutes: 1800 },
  { id: '75h', label: '75 hours', minMinutes: 4500 },
];

export function InsightsScreen({
  sessions,
  tasks,
  habits,
  subjects,
  availableTags,
  dailyTargetMinutes,
  restDayPerWeek,
  onStartFocus,
  onRemoveSession,
  onLogManualSession,
}: InsightsScreenProps) {
  const [range, setRange] = useState<RangeMode>('week');
  const [selectedBarIdx, setSelectedBarIdx] = useState<number | null>(null);
  const [activeSubject, setActiveSubject] = useState<string | null>(null);
  const [activeHeatHour, setActiveHeatHour] = useState<number | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [manualMinutes, setManualMinutes] = useState(25);
  const [manualTag, setManualTag] = useState(availableTags[0] ?? 'Study');
  const [manualSubjectId, setManualSubjectId] = useState(subjects[0]?.id ?? '');
  const [manualDate, setManualDate] = useState(getTodayStr());
  const [manualHour, setManualHour] = useState(new Date().getHours());
  const [heatmapOpen, setHeatmapOpen] = useState(false);
  const [habitCalOpen, setHabitCalOpen] = useState(false);
  const [milestonesOpen, setMilestonesOpen] = useState(false);

  const todayStr = getTodayStr();
  const windowLength = range === 'day' ? 1 : range === 'week' ? 7 : range === 'month' ? 30 : 365;

  const dateWindow = useMemo(() => {
    if (range === 'day') return [todayStr];
    return getLastNDays(windowLength, todayStr);
  }, [range, windowLength, todayStr]);

  const prevDateSet = useMemo(() => {
    const end = addDays(dateWindow[0], -1);
    return new Set(getLastNDays(windowLength, end));
  }, [dateWindow, windowLength]);

  const dateSet = useMemo(() => new Set(dateWindow), [dateWindow]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.durationMinutes >= 1 && dateSet.has(s.date))
        .sort((a, b) => b.startedAt - a.startedAt),
    [sessions, dateSet]
  );

  const prevMinutes = useMemo(
    () =>
      Math.round(
        sessions
          .filter((s) => s.durationMinutes >= 1 && prevDateSet.has(s.date))
          .reduce((sum, s) => sum + s.durationMinutes, 0)
      ),
    [sessions, prevDateSet]
  );

  const totalMinutes = useMemo(
    () => Math.round(filteredSessions.reduce((sum, s) => sum + s.durationMinutes, 0)),
    [filteredSessions]
  );

  const deltaMinutes = totalMinutes - prevMinutes;
  const sessionCount = filteredSessions.length;
  const avgSessionMin = sessionCount > 0 ? Math.round(totalMinutes / sessionCount) : 0;
  const avgDailyMin = Math.round(totalMinutes / windowLength);

  const plannedTotal = dailyTargetMinutes * windowLength;
  const goalPct = plannedTotal > 0 ? Math.min(999, Math.round((totalMinutes / plannedTotal) * 100)) : 0;

  const { streak: currentStreak } = useMemo(
    () => computeFocusStreak(sessions, dailyTargetMinutes, restDayPerWeek, todayStr),
    [sessions, dailyTargetMinutes, restDayPerWeek, todayStr]
  );

  const completedTasksInWindow = useMemo(
    () => tasks.filter((t) => t.done && dateSet.has(t.date)).length,
    [tasks, dateSet]
  );

  const consistencyPct = useMemo(() => {
    const activeDays = new Set(filteredSessions.map((s) => s.date)).size;
    return Math.round((activeDays / Math.max(1, windowLength)) * 100);
  }, [filteredSessions, windowLength]);

  const totalAllTimeMinutes = useMemo(
    () => Math.round(sessions.filter((s) => s.durationMinutes >= 1).reduce((sum, s) => sum + s.durationMinutes, 0)),
    [sessions]
  );

  const unlockedMilestonesCount = useMemo(
    () => STUDY_MILESTONES.filter((m) => totalAllTimeMinutes >= m.minMinutes).length,
    [totalAllTimeMinutes]
  );

  const bestHour = useMemo(() => {
    if (filteredSessions.length === 0) return null;
    const byHour = new Map<number, number>();
    for (const s of filteredSessions) {
      const h = new Date(s.startedAt).getHours();
      byHour.set(h, (byHour.get(h) ?? 0) + s.durationMinutes);
    }
    let bestH = 0;
    let bestVal = -1;
    byHour.forEach((val, h) => {
      if (val > bestVal) {
        bestVal = val;
        bestH = h;
      }
    });
    const suffix = bestH >= 12 ? 'PM' : 'AM';
    return `${bestH % 12 === 0 ? 12 : bestH % 12}:00 ${suffix}`;
  }, [filteredSessions]);

  const chartData = useMemo(() => {
    if (range === 'day') {
      return Array.from({ length: 16 }, (_, idx) => {
        const hour = idx + 7;
        const minutes = filteredSessions
          .filter((s) => new Date(s.startedAt).getHours() === hour)
          .reduce((sum, s) => sum + s.durationMinutes, 0);
        const h12 = hour % 12 === 0 ? 12 : hour % 12;
        return {
          label: `${h12}${hour >= 12 ? 'p' : 'a'}`,
          fullLabel: `${h12}:00 ${hour >= 12 ? 'PM' : 'AM'}`,
          value: Math.round(minutes),
        };
      });
    }
    if (range === 'year') {
      return Array.from({ length: 12 }, (_, idx) => {
        const dt = new Date();
        dt.setDate(1);
        dt.setMonth(dt.getMonth() - (11 - idx));
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const minutes = filteredSessions
          .filter((s) => s.date.startsWith(key))
          .reduce((sum, s) => sum + s.durationMinutes, 0);
        return {
          label: dt.toLocaleDateString(undefined, { month: 'short' }),
          fullLabel: dt.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
          value: Math.round(minutes),
        };
      });
    }

    return dateWindow.map((dStr) => {
      const [y, m, d] = dStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const minutes = filteredSessions
        .filter((s) => s.date === dStr)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
      return {
        label: range === 'week' ? dt.toLocaleDateString(undefined, { weekday: 'short' }) : String(d),
        fullLabel: dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        value: Math.round(minutes),
      };
    });
  }, [range, dateWindow, filteredSessions]);

  const showGoalLine = range === 'week' || range === 'month';
  const maxBarValue = Math.max(
    30,
    showGoalLine ? dailyTargetMinutes : 30,
    ...chartData.map((b) => b.value)
  );
  const goalLinePct = Math.min(100, (dailyTargetMinutes / maxBarValue) * 100);

  const subjectBreakdown = useMemo(() => {
    const map = new Map<string, { minutes: number; count: number; color?: string }>();
    for (const s of filteredSessions) {
      const subj = s.subjectId ? subjectMap.get(s.subjectId) : undefined;
      const key = subj?.name ?? s.tag;
      const prev = map.get(key) ?? { minutes: 0, count: 0, color: subj?.accentColor };
      map.set(key, {
        minutes: prev.minutes + s.durationMinutes,
        count: prev.count + 1,
        color: prev.color ?? subj?.accentColor,
      });
    }
    return Array.from(map.entries())
      .map(([name, info], idx) => ({
        name,
        minutes: Math.round(info.minutes),
        count: info.count,
        color: info.color ?? DONUT_COLORS[idx % DONUT_COLORS.length],
      }))
      .sort((a, b) => b.minutes - a.minutes);
  }, [filteredSessions, subjectMap]);

  const donutSegments = useMemo(() => {
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return subjectBreakdown.map((item) => {
      const frac = totalMinutes > 0 ? item.minutes / totalMinutes : 0;
      const length = frac * circumference;
      const seg = { ...item, dashArray: `${length} ${circumference}`, dashOffset: -offset };
      offset += length;
      return seg;
    });
  }, [subjectBreakdown, totalMinutes]);

  const activeSubjectInfo = activeSubject
    ? subjectBreakdown.find((s) => s.name === activeSubject) ?? null
    : null;

  const hourlyHeatmap = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const h = idx * 2;
      const matching = filteredSessions.filter((s) => {
        const sh = new Date(s.startedAt).getHours();
        return sh >= h && sh < h + 2;
      });
      const mins = matching.reduce((sum, s) => sum + s.durationMinutes, 0);
      return {
        hour: h,
        label: `${h === 0 ? 12 : h > 12 ? h - 12 : h}${h >= 12 ? 'p' : 'a'}`,
        fullLabel: `${h}:00–${h + 2}:00`,
        minutes: Math.round(mins),
        count: matching.length,
      };
    });
  }, [filteredSessions]);

  const maxHeat = Math.max(1, ...hourlyHeatmap.map((b) => b.minutes));
  const activeHeatBlock =
    activeHeatHour !== null ? hourlyHeatmap.find((b) => b.hour === activeHeatHour) ?? null : null;

  const habitStats = useMemo(() => {
    return habits.map((habit) => {
      let scheduledDays = 0;
      let completedDays = 0;
      for (const dStr of dateWindow) {
        if (!isHabitScheduledForDate(habit, dStr)) continue;
        scheduledDays += 1;
        if ((habit.logs[dStr] ?? 0) >= habit.targetValue) completedDays += 1;
      }
      return {
        habit,
        scheduledDays,
        completedDays,
        pct: scheduledDays > 0 ? Math.round((completedDays / scheduledDays) * 100) : 0,
      };
    });
  }, [habits, dateWindow]);

  const last28Days = useMemo(() => getLastNDays(28, todayStr), [todayStr]);
  const habitCalendar = useMemo(() => {
    return last28Days.map((dStr) => {
      const scheduled = habits.filter((h) => isHabitScheduledForDate(h, dStr));
      const completed = scheduled.filter((h) => (h.logs[dStr] ?? 0) >= h.targetValue).length;
      const [, , day] = dStr.split('-').map(Number);
      const ratio = scheduled.length > 0 ? completed / scheduled.length : 0;
      return { date: dStr, day, scheduled: scheduled.length, completed, ratio };
    });
  }, [last28Days, habits]);

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLogManualSession(
      Math.max(1, Math.min(480, Number(manualMinutes) || 25)),
      manualTag,
      manualSubjectId || subjects[0]?.id || '',
      manualDate,
      manualHour
    );
    setLogOpen(false);
  };

  const handleExportCSV = () => {
    const header = 'date,start_time,end_time,duration_minutes,subject,tag,goal\n';
    const rows = filteredSessions
      .map((s) => {
        const subj = s.subjectId ? subjectMap.get(s.subjectId)?.name ?? '' : '';
        const st = new Date(s.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const en = new Date(s.endedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const safeGoal = (s.goal ?? '').replace(/"/g, '""');
        return `${s.date},"${st}","${en}",${Math.round(s.durationMinutes)},"${subj}","${s.tag}","${safeGoal}"`;
      })
      .join('\n');
    downloadTextFile(`taara-sessions-${range}-${todayStr}.csv`, header + rows, 'text/csv;charset=utf-8');
  };

  const kpis: { label: string; value: string; sub?: string; tone: ModuleTone; icon: typeof Clock }[] = [
    {
      label: 'Total focus',
      value: totalMinutes > 0 ? formatDurationCompact(totalMinutes) : '0m',
      sub:
        prevMinutes > 0 || deltaMinutes !== 0
          ? `${deltaMinutes >= 0 ? '+' : '−'}${formatDurationCompact(Math.abs(deltaMinutes))} vs prev`
          : undefined,
      tone: 'purple',
      icon: Clock,
    },
    {
      label: 'Goal completion',
      value: `${goalPct}%`,
      sub: `${avgDailyMin}m / day avg`,
      tone: 'mint',
      icon: Target,
    },
    {
      label: 'Sessions',
      value: String(sessionCount),
      sub: sessionCount > 0 ? `${avgSessionMin}m avg` : undefined,
      tone: 'amber',
      icon: Star,
    },
    {
      label: 'Streak & peak',
      value: `${currentStreak}d`,
      sub: bestHour ? `Peak ${bestHour}` : 'No peak yet',
      tone: 'sky',
      icon: Flame,
    },
  ];

  return (
    <CurvedHeader
      tone="sky"
      title="Progress"
      subtitle={`Real time spent · ${consistencyPct}% consistency · ${completedTasksInWindow} tasks completed in this ${range}`}
      actions={
        <>
          {filteredSessions.length > 0 && (
            <PillButton tone="sky" variant="soft" onClick={handleExportCSV}>
              <Download size={15} />
              Export CSV
            </PillButton>
          )}
          <PillButton tone="sky" onClick={() => setLogOpen(true)}>
            <Plus size={16} strokeWidth={2.5} />
            Log session
          </PillButton>
        </>
      }
    >
      {/* Range filter */}
      <SegmentedPill
        tone="sky"
        value={range}
        onChange={(next) => {
          setRange(next);
          setSelectedBarIdx(null);
          setActiveSubject(null);
          setActiveHeatHour(null);
        }}
        className="w-full sm:w-auto"
        options={[
          { id: 'day', label: 'Day' },
          { id: 'week', label: 'Week' },
          { id: 'month', label: 'Month' },
          { id: 'year', label: 'Year' },
        ]}
      />

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((item) => (
          <SoftCard key={item.label} className="p-4 flex items-center gap-3.5">
            <IconTile icon={item.icon} tone={item.tone} size="md" />
            <div className="min-w-0">
              <div className="text-xs font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
                {item.label}
              </div>
              <div className="font-display text-[22px] font-bold tabular-nums leading-tight mt-0.5">
                {item.value}
              </div>
              {item.sub && (
                <div className="text-[11px] tabular-nums truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {item.sub}
                </div>
              )}
            </div>
          </SoftCard>
        ))}
      </div>

      {/* Compact single-line real summary (replaces redundant extra card) */}
      <div
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-xs tabular-nums"
        style={{ color: 'var(--text-secondary)' }}
      >
        <span>
          <strong className="font-semibold text-[var(--text-main)]">{completedTasksInWindow}</strong> tasks done ·{' '}
          <strong className="font-semibold text-[var(--text-main)]">{consistencyPct}%</strong> consistency
        </span>
        <span>
          Lifetime:{' '}
          <strong className="font-semibold" style={{ color: 'var(--accent)' }}>
            {formatDurationCompact(totalAllTimeMinutes)}
          </strong>
        </span>
      </div>

      {/* Animated Bar Chart */}
      <SoftCard className="space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <IconTile icon={BarChart3} tone="sky" size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold">Focus trend</h2>
              <p className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {selectedBarIdx !== null && chartData[selectedBarIdx]
                  ? `${chartData[selectedBarIdx].fullLabel}: ${chartData[selectedBarIdx].value} min`
                  : showGoalLine
                    ? `Dashed line marks your ${dailyTargetMinutes} min daily target`
                    : 'Tap any bar to see exact minutes'}
              </p>
            </div>
          </div>
          {filteredSessions.length > 0 && (
            <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--planner)' }}>
              {filteredSessions.length} {filteredSessions.length === 1 ? 'session' : 'sessions'}
            </span>
          )}
        </div>

        {filteredSessions.length === 0 ? (
          <EmptyState
            tone="sky"
            icon={BarChart3}
            title={`No sessions recorded for this ${range}`}
            description="Complete a focus session of 1 minute or more — or log a past study block — to see your chart."
            actionLabel="Start focusing"
            onAction={onStartFocus}
          />
        ) : (
          <div className="w-full overflow-x-auto">
            <div className="relative min-w-[320px] h-56 pt-6 pb-8">
              {showGoalLine && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 right-0 border-t border-dashed z-10"
                  style={{
                    bottom: `${32 + Math.round((goalLinePct / 100) * 168)}px`,
                    borderColor: 'var(--habits)',
                    opacity: 0.55,
                  }}
                />
              )}
              <div className="flex items-end gap-1.5 sm:gap-2.5 h-full">
                {chartData.map((bar, idx) => {
                  const heightPct = bar.value > 0 ? Math.max(8, (bar.value / maxBarValue) * 100) : 0;
                  const active = selectedBarIdx === idx;
                  const hitGoal = showGoalLine && bar.value >= dailyTargetMinutes;
                  const showLabel = range !== 'month' || idx % 5 === 0 || idx === chartData.length - 1;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedBarIdx(active ? null : idx)}
                      className="focus-ring flex-1 h-full flex flex-col justify-end items-center gap-2 rounded-xl cursor-pointer"
                    >
                      <div className="w-full flex-1 flex flex-col justify-end items-center">
                        {active && bar.value > 0 && (
                          <span
                            className="text-[10px] font-bold tabular-nums mb-1"
                            style={{ color: 'var(--planner)' }}
                          >
                            {bar.value}m
                          </span>
                        )}
                        <div
                          className="w-full max-w-[40px] rounded-t-[10px] transition-all duration-500 ease-out"
                          style={{
                            height: `${bar.value > 0 ? heightPct : 4}%`,
                            backgroundColor:
                              bar.value === 0
                                ? 'var(--surface-raised)'
                                : active
                                  ? 'var(--accent)'
                                  : hitGoal
                                    ? 'var(--habits)'
                                    : 'var(--planner)',
                          }}
                        />
                      </div>
                      <span
                        className="text-[11px] font-medium tabular-nums h-4 -mb-6"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {showLabel ? bar.label : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </SoftCard>

      {/* Donut Breakdown + Hourly Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SoftCard className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile icon={PieChart} tone="purple" size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold">Subject breakdown</h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Hover or tap a subject to inspect its share
              </p>
            </div>
          </div>

          {subjectBreakdown.length === 0 ? (
            <div className="py-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              No focus time logged for this {range} yet.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="relative w-40 h-40 shrink-0">
                <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
                  <circle
                    cx="75"
                    cy="75"
                    r="58"
                    fill="none"
                    stroke="var(--surface-raised)"
                    strokeWidth="20"
                  />
                  {donutSegments.map((seg) => {
                    const dimmed = activeSubject !== null && activeSubject !== seg.name;
                    return (
                      <circle
                        key={seg.name}
                        cx="75"
                        cy="75"
                        r="58"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={activeSubject === seg.name ? '24' : '20'}
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                        opacity={dimmed ? 0.28 : 1}
                        onMouseEnter={() => setActiveSubject(seg.name)}
                        onMouseLeave={() => setActiveSubject(null)}
                        onClick={() =>
                          setActiveSubject((cur) => (cur === seg.name ? null : seg.name))
                        }
                        className="transition-all duration-300 ease-out cursor-pointer"
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                  <span className="font-display text-lg font-bold tabular-nums leading-none">
                    {activeSubjectInfo
                      ? formatDurationCompact(activeSubjectInfo.minutes)
                      : formatDurationCompact(totalMinutes)}
                  </span>
                  <span
                    className="text-[10px] font-medium mt-1 truncate max-w-full"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {activeSubjectInfo ? activeSubjectInfo.name : 'Total'}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-1.5">
                {subjectBreakdown.slice(0, 6).map((item) => {
                  const pct = totalMinutes > 0 ? Math.round((item.minutes / totalMinutes) * 100) : 0;
                  const active = activeSubject === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onMouseEnter={() => setActiveSubject(item.name)}
                      onMouseLeave={() => setActiveSubject(null)}
                      onClick={() =>
                        setActiveSubject((cur) => (cur === item.name ? null : item.name))
                      }
                      className="focus-ring w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-3 text-sm transition-colors cursor-pointer"
                      style={{ backgroundColor: active ? 'var(--surface-raised)' : 'transparent' }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-semibold truncate">{item.name}</span>
                      </span>
                      <span className="text-xs tabular-nums shrink-0" style={{ color: 'var(--text-secondary)' }}>
                        {formatDurationCompact(item.minutes)} · {pct}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </SoftCard>

        {/* Hourly Focus Heatmap (collapsible secondary detail) */}
        <SoftCard className="space-y-4">
          <button
            type="button"
            onClick={() => setHeatmapOpen((v) => !v)}
            aria-expanded={heatmapOpen}
            className="focus-ring w-full flex items-center justify-between gap-3 text-left rounded-xl cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <IconTile icon={Flame} tone="amber" size="sm" />
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold">Hourly heatmap</h2>
                <p className="text-xs tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
                  {activeHeatBlock
                    ? `${activeHeatBlock.fullLabel}: ${activeHeatBlock.minutes} min · ${activeHeatBlock.count} ${activeHeatBlock.count === 1 ? 'session' : 'sessions'}`
                    : bestHour
                      ? `Peak window around ${bestHour}`
                      : 'Tap to inspect 2-hour study blocks'}
                </p>
              </div>
            </div>
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-[var(--surface-raised)]"
              style={{ color: 'var(--text-secondary)' }}
              aria-hidden="true"
            >
              {heatmapOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
            </span>
          </button>

          {heatmapOpen && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5 pt-1 animate-screen-in">
              {hourlyHeatmap.map((b) => {
                const ratio = b.minutes > 0 ? b.minutes / maxHeat : 0;
                const isStrong = ratio > 0.52;
                const active = activeHeatHour === b.hour;
                return (
                  <button
                    key={b.hour}
                    type="button"
                    onClick={() => setActiveHeatHour(active ? null : b.hour)}
                    className="focus-ring space-y-1.5 text-center rounded-[14px] cursor-pointer"
                  >
                    <div
                      className="h-12 rounded-[14px] flex items-center justify-center text-[11px] font-bold tabular-nums transition-all border"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        backgroundColor:
                          b.minutes > 0
                            ? `color-mix(in srgb, var(--primary) ${Math.round(22 + ratio * 78)}%, var(--surface))`
                            : 'var(--surface-raised)',
                        color: isStrong ? 'var(--on-primary)' : 'var(--text-main)',
                      }}
                    >
                      {b.minutes > 0 ? `${b.minutes}m` : '—'}
                    </div>
                    <div className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {b.label}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </SoftCard>
      </div>

      {/* Habit Calendar & Consistency (collapsible secondary detail) */}
      <SoftCard className="space-y-4">
        <button
          type="button"
          onClick={() => setHabitCalOpen((v) => !v)}
          aria-expanded={habitCalOpen}
          className="focus-ring w-full flex items-center justify-between gap-3 text-left rounded-xl cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <IconTile icon={CalendarDays} tone="mint" size="sm" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold">Habit calendar</h2>
              <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                {habits.length === 0
                  ? 'No habits tracked yet'
                  : `Last 28 days · ${habits.length} ${habits.length === 1 ? 'habit' : 'habits'} tracked`}
              </p>
            </div>
          </div>
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-[var(--surface-raised)]"
            style={{ color: 'var(--text-secondary)' }}
            aria-hidden="true"
          >
            {habitCalOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
          </span>
        </button>

        {habitCalOpen && (
          habits.length === 0 ? (
            <div className="py-4 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              Add habits from Today → Quick access to see your calendar fill in.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start pt-1 animate-screen-in">
              <div className="grid grid-cols-7 gap-2">
                {habitCalendar.map((cell) => {
                  const bg =
                    cell.scheduled === 0 || cell.completed === 0
                      ? 'var(--surface-raised)'
                      : cell.ratio >= 1
                        ? 'var(--habits)'
                        : 'var(--habits-tint)';
                  const color =
                    cell.ratio >= 1 && cell.scheduled > 0
                      ? '#FFFFFF'
                      : cell.completed > 0
                        ? 'var(--habits)'
                        : 'var(--text-secondary)';
                  return (
                    <div
                      key={cell.date}
                      title={`${cell.date}: ${cell.completed}/${cell.scheduled} habits done`}
                      className="h-10 rounded-[10px] flex flex-col items-center justify-center text-xs font-bold tabular-nums border border-[var(--border)]"
                      style={{ backgroundColor: bg, color }}
                    >
                      <span>{cell.day}</span>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3.5">
                {habitStats.map(({ habit, scheduledDays, completedDays, pct }) => (
                  <div key={habit.id} className="space-y-1.5">
                    <div className="flex justify-between text-sm gap-2">
                      <span className="font-semibold truncate">{habit.title}</span>
                      <span className="text-xs tabular-nums shrink-0" style={{ color: 'var(--text-secondary)' }}>
                        {completedDays}/{scheduledDays} · {pct}%
                      </span>
                    </div>
                    <div
                      className="h-2.5 rounded-full overflow-hidden"
                      style={{ backgroundColor: 'var(--habits-tint)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-500 ease-out"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: 'var(--habits)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </SoftCard>

      {/* Study Milestones (collapsible secondary detail, driven by real lifetime focus minutes) */}
      <SoftCard className="space-y-4">
        <button
          type="button"
          onClick={() => setMilestonesOpen((v) => !v)}
          aria-expanded={milestonesOpen}
          className="focus-ring w-full flex items-center justify-between gap-3 text-left rounded-xl cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <IconTile icon={Award} tone="purple" size="sm" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold">Study milestones</h2>
              <p className="text-xs tabular-nums truncate text-[var(--text-secondary)]">
                {unlockedMilestonesCount} / {STUDY_MILESTONES.length} unlocked · {formatDurationCompact(totalAllTimeMinutes)} lifetime
              </p>
            </div>
          </div>
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-[var(--surface-raised)]"
            style={{ color: 'var(--text-secondary)' }}
            aria-hidden="true"
          >
            {milestonesOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
          </span>
        </button>

        {milestonesOpen && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1 animate-screen-in">
            {STUDY_MILESTONES.map((ms) => {
              const unlocked = totalAllTimeMinutes >= ms.minMinutes;
              return (
                <div
                  key={ms.id}
                  className="p-3 rounded-[16px] border text-center transition"
                  style={{
                    backgroundColor: unlocked ? 'var(--primary-tint)' : 'transparent',
                    borderColor: unlocked ? 'var(--primary)' : 'var(--border)',
                    opacity: unlocked ? 1 : 0.55,
                  }}
                >
                  <div
                    className="text-xs font-bold tabular-nums"
                    style={{ color: unlocked ? 'var(--accent)' : 'var(--text-secondary)' }}
                  >
                    {ms.label}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] mt-1">
                    {unlocked ? 'Achieved' : 'Locked'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SoftCard>

      {/* Recent Sessions History */}
      {filteredSessions.length > 0 && (
        <SoftCard className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <IconTile icon={History} tone="purple" size="sm" />
              <div>
                <h2 className="font-display text-lg font-bold">Session history</h2>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Showing latest {Math.min(12, filteredSessions.length)} of {filteredSessions.length}
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {filteredSessions.slice(0, 12).map((s) => {
              const subj = s.subjectId ? subjectMap.get(s.subjectId) : undefined;
              const st = new Date(s.startedAt).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              });
              return (
                <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">
                      {s.goal || s.tag || 'Focus session'}
                    </div>
                    <div className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {formatShortDate(s.date)} · {st}
                      {subj ? ` · ${subj.name}` : s.tag ? ` · ${s.tag}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-bold tabular-nums">
                      {Math.round(s.durationMinutes)} min
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveSession(s.id)}
                      aria-label={`Delete session ${s.goal || s.tag}`}
                      className="focus-ring motion-press w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </SoftCard>
      )}

      {/* Manual Log Modal */}
      {logOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center backdrop-blur-[2px] p-0 sm:p-4 motion-modal-backdrop"
          style={{ backgroundColor: 'var(--scrim)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Log a past session"
          onClick={() => setLogOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-[24px] sm:rounded-[20px] p-5 sm:p-6 space-y-5 border border-[var(--border-strong)] motion-sheet-panel sm:motion-modal-panel"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <IconTile icon={Plus} tone="sky" size="sm" />
                <h2 className="font-display text-lg font-bold">Log a past session</h2>
              </div>
              <button
                type="button"
                onClick={() => setLogOpen(false)}
                aria-label="Close"
                className="focus-ring w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleLogSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="log-mins" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Minutes
                  </label>
                  <input
                    id="log-mins"
                    type="number"
                    min={1}
                    max={480}
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(Number(e.target.value))}
                    className="focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm tabular-nums border border-[var(--border)]"
                    style={{ backgroundColor: 'var(--bg)' }}
                  />
                </div>
                <div>
                  <label htmlFor="log-subject" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Subject
                  </label>
                  <select
                    id="log-subject"
                    value={manualSubjectId}
                    onChange={(e) => setManualSubjectId(e.target.value)}
                    className="focus-ring w-full min-h-[44px] px-3 rounded-[14px] text-sm border border-[var(--border)]"
                    style={{ backgroundColor: 'var(--bg)' }}
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="log-date" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Date
                  </label>
                  <input
                    id="log-date"
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="focus-ring w-full min-h-[44px] px-3 rounded-[14px] text-sm border border-[var(--border)]"
                    style={{ backgroundColor: 'var(--bg)' }}
                  />
                </div>
                <div>
                  <label htmlFor="log-hour" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Hour (0–23)
                  </label>
                  <input
                    id="log-hour"
                    type="number"
                    min={0}
                    max={23}
                    value={manualHour}
                    onChange={(e) => setManualHour(Number(e.target.value))}
                    className="focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm tabular-nums border border-[var(--border)]"
                    style={{ backgroundColor: 'var(--bg)' }}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="log-tag" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Tag
                </label>
                <select
                  id="log-tag"
                  value={manualTag}
                  onChange={(e) => setManualTag(e.target.value)}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[14px] text-sm border border-[var(--border)]"
                  style={{ backgroundColor: 'var(--bg)' }}
                >
                  {availableTags.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <PillButton tone="sky" variant="outline" onClick={() => setLogOpen(false)}>
                  Cancel
                </PillButton>
                <PillButton tone="sky" type="submit">
                  <Play size={14} fill="currentColor" />
                  Save session
                </PillButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </CurvedHeader>
  );
}
