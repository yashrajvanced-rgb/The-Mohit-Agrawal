import React, { useState } from 'react';
import { Bell, Clock, Play, Plus, Trash2, X } from 'lucide-react';
import type { Reminder, Subject } from '../types';
import { createId, formatTime12h } from '../utils';

interface RemindersModalProps {
  open: boolean;
  onClose: () => void;
  reminders: Reminder[];
  subjects: Subject[];
  onSaveReminder: (reminder: Reminder) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onSnoozeReminder: (id: string, minutes: number) => void;
  onStartFocusFromReminder: (reminder: Reminder) => void;
}

export const RemindersModal: React.FC<RemindersModalProps> = ({
  open,
  onClose,
  reminders,
  subjects,
  onSaveReminder,
  onToggleReminder,
  onDeleteReminder,
  onSnoozeReminder,
  onStartFocusFromReminder,
}) => {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('18:00');
  const [repeat, setRepeat] = useState<Reminder['repeat']>('daily');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [subjectId, setSubjectId] = useState<string>('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Enter a reminder label.');
      return;
    }
    setError('');
    onSaveReminder({
      id: createId('rem'),
      title: trimmed,
      time,
      repeat,
      enabled: true,
      focusMinutes: Math.max(5, Math.min(180, focusMinutes)),
      subjectId: subjectId || undefined,
      snoozedUntil: null,
    });
    setTitle('');
  };

  const sorted = [...reminders].sort((a, b) => a.time.localeCompare(b.time));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Study reminders"
    >
      <div className="sheet-surface w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--money-tint)', color: 'var(--money)' }}
            >
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-main)]">Study reminders</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                In-app prompts & optional browser notifications while open
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminders"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] cursor-pointer focus-ring"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5">
          {/* Add reminder form */}
          <form onSubmit={handleSubmit} className="rounded-2xl p-4 bg-[var(--surface-raised)] border border-[var(--border)] space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
              New reminder
            </p>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Evening organic chemistry review"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)]/70 focus-ring"
            />
            {error && <p className="text-xs text-[var(--error)]">{error}</p>}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">Time</span>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] tabular-nums focus-ring"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">Repeat</span>
                <select
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value as Reminder['repeat'])}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
                >
                  <option value="none">Once</option>
                  <option value="daily">Daily</option>
                  <option value="weekdays">Weekdays</option>
                </select>
              </label>

              <label className="block col-span-2 sm:col-span-1">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">Focus (min)</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  step={5}
                  value={focusMinutes}
                  onChange={(e) => setFocusMinutes(Number(e.target.value) || 25)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] tabular-nums focus-ring"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-main)] focus-ring"
              >
                <option value="">No subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer focus-ring"
              >
                <Plus className="w-3.5 h-3.5" />
                Add reminder
              </button>
            </div>
          </form>

          {/* List */}
          {sorted.length === 0 ? (
            <div className="text-center py-8 px-4 rounded-2xl border border-dashed border-[var(--border)]">
              <Bell className="w-8 h-8 mx-auto text-[var(--text-secondary)] opacity-60 mb-2" />
              <p className="text-sm font-semibold text-[var(--text-main)]">No study reminders yet</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Schedule gentle cues to sit down, open Focus, and protect your rhythm.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sorted.map((r) => {
                const subj = subjects.find((s) => s.id === r.subjectId);
                const snoozedActive = r.snoozedUntil && r.snoozedUntil > Date.now();
                return (
                  <div
                    key={r.id}
                    className={`rounded-2xl p-3.5 border transition ${
                      r.enabled
                        ? 'bg-[var(--surface)] border-[var(--border)]'
                        : 'bg-[var(--surface-raised)]/60 border-[var(--border)] opacity-70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold tabular-nums text-[var(--text-main)]">
                            {formatTime12h(r.time)}
                          </span>
                          <span className="text-[11px] font-medium text-[var(--text-secondary)] capitalize">
                            · {r.repeat === 'none' ? 'Once' : r.repeat}
                            {r.focusMinutes ? ` · ${r.focusMinutes}m` : ''}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-[var(--text-main)] truncate mt-0.5">{r.title}</p>
                        {subj && (
                          <p className="text-[11px] font-medium mt-0.5" style={{ color: subj.accentColor }}>
                            {subj.name}
                          </p>
                        )}
                        {snoozedActive && (
                          <p className="text-[11px] text-[var(--accent)] mt-0.5">
                            Snoozed until{' '}
                            {new Date(r.snoozedUntil!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={r.enabled}
                        onClick={() => onToggleReminder(r.id)}
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer focus-ring ${
                          r.enabled ? 'bg-[var(--primary)]' : 'bg-[var(--border-strong)]'
                        }`}
                      >
                        <span
                          className={`absolute top-1 left-1 w-4 h-4 rounded-full transition-transform ${
                            r.enabled ? 'translate-x-5 bg-[var(--on-primary)]' : 'translate-x-0 bg-white'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mt-3 pt-2.5 border-t border-[var(--border)]/70">
                      <button
                        type="button"
                        onClick={() => onStartFocusFromReminder(r)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer focus-ring"
                        style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
                      >
                        <Play className="w-3 h-3" />
                        Start focus
                      </button>
                      <button
                        type="button"
                        onClick={() => onSnoozeReminder(r.id, 10)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] bg-[var(--surface-raised)] hover:text-[var(--text-main)] cursor-pointer focus-ring"
                      >
                        <Clock className="w-3 h-3" />
                        Snooze 10m
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteReminder(r.id)}
                        aria-label={`Delete ${r.title}`}
                        className="ml-auto inline-flex items-center justify-center w-8 h-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--error)] hover:bg-[var(--error-soft)] cursor-pointer focus-ring"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
