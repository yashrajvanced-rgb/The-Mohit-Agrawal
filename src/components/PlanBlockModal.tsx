import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Copy,
  Trash2,
  X,
  Clock,
  Repeat,
} from 'lucide-react';
import type { PlannerCategory, RepeatRule, Subject, Task } from '../types';
import { generateId, timeToMinutes } from '../utils';
import {
  detectScheduleConflicts,
  getTaskCategory,
  getTaskDurationMinutes,
  isValidHHMM,
  minutesToHHMM,
  PLANNER_CATEGORIES,
  PLANNER_CATEGORY_COLORS,
} from '../plannerEngine';

interface PlanBlockModalProps {
  open: boolean;
  dateStr: string;
  initialTime?: string;
  initialSubjectId?: string;
  initialCategory?: PlannerCategory;
  initialTitle?: string;
  editingTask: Task | null;
  allTasks: Task[];
  subjects: Subject[];
  onClose: () => void;
  onSaveNew: (task: Task) => void;
  onUpdateSeries: (id: string, patch: Partial<Task>) => void;
  onUpdateSingleOccurrence: (originalTask: Task, occurrenceDate: string, replacementTask: Task) => void;
  onDuplicate: (task: Task) => void;
  onDelete: (task: Task, scope: 'single' | 'series', occurrenceDate: string) => void;
}

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function PlanBlockModal({
  open,
  dateStr,
  initialTime = '',
  initialSubjectId = '',
  initialCategory = 'Study',
  initialTitle = '',
  editingTask,
  allTasks,
  subjects,
  onClose,
  onSaveNew,
  onUpdateSeries,
  onUpdateSingleOccurrence,
  onDuplicate,
  onDelete,
}: PlanBlockModalProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(dateStr);
  const [startTime, setStartTime] = useState(initialTime);
  const [endTime, setEndTime] = useState('');
  const [category, setCategory] = useState<PlannerCategory>(initialCategory);
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [topic, setTopic] = useState('');
  const [priority, setPriority] = useState<1 | 2 | 3>(2);
  const [repeat, setRepeat] = useState<RepeatRule>('none');
  const [customDays, setCustomDays] = useState<number[]>([1, 3, 5]);
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('');
  const [editScope, setEditScope] = useState<'single' | 'series'>('series');
  const [confirmOverlap, setConfirmOverlap] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmOverlap(false);
    setConfirmDelete(false);

    if (editingTask) {
      setTitle(editingTask.title);
      setDate(dateStr || editingTask.date);
      setStartTime(editingTask.time ?? '');
      if (editingTask.time) {
        const dur = getTaskDurationMinutes(editingTask);
        setEndTime(editingTask.endTime ?? minutesToHHMM(timeToMinutes(editingTask.time) + dur));
      } else {
        setEndTime('');
      }
      setCategory(getTaskCategory(editingTask));
      setSubjectId(editingTask.subjectId ?? '');
      setTopic(editingTask.topic ?? '');
      setPriority(editingTask.priority);
      setRepeat(editingTask.repeat);
      setCustomDays(editingTask.customDays && editingTask.customDays.length > 0 ? editingTask.customDays : [1, 3, 5]);
      setDescription(editingTask.description ?? '');
      setNotes(editingTask.notes ?? '');
      setReminderEnabled(Boolean(editingTask.reminderEnabled));
      setReminderTime(editingTask.reminderTime ?? editingTask.time ?? '09:00');
      setEditScope(editingTask.repeat !== 'none' ? 'single' : 'series');
    } else {
      setTitle(initialTitle);
      setDate(dateStr);
      setStartTime(initialTime);
      setEndTime(initialTime && isValidHHMM(initialTime) ? minutesToHHMM(Math.min(23 * 60 + 59, timeToMinutes(initialTime) + 60)) : '');
      setCategory(initialCategory);
      setSubjectId(initialSubjectId);
      setTopic('');
      setPriority(2);
      setRepeat('none');
      setCustomDays([1, 3, 5]);
      setDescription('');
      setNotes('');
      setReminderEnabled(false);
      setReminderTime(initialTime || '09:00');
      setEditScope('series');
    }
  }, [open, editingTask, dateStr, initialTime, initialSubjectId, initialCategory, initialTitle]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const conflictCheck = useMemo(() => {
    if (!open) return { conflicts: [], suggestedSlots: [], longBlockWarning: null };
    return detectScheduleConflicts(
      {
        id: editingTask?.id,
        title,
        date,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
        category,
      },
      allTasks
    );
  }, [open, editingTask?.id, title, date, startTime, endTime, category, allTasks]);

  if (!open) return null;

  const hasBlocking = conflictCheck.conflicts.some((c) => c.blocking);
  const hasNonBlocking = conflictCheck.conflicts.some((c) => !c.blocking);
  const isRecurringEdit = Boolean(editingTask && editingTask.repeat !== 'none');

  const applyDurationPreset = (mins: number) => {
    const base = isValidHHMM(startTime) ? startTime : '09:00';
    if (!isValidHHMM(startTime)) setStartTime(base);
    const endMin = timeToMinutes(base) + mins;
    if (endMin > 23 * 60 + 59) {
      setEndTime('23:59');
    } else {
      setEndTime(minutesToHHMM(endMin));
    }
    setConfirmOverlap(false);
  };

  const toggleDay = (d: number) => {
    setCustomDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || hasBlocking) return;
    if (hasNonBlocking && !confirmOverlap) return;

    const plannedMinutes =
      isValidHHMM(startTime) && isValidHHMM(endTime)
        ? Math.max(5, timeToMinutes(endTime) - timeToMinutes(startTime))
        : editingTask?.plannedMinutes ?? 60;

    const cleanPatch: Partial<Task> = {
      title: title.trim(),
      date,
      time: startTime || undefined,
      endTime: startTime && endTime ? endTime : undefined,
      plannedMinutes,
      category,
      tag: category,
      subjectId: subjectId || undefined,
      topic: topic.trim() || undefined,
      priority,
      repeat,
      customDays: repeat === 'custom' ? (customDays.length > 0 ? customDays : [1, 2, 3, 4, 5]) : undefined,
      description: description.trim() || undefined,
      notes: notes.trim() || undefined,
      reminderEnabled: reminderEnabled && Boolean(reminderTime || startTime),
      reminderTime: reminderEnabled ? (isValidHHMM(reminderTime) ? reminderTime : startTime || undefined) : undefined,
    };

    if (editingTask) {
      if (isRecurringEdit && editScope === 'single') {
        const replacement: Task = {
          ...editingTask,
          ...cleanPatch,
          id: generateId(),
          date,
          repeat: 'none',
          customDays: undefined,
          repeatExceptions: undefined,
          statusByDate: undefined,
          done: false,
          planStatus: 'planned',
          rescheduledFrom: editingTask.time && editingTask.time !== startTime ? editingTask.time : undefined,
        };
        onUpdateSingleOccurrence(editingTask, dateStr, replacement);
      } else {
        onUpdateSeries(editingTask.id, {
          ...cleanPatch,
          // Keep original anchor date when editing series unless user changed non-recurring date
          date: isRecurringEdit ? editingTask.date : date,
        });
      }
    } else {
      onSaveNew({
        id: generateId(),
        title: title.trim(),
        date,
        time: startTime || undefined,
        endTime: startTime && endTime ? endTime : undefined,
        plannedMinutes,
        priority,
        repeat,
        customDays: repeat === 'custom' ? (customDays.length > 0 ? customDays : [1, 2, 3, 4, 5]) : undefined,
        done: false,
        planStatus: 'planned',
        category,
        tag: category,
        subjectId: subjectId || undefined,
        topic: topic.trim() || undefined,
        description: description.trim() || undefined,
        notes: notes.trim() || undefined,
        reminderEnabled: reminderEnabled && Boolean(reminderTime || startTime),
        reminderTime: reminderEnabled ? (isValidHHMM(reminderTime) ? reminderTime : startTime || undefined) : undefined,
      });
    }
    onClose();
  };

  const inputCls =
    'focus-ring w-full min-h-[42px] px-3 rounded-xl text-sm border border-[var(--border)]';
  const inputStyle = { backgroundColor: 'var(--bg)', color: 'var(--text-main)' };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center backdrop-blur-sm p-0 sm:p-4 motion-modal-backdrop"
      style={{ backgroundColor: 'var(--scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-label={editingTask ? 'Edit schedule block' : 'New schedule block'}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] p-5 sm:p-6 border border-[var(--border-strong)] shadow-2xl space-y-4"
        style={{ backgroundColor: 'var(--surface)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock size={19} style={{ color: 'var(--primary)' }} />
            <h2 className="font-display text-xl font-bold truncate">
              {editingTask ? 'Edit schedule block' : 'New schedule block'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer shrink-0"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={18} />
          </button>
        </div>

        {isRecurringEdit && (
          <div className="rounded-2xl p-2 bg-[var(--surface-raised)] border border-[var(--border)] flex gap-1.5">
            <button
              type="button"
              onClick={() => setEditScope('single')}
              className="focus-ring flex-1 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: editScope === 'single' ? 'var(--surface)' : 'transparent',
                color: editScope === 'single' ? 'var(--primary)' : 'var(--text-secondary)',
              }}
            >
              This occurrence only
            </button>
            <button
              type="button"
              onClick={() => setEditScope('series')}
              className="focus-ring flex-1 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: editScope === 'series' ? 'var(--surface)' : 'transparent',
                color: editScope === 'series' ? 'var(--primary)' : 'var(--text-secondary)',
              }}
            >
              Entire series (keeps history)
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="pb-title" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Activity title
            </label>
            <input
              id="pb-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setConfirmOverlap(false);
              }}
              placeholder="e.g., Physics numericals — Electrostatics"
              maxLength={120}
              className={inputCls}
              style={inputStyle}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="pb-date" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Date
              </label>
              <input
                id="pb-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputCls}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor="pb-start" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Start time
              </label>
              <input
                id="pb-start"
                type="time"
                value={startTime}
                onChange={(e) => {
                  const v = e.target.value;
                  setStartTime(v);
                  setConfirmOverlap(false);
                  if (v && isValidHHMM(v) && !endTime) {
                    setEndTime(minutesToHHMM(Math.min(23 * 60 + 59, timeToMinutes(v) + 60)));
                  }
                }}
                className={inputCls}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor="pb-end" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                End time
              </label>
              <input
                id="pb-end"
                type="time"
                value={endTime}
                disabled={!startTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setConfirmOverlap(false);
                }}
                className={`${inputCls} disabled:opacity-45`}
                style={inputStyle}
              />
            </div>
          </div>

          {/* Quick duration pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold mr-1" style={{ color: 'var(--text-secondary)' }}>
              Duration:
            </span>
            {DURATION_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => applyDurationPreset(m)}
                className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--primary)] cursor-pointer tabular-nums"
              >
                {m < 60 ? `${m}m` : `${m / 60}h`}
              </button>
            ))}
            {startTime && (
              <button
                type="button"
                onClick={() => {
                  setStartTime('');
                  setEndTime('');
                }}
                className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] cursor-pointer ml-auto"
              >
                Make flexible (Anytime)
              </button>
            )}
          </div>

          {/* Live Smart Conflict Warning */}
          {conflictCheck.conflicts.length > 0 && (
            <div
              className="rounded-2xl p-3.5 border space-y-2.5"
              style={{
                backgroundColor: hasBlocking
                  ? 'color-mix(in srgb, var(--error) 12%, var(--surface))'
                  : 'color-mix(in srgb, var(--money) 12%, var(--surface))',
                borderColor: hasBlocking ? 'var(--error)' : 'var(--money)',
              }}
            >
              <div className="flex items-start gap-2 text-xs font-semibold">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" style={{ color: hasBlocking ? 'var(--error)' : 'var(--money)' }} />
                <div className="space-y-1">
                  {conflictCheck.conflicts.map((c, idx) => (
                    <p key={idx}>{c.message}</p>
                  ))}
                </div>
              </div>

              {conflictCheck.suggestedSlots.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Open slots:
                  </span>
                  {conflictCheck.suggestedSlots.map((slot) => (
                    <button
                      key={slot.startTime}
                      type="button"
                      onClick={() => {
                        setStartTime(slot.startTime);
                        setEndTime(slot.endTime);
                        setConfirmOverlap(false);
                      }}
                      className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--surface)] border border-[var(--border-strong)] hover:border-[var(--primary)] cursor-pointer tabular-nums"
                    >
                      {slot.startTime}–{slot.endTime}
                    </button>
                  ))}
                </div>
              )}

              {!hasBlocking && (
                <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={confirmOverlap}
                    onChange={(e) => setConfirmOverlap(e.target.checked)}
                    className="accent-[var(--primary)] w-4 h-4"
                  />
                  <span>Keep intentional overlap and save anyway</span>
                </label>
              )}
            </div>
          )}

          {conflictCheck.longBlockWarning && (
            <p className="text-[11px] rounded-xl px-3 py-2 border border-[var(--border)]" style={{ backgroundColor: 'var(--bg)', color: 'var(--text-secondary)' }}>
              {conflictCheck.longBlockWarning}
            </p>
          )}

          {/* Category pills */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Category
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PLANNER_CATEGORIES.map((cat) => {
                const active = category === cat;
                const color = PLANNER_CATEGORY_COLORS[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className="focus-ring px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: active ? `color-mix(in srgb, ${color} 18%, var(--surface))` : 'var(--bg)',
                      borderColor: active ? color : 'var(--border)',
                      color: 'var(--text-main)',
                    }}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="pb-subject" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Subject (optional)
              </label>
              <select
                id="pb-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className={`${inputCls} cursor-pointer`}
                style={inputStyle}
              >
                <option value="">None / Unassigned</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pb-topic" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Chapter or topic (optional)
              </label>
              <input
                id="pb-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Chapter 2"
                maxLength={100}
                className={inputCls}
                style={inputStyle}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="pb-priority" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Priority
              </label>
              <select
                id="pb-priority"
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value) as 1 | 2 | 3)}
                className={`${inputCls} cursor-pointer`}
                style={inputStyle}
              >
                <option value={1}>High priority</option>
                <option value={2}>Medium priority</option>
                <option value={3}>Low priority</option>
              </select>
            </div>
            <div>
              <label htmlFor="pb-repeat" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                <Repeat size={11} className="inline mr-1" />
                Repeat
              </label>
              <select
                id="pb-repeat"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value as RepeatRule)}
                className={`${inputCls} cursor-pointer`}
                style={inputStyle}
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays (Mon–Fri)</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Selected weekdays</option>
              </select>
            </div>
          </div>

          {repeat === 'custom' && (
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((label, idx) => {
                const active = customDays.includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className="focus-ring px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--primary)' : 'var(--bg)',
                      borderColor: active ? 'var(--primary)' : 'var(--border)',
                      color: active ? '#FFFFFF' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Optional description & notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="pb-desc" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Description (optional)
              </label>
              <input
                id="pb-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What to accomplish"
                maxLength={180}
                className={inputCls}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor="pb-notes" className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Notes (optional)
              </label>
              <input
                id="pb-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Links, pages, or materials"
                maxLength={240}
                className={inputCls}
                style={inputStyle}
              />
            </div>
          </div>

          {/* Optional reminder reusing existing reminder checker */}
          <div className="rounded-2xl p-3 border border-[var(--border)] flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg)' }}>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => {
                  setReminderEnabled(e.target.checked);
                  if (e.target.checked && !reminderTime) setReminderTime(startTime || '09:00');
                }}
                className="accent-[var(--primary)] w-4 h-4"
              />
              <Bell size={14} style={{ color: 'var(--accent)' }} />
              <span>Optional reminder</span>
            </label>
            {reminderEnabled && (
              <input
                type="time"
                aria-label="Reminder time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="focus-ring px-2.5 py-1.5 rounded-lg text-xs border border-[var(--border)] tabular-nums"
                style={{ backgroundColor: 'var(--surface)', color: 'var(--text-main)' }}
              />
            )}
          </div>

          {/* Footer actions */}
          {confirmDelete && editingTask ? (
            <div className="rounded-2xl p-3.5 border border-[var(--border-strong)] space-y-2.5" style={{ backgroundColor: 'var(--bg)' }}>
              <p className="text-xs font-semibold">
                {isRecurringEdit ? 'Delete this occurrence or the entire recurring series?' : `Delete "${editingTask.title}"?`}
              </p>
              <div className="flex flex-wrap gap-2">
                {isRecurringEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(editingTask, 'single', dateStr);
                      onClose();
                    }}
                    className="focus-ring flex-1 min-h-[38px] px-3 rounded-full text-xs font-semibold border border-[var(--border-strong)] cursor-pointer"
                  >
                    This occurrence
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onDelete(editingTask, 'series', dateStr);
                    onClose();
                  }}
                  className="focus-ring flex-1 min-h-[42px] px-3 rounded-[14px] text-xs font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--error)' }}
                >
                  {isRecurringEdit ? 'Entire series' : 'Delete block'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="btn-secondary focus-ring min-h-[38px] px-3 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={!title.trim() || hasBlocking || (hasNonBlocking && !confirmOverlap)}
                className="btn-primary focus-ring flex-1 min-h-[44px] px-5 text-sm disabled:opacity-45 cursor-pointer"
              >
                {editingTask ? (isRecurringEdit && editScope === 'single' ? 'Save this occurrence' : 'Save changes') : 'Add to schedule'}
              </button>

              {editingTask && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onDuplicate(editingTask);
                      onClose();
                    }}
                    aria-label="Duplicate block"
                    title="Duplicate block"
                    className="btn-secondary focus-ring w-11 h-11 flex items-center justify-center cursor-pointer"
                  >
                    <Copy size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Delete block"
                    title="Delete block"
                    className="focus-ring w-11 h-11 rounded-full flex items-center justify-center border border-[var(--border)] hover:bg-[var(--surface-raised)] cursor-pointer"
                    style={{ color: 'var(--error)' }}
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
