import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MessageSquareText,
  Sparkles,
  Trash2,
  X,
  Plus,
  LayoutTemplate,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import type { Routine, RoutineActivity, RoutineCategory, Subject } from '../types';
import {
  ALL_DAYS,
  BUILTIN_ROUTINE_TEMPLATES,
  CATEGORY_META,
  DEFAULT_PRIORITY_ORDER,
  addMinutesHHMM,
  computeDurationMinutes,
  computeSleepDurationMinutes,
  parseNaturalRoutine,
} from '../routine/engine';
import { formatDurationCompact, formatTimeDisplay, generateId } from '../utils';
import { PillButton, SegmentedPill, SoftCard } from './ui';

type SetupMode = 'guided' | 'natural' | 'templates' | 'manual';

interface RoutineSetupModalProps {
  open: boolean;
  subjects: Subject[];
  existingRoutine?: Routine | null;
  onClose: () => void;
  onSaveRoutine: (routine: Routine) => void;
}

const EXAMPLE_NATURAL =
  'I wake up at 5 AM. I freshen up and exercise. I study from 7 AM to 12 PM. I have lunch at 12:30. At 1 PM I pick up my brother from school. I play from 4 PM to 5 PM. I study again from 6 PM to 9 PM and sleep at 10 PM.';

const MORNING_PRESETS = ['Freshen up', 'Bathing', 'Exercise', 'Meditation', 'Breakfast', 'Morning revision'];
const PERSONAL_PRESETS = ['Sports / Play', 'Walking', 'Hobbies', 'Entertainment', 'Family time', 'Relaxation'];

