import { useState, useEffect } from 'react';
import { X, CheckSquare, Target, CalendarClock, NotebookPen } from 'lucide-react';
import type { ExamCountdown, Habit, Note, RepeatRule, Subject, Task } from '../types';
import { addDays, generateId, getTodayStr } from '../utils';
import { IconTile, PillButton, SegmentedPill, type ModuleTone } from './ui';

export type QuickAddTab = 'task' | 'habit' | 'exam' | 'note';

interface QuickAddSheetProps {
  open: boolean;
  initialTab?: QuickAddTab;
  initialTime?: string;
  initialDate?: string;
  editingTask?: Task | null;
  editingHabit?: Habit | null;
  availableTags: string[];
  subjects: Subject[];
  onClose: () => void;
  onAddTask: (task: Task) => void;
  onUpdateTask?: (id: string, patch: Partial<Task>) => void;
  onAddHabit: (habit: Habit) => void;
  onUpdateHabit?: (id: string, patch: Partial<Habit>) => void;
  onAddExam: (exam: ExamCountdown) => void;
  onAddNote: (note: Note) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const TAB_META: Record<QuickAddTab, { label: string; tone: ModuleTone; icon: typeof CheckSquare }> = {
  task: { label: 'Task', tone: 'purple', icon: CheckSquare },
  habit: { label: 'Habit', tone: 'mint', icon: Target },
  exam: { label: 'Exam', tone: 'rose', icon: CalendarClock },
  note: { label: 'Note', tone: 'amber', icon: NotebookPen },
};

export function QuickAddSheet({
  open,
  initialTab = 'task',
  initialTime = '',
  initialDate,
  editingTask = null,
  editingHabit = null,
  availableTags,
  subjects,
  onClose,
  onAddTask,
  onUpdateTask,
  onAddHabit,
  onUpdateHabit,
  onAddExam,
  onAddNote,
}: QuickAddSheetProps) {
  const [tab, setTab] = useState<QuickAddTab>(initialTab);
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? '');

