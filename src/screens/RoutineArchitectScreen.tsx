import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Play,
  Plus,
  Pencil,
  RefreshCw,
  Share2,
  SkipForward,
  Sparkles,
  Trash2,
  X,
  ChevronDown,
  ChevronUp,
  Send,
} from 'lucide-react';
import type {
  FocusSession,
  Habit,
  Routine,
  RoutineActivity,
  RoutineCategory,
  RoutineFocusMethod,
  RoutineHistoryEntry,
  RoutineImageDesign,
  RoutineImageTheme,
  RoutineStatus,
  Subject,
  Task,
} from '../types';
import {
  ALL_DAYS,
  BUILTIN_ROUTINE_TEMPLATES,
  CATEGORY_META,
  DAY_FULL_LABELS,
  DAY_SHORT_LABELS,
  DEFAULT_PRIORITY_ORDER,
  addMinutesHHMM,
  buildRoutineSchedule,
  computeDurationMinutes,
  copyDayActivities,
  generateFocusCycles,
  getActivityStatusForDate,
  getCurrentAndNextActivity,
  getDayOfWeekFromDate,
  getRoutineInsights,
  moveActivityAndReflow,
  parseRoutineCommand,
  type RoutineCommandPreview,
} from '../routine/engine';
import { downloadRoutineImage, shareRoutineImage } from '../routine/imageExport';
import {
  addDays,
  formatDurationCompact,
  formatTimeDisplay,
  generateId,
  getTodayStr,
} from '../utils';
import { CurvedHeader, EmptyState, PillButton, SegmentedPill, SoftCard } from '../components/ui';
import { RoutineImageModal } from '../components/RoutineImageModal';
import { RoutineSetupModal } from '../components/RoutineSetupModal';

type ArchitectTab = 'day' | 'week' | 'insights' | 'designs';

interface RoutineArchitectScreenProps {
  routines: Routine[];
  routineHistory: RoutineHistoryEntry[];
  routineDesigns: RoutineImageDesign[];
  subjects: Subject[];
  habits: Habit[];
  tasks: Task[];
  sessions: FocusSession[];
  isDarkTheme: boolean;
  initialOpenImageModal?: boolean;
  onClearImageModalSignal?: () => void;
  onBack: () => void;
  onSaveRoutine: (routine: Routine) => void;
  onSetActivityStatus: (
    routineId: string,
    activityId: string,
    dateStr: string,
    status: RoutineStatus
  ) => void;
  onStartFocusForActivity: (activity: RoutineActivity) => void;
  onSaveDesign: (design: RoutineImageDesign) => void;
  onDeleteDesign: (id: string) => void;
  onNotify: (message: string) => void;
}