export function RoutineSetupModal({
  open,
  subjects,
  existingRoutine,
  onClose,
  onSaveRoutine,
}: RoutineSetupModalProps) {
  const [mode, setMode] = useState<SetupMode>('natural');
  const [routineName, setRoutineName] = useState(existingRoutine?.name || 'My Daily Routine');

  // Shared Guided state (Stages A–F)
  const [stage, setStage] = useState<number>(0); // 0=A, 1=B, 2=C, 3=D, 4=E, 5=F
  const [wakeTime, setWakeTime] = useState(existingRoutine?.wakeTime || '05:30');
  const [sleepTime, setSleepTime] = useState(existingRoutine?.sleepTime || '22:00');
  const [sameEveryDay, setSameEveryDay] = useState(existingRoutine?.sameEveryDay ?? true);
  const [weekendWake, setWeekendWake] = useState(existingRoutine?.weekendWakeTime || '07:00');
  const [weekendSleep, setWeekendSleep] = useState(existingRoutine?.weekendSleepTime || '23:00');
  const [dailyStudyGoal, setDailyStudyGoal] = useState(existingRoutine?.dailyStudyGoalMinutes || 240);
  const [draftActivities, setDraftActivities] = useState<RoutineActivity[]>([]);

  // Stage B/C/D/E mini inputs
  const [selectedMorning, setSelectedMorning] = useState<string[]>(['Freshen up', 'Breakfast']);
  const [customMorning, setCustomMorning] = useState('');
  const [fixedTitle, setFixedTitle] = useState('');
  const [fixedStart, setFixedStart] = useState('08:30');
  const [fixedEnd, setFixedEnd] = useState('14:00');
  const [fixedTravel, setFixedTravel] = useState(0);
  const [studyTitle, setStudyTitle] = useState('Accounts / Core Study');
  const [studyStart, setStudyStart] = useState('18:00');
  const [studyEnd, setStudyEnd] = useState('20:30');
  const [studySubjectId, setStudySubjectId] = useState('');
  const [studyFocusMethod, setStudyFocusMethod] = useState<'25/5' | '50/15' | 'custom' | 'stopwatch'>('50/15');
  const [selectedPersonal, setSelectedPersonal] = useState<string[]>(['Walking']);

  // Natural language state
  const [naturalText, setNaturalText] = useState('');
  const [parsedPreview, setParsedPreview] = useState<ReturnType<typeof parseNaturalRoutine> | null>(null);

  const sleepMins = useMemo(() => computeSleepDurationMinutes(sleepTime, wakeTime), [sleepTime, wakeTime]);
  const sleepWarning = sleepMins < 300 ? 'Sleep duration is under 5 hours — please verify AM/PM.' : sleepMins > 720 ? 'Sleep duration is over 12 hours — please verify AM/PM.' : null;

  if (!open) return null;

  const handleParseNatural = () => {
    if (!naturalText.trim()) return;
    const res = parseNaturalRoutine(naturalText, subjects);
    setParsedPreview(res);
    if (res.wakeTime) setWakeTime(res.wakeTime);
    if (res.sleepTime) setSleepTime(res.sleepTime);
    setDraftActivities(res.activities);
  };

  const buildGuidedActivities = (): RoutineActivity[] => {
    const acts: RoutineActivity[] = [...draftActivities];
    // Add selected morning presets sequentially after wake time if not already present
    let mCursor = wakeTime;
    for (const label of selectedMorning) {
      if (acts.some((a) => a.title.toLowerCase() === label.toLowerCase())) continue;
      const isStudy = label.toLowerCase().includes('revision');
      const dur = label.toLowerCase().includes('exercise') ? 30 : 25;
      acts.push({
        id: generateId(),
        title: label,
        category: isStudy ? 'study' : label.toLowerCase().includes('breakfast') ? 'meal' : 'morning',
        startTime: mCursor,
        endTime: addMinutesHHMM(mCursor, dur),
        durationMinutes: dur,
        fixed: label.toLowerCase().includes('breakfast'),
        priority: isStudy ? 1 : 2,
        days: ALL_DAYS,
        focusMethod: isStudy ? '25/5' : undefined,
      });
      mCursor = addMinutesHHMM(mCursor, dur);
    }

    // Add personal presets in the late afternoon if not already added
    let pCursor = '16:30';
    for (const label of selectedPersonal) {
      if (acts.some((a) => a.title.toLowerCase() === label.toLowerCase())) continue;
      const isEx = /(sport|play|walk)/i.test(label);
      acts.push({
        id: generateId(),
        title: label,
        category: isEx ? 'exercise' : 'personal',
        startTime: pCursor,
        endTime: addMinutesHHMM(pCursor, 45),
        durationMinutes: 45,
        fixed: false,
        priority: isEx ? 2 : 3,
        days: ALL_DAYS,
      });
      pCursor = addMinutesHHMM(pCursor, 50);
    }
    return acts;
  };

  const commitRoutine = (activities: RoutineActivity[], name = routineName, customWake = wakeTime, customSleep = sleepTime, customGoal = dailyStudyGoal, customSame = sameEveryDay, wWake = weekendWake, wSleep = weekendSleep) => {
    const now = Date.now();
    const routine: Routine = {
      id: existingRoutine?.id || generateId(),
      name: name.trim() || 'My Daily Routine',
      wakeTime: customWake,
      sleepTime: customSleep,
      sameEveryDay: customSame,
      weekendWakeTime: customSame ? undefined : wWake,
      weekendSleepTime: customSame ? undefined : wSleep,
      dailyStudyGoalMinutes: customGoal,
      priorityOrder: existingRoutine?.priorityOrder || [...DEFAULT_PRIORITY_ORDER],
      activities,
      active: true,
      createdAt: existingRoutine?.createdAt || now,
      updatedAt: now,
    };
    onSaveRoutine(routine);
    onClose();
  };

  const addFixedDraft = () => {
    if (!fixedTitle.trim()) return;
    setDraftActivities((prev) => [
      ...prev,
      {
        id: generateId(),
        title: fixedTitle.trim(),
        category: 'commitment',
        startTime: fixedStart,
        endTime: fixedEnd,
        durationMinutes: computeDurationMinutes(fixedStart, fixedEnd),
        fixed: true,
        priority: 1,
        days: ALL_DAYS,
        travelMinutes: fixedTravel > 0 ? fixedTravel : undefined,
      },
    ]);
    setFixedTitle('');
  };

  const addStudyDraft = () => {
    if (!studyTitle.trim()) return;
    setDraftActivities((prev) => [
      ...prev,
      {
        id: generateId(),
        title: studyTitle.trim(),
        category: 'study',
        startTime: studyStart,
        endTime: studyEnd,
        durationMinutes: computeDurationMinutes(studyStart, studyEnd),
        fixed: false,
        priority: 1,
        days: ALL_DAYS,
        subjectId: studySubjectId || undefined,
        focusMethod: studyFocusMethod,
      },
    ]);
    setStudyTitle('');
  };

  const stageNames = ['Sleep & Wake', 'Morning', 'Fixed', 'Study', 'Personal', 'Review'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4 motion-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Create or setup routine"
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] border border-[var(--border)] overflow-hidden motion-modal-panel"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[19px] font-bold">Personal Day Architect</h2>
            <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              Tell Arthovate how your day works — organize it locally & offline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup"
            className="focus-ring w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-5 pt-3 pb-2 border-b border-[var(--border)] overflow-x-auto">
          <SegmentedPill
            tone="purple"
            value={mode}
            onChange={setMode}
            options={[
              { id: 'natural', label: 'Describe Day', icon: MessageSquareText },
              { id: 'guided', label: 'Guided', icon: Sparkles },
              { id: 'templates', label: 'Templates', icon: LayoutTemplate },
              { id: 'manual', label: 'Manual', icon: SlidersHorizontal },
            ]}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* ---------------- MODE 1: NATURAL LANGUAGE ---------------- */}
          {mode === 'natural' && (
            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Routine name
                </span>
                <input
                  type="text"
                  value={routineName}
                  onChange={(e) => setRoutineName(e.target.value)}
                  className="focus-ring w-full px-3.5 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px]"
                  style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                />
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold">Describe your day in your own words</span>
                  <button
                    type="button"
                    onClick={() => setNaturalText(EXAMPLE_NATURAL)}
                    className="focus-ring text-[12px] font-semibold cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    Try example
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={naturalText}
                  onChange={(e) => setNaturalText(e.target.value)}
                  placeholder="Describe your day in your own words... (English or Hinglish supported, e.g., 'Subah 5 baje uthta hu. 7 se 9 baje padhai. Lunch at 12:30. Raat 10 baje sota hu.')"
                  className="focus-ring w-full px-4 py-3 rounded-[18px] border border-[var(--border)] text-[14px] leading-relaxed"
                  style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Deterministic local parser — no external AI API used.
                  </span>
                  <PillButton tone="purple" onClick={handleParseNatural} disabled={!naturalText.trim()}>
                    <Sparkles size={15} />
                    Organize my day
                  </PillButton>
                </div>
              </div>

              {parsedPreview && (
                <div className="space-y-3 pt-2 border-t border-[var(--border)]">
                  <div className="flex flex-wrap gap-2 text-[12px] font-semibold">
                    <span className="px-3 py-1 rounded-full" style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}>
                      Wake: {formatTimeDisplay(wakeTime)}
                    </span>
                    <span className="px-3 py-1 rounded-full" style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}>
                      Sleep: {formatTimeDisplay(sleepTime)} ({formatDurationCompact(sleepMins)})
                    </span>
                    <span className="px-3 py-1 rounded-full" style={{ backgroundColor: 'var(--habits-tint)', color: 'var(--habits)' }}>
                      {draftActivities.length} activities extracted
                    </span>
                  </div>

                  {parsedPreview.clarifications.length > 0 && (
                    <SoftCard tinted="amber" className="p-3.5 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: 'var(--money)' }}>
                        <AlertCircle size={14} />
                        Please clarify:
                      </div>
                      {parsedPreview.clarifications.map((c, idx) => (
                        <p key={idx} className="text-[12px]">• {c}</p>
                      ))}
                    </SoftCard>
                  )}

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {draftActivities.map((act) => (
                      <div
                        key={act.id}
                        className="p-3 rounded-[14px] border border-[var(--border)] flex items-center justify-between gap-2 text-[13px]"
                        style={{ backgroundColor: 'var(--bg)' }}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{act.title}</div>
                          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatTimeDisplay(act.startTime)} – {formatTimeDisplay(act.endTime)} · {CATEGORY_META[act.category].label}
                            {act.fixed ? ' · Fixed' : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDraftActivities((prev) => prev.filter((x) => x.id !== act.id))}
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer shrink-0"
                          aria-label={`Remove ${act.title}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <PillButton
                      tone="purple"
                      disabled={draftActivities.length === 0}
                      onClick={() => commitRoutine(draftActivities)}
                    >
                      <Check size={16} />
                      Save Routine ({draftActivities.length} blocks)
                    </PillButton>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ---------------- MODE 2: GUIDED CONVERSATION (Stages A–F) ---------------- */}
          {mode === 'guided' && (
            <div className="space-y-4">
              {/* Stage indicator */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {stageNames.map((name, idx) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setStage(idx)}
                    className="focus-ring px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor: stage === idx ? 'var(--primary)' : idx < stage ? 'var(--habits-tint)' : 'var(--surface-raised)',
                      color: stage === idx ? 'var(--on-primary)' : idx < stage ? 'var(--habits)' : 'var(--text-secondary)',
                    }}
                  >
                    {idx + 1}. {name}
                  </button>
                ))}
              </div>

              {stage === 0 && (
                <SoftCard className="space-y-4">
                  <h3 className="font-display text-[17px] font-bold">When do you sleep and wake up?</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Wake up time</span>
                      <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className="focus-ring w-full px-3 py-2.5 rounded-[12px] border border-[var(--border)]" style={{ backgroundColor: 'var(--surface-raised)' }} />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Sleep time</span>
                      <input type="time" value={sleepTime} onChange={(e) => setSleepTime(e.target.value)} className="focus-ring w-full px-3 py-2.5 rounded-[12px] border border-[var(--border)]" style={{ backgroundColor: 'var(--surface-raised)' }} />
                    </label>
                  </div>
                  <div className="text-[13px] font-semibold tabular-nums" style={{ color: sleepWarning ? 'var(--error)' : 'var(--habits)' }}>
                    Sleep duration: {formatDurationCompact(sleepMins)} (overnight handled automatically)
                    {sleepWarning && <div className="text-[12px] mt-1">{sleepWarning}</div>}
                  </div>
                  <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer">
                    <input type="checkbox" checked={sameEveryDay} onChange={(e) => setSameEveryDay(e.target.checked)} className="accent-[var(--primary)]" />
                    Same sleep schedule every day
                  </label>
                  {!sameEveryDay && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>Weekend wake</span>
                        <input type="time" value={weekendWake} onChange={(e) => setWeekendWake(e.target.value)} className="focus-ring w-full px-3 py-2 rounded-[12px] border border-[var(--border)]" style={{ backgroundColor: 'var(--surface-raised)' }} />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>Weekend sleep</span>
                        <input type="time" value={weekendSleep} onChange={(e) => setWeekendSleep(e.target.value)} className="focus-ring w-full px-3 py-2 rounded-[12px] border border-[var(--border)]" style={{ backgroundColor: 'var(--surface-raised)' }} />
                      </label>
                    </div>
                  )}
                </SoftCard>
              )}

              {stage === 1 && (
                <SoftCard className="space-y-3">
                  <h3 className="font-display text-[17px] font-bold">What happens right after waking up?</h3>
                  <div className="flex flex-wrap gap-2">
                    {MORNING_PRESETS.map((item) => {
                      const active = selectedMorning.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() =>
                            setSelectedMorning((prev) =>
                              prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                            )
                          }
                          className="focus-ring px-3.5 py-2 rounded-full text-[13px] font-semibold border cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--primary)' : 'var(--surface-raised)',
                            color: active ? 'var(--on-primary)' : 'var(--text-main)',
                            borderColor: active ? 'var(--primary)' : 'var(--border)',
                          }}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customMorning}
                      onChange={(e) => setCustomMorning(e.target.value)}
                      placeholder="Add custom morning activity..."
                      className="focus-ring flex-1 px-3 py-2 rounded-[12px] border border-[var(--border)] text-[13px]"
                      style={{ backgroundColor: 'var(--surface-raised)' }}
                    />
                    <PillButton
                      variant="soft"
                      tone="purple"
                      onClick={() => {
                        if (!customMorning.trim()) return;
                        setSelectedMorning((prev) => [...prev, customMorning.trim()]);
                        setCustomMorning('');
                      }}
                    >
                      <Plus size={15} />
                      Add
                    </PillButton>
                  </div>
                </SoftCard>
              )}

              {stage === 2 && (
                <SoftCard className="space-y-3">
                  <h3 className="font-display text-[17px] font-bold">Any fixed commitments? (School, tuition, meals)</h3>
                  <div className="space-y-2.5">
                    <input type="text" value={fixedTitle} onChange={(e) => setFixedTitle(e.target.value)} placeholder="e.g., School, Tuition, Lunch" className="focus-ring w-full px-3.5 py-2 rounded-[12px] border border-[var(--border)] text-[14px]" style={{ backgroundColor: 'var(--surface-raised)' }} />
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[11px] space-y-1 block">Start<input type="time" value={fixedStart} onChange={(e) => setFixedStart(e.target.value)} className="focus-ring w-full px-2 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface-raised)' }} /></label>
                      <label className="text-[11px] space-y-1 block">End<input type="time" value={fixedEnd} onChange={(e) => setFixedEnd(e.target.value)} className="focus-ring w-full px-2 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface-raised)' }} /></label>
                      <label className="text-[11px] space-y-1 block">Travel (m)<input type="number" min={0} max={120} value={fixedTravel} onChange={(e) => setFixedTravel(Number(e.target.value) || 0)} className="focus-ring w-full px-2 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface-raised)' }} /></label>
                    </div>
                    <PillButton variant="soft" tone="rose" onClick={addFixedDraft} disabled={!fixedTitle.trim()}>
                      <Plus size={14} /> Add fixed commitment
                    </PillButton>
                  </div>
                  {draftActivities.filter((a) => a.fixed).length > 0 && (
                    <div className="space-y-1.5 pt-2">
                      {draftActivities.filter((a) => a.fixed).map((a) => (
                        <div key={a.id} className="text-[12px] flex items-center justify-between px-3 py-2 rounded-[10px]" style={{ backgroundColor: 'var(--bg)' }}>
                          <span><strong>{a.title}</strong> · {formatTimeDisplay(a.startTime)}–{formatTimeDisplay(a.endTime)}</span>
                          <button type="button" onClick={() => setDraftActivities((p) => p.filter((x) => x.id !== a.id))} className="cursor-pointer"><Trash2 size={13} /></button>
                        </div>
                      ))}
                    </div>
                  )}
                </SoftCard>
              )}

              {stage === 3 && (
                <SoftCard className="space-y-3">
                  <h3 className="font-display text-[17px] font-bold">Study blocks & daily target</h3>
                  <label className="block space-y-1">
                    <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>Daily study target: <strong>{formatDurationCompact(dailyStudyGoal)}</strong></span>
                    <input type="range" min={60} max={600} step={30} value={dailyStudyGoal} onChange={(e) => setDailyStudyGoal(Number(e.target.value))} className="w-full accent-[var(--primary)]" />
                  </label>
                  <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
                    <input type="text" value={studyTitle} onChange={(e) => setStudyTitle(e.target.value)} placeholder="Study block title" className="focus-ring w-full px-3.5 py-2 rounded-[12px] border border-[var(--border)] text-[14px]" style={{ backgroundColor: 'var(--surface-raised)' }} />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <label className="text-[11px] space-y-1 block">Start<input type="time" value={studyStart} onChange={(e) => setStudyStart(e.target.value)} className="focus-ring w-full px-2 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface-raised)' }} /></label>
                      <label className="text-[11px] space-y-1 block">End<input type="time" value={studyEnd} onChange={(e) => setStudyEnd(e.target.value)} className="focus-ring w-full px-2 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface-raised)' }} /></label>
                      <label className="text-[11px] space-y-1 block">Subject
                        <select value={studySubjectId} onChange={(e) => setStudySubjectId(e.target.value)} className="focus-ring w-full px-2 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface-raised)' }}>
                          <option value="">Any</option>
                          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      </label>
                      <label className="text-[11px] space-y-1 block">Focus
                        <select value={studyFocusMethod} onChange={(e) => setStudyFocusMethod(e.target.value as '25/5' | '50/15' | 'custom' | 'stopwatch')} className="focus-ring w-full px-2 py-2 rounded-[10px] border border-[var(--border)] text-[12px]" style={{ backgroundColor: 'var(--surface-raised)' }}>
                          <option value="25/5">25/5</option>
                          <option value="50/15">50/15</option>
                          <option value="stopwatch">Stopwatch</option>
                        </select>
                      </label>
                    </div>
                    <PillButton variant="soft" tone="purple" onClick={addStudyDraft} disabled={!studyTitle.trim()}>
                      <Plus size={14} /> Add study block
                    </PillButton>
                  </div>
                </SoftCard>
              )}

              {stage === 4 && (
                <SoftCard className="space-y-3">
                  <h3 className="font-display text-[17px] font-bold">Personal life & recovery (optional)</h3>
                  <div className="flex flex-wrap gap-2">
                    {PERSONAL_PRESETS.map((item) => {
                      const active = selectedPersonal.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() =>
                            setSelectedPersonal((prev) =>
                              prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                            )
                          }
                          className="focus-ring px-3.5 py-2 rounded-full text-[13px] font-semibold border cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--habits)' : 'var(--surface-raised)',
                            color: active ? '#FFFFFF' : 'var(--text-main)',
                            borderColor: active ? 'var(--habits)' : 'var(--border)',
                          }}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </SoftCard>
              )}

              {stage === 5 && (
                <SoftCard className="space-y-3">
                  <h3 className="font-display text-[17px] font-bold">Review & Save</h3>
                  <input type="text" value={routineName} onChange={(e) => setRoutineName(e.target.value)} className="focus-ring w-full px-3.5 py-2 rounded-[12px] border border-[var(--border)] text-[14px] font-semibold" style={{ backgroundColor: 'var(--surface-raised)' }} />
                  <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                    Wake {formatTimeDisplay(wakeTime)} · Sleep {formatTimeDisplay(sleepTime)} ({formatDurationCompact(sleepMins)}) · Study target {formatDurationCompact(dailyStudyGoal)}
                  </p>
                  <p className="text-[13px]">
                    Includes {selectedMorning.length} morning, {draftActivities.filter((a) => a.fixed).length} fixed, {draftActivities.filter((a) => a.category === 'study').length} study, and {selectedPersonal.length} personal blocks.
                  </p>
                  <PillButton tone="purple" onClick={() => commitRoutine(buildGuidedActivities())}>
                    <Check size={16} />
                    Create Routine
                  </PillButton>
                </SoftCard>
              )}

              <div className="flex items-center justify-between pt-2">
                <PillButton variant="outline" disabled={stage === 0} onClick={() => setStage((s) => Math.max(0, s - 1))}>
                  <ArrowLeft size={15} /> Back
                </PillButton>
                {stage < 5 ? (
                  <PillButton tone="purple" onClick={() => setStage((s) => Math.min(5, s + 1))}>
                    {stage === 4 ? 'Review' : 'Next'} <ArrowRight size={15} />
                  </PillButton>
                ) : null}
              </div>
            </div>
          )}

          {/* ---------------- MODE 3: TEMPLATES ---------------- */}
          {mode === 'templates' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {BUILTIN_ROUTINE_TEMPLATES.map((tpl) => (
                <SoftCard key={tpl.id} className="space-y-2.5 flex flex-col justify-between border border-[var(--border)]">
                  <div className="space-y-1">
                    <div className="font-display font-bold text-[15px]">{tpl.name}</div>
                    <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      {tpl.description}
                    </p>
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                      {tpl.routine.activities.length} activities · Goal {formatDurationCompact(tpl.routine.dailyStudyGoalMinutes)}
                    </p>
                  </div>
                  <PillButton
                    variant="soft"
                    tone="purple"
                    onClick={() =>
                      commitRoutine(
                        tpl.routine.activities.map((a) => ({ ...a, id: generateId() })),
                        tpl.name,
                        tpl.routine.wakeTime,
                        tpl.routine.sleepTime,
                        tpl.routine.dailyStudyGoalMinutes,
                        tpl.routine.sameEveryDay,
                        tpl.routine.weekendWakeTime || '07:30',
                        tpl.routine.weekendSleepTime || '23:00'
                      )
                    }
                  >
                    Use template
                  </PillButton>
                </SoftCard>
              ))}
            </div>
          )}

          {/* ---------------- MODE 4: MANUAL START ---------------- */}
          {mode === 'manual' && (
            <SoftCard className="space-y-4">
              <h3 className="font-display text-[17px] font-bold">Start with a clean schedule</h3>
              <label className="block space-y-1">
                <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>Routine name</span>
                <input type="text" value={routineName} onChange={(e) => setRoutineName(e.target.value)} className="focus-ring w-full px-3.5 py-2.5 rounded-[12px] border border-[var(--border)] text-[14px]" style={{ backgroundColor: 'var(--surface-raised)' }} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 block"><span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>Wake up</span><input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className="focus-ring w-full px-3 py-2.5 rounded-[12px] border border-[var(--border)]" style={{ backgroundColor: 'var(--surface-raised)' }} /></label>
                <label className="space-y-1 block"><span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>Sleep</span><input type="time" value={sleepTime} onChange={(e) => setSleepTime(e.target.value)} className="focus-ring w-full px-3 py-2.5 rounded-[12px] border border-[var(--border)]" style={{ backgroundColor: 'var(--surface-raised)' }} /></label>
              </div>
              <PillButton tone="purple" onClick={() => commitRoutine([])}>
                <Plus size={15} /> Create blank routine
              </PillButton>
            </SoftCard>
          )}
        </div>
      </div>
    </div>
  );
}
