import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Coffee, AlertTriangle, Trash2, X } from 'lucide-react';
import type { FocusSessionStatus, PendingFocusCompletion, Subject } from '../types';
import { formatExactDuration, getSessionModeLabel } from '../focusEngine';

interface SessionCompletionModalProps {
  pending: PendingFocusCompletion;
  subjects: Subject[];
  nextBreakMinutes: number;
  isLongBreakNext: boolean;
  showNextActionsAfterSave?: boolean;
  savedSessionSummary?: {
    durationMs: number;
    subjectName: string;
    isLongBreakNext: boolean;
    nextBreakMinutes: number;
    isPomodoro: boolean;
  } | null;
  onSave: (overrides: {
    subjectId: string | null;
    topic: string;
    notes: string;
    status: FocusSessionStatus;
  }) => void;
  onDiscard: () => void;
  onStartBreak: (minutes: number, isLong: boolean) => void;
  onDone: () => void;
}

export function SessionCompletionModal({
  pending,
  subjects,
  nextBreakMinutes,
  isLongBreakNext,
  savedSessionSummary,
  onSave,
  onDiscard,
  onStartBreak,
  onDone,
}: SessionCompletionModalProps) {
  const [subjectId, setSubjectId] = useState<string>(pending.subjectId ?? '');
  const [topic, setTopic] = useState<string>(pending.topic ?? '');
  const [notes, setNotes] = useState<string>(pending.notes ?? '');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    setSubjectId(pending.subjectId ?? '');
    setTopic(pending.topic ?? '');
    setNotes(pending.notes ?? '');
    setConfirmDiscard(false);
  }, [pending.id, pending.subjectId, pending.topic, pending.notes]);

  const startLabel = new Date(pending.startedAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  const endLabel = new Date(pending.endedAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  // Post-save step: offer next appropriate action without forcing another focus session
  if (savedSessionSummary) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm motion-modal-backdrop"
        style={{ backgroundColor: 'var(--scrim)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-saved-title"
      >
        <div
          className="w-full max-w-md rounded-[24px] p-6 border border-[var(--border-strong)] space-y-5 text-center motion-modal-panel"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
        >
          <div className="relative mx-auto w-14 h-14 flex items-center justify-center">
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full motion-forest-glow"
              style={{ backgroundColor: 'var(--forest)', opacity: 0.45 }}
            />
            <div
              className="relative w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--forest-deep)', color: 'var(--forest)' }}
            >
              <CheckCircle2 size={28} strokeWidth={2.2} />
            </div>
          </div>

          <div className="space-y-1">
            <h2 id="session-saved-title" className="font-display text-2xl font-bold tracking-tight">
              Session saved
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {formatExactDuration(savedSessionSummary.durationMs)} · {savedSessionSummary.subjectName}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => onStartBreak(savedSessionSummary.nextBreakMinutes, savedSessionSummary.isLongBreakNext)}
              className="btn-primary focus-ring w-full min-h-[46px] px-5 inline-flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              <Coffee size={17} />
              <span>
                {savedSessionSummary.isLongBreakNext
                  ? `Take ${savedSessionSummary.nextBreakMinutes}m long break`
                  : `Take ${savedSessionSummary.nextBreakMinutes}m short break`}
              </span>
            </button>

            <button
              type="button"
              onClick={onDone}
              className="btn-secondary focus-ring w-full min-h-[44px] px-5 text-sm font-semibold cursor-pointer"
            >
              Done for now
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isRecovered = pending.recovered;
  const isCompleted = pending.status === 'completed';
  const heading = isRecovered
    ? 'Session ended while away'
    : isCompleted
      ? 'Focus session complete'
      : 'Session paused & ended';

  const statusPillLabel = isRecovered
    ? 'Recovered session'
    : isCompleted
      ? 'Completed'
      : 'Ended early';

  const statusPillStyle = isRecovered
    ? {
        backgroundColor: 'color-mix(in srgb, var(--money) 16%, transparent)',
        color: 'var(--money)',
      }
    : isCompleted
      ? {
          backgroundColor: 'var(--primary-soft)',
          color: 'var(--primary)',
        }
      : {
          backgroundColor: 'var(--surface-raised)',
          color: 'var(--text-secondary)',
        };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm motion-modal-backdrop"
      style={{ backgroundColor: 'var(--scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-complete-title"
    >
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-[24px] p-5 sm:p-6 border border-[var(--border-strong)] space-y-5 motion-modal-panel"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isRecovered
                  ? 'color-mix(in srgb, var(--money) 16%, transparent)'
                  : 'var(--primary-soft)',
                color: isRecovered ? 'var(--money)' : 'var(--primary)',
              }}
            >
              {isRecovered ? <AlertTriangle size={22} /> : <CheckCircle2 size={22} />}
            </div>
            <div className="min-w-0">
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold mb-1"
                style={statusPillStyle}
              >
                {statusPillLabel} · {getSessionModeLabel(pending.mode)}
              </span>
              <h2
                id="session-complete-title"
                className="font-display text-xl font-bold leading-tight tracking-tight"
              >
                {heading}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmDiscard(true)}
            aria-label="Discard session"
            className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer shrink-0"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={17} />
          </button>
        </div>

        {isRecovered && (
          <p
            className="text-xs leading-relaxed rounded-2xl px-3.5 py-2.5 border border-[var(--border)]"
            style={{ backgroundColor: 'var(--bg)', color: 'var(--text-secondary)' }}
          >
            This countdown reached its end time while the app was closed, locked, or in the background. It was not auto-saved — confirm below to record it or discard it.
          </p>
        )}

        {/* Actual elapsed duration readout */}
        <div
          className="rounded-2xl p-4 border border-[var(--border)] flex items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--bg)' }}
        >
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Active focus time
            </div>
            <div className="font-display text-2xl font-bold tabular-nums mt-0.5" style={{ color: 'var(--primary)' }}>
              {formatExactDuration(pending.activeDurationMs)}
            </div>
            <div className="text-xs tabular-nums mt-1 flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <Clock size={12} />
              <span>
                {startLabel} – {endLabel}
                {pending.pausedCount > 0 ? ` · ${pending.pausedCount} pause${pending.pausedCount === 1 ? '' : 's'} excluded` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Subject, Topic, Session Note */}
        <div className="space-y-3.5">
          <div>
            <label
              htmlFor="completion-subject"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              Subject
            </label>
            <select
              id="completion-subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="focus-ring w-full min-h-[42px] px-3 rounded-xl text-sm border border-[var(--border)] cursor-pointer"
              style={{ backgroundColor: 'var(--bg)', color: 'var(--text-main)' }}
            >
              <option value="">Unassigned</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="completion-topic"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              Topic or chapter (optional)
            </label>
            <input
              id="completion-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Organic Chemistry — Mechanisms"
              maxLength={120}
              className="focus-ring w-full min-h-[42px] px-3 rounded-xl text-sm border border-[var(--border)]"
              style={{ backgroundColor: 'var(--bg)', color: 'var(--text-main)' }}
            />
          </div>

          <div>
            <label
              htmlFor="completion-note"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              Session note (optional)
            </label>
            <textarea
              id="completion-note"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key takeaway, pages covered, or next step..."
              maxLength={400}
              className="focus-ring w-full px-3 py-2.5 rounded-xl text-sm border border-[var(--border)] resize-none"
              style={{ backgroundColor: 'var(--bg)', color: 'var(--text-main)' }}
            />
          </div>
        </div>

        {/* Actions */}
        {confirmDiscard ? (
          <div className="rounded-2xl p-3.5 border border-[var(--border-strong)] space-y-2.5" style={{ backgroundColor: 'var(--bg)' }}>
            <p className="text-xs font-semibold" style={{ color: 'var(--text-main)' }}>
              Discard this session without saving it to your history?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onDiscard}
                className="focus-ring flex-1 min-h-[42px] rounded-[14px] text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--error)' }}
              >
                Discard session
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="btn-secondary focus-ring flex-1 min-h-[38px] text-xs font-semibold cursor-pointer"
              >
                Keep editing
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() =>
                onSave({
                  subjectId: subjectId || null,
                  topic,
                  notes,
                  status: isRecovered ? 'completed' : pending.status,
                })
              }
              className="btn-primary focus-ring w-full min-h-[46px] px-5 text-sm cursor-pointer"
            >
              Finish &amp; Save Session
            </button>

            <div className="flex items-center gap-2">
              {isRecovered && (
                <button
                  type="button"
                  onClick={() =>
                    onSave({
                      subjectId: subjectId || null,
                      topic,
                      notes,
                      status: 'interrupted',
                    })
                  }
                  className="btn-secondary focus-ring flex-1 min-h-[40px] px-3 text-xs font-semibold cursor-pointer"
                >
                  Save as recovered
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmDiscard(true)}
                className="focus-ring min-h-[40px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[var(--surface-raised)] cursor-pointer mx-auto"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Trash2 size={14} />
                <span>Discard</span>
              </button>
            </div>

            {pending.mode === 'pomodoro' && !isRecovered && (
              <p className="text-[11px] text-center" style={{ color: 'var(--text-secondary)' }}>
                After saving, you&apos;ll be offered a {nextBreakMinutes}m {isLongBreakNext ? 'long' : 'short'} break.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