  // Task
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDate, setTaskDate] = useState(getTodayStr());
  const [taskTime, setTaskTime] = useState(initialTime);
  const [taskEndTime, setTaskEndTime] = useState('');
  const [taskPriority, setTaskPriority] = useState<1 | 2 | 3>(1);
  const [taskRepeat, setTaskRepeat] = useState<RepeatRule>('none');
  const [taskTag, setTaskTag] = useState(availableTags[0] ?? 'Study');

  // Habit
  const [habitTitle, setHabitTitle] = useState('');
  const [habitScheduleMode, setHabitScheduleMode] = useState<'daily' | 'weekdays' | 'custom'>('daily');
  const [habitDays, setHabitDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [habitTargetType, setHabitTargetType] = useState<'count' | 'minutes'>('minutes');
  const [habitTargetValue, setHabitTargetValue] = useState(20);
  const [habitUnit, setHabitUnit] = useState('min');

  // Exam countdown
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState(addDays(getTodayStr(), 14));

  // Note
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteTag, setNoteTag] = useState(availableTags[0] ?? 'Study');

  useEffect(() => {
    if (!open) return;

    if (editingTask) {
      setTab('task');
      setTaskTitle(editingTask.title);
      setTaskDate(editingTask.date);
      setTaskTime(editingTask.time ?? '');
      setTaskEndTime(editingTask.endTime ?? '');
      setTaskPriority(editingTask.priority);
      setTaskRepeat(editingTask.repeat);
      setTaskTag(editingTask.tag ?? availableTags[0] ?? 'Study');
      setSubjectId(editingTask.subjectId ?? subjects[0]?.id ?? '');
      return;
    }

    if (editingHabit) {
      setTab('habit');
      setHabitTitle(editingHabit.title);
      if (Array.isArray(editingHabit.schedule)) {
        setHabitScheduleMode('custom');
        setHabitDays(editingHabit.schedule);
      } else {
        setHabitScheduleMode(editingHabit.schedule);
      }
      setHabitTargetType(editingHabit.targetType);
      setHabitTargetValue(editingHabit.targetValue);
      setHabitUnit(editingHabit.unit);
      setSubjectId(editingHabit.subjectId ?? subjects[0]?.id ?? '');
      return;
    }

    setTab(initialTab);
    setTaskTitle('');
    setTaskDate(initialDate || getTodayStr());
    setTaskTime(initialTime);
    setTaskPriority(1);
    setTaskRepeat('none');
    setHabitTitle('');
    setHabitScheduleMode('daily');
    setHabitTargetType('minutes');
    setHabitTargetValue(20);
    setHabitUnit('min');
    setExamTitle('');
    setExamDate(addDays(getTodayStr(), 14));
    setNoteTitle('');
    setNoteContent('');
    setSubjectId((prev) => prev || subjects[0]?.id || '');

    if (initialTime) {
      const [h, m] = initialTime.split(':').map(Number);
      setTaskEndTime(`${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    } else {
      setTaskEndTime('');
    }
  }, [open, initialTab, initialTime, initialDate, editingTask, editingHabit, subjects, availableTags]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isEditing = Boolean(editingTask || editingHabit);
  const meta = TAB_META[tab];

  const toggleHabitDay = (d: number) => {
    setHabitDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'task') {
      if (!taskTitle.trim()) return;
      if (editingTask && onUpdateTask) {
        onUpdateTask(editingTask.id, {
          title: taskTitle.trim(),
          date: taskDate || getTodayStr(),
          time: taskTime || undefined,
          endTime: taskTime && taskEndTime ? taskEndTime : undefined,
          priority: taskPriority,
          repeat: taskRepeat,
          tag: taskTag,
          subjectId: subjectId || undefined,
        });
      } else {
        onAddTask({
          id: generateId(),
          title: taskTitle.trim(),
          date: taskDate || getTodayStr(),
          time: taskTime || undefined,
          endTime: taskTime && taskEndTime ? taskEndTime : undefined,
          priority: taskPriority,
          repeat: taskRepeat,
          done: false,
          tag: taskTag,
          subjectId: subjectId || undefined,
        });
      }
      onClose();
    } else if (tab === 'habit') {
      if (!habitTitle.trim()) return;
      const schedule =
        habitScheduleMode === 'custom'
          ? habitDays.length > 0
            ? habitDays
            : 'daily'
          : habitScheduleMode;
      if (editingHabit && onUpdateHabit) {
        onUpdateHabit(editingHabit.id, {
          title: habitTitle.trim(),
          schedule,
          targetType: habitTargetType,
          targetValue: Math.max(1, Number(habitTargetValue) || 1),
          unit: habitTargetType === 'minutes' ? 'min' : habitUnit.trim() || 'times',
          subjectId: subjectId || undefined,
        });
      } else {
        onAddHabit({
          id: generateId(),
          title: habitTitle.trim(),
          schedule,
          targetType: habitTargetType,
          targetValue: Math.max(1, Number(habitTargetValue) || 1),
          unit: habitTargetType === 'minutes' ? 'min' : habitUnit.trim() || 'times',
          subjectId: subjectId || undefined,
          logs: {},
        });
      }
      onClose();
    } else if (tab === 'exam') {
      if (!examTitle.trim() || !examDate) return;
      onAddExam({
        id: generateId(),
        title: examTitle.trim(),
        date: examDate,
        subjectId: subjectId || undefined,
      });
      onClose();
    } else {
      const now = Date.now();
      onAddNote({
        id: generateId(),
        title: noteTitle.trim() || 'Untitled note',
        content: noteContent,
        tags: noteTag ? [noteTag] : [],
        subjectId: subjectId || undefined,
        color: 'paper',
        pinned: false,
        createdAt: now,
        updatedAt: now,
      });
      onClose();
    }
  };

  const inputClass =
    'focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm border border-[var(--border)]';
  const inputStyle = { backgroundColor: 'var(--bg)' };

  return (
    <div
      className="motion-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[3px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? `Edit ${tab}` : 'Quick add'}
      onClick={onClose}
    >
      <div
        className="motion-modal-panel w-full sm:max-w-lg rounded-t-[30px] sm:rounded-[30px] border border-[var(--border-strong)] max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mt-3 sm:hidden" />

        <div className="flex items-center justify-between px-6 pt-4 pb-3 border-b border-[var(--border)]">
          <div className="flex items-center gap-3">
            <IconTile icon={meta.icon} tone={meta.tone} size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold">
                {isEditing ? `Edit ${tab}` : 'Quick add'}
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {isEditing ? 'Changes save immediately' : 'Plan a task, habit, countdown, or note'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="focus-ring w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={20} />
          </button>
        </div>

        {!isEditing && (
          <div className="px-6 pt-4">
            <SegmentedPill<QuickAddTab>
              tone={meta.tone}
              value={tab}
              onChange={setTab}
              className="w-full"
              options={[
                { id: 'task', label: 'Task' },
                { id: 'habit', label: 'Habit' },
                { id: 'exam', label: 'Exam' },
                { id: 'note', label: 'Note' },
              ]}
            />
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Linked Subject selector */}
          <div>
            <label htmlFor="qa-subject" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Subject
            </label>
            <select
              id="qa-subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className={inputClass}
              style={inputStyle}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {tab === 'task' && (
            <>
              <div>
                <label htmlFor="qa-task-title" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Task title
                </label>
                <input
                  id="qa-task-title"
                  autoFocus
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Read chapter 4 summary"
                  className={`${inputClass} min-h-[48px] text-[15px]`}
                  style={inputStyle}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="qa-task-date" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Date
                  </label>
                  <input
                    id="qa-task-date"
                    type="date"
                    value={taskDate}
                    onChange={(e) => setTaskDate(e.target.value)}
                    className={inputClass}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="qa-task-priority" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Priority
                  </label>
                  <select
                    id="qa-task-priority"
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(Number(e.target.value) as 1 | 2 | 3)}
                    className={inputClass}
                    style={inputStyle}
                  >
                    <option value={1}>High priority</option>
                    <option value={2}>Medium priority</option>
                    <option value={3}>Low priority</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="qa-task-time" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Start time
                  </label>
                  <input
                    id="qa-task-time"
                    type="time"
                    value={taskTime}
                    onChange={(e) => setTaskTime(e.target.value)}
                    className={inputClass}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label htmlFor="qa-task-end" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    End time
                  </label>
                  <input
                    id="qa-task-end"
                    type="time"
                    value={taskEndTime}
                    onChange={(e) => setTaskEndTime(e.target.value)}
                    disabled={!taskTime}
                    className={`${inputClass} disabled:opacity-50`}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="qa-task-repeat" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Repeat
                  </label>
                  <select
                    id="qa-task-repeat"
                    value={taskRepeat}
                    onChange={(e) => setTaskRepeat(e.target.value as RepeatRule)}
                    className={inputClass}
                    style={inputStyle}
                  >
                    <option value="none">Does not repeat</option>
                    <option value="daily">Every day</option>
                    <option value="weekdays">Weekdays</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="qa-task-tag" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Tag
                  </label>
                  <select
                    id="qa-task-tag"
                    value={taskTag}
                    onChange={(e) => setTaskTag(e.target.value)}
                    className={inputClass}
                    style={inputStyle}
                  >
                    {availableTags.map((tg) => (
                      <option key={tg} value={tg}>
                        {tg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {tab === 'habit' && (
            <>
              <div>
                <label htmlFor="qa-habit-title" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Habit title
                </label>
                <input
                  id="qa-habit-title"
                  autoFocus
                  type="text"
                  value={habitTitle}
                  onChange={(e) => setHabitTitle(e.target.value)}
                  placeholder="Review flashcards"
                  className={`${inputClass} min-h-[48px] text-[15px]`}
                  style={inputStyle}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['daily', 'weekdays', 'custom'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setHabitScheduleMode(m)}
                    className="focus-ring min-h-[42px] rounded-[14px] text-xs font-semibold border capitalize transition-colors"
                    style={{
                      backgroundColor: habitScheduleMode === m ? 'var(--habits-tint)' : 'var(--bg)',
                      borderColor: habitScheduleMode === m ? 'var(--habits)' : 'var(--border)',
                      color: habitScheduleMode === m ? 'var(--habits)' : 'var(--text-main)',
                    }}
                  >
                    {m === 'custom' ? 'Pick days' : m}
                  </button>
                ))}
              </div>
              {habitScheduleMode === 'custom' && (
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAY_LABELS.map((label, idx) => {
                    const active = habitDays.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleHabitDay(idx)}
                        className="focus-ring min-h-[38px] rounded-[12px] text-xs font-semibold border"
                        style={{
                          backgroundColor: active ? 'var(--habits)' : 'var(--bg)',
                          borderColor: active ? 'var(--habits)' : 'var(--border)',
                          color: active ? '#FFFFFF' : 'var(--text-secondary)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <select
                  value={habitTargetType}
                  onChange={(e) => {
                    const v = e.target.value as 'count' | 'minutes';
                    setHabitTargetType(v);
                    setHabitUnit(v === 'minutes' ? 'min' : 'pages');
                  }}
                  aria-label="Goal type"
                  className={inputClass}
                  style={inputStyle}
                >
                  <option value="minutes">Minutes</option>
                  <option value="count">Count</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={habitTargetValue}
                  onChange={(e) => setHabitTargetValue(Number(e.target.value))}
                  aria-label="Goal amount"
                  className={`${inputClass} tabular-nums`}
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={habitTargetType === 'minutes' ? 'min' : habitUnit}
                  disabled={habitTargetType === 'minutes'}
                  onChange={(e) => setHabitUnit(e.target.value)}
                  aria-label="Goal unit"
                  className={`${inputClass} disabled:opacity-60`}
                  style={inputStyle}
                />
              </div>
            </>
          )}

          {tab === 'exam' && (
            <>
              <div>
                <label htmlFor="qa-exam-title" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Exam or deadline name
                </label>
                <input
                  id="qa-exam-title"
                  autoFocus
                  type="text"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="Linear Algebra midterm"
                  className={`${inputClass} min-h-[48px] text-[15px]`}
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="qa-exam-date" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Target date
                </label>
                <input
                  id="qa-exam-date"
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
            </>
          )}

          {tab === 'note' && (
            <>
              <input
                autoFocus
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title"
                className={`${inputClass} min-h-[48px] text-[15px]`}
                style={inputStyle}
              />
              <select
                value={noteTag}
                onChange={(e) => setNoteTag(e.target.value)}
                aria-label="Note tag"
                className={inputClass}
                style={inputStyle}
              >
                {availableTags.map((tg) => (
                  <option key={tg} value={tg}>
                    {tg}
                  </option>
                ))}
              </select>
              <textarea
                rows={4}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Use [[Note title]] to link notes or - [ ] for a checklist..."
                className="focus-ring w-full p-3.5 rounded-[14px] text-sm resize-y border border-[var(--border)]"
                style={inputStyle}
              />
            </>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5 safe-pb">
            <PillButton tone={meta.tone} variant="outline" onClick={onClose}>
              Cancel
            </PillButton>
            <PillButton tone={meta.tone} type="submit" className="px-6">
              {isEditing ? `Save changes` : `Save ${tab}`}
            </PillButton>
          </div>
        </form>
      </div>
    </div>
  );
}
