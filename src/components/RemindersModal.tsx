import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
  CalendarDays,
  Target,
  AlertTriangle,
} from 'lucide-react';
import type {
  Habit,
  Reminder,
  ReminderPriority,
  ReminderRepeat,
  Subject,
  Task,
} from '../types';
import { createId, formatTime12h, getTodayStr } from '../utils';
import {
  buildCustomSnoozeTimeMs,
  categorizeReminders,
  formatReminderRepeatLabel,
  getLinkedModuleReminders,
  getNotificationPermissionState,
  getReminderPriority,
  getReminderStatus,
  type ReminderCenterTab,
} from '../reminderEngine';

interface RemindersModalProps {
  open: boolean;
  onClose: () => void;
  reminders: Reminder[];
  subjects: Subject[];
  tasks?: Task[];
  habits?: Habit[];
  notificationsEnabled?: boolean;
  onEnableNotifications?: () => void;
  onSaveReminder: (reminder: Reminder) => void;
  onUpdateReminder?: (id: string, patch: Partial<Reminder>) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onSnoozeReminder: (id: string, minutes: number, targetMs?: number) => void;
  onCompleteReminder?: (id: string, status: 'completed' | 'dismissed') => void;
  onRestoreReminder?: (id: string) => void;
  onStartFocusFromReminder: (reminder: Reminder) => void;
  onPreviewReminder?: (reminder: Reminder) => void;
  onOpenHabits?: () => void;
  onOpenPlanner?: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const PRIORITY_STYLE: Record<ReminderPriority, { label: string; color: string; bg: string }> = {
  high: { label: 'High', color: 'var(--error)', bg: 'var(--error-soft)' },
  normal: { label: 'Normal', color: 'var(--primary)', bg: 'var(--primary-soft)' },
  low: { label: 'Low', color: 'var(--text-secondary)', bg: 'var(--surface-raised)' },
};

export const RemindersModal: React.FC<RemindersModalProps> = ({
  open,
  onClose,
  reminders,
  subjects,
  tasks = [],
  habits = [],
  notificationsEnabled = false,
  onEnableNotifications,
  onSaveReminder,
  onUpdateReminder,
  onToggleReminder,
  onDeleteReminder,
  onSnoozeReminder,
  onCompleteReminder,
  onRestoreReminder,
  onStartFocusFromReminder,
  onPreviewReminder,
  onOpenHabits,
  onOpenPlanner,
}) => {
  const [tab, setTab] = useState<ReminderCenterTab>('today');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [snoozePickerId, setSnoozePickerId] = useState<string | null>(null);
  const [customSnoozeTime, setCustomSnoozeTime] = useState('18:30');
  const [permState, setPermState] = useState<'granted' | 'denied' | 'default' | 'unsupported'>(() =>
    getNotificationPermissionState()
  );

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayStr());
  const [time, setTime] = useState('18:00');
  const [repeat, setRepeat] = useState<ReminderRepeat>('daily');
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [priority, setPriority] = useState<ReminderPriority>('normal');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [subjectId, setSubjectId] = useState<string>('');
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');
  const [linkedHabitId, setLinkedHabitId] = useState<string>('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setPermState(getNotificationPermissionState());
    }
  }, [open]);

  const todayStr = getTodayStr();
  const buckets = useMemo(
    () => categorizeReminders(reminders, todayStr, search, habits),
    [reminders, todayStr, search, habits]
  );

  const linkedModuleItems = useMemo(
    () => getLinkedModuleReminders(habits, tasks, todayStr),
    [habits, tasks, todayStr]
  );

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const habitMap = useMemo(() => new Map(habits.map((h) => [h.id, h])), [habits]);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setDate(getTodayStr());
    setTime('18:00');
    setRepeat('daily');
    setDays([1, 3, 5]);
    setPriority('normal');
    setFocusMinutes(25);
    setSubjectId('');
    setLinkedTaskId('');
    setLinkedHabitId('');
    setError('');
  };

  const openCreate = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (r: Reminder) => {
    setEditingId(r.id);
    setTitle(r.title);
    setDescription(r.description ?? '');
    setDate(r.date ?? getTodayStr());
    setTime(r.time);
    setRepeat(r.repeat);
    setDays(r.days && r.days.length > 0 ? r.days : [1, 3, 5]);
    setPriority(getReminderPriority(r));
    setFocusMinutes(r.focusMinutes ?? 25);
    setSubjectId(r.subjectId ?? '');
    setLinkedTaskId(r.linkedTaskId ?? '');
    setLinkedHabitId(r.linkedHabitId ?? '');
    setError('');
    setFormOpen(true);
  };

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)));
  };

  const handleRequestPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await Notification.requestPermission();
      setPermState(res);
      if (res === 'granted' && onEnableNotifications) onEnableNotifications();
    } catch {
      setPermState(getNotificationPermissionState());
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Enter a reminder title.');
      return;
    }
    if (repeat === 'custom' && days.length === 0) {
      setError('Select at least one weekday.');
      return;
    }
    setError('');

    const payload: Partial<Reminder> = {
      title: trimmed,
      description: description.trim() || undefined,
      date: repeat === 'none' ? date : undefined,
      time,
      repeat,
      days: repeat === 'custom' ? days : undefined,
      priority,
      focusMinutes: Math.max(1, Math.min(180, focusMinutes)),
      subjectId: subjectId || undefined,
      linkedTaskId: linkedTaskId || undefined,
      linkedHabitId: linkedHabitId || undefined,
      snoozedUntil: null,
      status: 'active',
    };

    if (editingId && onUpdateReminder) {
      onUpdateReminder(editingId, payload);
    } else {
      onSaveReminder({
        id: createId('rem'),
        title: trimmed,
        description: payload.description,
        date: payload.date,
        time,
        repeat,
        days: payload.days,
        priority,
        status: 'active',
        enabled: true,
        focusMinutes: payload.focusMinutes,
        subjectId: payload.subjectId,
        linkedTaskId: payload.linkedTaskId,
        linkedHabitId: payload.linkedHabitId,
        snoozedUntil: null,
        snoozeCount: 0,
        createdAt: Date.now(),
      });
    }

    resetForm();
    setFormOpen(false);
  };

  const visibleList = buckets[tab];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm motion-modal-backdrop"
      style={{ backgroundColor: 'var(--scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Reminder center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden rounded-t-[24px] sm:rounded-[20px] border border-[var(--border-strong)] motion-sheet-panel sm:motion-modal-panel"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 border-b border-[var(--border)]">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--accent)' }}
            >
              <Bell className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[var(--text-main)] leading-tight truncate">
                Reminder center
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                In-app study alerts while Arthovate is open
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => (formOpen ? (resetForm(), setFormOpen(false)) : openCreate())}
              className="btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5 cursor-pointer focus-ring motion-press"
            >
              {formOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{formOpen ? 'Cancel' : 'New'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reminders"
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] cursor-pointer focus-ring motion-press"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Honest notification permission status banner */}
          {permState === 'denied' && (
            <div
              className="rounded-2xl px-3.5 py-2.5 border flex items-start gap-2.5 text-xs"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--money) 12%, var(--surface))',
                borderColor: 'var(--money)',
                color: 'var(--text-main)',
              }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--money)' }} />
              <p className="leading-snug">
                Browser notifications are blocked in your browser settings. In-app reminders still trigger while Arthovate is open.
              </p>
            </div>
          )}
          {permState === 'default' && !notificationsEnabled && (
            <div className="rounded-2xl px-3.5 py-2.5 border border-[var(--border)] bg-[var(--surface-raised)] flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--text-secondary)]">
                Allow browser notifications for alerts while another tab is active.
              </span>
              <button
                type="button"
                onClick={handleRequestPermission}
                className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-[var(--primary-soft)] text-[var(--primary)] shrink-0 cursor-pointer focus-ring"
              >
                Enable
              </button>
            </div>
          )}
          {permState === 'unsupported' && (
            <div className="rounded-2xl px-3.5 py-2.5 border border-[var(--border)] bg-[var(--surface-raised)] text-[11px] text-[var(--text-secondary)] leading-relaxed">
              This runtime does not expose browser notifications. Full-screen study alerts appear inside Arthovate while the app is open; background or lock-screen alarms require a native Android notification plugin.
            </div>
          )}
          <div className="rounded-[14px] px-3.5 py-2 border border-[var(--border)] bg-[var(--surface-raised)]/60 text-[11px] text-[var(--text-secondary)] leading-snug">
            <strong className="text-[var(--text-main)] font-semibold">How alerts work:</strong>{' '}
            When a reminder is due while Arthovate is open, a full-screen study reminder overlay appears with Start Focus, Snooze, Reschedule, and Dismiss. Closed-app or lock-screen wake-ups are not yet enabled in this web build.
          </div>

          {/* Create / Edit form */}
          {formOpen && (
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl p-4 bg-[var(--surface-raised)] border border-[var(--border-strong)] space-y-3"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {editingId ? 'Edit reminder' : 'New reminder'}
              </p>

              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Reminder title (e.g. Organic chemistry review)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--text-main)] focus-ring"
              />
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description or note"
                maxLength={180}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
              />
              {error && <p className="text-xs text-[var(--error)]">{error}</p>}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">Time</span>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] tabular-nums focus-ring"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">Repeat</span>
                  <select
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value as ReminderRepeat)}
                    className="mt-1 w-full px-2 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
                  >
                    <option value="none">One-time</option>
                    <option value="daily">Daily</option>
                    <option value="weekdays">Weekdays</option>
                    <option value="custom">Selected days</option>
                  </select>
                </label>

                <label className="block col-span-2 sm:col-span-1">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">Priority</span>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ReminderPriority)}
                    className="mt-1 w-full px-2 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
                  >
                    <option value="high">High</option>
                    <option value="normal">Normal</option>
                    <option value="low">Low</option>
                  </select>
                </label>
              </div>

              {repeat === 'none' && (
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">Date</span>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
                  />
                </label>
              )}

              {repeat === 'custom' && (
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((lbl, idx) => {
                    const active = days.includes(idx);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => toggleDay(idx)}
                        className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                          borderColor: active ? 'var(--primary)' : 'var(--border)',
                          color: active ? '#FFFFFF' : 'var(--text-secondary)',
                        }}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">Subject (optional)</span>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
                  >
                    <option value="">None</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">Focus session (min)</span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={focusMinutes}
                    onChange={(e) => setFocusMinutes(Number(e.target.value) || 25)}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] tabular-nums focus-ring"
                  />
                </label>
              </div>

              {/* Optional links to existing Task or Habit (never duplicates them) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">Link task (optional)</span>
                  <select
                    value={linkedTaskId}
                    onChange={(e) => setLinkedTaskId(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
                  >
                    <option value="">No linked task</option>
                    {tasks.filter((t) => !t.done).slice(0, 30).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">Link habit (optional)</span>
                  <select
                    value={linkedHabitId}
                    onChange={(e) => setLinkedHabitId(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
                  >
                    <option value="">No linked habit</option>
                    {habits.filter((h) => !h.archived).map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setFormOpen(false);
                  }}
                  className="btn-secondary px-4 py-2 text-xs font-semibold cursor-pointer focus-ring"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary px-4 py-2 text-xs cursor-pointer focus-ring">
                  {editingId ? 'Save changes' : 'Create reminder'}
                </button>
              </div>
            </form>
          )}

          {/* Filter tabs & search */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[var(--surface-raised)] border border-[var(--border)]">
              {(
                [
                  { id: 'today', label: `Today (${buckets.today.length})` },
                  { id: 'upcoming', label: `Upcoming (${buckets.upcoming.length})` },
                  { id: 'completed', label: `Done (${buckets.completed.length})` },
                  { id: 'disabled', label: `Off (${buckets.disabled.length})` },
                ] as const
              ).map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className="focus-ring py-1.5 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer truncate"
                    style={{
                      backgroundColor: active ? 'var(--surface)' : 'transparent',
                      color: active ? 'var(--primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search reminders..."
                aria-label="Search reminders"
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
              />
            </div>
          </div>

          {/* Reminder rows */}
          {visibleList.length === 0 ? (
            <div className="text-center py-7 px-4 rounded-2xl border border-dashed border-[var(--border)]">
              {tab === 'disabled' ? (
                <BellOff className="w-7 h-7 mx-auto text-[var(--text-secondary)] opacity-60 mb-2" />
              ) : (
                <Bell className="w-7 h-7 mx-auto text-[var(--text-secondary)] opacity-60 mb-2" />
              )}
              <p className="text-sm font-semibold text-[var(--text-main)]">
                {search.trim() ? 'No matching reminders' : `No ${tab} reminders`}
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {tab === 'today'
                  ? 'Tap New above to create a gentle study cue.'
                  : 'Reminders automatically organize here based on status and schedule.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleList.map((r) => {
                const subj = r.subjectId ? subjectMap.get(r.subjectId) : undefined;
                const linkedTask = r.linkedTaskId ? taskMap.get(r.linkedTaskId) : undefined;
                const linkedHabit = r.linkedHabitId ? habitMap.get(r.linkedHabitId) : undefined;
                const missingTask = Boolean(r.linkedTaskId && !linkedTask);
                const missingHabit = Boolean(r.linkedHabitId && !linkedHabit);
                const prio = PRIORITY_STYLE[getReminderPriority(r)];
                const status = getReminderStatus(r);
                const snoozedActive = r.snoozedUntil && r.snoozedUntil > Date.now();
                const isDoneTab = status === 'completed' || status === 'dismissed';

                return (
                  <div
                    key={r.id}
                    className={`rounded-2xl p-3.5 border transition ${
                      r.enabled && !isDoneTab
                        ? 'bg-[var(--surface)] border-[var(--border)]'
                        : 'bg-[var(--surface-raised)]/60 border-[var(--border)] opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-base font-bold tabular-nums text-[var(--text-main)]">
                            {formatTime12h(r.time)}
                          </span>
                          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                            {formatReminderRepeatLabel(r)}
                            {r.focusMinutes ? ` · ${r.focusMinutes}m` : ''}
                          </span>
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                            style={{ backgroundColor: prio.bg, color: prio.color }}
                          >
                            {prio.label}
                          </span>
                          {isDoneTab && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--habits-tint)] text-[var(--habits)] capitalize">
                              {status}
                            </span>
                          )}
                        </div>

                        <p className={`text-sm font-semibold text-[var(--text-main)] mt-0.5 truncate ${isDoneTab ? 'line-through opacity-75' : ''}`}>
                          {r.title}
                        </p>
                        {r.description && (
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                            {r.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-1 text-[11px]">
                          {subj && <span className="font-medium" style={{ color: subj.accentColor }}>{subj.name}</span>}
                          {linkedTask && <span className="text-[var(--text-secondary)]">Task: {linkedTask.title}</span>}
                          {linkedHabit && <span className="text-[var(--habits)]">Habit: {linkedHabit.title}</span>}
                          {(missingTask || missingHabit) && (
                            <span className="text-[var(--text-secondary)] italic">Linked item removed</span>
                          )}
                          {snoozedActive && (
                            <span className="font-medium text-[var(--accent)] tabular-nums">
                              Snoozed until{' '}
                              {new Date(r.snoozedUntil!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                      </div>

                      {!isDoneTab && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={r.enabled}
                          aria-label={r.enabled ? `Disable ${r.title}` : `Enable ${r.title}`}
                          onClick={() => onToggleReminder(r.id)}
                          className={`w-10 h-5.5 rounded-full transition-colors relative shrink-0 cursor-pointer focus-ring ${
                            r.enabled ? 'bg-[var(--primary)]' : 'bg-[var(--border-strong)]'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full transition-transform ${
                              r.enabled ? 'translate-x-4.5 bg-[var(--on-primary)]' : 'translate-x-0 bg-white'
                            }`}
                          />
                        </button>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-2.5 border-t border-[var(--border)]/70">
                      {!isDoneTab ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onStartFocusFromReminder(r)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full text-xs font-semibold cursor-pointer focus-ring motion-press"
                            style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--accent)' }}
                          >
                            <Play className="w-3 h-3" />
                            Focus
                          </button>

                          <button
                            type="button"
                            onClick={() => setSnoozePickerId(snoozePickerId === r.id ? null : r.id)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full text-xs font-medium text-[var(--text-secondary)] bg-[var(--surface-raised)] hover:text-[var(--text-main)] cursor-pointer focus-ring motion-press"
                          >
                            <Clock className="w-3 h-3" />
                            Snooze
                          </button>

                          {onCompleteReminder && (
                            <button
                              type="button"
                              onClick={() => onCompleteReminder(r.id, 'completed')}
                              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full text-xs font-medium text-[var(--habits)] bg-[var(--habits-tint)] cursor-pointer focus-ring motion-press"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Done
                            </button>
                          )}

                          {onPreviewReminder && (
                            <button
                              type="button"
                              onClick={() => onPreviewReminder(r)}
                              aria-label={`Preview study alert for ${r.title}`}
                              title="Preview alert screen"
                              className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[var(--accent)] hover:bg-[var(--primary-tint)] cursor-pointer focus-ring motion-press"
                            >
                              <BellRing className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            aria-label={`Edit ${r.title}`}
                            className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] cursor-pointer focus-ring motion-press"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        onRestoreReminder && (
                          <button
                            type="button"
                            onClick={() => onRestoreReminder(r.id)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full text-xs font-semibold bg-[var(--surface-raised)] text-[var(--text-main)] cursor-pointer focus-ring motion-press"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restore
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteReminder(r.id)}
                        aria-label={`Delete ${r.title}`}
                        className="ml-auto inline-flex items-center justify-center w-9 h-9 rounded-full text-[var(--text-secondary)] hover:text-[var(--error)] hover:bg-[var(--error-soft)] cursor-pointer focus-ring motion-press"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Snooze options drawer (5m / 10m / 30m / custom time) */}
                    {snoozePickerId === r.id && !isDoneTab && (
                      <div className="mt-2.5 pt-2.5 border-t border-[var(--border)]/60 flex flex-wrap items-center gap-1.5">
                        {[5, 10, 30].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              onSnoozeReminder(r.id, m);
                              setSnoozePickerId(null);
                            }}
                            className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--primary-soft)] text-[var(--primary)] cursor-pointer focus-ring"
                          >
                            +{m}m
                          </button>
                        ))}
                        <input
                          type="time"
                          aria-label="Custom snooze time"
                          value={customSnoozeTime}
                          onChange={(e) => setCustomSnoozeTime(e.target.value)}
                          className="px-2 py-1 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[11px] tabular-nums focus-ring"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const target = buildCustomSnoozeTimeMs(Date.now(), customSnoozeTime);
                            if (target) onSnoozeReminder(r.id, 10, target);
                            setSnoozePickerId(null);
                          }}
                          className="px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[var(--border-strong)] cursor-pointer focus-ring"
                        >
                          Set
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Read-only unified summaries of active Habit & Planner reminders today */}
          {tab === 'today' && linkedModuleItems.length > 0 && (
            <div className="pt-2 space-y-2 border-t border-[var(--border)]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                From Habits &amp; Planner today
              </p>
              {linkedModuleItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    if (item.source === 'habit' && onOpenHabits) onOpenHabits();
                    if (item.source === 'planner' && onOpenPlanner) onOpenPlanner();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-left hover:border-[var(--primary)] transition cursor-pointer focus-ring"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {item.source === 'habit' ? (
                      <Target className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--habits)' }} />
                    ) : (
                      <CalendarDays className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--violet)' }} />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{item.title}</p>
                      <p className="text-[10px] text-[var(--text-secondary)]">{item.detail}</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold tabular-nums shrink-0 text-[var(--text-secondary)]">
                    {formatTime12h(item.time)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
