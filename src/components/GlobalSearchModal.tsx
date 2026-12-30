import { useEffect, useMemo, useState } from 'react';
import { Search, X, FileText, CheckSquare, Repeat, CalendarClock, ArrowRight, Bell, Clock, Trash2 } from 'lucide-react';
import type { ExamCountdown, FocusSession, Habit, Note, Reminder, Subject, Task } from '../types';
import { daysBetween, formatShortDate, formatTime12h, getTodayStr } from '../utils';
import { IconTile, EmptyState } from './ui';

interface GlobalSearchModalProps {
  open: boolean;
  tasks: Task[];
  habits: Habit[];
  notes: Note[];
  sessions: FocusSession[];
  reminders: Reminder[];
  exams: ExamCountdown[];
  subjects: Subject[];
  recentSearches: string[];
  onClose: () => void;
  onSelectTask: (task: Task) => void;
  onSelectHabit: () => void;
  onSelectNote: (noteId: string) => void;
  onSelectExam: () => void;
  onSelectSession: () => void;
  onSelectReminder: () => void;
  onSaveSearch: (term: string) => void;
  onClearRecentSearches: () => void;
}

type SearchResult =
  | { kind: 'task'; id: string; task: Task }
  | { kind: 'note'; id: string; note: Note }
  | { kind: 'habit'; id: string; habit: Habit }
  | { kind: 'reminder'; id: string; reminder: Reminder }
  | { kind: 'session'; id: string; session: FocusSession }
  | { kind: 'exam'; id: string; exam: ExamCountdown };

