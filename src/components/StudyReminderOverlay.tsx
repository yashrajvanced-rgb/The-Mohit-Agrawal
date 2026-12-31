import React, { useState } from 'react';
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Play,
  X,
} from 'lucide-react';
import type { Reminder, Subject } from '../types';
import { formatTime12h, getTodayStr } from '../utils';
import { formatReminderRepeatLabel, getReminderPriority } from '../reminderEngine';

interface StudyReminderOverlayProps {
  reminder: Reminder;
  subject?: Subject;
  onStartFocus: (reminder: Reminder) => void;
  onSnooze: (reminder: Reminder, minutes: number) => void;
  onReschedule: (reminder: Reminder, nextDate: string, nextTime: string) => void;
  onMarkDone: (reminder: Reminder) => void;
  onDismiss: () => void;
}

export const StudyReminderOverlay: React.FC<StudyReminderOverlayProps> = ({
  reminder,
  subject,
  onStartFocus,
  onSnooze,
  onReschedule,
  onMarkDone,
  onDismiss,
}) => {
  const priority = getReminderPriority(reminder);
  const isHigh = priority === 'high';
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [nextDate, setNextDate] = useState(reminder.date || getTodayStr());
  const [nextTime, setNextTime] = useState(reminder.time || '18:00');
  const [rescheduleError, setRescheduleError] = useState('');

  const handleApplyReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextDate || !nextTime) {
      setRescheduleError('Choose both a date and time.');
      return;
    }
    setRescheduleError('');
    onReschedule(reminder, nextDate, nextTime);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between overflow-y-auto motion-modal-backdrop"
      style={{
        background:
          'linear-gradient(175deg, var(--hero-sky-a) 0%, var(--hero-sky-b) 48%, var(--hero-sky-c) 100%)',
        paddingTop: 'max(28px, env(safe-area-inset-top))',
        paddingBottom: 'max(28px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(20px, env(safe-area-inset-left))',
        paddingRight: 'max(20px, env(safe-area-inset-right))',
      }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="study-reminder-title"
      aria-describedby="study-reminder-meta"
    >
      {/* Top quiet header */}
      <div className="w-full max-w-md mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: isHigh ? '#F2727F' : '#5FBF91' }}
            aria-hidden="true"
          />
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F4F1FA]/85">
            Study reminder
          </span>
          {isHigh && (
            <span
              className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide"
              style={{ backgroundColor: 'rgba(242, 114, 127, 0.22)', color: '#FFD2D7' }}
            >
              High priority
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss reminder"
          className="focus-ring motion-press w-11 h-11 rounded-full flex items-center justify-center text-[#F4F1FA]/85 hover:bg-white/10 cursor-pointer"
        >
          <X size={20} />
        </button>
      </div>

      {/* Center focal halo & reminder identity */}
      <div className="w-full max-w-md mx-auto flex flex-col items-center text-center my-auto py-6">
        <div className="relative w-32 h-32 flex items-center justify-center mb-6" aria-hidden="true">
          <span
            className="hero-halo-pulse absolute inset-0 rounded-full border"
            style={{
              borderColor: isHigh ? 'rgba(242, 114, 127, 0.32)' : 'rgba(179, 160, 255, 0.28)',
              backgroundColor: isHigh ? 'rgba(242, 114, 127, 0.08)' : 'rgba(118, 85, 224, 0.12)',
            }}
          />
          <span
            className="absolute inset-4 rounded-full border"
            style={{
              borderColor: isHigh ? 'rgba(242, 114, 127, 0.42)' : 'rgba(95, 191, 145, 0.34)',
              backgroundColor: 'rgba(21, 18, 31, 0.65)',
            }}
          />
          <span
            className="relative w-16 h-16 rounded-full flex items-center justify-center"
            style={{
              backgroundColor: isHigh ? '#F2727F' : '#7655E0',
              color: '#F4F1FA',
            }}
          >
            <BellRing size={28} strokeWidth={2} />
          </span>
        </div>

        <p
          id="study-reminder-meta"
          className="text-xs font-medium text-[#CFC3FF] tabular-nums tracking-wide"
        >
          {formatTime12h(reminder.time)} · {formatReminderRepeatLabel(reminder)}
          {reminder.focusMinutes ? ` · ${reminder.focusMinutes} min focus` : ''}
        </p>

        <h1
          id="study-reminder-title"
          className="mt-2.5 font-display text-[28px] sm:text-[32px] font-bold leading-tight text-[#F4F1FA] tracking-[-0.02em] px-2"
          style={{ textWrap: 'balance' }}
        >
          {reminder.title}
        </h1>

        {subject && (
          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: subject.accentColor }}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-[#F4F1FA]">{subject.name}</span>
          </div>
        )}

        {reminder.description && (
          <p className="mt-3.5 text-sm leading-relaxed text-[#E3DDF2]/85 max-w-sm px-2">
            {reminder.description}
          </p>
        )}

        {/* Inline reschedule panel */}
        {rescheduleOpen && (
          <form
            onSubmit={handleApplyReschedule}
            className="mt-6 w-full max-w-sm rounded-[20px] p-4 border border-white/15 text-left space-y-3 animate-screen-in"
            style={{ backgroundColor: 'rgba(21, 18, 31, 0.86)' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#CFC3FF]">
                Reschedule reminder
              </span>
              <button
                type="button"
                onClick={() => setRescheduleOpen(false)}
                className="text-xs font-medium text-[#B8B1C9] hover:text-[#F4F1FA] cursor-pointer px-2 py-1"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[11px] font-medium text-[#B8B1C9]">Date</span>
                <input
                  type="date"
                  value={nextDate}
                  onChange={(e) => setNextDate(e.target.value)}
                  className="focus-ring mt-1 w-full min-h-[44px] px-2.5 rounded-[12px] bg-[#0B0912]/80 border border-white/15 text-xs text-[#F4F1FA] tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-[#B8B1C9]">Time</span>
                <input
                  type="time"
                  value={nextTime}
                  onChange={(e) => setNextTime(e.target.value)}
                  className="focus-ring mt-1 w-full min-h-[44px] px-2.5 rounded-[12px] bg-[#0B0912]/80 border border-white/15 text-xs text-[#F4F1FA] tabular-nums"
                />
              </label>
            </div>
            {rescheduleError && (
              <p className="text-xs text-[#FFD2D7]">{rescheduleError}</p>
            )}
            <button
              type="submit"
              className="focus-ring motion-press w-full min-h-[46px] rounded-[14px] text-sm font-semibold cursor-pointer"
              style={{ backgroundColor: '#5FBF91', color: '#0B1913' }}
            >
              Save new time
            </button>
          </form>
        )}
      </div>

      {/* Bottom ergonomic action dock */}
      <div className="w-full max-w-md mx-auto space-y-3">
        {/* Primary: Start Focus */}
        <button
          type="button"
          onClick={() => onStartFocus(reminder)}
          className="focus-ring motion-press w-full min-h-[54px] rounded-[16px] flex items-center justify-center gap-2.5 text-[15px] font-bold cursor-pointer"
          style={{
            backgroundColor: '#5FBF91',
            color: '#0B1913',
            boxShadow: '0 10px 26px -10px rgba(95, 191, 145, 0.55)',
          }}
        >
          <Play size={18} fill="currentColor" />
          Start Focus{reminder.focusMinutes ? ` · ${reminder.focusMinutes}m` : ''}
        </button>

        {/* Snooze quick options */}
        <div className="grid grid-cols-3 gap-2">
          {[5, 10, 30].map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => onSnooze(reminder, mins)}
              className="focus-ring motion-press min-h-[48px] rounded-[14px] border border-white/15 text-xs font-semibold text-[#F4F1FA] inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white/12"
              style={{ backgroundColor: 'rgba(21, 18, 31, 0.58)' }}
            >
              <Clock size={14} className="text-[#CFC3FF]" />
              Snooze {mins}m
            </button>
          ))}
        </div>

        {/* Secondary: Reschedule / Mark done / Dismiss */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setRescheduleOpen((v) => !v)}
            className="focus-ring motion-press min-h-[48px] rounded-[14px] border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: rescheduleOpen ? 'rgba(179, 160, 255, 0.22)' : 'transparent',
              borderColor: rescheduleOpen ? 'rgba(179, 160, 255, 0.45)' : 'rgba(255,255,255,0.14)',
              color: '#F4F1FA',
            }}
          >
            <CalendarClock size={15} />
            Reschedule
          </button>

          <button
            type="button"
            onClick={() => onMarkDone(reminder)}
            className="focus-ring motion-press min-h-[48px] rounded-[14px] border border-white/14 text-xs font-semibold text-[#E3F4EC] inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white/10"
          >
            <CheckCircle2 size={15} />
            Mark done
          </button>

          <button
            type="button"
            onClick={onDismiss}
            className="focus-ring motion-press min-h-[48px] rounded-[14px] border border-white/14 text-xs font-semibold text-[#FFD2D7] inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white/10"
          >
            <X size={15} />
            Dismiss
          </button>
        </div>

        {/* Honest platform disclosure */}
        <p className="text-center text-[11px] text-[#B8B1C9]/80 pt-1">
          In-app study alert · not a phone call
        </p>
      </div>
    </div>
  );
};