export function RoutineArchitectScreen({
  routines,
  routineHistory,
  routineDesigns,
  subjects,
  habits,
  tasks,
  sessions,
  isDarkTheme,
  initialOpenImageModal,
  onClearImageModalSignal,
  onBack,
  onSaveRoutine,
  onSetActivityStatus,
  onStartFocusForActivity,
  onSaveDesign,
  onDeleteDesign,
  onNotify,
}: RoutineArchitectScreenProps) {
  const todayStr = getTodayStr();
  const [tab, setTab] = useState<ArchitectTab>('day');
  const [viewMode, setViewMode] = useState<'timeline' | 'agenda'>('timeline');
  const [selectedDayOfWeek, setSelectedDayOfWeek] = useState<number>(() => getDayOfWeekFromDate(todayStr));
  const [setupOpen, setSetupOpen] = useState(false);
  const [imageModalOpen, setImageModalOpen] = useState(Boolean(initialOpenImageModal));
  const [fullscreenDesign, setFullscreenDesign] = useState<RoutineImageDesign | null>(null);
  const [expandedCyclesId, setExpandedCyclesId] = useState<string | null>(null);

  // Command bar
  const [commandInput, setCommandInput] = useState('');
  const [commandPreview, setCommandPreview] = useState<RoutineCommandPreview | null>(null);

  // Week copy state
  const [copyTargets, setCopyTargets] = useState<number[]>([]);

  // Activity Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<RoutineActivity | null>(null);
  const [actTitle, setActTitle] = useState('');
  const [actCategory, setActCategory] = useState<RoutineCategory>('study');
  const [actStart, setActStart] = useState('07:00');
  const [actEnd, setActEnd] = useState('08:30');
  const [actFixed, setActFixed] = useState(false);
  const [actPriority, setActPriority] = useState<1 | 2 | 3>(1);
  const [actDays, setActDays] = useState<number[]>(ALL_DAYS);
  const [actPrep, setActPrep] = useState(0);
  const [actTravel, setActTravel] = useState(0);
  const [actRemEnabled, setActRemEnabled] = useState(false);
  const [actRemTime, setActRemTime] = useState('07:00');
  const [actSubjectId, setActSubjectId] = useState('');
  const [actTopic, setActTopic] = useState('');
  const [actObjective, setActObjective] = useState('');
  const [actFocusMethod, setActFocusMethod] = useState<RoutineFocusMethod>('50/15');
  const [actCustomFocus, setActCustomFocus] = useState(40);
  const [actCustomBreak, setActCustomBreak] = useState(10);
  const [actLinkedHabitId, setActLinkedHabitId] = useState('');

  // Clear one-shot signal
  if (initialOpenImageModal && onClearImageModalSignal) {
    onClearImageModalSignal();
  }

  const activeRoutine = useMemo(
    () => routines.find((r) => r.active) ?? routines[0] ?? null,
    [routines]
  );

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const selectedDateStr = useMemo(() => {
    const todayDow = getDayOfWeekFromDate(todayStr);
    const diff = selectedDayOfWeek - todayDow;
    return addDays(todayStr, diff);
  }, [todayStr, selectedDayOfWeek]);

  const schedule = useMemo(
    () => (activeRoutine ? buildRoutineSchedule(activeRoutine, selectedDayOfWeek) : null),
    [activeRoutine, selectedDayOfWeek]
  );

  const nowMinutes = useMemo(() => {
    const dt = new Date();
    return dt.getHours() * 60 + dt.getMinutes();
  }, []);

  const liveStatus = useMemo(
    () =>
      schedule
        ? getCurrentAndNextActivity(schedule, selectedDateStr, nowMinutes)
        : null,
    [schedule, selectedDateStr, nowMinutes]
  );

  const insights = useMemo(
    () =>
      activeRoutine && schedule
        ? getRoutineInsights(activeRoutine, schedule, routineHistory, sessions)
        : [],
    [activeRoutine, schedule, routineHistory, sessions]
  );

  const openAddActivity = (defaultStart = '09:00', presetTask?: Task) => {
    setEditingActivity(null);
    setActTitle(presetTask?.title ?? '');
    setActCategory(presetTask ? 'study' : 'study');
    const st = presetTask?.time || defaultStart;
    const dur = presetTask?.plannedMinutes || 60;
    setActStart(st);
    setActEnd(presetTask?.endTime || addMinutesHHMM(st, dur));
    setActFixed(false);
    setActPriority(presetTask?.priority ?? 1);
    setActDays([selectedDayOfWeek, ...ALL_DAYS.filter((d) => d !== selectedDayOfWeek)]);
    setActPrep(0);
    setActTravel(0);
    setActRemEnabled(false);
    setActRemTime(st);
    setActSubjectId(presetTask?.subjectId ?? '');
    setActTopic('');
    setActObjective('');
    setActFocusMethod('50/15');
    setActCustomFocus(40);
    setActCustomBreak(10);
    setActLinkedHabitId('');
    setEditorOpen(true);
  };

  const openEditActivity = (act: RoutineActivity) => {
    setEditingActivity(act);
    setActTitle(act.title);
    setActCategory(act.category);
    setActStart(act.startTime);
    setActEnd(act.endTime);
    setActFixed(act.fixed);
    setActPriority(act.priority);
    setActDays(act.days?.length ? act.days : ALL_DAYS);
    setActPrep(act.prepMinutes ?? 0);
    setActTravel(act.travelMinutes ?? 0);
    setActRemEnabled(Boolean(act.reminderEnabled));
    setActRemTime(act.reminderTime || act.startTime);
    setActSubjectId(act.subjectId ?? '');
    setActTopic(act.topic ?? '');
    setActObjective(act.objective ?? '');
    setActFocusMethod(act.focusMethod ?? '50/15');
    setActCustomFocus(act.customFocusMinutes ?? 40);
    setActCustomBreak(act.customBreakMinutes ?? 10);
    setActLinkedHabitId(act.linkedHabitId ?? '');
    setEditorOpen(true);
  };

  const handleSaveActivityForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoutine || !actTitle.trim()) return;
    const durationMinutes = computeDurationMinutes(actStart, actEnd);
    const updatedAct: RoutineActivity = {
      id: editingActivity?.id || generateId(),
      title: actTitle.trim(),
      category: actCategory,
      startTime: actStart,
      endTime: actEnd,
      durationMinutes,
      fixed: actFixed,
      priority: actPriority,
      days: actDays.length > 0 ? actDays : ALL_DAYS,
      prepMinutes: actPrep > 0 ? actPrep : undefined,
      travelMinutes: actTravel > 0 ? actTravel : undefined,
      reminderEnabled: actRemEnabled,
      reminderTime: actRemEnabled ? actRemTime : undefined,
      subjectId: actSubjectId || undefined,
      topic: actTopic.trim() || undefined,
      objective: actObjective.trim() || undefined,
      focusMethod: actCategory === 'study' ? actFocusMethod : undefined,
      customFocusMinutes: actCategory === 'study' && actFocusMethod === 'custom' ? actCustomFocus : undefined,
      customBreakMinutes: actCategory === 'study' && actFocusMethod === 'custom' ? actCustomBreak : undefined,
      linkedHabitId: actLinkedHabitId || undefined,
      linkedTaskId: editingActivity?.linkedTaskId,
      statusOverrides: editingActivity?.statusOverrides,
    };

    const nextActs = editingActivity
      ? activeRoutine.activities.map((a) => (a.id === editingActivity.id ? updatedAct : a))
      : [...activeRoutine.activities, updatedAct];

    onSaveRoutine({ ...activeRoutine, activities: nextActs, updatedAt: Date.now() });
    setEditorOpen(false);
    onNotify(editingActivity ? 'Activity updated' : 'Activity added');
  };

  const handleDeleteActivity = (id: string) => {
    if (!activeRoutine) return;
    onSaveRoutine({
      ...activeRoutine,
      activities: activeRoutine.activities.filter((a) => a.id !== id),
      updatedAt: Date.now(),
    });
    onNotify('Activity removed');
  };

  const handleDuplicateActivity = (act: RoutineActivity) => {
    if (!activeRoutine) return;
    const newStart = addMinutesHHMM(act.endTime, 10);
    const clone: RoutineActivity = {
      ...act,
      id: generateId(),
      title: `${act.title} (Copy)`,
      startTime: newStart,
      endTime: addMinutesHHMM(newStart, act.durationMinutes),
      statusOverrides: {},
    };
    onSaveRoutine({
      ...activeRoutine,
      activities: [...activeRoutine.activities, clone],
      updatedAt: Date.now(),
    });
    onNotify('Activity duplicated');
  };

  const handleQuickShift = (act: RoutineActivity, deltaMinutes: number) => {
    if (!activeRoutine) return;
    const targetStart = addMinutesHHMM(act.startTime, deltaMinutes);
    const result = moveActivityAndReflow(activeRoutine, act.id, targetStart, selectedDayOfWeek);
    onSaveRoutine(result.routine);
    if (result.fixedConflictTitles.length > 0) {
      onNotify(`Moved — warning: overlaps fixed "${result.fixedConflictTitles[0]}"`);
    } else if (result.reflowedIds.length > 0) {
      onNotify(`Moved & shifted ${result.reflowedIds.length} flexible block${result.reflowedIds.length === 1 ? '' : 's'}`);
    } else {
      onNotify(`Moved to ${formatTimeDisplay(targetStart)}`);
    }
  };

  const handleRunCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoutine || !commandInput.trim()) return;
    setCommandPreview(parseRoutineCommand(commandInput, activeRoutine, selectedDayOfWeek));
  };

  const handleMovePriority = (idx: number, dir: -1 | 1) => {
    if (!activeRoutine) return;
    const order = [...(activeRoutine.priorityOrder.length > 0 ? activeRoutine.priorityOrder : DEFAULT_PRIORITY_ORDER)];
    const target = idx + dir;
    if (target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    onSaveRoutine({ ...activeRoutine, priorityOrder: order, updatedAt: Date.now() });
  };

  const importableTasks = useMemo(() => {
    const linked = new Set((activeRoutine?.activities ?? []).map((a) => a.linkedTaskId).filter(Boolean));
    return tasks.filter((t) => !t.done && !linked.has(t.id)).slice(0, 6);
  }, [tasks, activeRoutine]);

  return (
    <CurvedHeader
      tone="purple"
      title="Day Architect"
      subtitle={
        activeRoutine
          ? `${activeRoutine.name} · ${DAY_FULL_LABELS[selectedDayOfWeek]} · Wake ${formatTimeDisplay(schedule?.wakeTime ?? activeRoutine.wakeTime)}`
          : 'Tell Arthovate how your day works'
      }
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          {activeRoutine && schedule && (
            <PillButton tone="purple" onClick={() => setImageModalOpen(true)}>
              <ImageIcon size={16} />
              Save as Image
            </PillButton>
          )}
          <PillButton variant="soft" tone="purple" onClick={() => setSetupOpen(true)}>
            <Sparkles size={15} />
            {activeRoutine ? 'New / Rebuild' : 'Create Routine'}
          </PillButton>
          <PillButton variant="outline" onClick={onBack} ariaLabel="Back to Today">
            <ArrowLeft size={16} />
            Back
          </PillButton>
        </div>
      }
      heroHeight={245}
    >
      {!activeRoutine || !schedule ? (
        <div className="space-y-4">
          <EmptyState
            tone="purple"
            icon={CalendarClock}
            title="Design your ideal daily routine"
            description="Describe your day in English or Hinglish, walk through the guided setup, or pick a ready template. Everything stays offline on your device."
            actionLabel="Describe my day"
            onAction={() => setSetupOpen(true)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BUILTIN_ROUTINE_TEMPLATES.map((tpl) => (
              <SoftCard key={tpl.id} className="space-y-2 border border-[var(--border)]">
                <div className="font-display font-bold text-[15px]">{tpl.name}</div>
                <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  {tpl.description}
                </p>
                <PillButton
                  variant="soft"
                  tone="purple"
                  onClick={() => {
                    const now = Date.now();
                    onSaveRoutine({
                      id: generateId(),
                      ...tpl.routine,
                      activities: tpl.routine.activities.map((a) => ({ ...a, id: generateId() })),
                      active: true,
                      createdAt: now,
                      updatedAt: now,
                    });
                    onNotify(`Activated "${tpl.name}"`);
                  }}
                >
                  Use template
                </PillButton>
              </SoftCard>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Sub-navigation */}
          <SegmentedPill
            tone="purple"
            value={tab}
            onChange={setTab}
            options={[
              { id: 'day', label: 'Today', icon: CalendarClock },
              { id: 'week', label: 'Week', icon: Layers },
              { id: 'insights', label: 'Insights', icon: Lightbulb },
              { id: 'designs', label: `My Designs (${routineDesigns.length})`, icon: ImageIcon },
            ]}
          />

          {/* ==================== TAB 1: TODAY / 24H TIMELINE ==================== */}
          {tab === 'day' && (
            <div className="space-y-4">
              {/* Live Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <SoftCard className="p-4 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
                    Current
                  </div>
                  <div className="text-[14px] font-bold truncate">
                    {liveStatus?.current ? liveStatus.current.title : 'Open / Free time'}
                  </div>
                  <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {liveStatus?.current
                      ? `Until ${formatTimeDisplay(liveStatus.current.endTime)}`
                      : `Sleep at ${formatTimeDisplay(schedule.sleepTime)}`}
                  </div>
                </SoftCard>

                <SoftCard className="p-4 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                    Next up
                  </div>
                  <div className="text-[14px] font-bold truncate">
                    {liveStatus?.next ? liveStatus.next.title : 'All done for day'}
                  </div>
                  <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {liveStatus?.next ? formatTimeDisplay(liveStatus.next.startTime) : '—'}
                  </div>
                </SoftCard>

                <SoftCard className="p-4 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--habits)' }}>
                    Progress
                  </div>
                  <div className="font-display text-[20px] font-bold tabular-nums">
                    {liveStatus?.completedCount ?? 0}/{liveStatus?.totalCount ?? 0}
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-raised)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${liveStatus?.progressPct ?? 0}%`, backgroundColor: 'var(--habits)' }}
                    />
                  </div>
                </SoftCard>

                <SoftCard className="p-4 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                    Study / Free
                  </div>
                  <div className="font-display text-[17px] font-bold tabular-nums">
                    {formatDurationCompact(schedule.plannedStudyMinutes)} / {formatDurationCompact(schedule.freeMinutes)}
                  </div>
                  <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    Sleep {formatDurationCompact(schedule.sleepMinutes)}
                  </div>
                </SoftCard>
              </div>

              {/* Conflict / Overload Warnings */}
              {(schedule.conflicts.length > 0 || schedule.unscheduled.length > 0) && (
                <SoftCard tinted="rose" className="space-y-1.5 border border-[var(--error)]/40">
                  <div className="flex items-center gap-2 text-[13px] font-bold" style={{ color: 'var(--error)' }}>
                    <AlertTriangle size={16} />
                    Schedule needs attention
                  </div>
                  {schedule.conflicts.map((c) => (
                    <p key={c.id} className="text-[12px]">• {c.message}</p>
                  ))}
                  {schedule.unscheduled.map((u) => (
                    <p key={u.activity.id} className="text-[12px]">• <strong>{u.activity.title}:</strong> {u.reason}</p>
                  ))}
                </SoftCard>
              )}

              {/* Missed Activity Recovery (calm, zero guilt) */}
              {selectedDayOfWeek === getDayOfWeekFromDate(todayStr) && liveStatus && liveStatus.missed.length > 0 && (
                <SoftCard tinted="amber" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold" style={{ color: 'var(--money)' }}>
                      Adapt your day
                    </div>
                    <p className="text-[13px] font-medium">
                      “{liveStatus.missed[0].title}” ({formatTimeDisplay(liveStatus.missed[0].startTime)}) passed. Move it later or skip it today?
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <PillButton
                      variant="soft"
                      tone="purple"
                      onClick={() => handleQuickShift(liveStatus.missed[0], 120)}
                    >
                      Move +2h
                    </PillButton>
                    <PillButton
                      variant="outline"
                      onClick={() => onSetActivityStatus(activeRoutine.id, liveStatus.missed[0].id, selectedDateStr, 'skipped')}
                    >
                      Skip today
                    </PillButton>
                  </div>
                </SoftCard>
              )}

              {/* Natural-Language Quick Modification Bar */}
              <SoftCard className="space-y-2.5 p-4">
                <form onSubmit={handleRunCommand} className="flex gap-2">
                  <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    placeholder='Quick edit: "Move evening study to 7 PM" or "Add 30 min walking at 6 AM"'
                    className="focus-ring flex-1 min-w-0 px-3.5 py-2.5 rounded-[14px] border border-[var(--border)] text-[13px]"
                    style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                  />
                  <PillButton type="submit" tone="purple" disabled={!commandInput.trim()}>
                    <Send size={14} />
                    Preview
                  </PillButton>
                </form>

                {commandPreview && (
                  <div
                    className="p-3.5 rounded-[14px] border border-[var(--border)] space-y-2 text-[13px]"
                    style={{ backgroundColor: 'var(--bg)' }}
                  >
                    <div className="font-bold">
                      {commandPreview.ok ? commandPreview.description : commandPreview.error}
                    </div>
                    {commandPreview.ok && commandPreview.changesSummary.map((line, i) => (
                      <div key={i} className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>• {line}</div>
                    ))}
                    <div className="flex gap-2 pt-1">
                      {commandPreview.ok && (
                        <PillButton
                          tone="purple"
                          onClick={() => {
                            onSaveRoutine(commandPreview.proposedRoutine);
                            setCommandPreview(null);
                            setCommandInput('');
                            onNotify('Routine updated');
                          }}
                        >
                          <Check size={14} /> Confirm change
                        </PillButton>
                      )}
                      <PillButton variant="outline" onClick={() => setCommandPreview(null)}>
                        Cancel
                      </PillButton>
                    </div>
                  </div>
                )}
              </SoftCard>

              {/* Toolbar: View Switcher + Quick Add + Task Import */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <SegmentedPill
                  tone="purple"
                  value={viewMode}
                  onChange={setViewMode}
                  options={[
                    { id: 'timeline', label: '24h Timeline' },
                    { id: 'agenda', label: 'Agenda' },
                  ]}
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <PillButton variant="soft" tone="purple" onClick={() => openAddActivity()}>
                    <Plus size={15} />
                    Quick Add
                  </PillButton>
                  {importableTasks.length > 0 && (
                    <select
                      aria-label="Import task into routine"
                      value=""
                      onChange={(e) => {
                        const tk = importableTasks.find((t) => t.id === e.target.value);
                        if (tk) openAddActivity(tk.time || '16:00', tk);
                      }}
                      className="focus-ring min-h-[42px] px-3 rounded-full border border-[var(--border)] text-[12px] font-semibold cursor-pointer"
                      style={{ backgroundColor: 'var(--surface)', color: 'var(--text-main)' }}
                    >
                      <option value="">Import task…</option>
                      {importableTasks.map((t) => (
                        <option key={t.id} value={t.id}>{t.title}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Complete 24-Hour Chronological Timeline */}
              <div className="space-y-2.5">
                {schedule.slots.map((slot) => {
                  if (slot.kind === 'free') {
                    if (viewMode === 'agenda') return null;
                    return (
                      <div
                        key={slot.id}
                        className="rounded-[16px] px-4 py-2.5 border border-dashed border-[var(--border-strong)] flex items-center justify-between gap-3 text-[12px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span className="tabular-nums font-semibold">
                          {formatTimeDisplay(slot.startTime)} – {formatTimeDisplay(slot.endTime)} · {slot.title} ({formatDurationCompact(slot.durationMinutes)})
                        </span>
                        <button
                          type="button"
                          onClick={() => openAddActivity(slot.startTime)}
                          className="focus-ring font-semibold cursor-pointer"
                          style={{ color: 'var(--accent)' }}
                        >
                          + Fill
                        </button>
                      </div>
                    );
                  }

                  if (slot.kind === 'buffer') {
                    return (
                      <div
                        key={slot.id}
                        className="rounded-[14px] px-4 py-2 flex items-center justify-between text-[12px]"
                        style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-secondary)' }}
                      >
                        <span>
                          {formatTimeDisplay(slot.startTime)} – {formatTimeDisplay(slot.endTime)} · {slot.title}
                        </span>
                        <span className="font-semibold tabular-nums">{slot.durationMinutes}m</span>
                      </div>
                    );
                  }

                  if (slot.kind === 'sleep') {
                    return (
                      <SoftCard key={slot.id} tinted="purple" className="p-4 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-[15px]">Sleep & Recovery</div>
                          <div className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatTimeDisplay(slot.startTime)} → {formatTimeDisplay(slot.endTime)} (overnight)
                          </div>
                        </div>
                        <span className="font-bold text-[13px] tabular-nums" style={{ color: 'var(--primary)' }}>
                          {formatDurationCompact(slot.durationMinutes)}
                        </span>
                      </SoftCard>
                    );
                  }

                  const act = slot.activity!;
                  const meta = CATEGORY_META[act.category];
                  const accent = isDarkTheme ? meta.darkColor : meta.color;
                  const tint = isDarkTheme ? meta.darkTint : meta.tint;
                  const status = getActivityStatusForDate(act, selectedDateStr);
                  const subj = act.subjectId ? subjectMap.get(act.subjectId) : undefined;
                  const hasConflict = Boolean(slot.conflictWithIds?.length);
                  const cycles = act.category === 'study' ? generateFocusCycles(act) : [];
                  const cyclesOpen = expandedCyclesId === act.id;

                  return (
                    <SoftCard
                      key={slot.id}
                      className={`p-4 border transition-opacity ${
                        hasConflict ? 'border-[var(--error)]' : 'border-[var(--border)]'
                      } ${status === 'skipped' ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className="w-1.5 self-stretch rounded-full shrink-0"
                          style={{ backgroundColor: hasConflict ? 'var(--error)' : accent }}
                          aria-hidden="true"
                        />

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`font-semibold text-[16px] ${
                                    status === 'completed' ? 'line-through opacity-75' : ''
                                  }`}
                                >
                                  {act.title}
                                </span>
                                <span
                                  className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                                  style={{ backgroundColor: tint, color: accent }}
                                >
                                  {meta.label}
                                </span>
                                {act.fixed && (
                                  <span
                                    className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
                                    style={{ backgroundColor: 'var(--notes-tint)', color: 'var(--notes)' }}
                                  >
                                    Fixed
                                  </span>
                                )}
                                {hasConflict && (
                                  <span className="text-[11px] font-bold" style={{ color: 'var(--error)' }}>
                                    Overlap
                                  </span>
                                )}
                              </div>
                              <div className="text-[12px] tabular-nums mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                {formatTimeDisplay(act.startTime)} – {formatTimeDisplay(act.endTime)} ({formatDurationCompact(act.durationMinutes)})
                                {subj ? ` · ${subj.name}` : ''}
                                {act.topic ? ` · ${act.topic}` : ''}
                                {act.reminderEnabled ? ' · Reminder on' : ''}
                              </div>
                              {viewMode === 'agenda' && act.objective && (
                                <p className="text-[12px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                                  Goal: {act.objective}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onSetActivityStatus(
                                    activeRoutine.id,
                                    act.id,
                                    selectedDateStr,
                                    status === 'completed' ? 'pending' : 'completed'
                                  )
                                }
                                aria-label={status === 'completed' ? 'Mark incomplete' : 'Mark complete'}
                                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer"
                                style={{
                                  backgroundColor: status === 'completed' ? 'var(--habits)' : 'transparent',
                                  borderColor: status === 'completed' ? 'var(--habits)' : 'var(--border-strong)',
                                  color: status === 'completed' ? '#FFFFFF' : 'var(--text-secondary)',
                                }}
                              >
                                <Check size={16} strokeWidth={2.5} />
                              </button>
                            </div>
                          </div>

                          {/* Action row */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {act.category === 'study' && (
                              <button
                                type="button"
                                onClick={() => onStartFocusForActivity(act)}
                                className="focus-ring motion-press min-h-[34px] px-3 rounded-full text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
                              >
                                <Play size={12} fill="currentColor" /> Start Focus
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleQuickShift(act, -15)}
                              className="focus-ring px-2.5 min-h-[32px] rounded-full text-[11px] font-semibold cursor-pointer"
                              style={{ backgroundColor: 'var(--surface-raised)' }}
                            >
                              -15m
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickShift(act, 15)}
                              className="focus-ring px-2.5 min-h-[32px] rounded-full text-[11px] font-semibold cursor-pointer"
                              style={{ backgroundColor: 'var(--surface-raised)' }}
                            >
                              +15m
                            </button>
                            <button
                              type="button"
                              onClick={() => onSetActivityStatus(activeRoutine.id, act.id, selectedDateStr, 'skipped')}
                              className="focus-ring px-2.5 min-h-[32px] rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-secondary)' }}
                            >
                              <SkipForward size={12} /> Skip
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditActivity(act)}
                              aria-label={`Edit ${act.title}`}
                              className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateActivity(act)}
                              aria-label={`Duplicate ${act.title}`}
                              className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteActivity(act.id)}
                              aria-label={`Delete ${act.title}`}
                              className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                              style={{ color: 'var(--notes)' }}
                            >
                              <Trash2 size={13} />
                            </button>

                            {cycles.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedCyclesId(cyclesOpen ? null : act.id)}
                                className="focus-ring ml-auto text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                style={{ color: 'var(--accent)' }}
                              >
                                {act.focusMethod || '50/15'} ({cycles.filter((c) => c.kind === 'focus').length} blocks)
                                {cyclesOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                              </button>
                            )}
                          </div>

                          {cyclesOpen && (
                            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--border)]">
                              {cycles.map((c, ci) => (
                                <span
                                  key={ci}
                                  className="text-[11px] px-2.5 py-1 rounded-full tabular-nums font-semibold"
                                  style={{
                                    backgroundColor: c.kind === 'focus' ? 'var(--primary-tint)' : 'var(--habits-tint)',
                                    color: c.kind === 'focus' ? 'var(--primary)' : 'var(--habits)',
                                  }}
                                >
                                  {c.kind === 'focus' ? 'Focus' : 'Break'} {formatTimeDisplay(c.startTime)}–{formatTimeDisplay(c.endTime)} ({c.durationMinutes}m)
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </SoftCard>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== TAB 2: WEEKLY ROUTINE SYSTEM ==================== */}
          {tab === 'week' && (
            <div className="space-y-4">
              <div className="grid grid-cols-7 gap-1.5">
                {DAY_SHORT_LABELS.map((lbl, dow) => {
                  const s = buildRoutineSchedule(activeRoutine, dow);
                  const active = selectedDayOfWeek === dow;
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setSelectedDayOfWeek(dow)}
                      className="focus-ring rounded-[16px] py-2.5 px-1 flex flex-col items-center gap-1 border cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                        color: active ? 'var(--on-primary)' : 'var(--text-main)',
                        borderColor: active ? 'var(--primary)' : 'var(--border)',
                      }}
                    >
                      <span className="text-[11px] font-semibold opacity-80">{lbl}</span>
                      <span className="font-display text-[15px] font-bold tabular-nums">{s.activities.length}</span>
                      <span className="text-[10px] opacity-80 tabular-nums">{formatDurationCompact(s.plannedStudyMinutes)}</span>
                    </button>
                  );
                })}
              </div>

              <SoftCard className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="font-display font-bold text-[16px]">
                      Copy {DAY_FULL_LABELS[selectedDayOfWeek]}’s schedule to other days
                    </h3>
                    <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      Independent weekly schedules — changing one day won’t break other days.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {DAY_SHORT_LABELS.map((lbl, dow) => {
                    if (dow === selectedDayOfWeek) return null;
                    const picked = copyTargets.includes(dow);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() =>
                          setCopyTargets((prev) =>
                            prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow]
                          )
                        }
                        className="focus-ring px-3 py-1.5 rounded-full text-[12px] font-semibold border cursor-pointer"
                        style={{
                          backgroundColor: picked ? 'var(--primary)' : 'var(--surface-raised)',
                          color: picked ? 'var(--on-primary)' : 'var(--text-main)',
                          borderColor: picked ? 'var(--primary)' : 'var(--border)',
                        }}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
                <PillButton
                  tone="purple"
                  disabled={copyTargets.length === 0}
                  onClick={() => {
                    const updated = copyDayActivities(activeRoutine, selectedDayOfWeek, copyTargets);
                    onSaveRoutine(updated);
                    onNotify(`Copied ${DAY_FULL_LABELS[selectedDayOfWeek]} to ${copyTargets.length} day(s)`);
                    setCopyTargets([]);
                  }}
                >
                  <Copy size={14} />
                  Copy to selected days
                </PillButton>
              </SoftCard>

              <SoftCard className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-[16px]">
                    {DAY_FULL_LABELS[selectedDayOfWeek]} overview ({schedule.activities.length} blocks)
                  </h3>
                  <PillButton variant="soft" tone="purple" onClick={() => setTab('day')}>
                    Open timeline
                  </PillButton>
                </div>
                <div className="divide-y divide-[var(--border)]">
                  {schedule.activities.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-semibold truncate">{a.title}</span>
                      <span className="text-[12px] tabular-nums shrink-0" style={{ color: 'var(--text-secondary)' }}>
                        {formatTimeDisplay(a.startTime)} – {formatTimeDisplay(a.endTime)}
                      </span>
                    </div>
                  ))}
                </div>
              </SoftCard>
            </div>
          )}

          {/* ==================== TAB 3: INSIGHTS & PRIORITY ORDER ==================== */}
          {tab === 'insights' && (
            <div className="space-y-4">
              <SoftCard tinted="purple" className="space-y-2.5">
                <div className="flex items-center gap-2 text-[13px] font-bold" style={{ color: 'var(--primary)' }}>
                  <Lightbulb size={16} />
                  Real-data routine insights (deterministic, zero fake scores)
                </div>
                <ul className="space-y-2 text-[13px]">
                  {insights.map((msg, i) => (
                    <li key={i}>• {msg}</li>
                  ))}
                </ul>
              </SoftCard>

              <SoftCard className="space-y-3">
                <h3 className="font-display font-bold text-[16px]">Scheduling Priority Order</h3>
                <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  Higher items take precedence when resolving overlaps or organizing flexible activities.
                </p>
                <div className="space-y-1.5">
                  {(activeRoutine.priorityOrder.length > 0 ? activeRoutine.priorityOrder : DEFAULT_PRIORITY_ORDER).map(
                    (cat, idx, arr) => (
                      <div
                        key={cat}
                        className="px-3.5 py-2 rounded-[12px] flex items-center justify-between text-[13px] font-semibold"
                        style={{ backgroundColor: 'var(--surface-raised)' }}
                      >
                        <span>
                          {idx + 1}. {CATEGORY_META[cat].label}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMovePriority(idx, -1)}
                            className="focus-ring w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-30 cursor-pointer"
                            aria-label={`Move ${cat} up`}
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === arr.length - 1}
                            onClick={() => handleMovePriority(idx, 1)}
                            className="focus-ring w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-30 cursor-pointer"
                            aria-label={`Move ${cat} down`}
                          >
                            <ArrowDown size={14} />
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              </SoftCard>
            </div>
          )}

          {/* ==================== TAB 4: MY ROUTINE DESIGNS ==================== */}
          {tab === 'designs' && (
            <div className="space-y-4">
              {routineDesigns.length === 0 ? (
                <EmptyState
                  tone="purple"
                  icon={ImageIcon}
                  title="No saved routine designs yet"
                  description="Preview your routine as a full-resolution Dark Purple or Clean Light timetable poster and save it here anytime."
                  actionLabel="Generate preview"
                  onAction={() => setImageModalOpen(true)}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {routineDesigns
                    .slice()
                    .sort((a, b) => b.createdAt - a.createdAt)
                    .map((d) => (
                      <SoftCard key={d.id} className="p-3 space-y-2.5 flex flex-col">
                        <button
                          type="button"
                          onClick={() => setFullscreenDesign(d)}
                          className="focus-ring rounded-[14px] overflow-hidden border border-[var(--border)] bg-[var(--bg)] cursor-pointer"
                        >
                          <img
                            src={d.dataUrl}
                            alt={`${d.routineTitle} ${d.dayLabel}`}
                            className="w-full h-56 object-cover object-top"
                          />
                        </button>
                        <div className="px-1 space-y-0.5">
                          <div className="font-semibold text-[14px] truncate">{d.routineTitle}</div>
                          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {d.dayLabel} · {d.layout} · {d.theme} · {d.activityCount} blocks
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 px-1 mt-auto">
                          <button
                            type="button"
                            onClick={() => {
                              downloadRoutineImage(d.dataUrl, `arthovate-${d.date}-${d.layout}-${d.theme}.png`);
                              onNotify('Downloaded saved design');
                            }}
                            className="focus-ring px-3 min-h-[34px] rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
                          >
                            <Download size={12} /> Save PNG
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const st = await shareRoutineImage(d.dataUrl, `arthovate-${d.date}.png`, d.routineTitle);
                              if (st === 'unsupported') onNotify('Sharing not supported here — use Save PNG.');
                            }}
                            aria-label="Share design"
                            className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                          >
                            <Share2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setImageModalOpen(true)}
                            aria-label="Regenerate from current routine"
                            title="Regenerate"
                            className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                          >
                            <RefreshCw size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteDesign(d.id)}
                            aria-label="Delete saved design"
                            className="focus-ring ml-auto w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                            style={{ color: 'var(--notes)' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </SoftCard>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== MODALS ==================== */}
      <RoutineSetupModal
        open={setupOpen}
        subjects={subjects}
        existingRoutine={activeRoutine}
        onClose={() => setSetupOpen(false)}
        onSaveRoutine={(r) => {
          onSaveRoutine(r);
          onNotify(`Saved routine "${r.name}"`);
        }}
      />

      {activeRoutine && schedule && (
        <RoutineImageModal
          open={imageModalOpen}
          routine={activeRoutine}
          schedule={schedule}
          dateStr={selectedDateStr}
          subjects={subjects}
          existingDesigns={routineDesigns}
          defaultTheme={(isDarkTheme ? 'dark' : 'light') as RoutineImageTheme}
          onClose={() => setImageModalOpen(false)}
          onSaveDesign={onSaveDesign}
          onNotify={onNotify}
        />
      )}

      {/* Fullscreen saved design viewer */}
      {fullscreenDesign && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between text-white pb-3">
            <span className="font-semibold text-sm">
              {fullscreenDesign.routineTitle} · {fullscreenDesign.dayLabel}
            </span>
            <button
              type="button"
              onClick={() => setFullscreenDesign(null)}
              aria-label="Close fullscreen viewer"
              className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto flex justify-center">
            <img
              src={fullscreenDesign.dataUrl}
              alt={fullscreenDesign.routineTitle}
              className="max-w-full w-[560px] h-auto rounded-[16px]"
            />
          </div>
        </div>
      )}

      {/* Activity Editor Modal */}
      {editorOpen && activeRoutine && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4 motion-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Edit routine activity"
        >
          <form
            onSubmit={handleSaveActivityForm}
            className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--border)] p-5 space-y-4 motion-modal-panel"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[18px] font-bold">
                {editingActivity ? 'Edit Activity' : 'Add Routine Activity'}
              </h3>
              <button type="button" onClick={() => setEditorOpen(false)} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <input
              type="text"
              required
              value={actTitle}
              onChange={(e) => setActTitle(e.target.value)}
              placeholder="Activity name"
              className="focus-ring w-full px-3.5 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px] font-semibold"
              style={{ backgroundColor: 'var(--surface-raised)' }}
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <label className="text-[11px] space-y-1 block">Category
                <select value={actCategory} onChange={(e) => setActCategory(e.target.value as RoutineCategory)} className="focus-ring w-full px-2.5 py-2 rounded-[10px] border border-[var(--border)] text-[13px]" style={{ backgroundColor: 'var(--surface-raised)' }}>
                  {Object.entries(CATEGORY_META).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] space-y-1 block">Start
                <input type="time" value={actStart} onChange={(e) => setActStart(e.target.value)} className="focus-ring w-full px-2.5 py-2 rounded-[10px] border border-[var(--border)] text-[13px]" style={{ backgroundColor: 'var(--surface-raised)' }} />
              </label>
              <label className="text-[11px] space-y-1 block">End
                <input type="time" value={actEnd} onChange={(e) => setActEnd(e.target.value)} className="focus-ring w-full px-2.5 py-2 rounded-[10px] border border-[var(--border)] text-[13px]" style={{ backgroundColor: 'var(--surface-raised)' }} />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[13px]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={actFixed} onChange={(e) => setActFixed(e.target.checked)} className="accent-[var(--primary)]" />
                Fixed commitment
              </label>
              <label className="inline-flex items-center gap-2">
                Priority
                <select value={actPriority} onChange={(e) => setActPriority(Number(e.target.value) as 1 | 2 | 3)} className="focus-ring px-2.5 py-1 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface-raised)' }}>
                  <option value={1}>High (P1)</option>
                  <option value={2}>Medium (P2)</option>
                  <option value={3}>Low (P3)</option>
                </select>
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Repeat days</div>
              <div className="flex flex-wrap gap-1.5">
                {DAY_SHORT_LABELS.map((lbl, dow) => {
                  const on = actDays.includes(dow);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() =>
                        setActDays((prev) =>
                          prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow]
                        )
                      }
                      className="focus-ring px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer border"
                      style={{
                        backgroundColor: on ? 'var(--primary)' : 'var(--surface-raised)',
                        color: on ? 'var(--on-primary)' : 'var(--text-secondary)',
                        borderColor: on ? 'var(--primary)' : 'var(--border)',
                      }}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <label className="text-[11px] space-y-1 block">Prep buffer (m)
                <input type="number" min={0} max={90} value={actPrep} onChange={(e) => setActPrep(Number(e.target.value) || 0)} className="focus-ring w-full px-2.5 py-2 rounded-[10px] border border-[var(--border)] text-[13px]" style={{ backgroundColor: 'var(--surface-raised)' }} />
              </label>
              <label className="text-[11px] space-y-1 block">Travel buffer (m)
                <input type="number" min={0} max={120} value={actTravel} onChange={(e) => setActTravel(Number(e.target.value) || 0)} className="focus-ring w-full px-2.5 py-2 rounded-[10px] border border-[var(--border)] text-[13px]" style={{ backgroundColor: 'var(--surface-raised)' }} />
              </label>
              <label className="text-[11px] space-y-1 block">Link Habit (optional)
                <select value={actLinkedHabitId} onChange={(e) => setActLinkedHabitId(e.target.value)} className="focus-ring w-full px-2.5 py-2 rounded-[10px] border border-[var(--border)] text-[13px]" style={{ backgroundColor: 'var(--surface-raised)' }}>
                  <option value="">None</option>
                  {habits.filter((h) => !h.archived).map((h) => (
                    <option key={h.id} value={h.id}>{h.title}</option>
                  ))}
                </select>
              </label>
            </div>

            {actCategory === 'study' && (
              <div className="space-y-2.5 p-3.5 rounded-[14px] border border-[var(--border)]" style={{ backgroundColor: 'var(--bg)' }}>
                <div className="text-[12px] font-bold" style={{ color: 'var(--primary)' }}>Study & Focus Engine</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <select value={actSubjectId} onChange={(e) => setActSubjectId(e.target.value)} className="focus-ring px-2.5 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface)' }}>
                    <option value="">No subject</option>
                    {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <select value={actFocusMethod} onChange={(e) => setActFocusMethod(e.target.value as RoutineFocusMethod)} className="focus-ring px-2.5 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface)' }}>
                    <option value="25/5">Pomodoro 25/5</option>
                    <option value="50/15">Deep 50/15</option>
                    <option value="custom">Custom cycle</option>
                    <option value="stopwatch">Stopwatch</option>
                  </select>
                </div>
                {actFocusMethod === 'custom' && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] block">Focus (m)<input type="number" min={5} max={180} value={actCustomFocus} onChange={(e) => setActCustomFocus(Number(e.target.value) || 25)} className="focus-ring w-full px-2 py-1.5 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface)' }} /></label>
                    <label className="text-[11px] block">Break (m)<input type="number" min={2} max={45} value={actCustomBreak} onChange={(e) => setActCustomBreak(Number(e.target.value) || 5)} className="focus-ring w-full px-2 py-1.5 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface)' }} /></label>
                  </div>
                )}
                <input type="text" value={actTopic} onChange={(e) => setActTopic(e.target.value)} placeholder="Topic (optional)" className="focus-ring w-full px-3 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface)' }} />
                <input type="text" value={actObjective} onChange={(e) => setActObjective(e.target.value)} placeholder="Objective (optional)" className="focus-ring w-full px-3 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface)' }} />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={actRemEnabled} onChange={(e) => setActRemEnabled(e.target.checked)} className="accent-[var(--primary)]" />
                <Bell size={14} /> Reminder
              </label>
              {actRemEnabled && (
                <input type="time" value={actRemTime} onChange={(e) => setActRemTime(e.target.value)} className="focus-ring px-2.5 py-1 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface-raised)' }} />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <PillButton variant="outline" onClick={() => setEditorOpen(false)}>Cancel</PillButton>
              <PillButton type="submit" tone="purple">
                <CheckCircle2 size={15} />
                {editingActivity ? 'Save Changes' : 'Add Activity'}
              </PillButton>
            </div>
          </form>
        </div>
      )}
    </CurvedHeader>
  );
}