export function GlobalSearchModal({
  open,
  tasks,
  habits,
  notes,
  sessions,
  reminders,
  exams,
  subjects,
  recentSearches,
  onClose,
  onSelectTask,
  onSelectHabit,
  onSelectNote,
  onSelectExam,
  onSelectSession,
  onSelectReminder,
  onSaveSearch,
  onClearRecentSearches,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);
  const todayStr = getTodayStr();
  const q = query.trim().toLowerCase();

  const matchingTasks = useMemo(() => {
    if (!q) return tasks.filter((t) => !t.done).slice(0, 4);
    return tasks
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.tag?.toLowerCase().includes(q) ?? false) ||
          (t.subjectId ? (subjectMap.get(t.subjectId)?.toLowerCase().includes(q) ?? false) : false)
      )
      .slice(0, 6);
  }, [tasks, q, subjectMap]);

  const matchingNotes = useMemo(() => {
    if (!q) return notes.slice(0, 4);
    return notes
      .filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q)) ||
          (n.subjectId ? (subjectMap.get(n.subjectId)?.toLowerCase().includes(q) ?? false) : false)
      )
      .slice(0, 6);
  }, [notes, q, subjectMap]);

  const matchingHabits = useMemo(() => {
    if (!q) return habits.slice(0, 3);
    return habits
      .filter(
        (h) =>
          h.title.toLowerCase().includes(q) ||
          (h.subjectId ? (subjectMap.get(h.subjectId)?.toLowerCase().includes(q) ?? false) : false)
      )
      .slice(0, 4);
  }, [habits, q, subjectMap]);

  const matchingExams = useMemo(() => {
    const upcoming = exams.filter((e) => e.date >= todayStr).sort((a, b) => a.date.localeCompare(b.date));
    if (!q) return upcoming.slice(0, 2);
    return exams.filter((e) => e.title.toLowerCase().includes(q) || e.date.includes(q)).slice(0, 4);
  }, [exams, q, todayStr]);

  const matchingReminders = useMemo(() => {
    if (!q) return reminders.filter((r) => r.enabled).slice(0, 3);
    return reminders
      .filter((r) => r.title.toLowerCase().includes(q) || r.time.includes(q))
      .slice(0, 4);
  }, [reminders, q]);

  const matchingSessions = useMemo(() => {
    if (!q) return [];
    return sessions
      .filter(
        (s) =>
          (s.goal?.toLowerCase().includes(q) ?? false) ||
          s.tag.toLowerCase().includes(q) ||
          s.date.includes(q) ||
          (s.subjectId ? (subjectMap.get(s.subjectId)?.toLowerCase().includes(q) ?? false) : false)
      )
      .slice(0, 5);
  }, [sessions, q, subjectMap]);

  const flatResults = useMemo<SearchResult[]>(() => {
    const items: SearchResult[] = [];
    matchingTasks.forEach((task) => items.push({ kind: 'task', id: `t-${task.id}`, task }));
    matchingNotes.forEach((note) => items.push({ kind: 'note', id: `n-${note.id}`, note }));
    matchingHabits.forEach((habit) => items.push({ kind: 'habit', id: `h-${habit.id}`, habit }));
    matchingReminders.forEach((reminder) => items.push({ kind: 'reminder', id: `r-${reminder.id}`, reminder }));
    matchingSessions.forEach((session) => items.push({ kind: 'session', id: `s-${session.id}`, session }));
    matchingExams.forEach((exam) => items.push({ kind: 'exam', id: `e-${exam.id}`, exam }));
    return items;
  }, [matchingTasks, matchingNotes, matchingHabits, matchingReminders, matchingSessions, matchingExams]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const trigger = (res: SearchResult) => {
      if (query.trim().length >= 2) onSaveSearch(query.trim());
      if (res.kind === 'task') onSelectTask(res.task);
      else if (res.kind === 'note') onSelectNote(res.note.id);
      else if (res.kind === 'habit') onSelectHabit();
      else if (res.kind === 'reminder') onSelectReminder();
      else if (res.kind === 'session') onSelectSession();
      else onSelectExam();
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown' && flatResults.length > 0) {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % flatResults.length);
      } else if (e.key === 'ArrowUp' && flatResults.length > 0) {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + flatResults.length) % flatResults.length);
      } else if (e.key === 'Enter' && flatResults[activeIndex]) {
        e.preventDefault();
        trigger(flatResults[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    open,
    query,
    onClose,
    flatResults,
    activeIndex,
    onSelectTask,
    onSelectNote,
    onSelectHabit,
    onSelectExam,
    onSelectReminder,
    onSelectSession,
    onSaveSearch,
  ]);

  if (!open) return null;

  const pickResult = (res: SearchResult) => {
    if (query.trim().length >= 2) onSaveSearch(query.trim());
    if (res.kind === 'task') onSelectTask(res.task);
    else if (res.kind === 'note') onSelectNote(res.note.id);
    else if (res.kind === 'habit') onSelectHabit();
    else if (res.kind === 'reminder') onSelectReminder();
    else if (res.kind === 'session') onSelectSession();
    else onSelectExam();
    onClose();
  };

  let runningIdx = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-20 px-4 bg-black/45 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="Global search"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-[28px] overflow-hidden border border-[var(--border)] animate-screen-in"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[var(--border)]">
          <IconTile icon={Search} tone="purple" size="sm" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks, notes, habits, exams, or subjects..."
            className="flex-1 bg-transparent text-[15px] font-medium text-[var(--text-main)] outline-none placeholder:text-[var(--text-secondary)]/70"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="focus-ring w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={18} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-4 space-y-5">
          {!q && recentSearches.length > 0 && (
            <div className="space-y-2">
              <div className="px-2 flex items-center justify-between">
                <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Recent searches
                </span>
                <button
                  type="button"
                  onClick={onClearRecentSearches}
                  className="text-[11px] font-medium inline-flex items-center gap-1 hover:text-[var(--error)] cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Trash2 size={11} />
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 px-1">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="focus-ring px-3 py-1 rounded-full text-xs font-medium border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--primary)] cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          {flatResults.length === 0 && (
            <EmptyState
              tone="purple"
              icon={Search}
              title="No matching items"
              description={`Nothing found for "${query}". Try a different word, tag, or subject.`}
            />
          )}

          {matchingTasks.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Tasks
              </div>
              <div className="space-y-1">
                {matchingTasks.map((t) => {
                  const idx = runningIdx++;
                  const selected = activeIndex === idx;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => pickResult({ kind: 'task', id: `t-${t.id}`, task: t })}
                      className="focus-ring w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-left transition-colors cursor-pointer"
                      style={{ backgroundColor: selected ? 'var(--surface-raised)' : 'transparent' }}
                    >
                      <IconTile icon={CheckSquare} tone="purple" size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className={`text-sm font-semibold truncate ${t.done ? 'line-through opacity-70' : ''}`}>
                          {t.title}
                        </div>
                        <div className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {formatShortDate(t.date)}
                          {t.time ? ` · ${t.time}` : ''}
                          {t.subjectId && subjectMap.get(t.subjectId)
                            ? ` · ${subjectMap.get(t.subjectId)}`
                            : ''}
                        </div>
                      </div>
                      {selected && <ArrowRight size={14} style={{ color: 'var(--primary)' }} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchingNotes.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Notes
              </div>
              <div className="space-y-1">
                {matchingNotes.map((n) => {
                  const idx = runningIdx++;
                  const selected = activeIndex === idx;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => pickResult({ kind: 'note', id: `n-${n.id}`, note: n })}
                      className="focus-ring w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-left transition-colors cursor-pointer"
                      style={{ backgroundColor: selected ? 'var(--surface-raised)' : 'transparent' }}
                    >
                      <IconTile icon={FileText} tone="rose" size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{n.title || 'Untitled note'}</div>
                        <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                          {n.tags.length > 0 ? n.tags.join(', ') : 'Note'}
                          {n.subjectId && subjectMap.get(n.subjectId)
                            ? ` · ${subjectMap.get(n.subjectId)}`
                            : ''}
                        </div>
                      </div>
                      {selected && <ArrowRight size={14} style={{ color: 'var(--notes)' }} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchingHabits.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Habits
              </div>
              <div className="space-y-1">
                {matchingHabits.map((h) => {
                  const idx = runningIdx++;
                  const selected = activeIndex === idx;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => pickResult({ kind: 'habit', id: `h-${h.id}`, habit: h })}
                      className="focus-ring w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-left transition-colors cursor-pointer"
                      style={{ backgroundColor: selected ? 'var(--surface-raised)' : 'transparent' }}
                    >
                      <IconTile icon={Repeat} tone="mint" size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{h.title}</div>
                        <div className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          Goal: {h.targetValue} {h.unit}
                        </div>
                      </div>
                      {selected && <ArrowRight size={14} style={{ color: 'var(--habits)' }} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchingExams.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Exams & milestones
              </div>
              <div className="space-y-1">
                {matchingExams.map((ex) => {
                  const idx = runningIdx++;
                  const selected = activeIndex === idx;
                  const days = daysBetween(todayStr, ex.date);
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => pickResult({ kind: 'exam', id: `e-${ex.id}`, exam: ex })}
                      className="focus-ring w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-left transition-colors cursor-pointer"
                      style={{ backgroundColor: selected ? 'var(--surface-raised)' : 'transparent' }}
                    >
                      <IconTile icon={CalendarClock} tone="amber" size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{ex.title}</div>
                        <div className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {formatShortDate(ex.date)}
                          {days >= 0 ? ` · ${days === 0 ? 'Today' : `${days}d left`}` : ' · Passed'}
                        </div>
                      </div>
                      {selected && <ArrowRight size={14} style={{ color: 'var(--money)' }} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {matchingReminders.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Reminders
              </div>
              <div className="space-y-1">
                {matchingReminders.map((r) => {
                  const idx = runningIdx++;
                  const selected = activeIndex === idx;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => pickResult({ kind: 'reminder', id: `r-${r.id}`, reminder: r })}
                      className="focus-ring w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-left transition-colors cursor-pointer"
                      style={{ backgroundColor: selected ? 'var(--surface-raised)' : 'transparent' }}
                    >
                      <IconTile icon={Bell} tone="violet" size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{r.title}</div>
                        <div className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {formatTime12h(r.time)} · {r.repeat === 'none' ? 'Once' : r.repeat}
                        </div>
                      </div>
                      {selected && <ArrowRight size={14} style={{ color: 'var(--primary)' }} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchingSessions.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Focus sessions
              </div>
              <div className="space-y-1">
                {matchingSessions.map((s) => {
                  const idx = runningIdx++;
                  const selected = activeIndex === idx;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => pickResult({ kind: 'session', id: `s-${s.id}`, session: s })}
                      className="focus-ring w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-left transition-colors cursor-pointer"
                      style={{ backgroundColor: selected ? 'var(--surface-raised)' : 'transparent' }}
                    >
                      <IconTile icon={Clock} tone="sky" size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{s.goal || s.tag}</div>
                        <div className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {formatShortDate(s.date)} · {Math.round(s.durationMinutes)} min
                        </div>
                      </div>
                      {selected && <ArrowRight size={14} style={{ color: 'var(--primary)' }} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div
          className="px-5 py-2.5 border-t border-[var(--border)] flex items-center justify-between text-[11px]"
          style={{ color: 'var(--text-secondary)', backgroundColor: 'var(--bg)' }}
        >
          <span>Use ↑ ↓ and Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
