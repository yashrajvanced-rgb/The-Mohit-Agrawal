import { useRef, useState } from 'react';
import {
  Download,
  Upload,
  Trash2,
  Bell,
  Plus,
  X,
  RotateCcw,
  Sun,
  Moon,
  Monitor,
  BookOpen,
  Timer,
  CalendarClock,
  Sliders,
  Database,
  Pencil,
  Check,
  User,
  Volume2,
  Info,
} from 'lucide-react';
import type {
  AccentTheme,
  AppData,
  ExamCountdown,
  FocusEngineMode,
  Settings,
  Subject,
  ThemeMode,
} from '../types';
import { addDays, downloadTextFile, formatDuration, formatShortDate, generateId, getTodayStr } from '../utils';
import {
  CurvedHeader,
  IconTile,
  PillButton,
  SegmentedPill,
  SoftCard,
} from '../components/ui';

interface SettingsScreenProps {
  data: AppData;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onAddSubject: (subject: Subject) => void;
  onUpdateSubject: (id: string, patch: Partial<Subject>) => void;
  onRemoveSubject: (id: string) => void;
  onAddExam: (exam: ExamCountdown) => void;
  onUpdateExam: (id: string, patch: Partial<ExamCountdown>) => void;
  onDeleteExam: (id: string) => void;
  onOpenReminders: () => void;
  onImportData: (imported: AppData) => void;
  onResetAll: () => void;
  onReplayOnboarding: () => void;
}

const SUBJECT_SWATCHES = ['#7655E0', '#B3A0FF', '#5FBF91', '#E8B45A', '#8EC0F0', '#EFA3BA'];
const ACCENT_OPTIONS: { id: AccentTheme; label: string; color: string }[] = [
  { id: 'purple', label: 'Arthovate Purple', color: '#7655E0' },
  { id: 'sage', label: 'Forest Sage', color: '#5FBF91' },
  { id: 'amber', label: 'Warm Amber', color: '#E8B45A' },
  { id: 'rose', label: 'Soft Rose', color: '#F2A8C0' },
];

export function SettingsScreen({
  data,
  onUpdateSettings,
  onAddSubject,
  onUpdateSubject,
  onRemoveSubject,
  onAddExam,
  onUpdateExam,
  onDeleteExam,
  onOpenReminders,
  onImportData,
  onResetAll,
  onReplayOnboarding,
}: SettingsScreenProps) {
  const { settings, subjects, exams, sessions } = data;
  const totalFocusMins = Math.round(
    sessions.filter((s) => s.durationMinutes >= 1).reduce((sum, s) => sum + s.durationMinutes, 0)
  );
  const initials = (settings.displayName || 'S')
    .trim()
    .split(/\s+/)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .slice(0, 2)
    .join('') || 'S';
  const [newSubject, setNewSubject] = useState('');
  const [newTag, setNewTag] = useState('');
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamDate, setNewExamDate] = useState(addDays(getTodayStr(), 14));
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [editExamTitle, setEditExamTitle] = useState('');
  const [editExamDate, setEditExamDate] = useState('');
  const [notifFeedback, setNotifFeedback] = useState('');
  const [importFeedback, setImportFeedback] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifFeedback('Browser notifications are unavailable here. Audio chimes stay active.');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      onUpdateSettings({ notificationsEnabled: res === 'granted' });
      setNotifFeedback(
        res === 'granted'
          ? 'Notifications enabled.'
          : 'Permission declined; audio chimes remain active.'
      );
    } catch {
      setNotifFeedback('Could not update notification permission.');
    }
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newSubject.trim();
    if (!cleaned) return;
    onAddSubject({
      id: generateId(),
      name: cleaned,
      accentColor: SUBJECT_SWATCHES[subjects.length % SUBJECT_SWATCHES.length],
    });
    setNewSubject('');
  };

  const handleAddExamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newExamTitle.trim();
    if (!cleaned || !newExamDate) return;
    onAddExam({
      id: generateId(),
      title: cleaned,
      date: newExamDate,
      subjectId: subjects[0]?.id,
    });
    setNewExamTitle('');
    setNewExamDate(addDays(getTodayStr(), 14));
  };

  const startEditExam = (exam: ExamCountdown) => {
    setEditingExamId(exam.id);
    setEditExamTitle(exam.title);
    setEditExamDate(exam.date);
  };

  const saveEditExam = (id: string) => {
    if (!editExamTitle.trim() || !editExamDate) return;
    onUpdateExam(id, { title: editExamTitle.trim(), date: editExamDate });
    setEditingExamId(null);
  };

  const handleExportAll = () => {
    downloadTextFile(
      `arthovate-study-backup-${getTodayStr()}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppData;
        if (parsed && parsed.settings && Array.isArray(parsed.tasks)) {
          onImportData(parsed);
          setImportFeedback('Backup restored successfully.');
        } else {
          setImportFeedback('That file does not look like an Arthovate Study backup.');
        }
      } catch {
        setImportFeedback('Could not read JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportMarkdownBundle = () => {
    const bundle = data.notes
      .map(
        (n) =>
          `# ${n.title || 'Untitled note'}\n\n*Tags: ${n.tags.join(', ') || 'none'}*\n\n${n.content}\n`
      )
      .join('\n---\n\n');
    downloadTextFile(
      `arthovate-study-notes-${getTodayStr()}.md`,
      bundle || '# Arthovate Study Notes\n\nNo notes yet.\n',
      'text/markdown;charset=utf-8'
    );
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTag.trim();
    if (!cleaned || settings.customTags.includes(cleaned)) {
      setNewTag('');
      return;
    }
    onUpdateSettings({ customTags: [...settings.customTags, cleaned] });
    setNewTag('');
  };

  const approxStorageKb = Math.max(1, Math.round(JSON.stringify(data).length / 1024));
  const sortedExams = [...exams].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <CurvedHeader
      tone="purple"
      title="Settings"
      subtitle="Personalize your study rhythm. Everything stays offline on this device."
    >
      <div className="space-y-5 max-w-3xl">
        {/* Profile Card */}
        <SoftCard className="space-y-4">
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-bold shrink-0"
              style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
            >
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-lg font-bold truncate">{settings.displayName}</h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5">
                {formatDuration(totalFocusMins)} lifetime focus · {sessions.length} sessions · {data.reminders.length} reminders
              </p>
            </div>
            <PillButton tone="purple" variant="soft" onClick={onOpenReminders} className="shrink-0">
              <Bell size={14} />
              Reminders
            </PillButton>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="block">
              <span className="text-xs font-semibold flex items-center gap-1.5 mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                <User size={13} />
                Display name
              </span>
              <input
                type="text"
                value={settings.displayName}
                onChange={(e) => onUpdateSettings({ displayName: e.target.value })}
                placeholder="Your name"
                className="focus-ring w-full min-h-[42px] px-3.5 rounded-[14px] text-sm border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold mb-1.5 block" style={{ color: 'var(--text-secondary)' }}>
                Default focus mode
              </span>
              <select
                value={settings.defaultFocusMode}
                onChange={(e) => onUpdateSettings({ defaultFocusMode: e.target.value as FocusEngineMode })}
                className="focus-ring w-full min-h-[42px] px-3 rounded-[14px] text-sm border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              >
                <option value="dial">Radial Dial</option>
                <option value="pomodoro">Pomodoro Cycles</option>
                <option value="stopwatch">Open Stopwatch</option>
                <option value="custom">Custom Minutes</option>
              </select>
            </label>
          </div>
        </SoftCard>

        {/* Theme & Accessibility */}
        <SoftCard className="space-y-5">
          <div className="flex items-center gap-3">
            <IconTile icon={Sliders} tone="purple" size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold">Appearance</h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Dark purple identity default, calm lavender light, and accent color
              </p>
            </div>
          </div>

          <SegmentedPill<ThemeMode>
            tone="purple"
            value={settings.theme}
            onChange={(mode) => onUpdateSettings({ theme: mode })}
            className="w-full"
            options={[
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'system', label: 'System', icon: Monitor },
            ]}
          />

          <div className="space-y-2">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Accent palette
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ACCENT_OPTIONS.map((opt) => {
                const active = settings.accentTheme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ accentTheme: opt.id })}
                    className="focus-ring min-h-[42px] px-3 rounded-[14px] border flex items-center gap-2 text-xs font-semibold cursor-pointer transition"
                    style={{
                      backgroundColor: active ? 'var(--primary-tint)' : 'var(--bg)',
                      borderColor: active ? 'var(--primary)' : 'var(--border)',
                      color: active ? 'var(--text-main)' : 'var(--text-secondary)',
                    }}
                  >
                    <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: opt.color }} />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Text size
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[1, 1.15, 1.3, 1.5].map((scale) => {
                const active = settings.fontScale === scale;
                return (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => onUpdateSettings({ fontScale: scale })}
                    className="focus-ring min-h-[42px] rounded-[14px] text-xs font-bold tabular-nums border transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--primary-tint)' : 'var(--bg)',
                      borderColor: active ? 'var(--primary)' : 'var(--border)',
                      color: active ? 'var(--primary)' : 'var(--text-main)',
                    }}
                  >
                    {Math.round(scale * 100)}%
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[var(--border)]">
            <label className="flex items-center justify-between gap-4 py-3 cursor-pointer">
              <div>
                <div className="text-sm font-semibold">Reduce motion</div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Minimizes screen transitions, dial breathing, and confetti
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.reducedMotion}
                onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
                className="w-5 h-5 accent-[var(--primary)] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-3 cursor-pointer">
              <div>
                <div className="text-sm font-semibold">Haptic feedback</div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Subtle vibration on toggles, starts, and completions
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.hapticsEnabled}
                onChange={(e) => onUpdateSettings({ hapticsEnabled: e.target.checked })}
                className="w-5 h-5 accent-[var(--primary)] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-3 cursor-pointer">
              <div className="flex items-start gap-3">
                <Volume2 size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--primary)' }} />
                <div>
                  <div className="text-sm font-semibold">Completion chime</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Gentle Web Audio triad when a focus session or reminder triggers
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
                className="w-5 h-5 accent-[var(--primary)] cursor-pointer"
              />
            </label>

            <div className="flex items-start justify-between gap-4 py-3">
              <div className="flex items-start gap-3 min-w-0">
                <Bell size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--primary)' }} />
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-semibold">Study notifications</div>
                  <div className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {notifFeedback ||
                      (typeof window === 'undefined' || !('Notification' in window)
                        ? 'System notifications are unavailable in this runtime. In-app banners and audio chimes stay active while the app is open.'
                        : Notification.permission === 'granted'
                          ? 'Allowed while the app is open. Background/reboot Android alarms require the native local-notifications plugin.'
                          : Notification.permission === 'denied'
                            ? 'Blocked by browser/system settings. Re-enable notifications in device settings to receive alerts.'
                            : 'Tap Enable to allow gentle alerts when a focus block or study reminder is due.')}
                  </div>
                  <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                    Status:{' '}
                    {typeof window === 'undefined' || !('Notification' in window)
                      ? 'In-app only (no native alarm plugin installed)'
                      : Notification.permission === 'granted'
                        ? settings.notificationsEnabled
                          ? 'Enabled'
                          : 'Paused in app'
                        : Notification.permission === 'denied'
                          ? 'Permission denied'
                          : 'Not yet enabled'}
                  </div>
                </div>
              </div>
              <PillButton
                tone="purple"
                variant={settings.notificationsEnabled ? 'soft' : 'outline'}
                onClick={handleRequestNotifications}
                className="min-h-[44px] px-4 text-xs shrink-0"
              >
                {settings.notificationsEnabled ? 'Enabled' : 'Enable'}
              </PillButton>
            </div>
          </div>
        </SoftCard>

        {/* Timer Defaults */}
        <SoftCard className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile icon={Timer} tone="sky" size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold">Timer defaults</h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Customize session lengths and daily goal
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="s-pomo" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Focus length (min)
              </label>
              <input
                id="s-pomo"
                type="number"
                min={5}
                max={120}
                value={settings.pomodoroMinutes}
                onChange={(e) =>
                  onUpdateSettings({
                    pomodoroMinutes: Math.max(5, Math.min(120, Number(e.target.value) || 25)),
                  })
                }
                className="focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm tabular-nums border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              />
            </div>
            <div>
              <label htmlFor="s-daily" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Daily target (min)
              </label>
              <input
                id="s-daily"
                type="number"
                min={30}
                max={720}
                step={30}
                value={settings.dailyTargetMinutes}
                onChange={(e) =>
                  onUpdateSettings({
                    dailyTargetMinutes: Math.max(30, Math.min(720, Number(e.target.value) || 120)),
                  })
                }
                className="focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm tabular-nums border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="s-goal" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Current study goal
              </label>
              <input
                id="s-goal"
                type="text"
                value={settings.goal}
                onChange={(e) => onUpdateSettings({ goal: e.target.value })}
                placeholder="e.g., Stay consistent for semester finals"
                className="focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              />
            </div>
            <div>
              <label htmlFor="s-short" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Short break (min)
              </label>
              <input
                id="s-short"
                type="number"
                min={1}
                max={30}
                value={settings.shortBreakMinutes}
                onChange={(e) =>
                  onUpdateSettings({
                    shortBreakMinutes: Math.max(1, Math.min(30, Number(e.target.value) || 5)),
                  })
                }
                className="focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm tabular-nums border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              />
            </div>
            <div>
              <label htmlFor="s-long" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Long break (min)
              </label>
              <input
                id="s-long"
                type="number"
                min={5}
                max={60}
                value={settings.longBreakMinutes}
                onChange={(e) =>
                  onUpdateSettings({
                    longBreakMinutes: Math.max(5, Math.min(60, Number(e.target.value) || 15)),
                  })
                }
                className="focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm tabular-nums border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              />
            </div>
            <div>
              <label htmlFor="s-rounds" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Rounds before long break
              </label>
              <input
                id="s-rounds"
                type="number"
                min={2}
                max={8}
                value={settings.roundsBeforeLongBreak}
                onChange={(e) =>
                  onUpdateSettings({
                    roundsBeforeLongBreak: Math.max(2, Math.min(8, Number(e.target.value) || 4)),
                  })
                }
                className="focus-ring w-full min-h-[44px] px-3.5 rounded-[14px] text-sm tabular-nums border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              />
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 pt-2 cursor-pointer">
            <div>
              <div className="text-sm font-semibold">Weekly rest day</div>
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Allows 1 gentle rest day per week without breaking your streak
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.restDayPerWeek}
              onChange={(e) => onUpdateSettings({ restDayPerWeek: e.target.checked })}
              className="w-5 h-5 accent-[var(--primary)] cursor-pointer"
            />
          </label>
        </SoftCard>

        {/* Exam Dates Manager */}
        <SoftCard className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile icon={CalendarClock} tone="rose" size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold">Exam & milestone dates</h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Shown as live countdown tickets on Today
              </p>
            </div>
          </div>

          {sortedExams.length === 0 ? (
            <p className="text-sm py-2" style={{ color: 'var(--text-secondary)' }}>
              No upcoming countdown dates yet. Add your next exam or project deadline below.
            </p>
          ) : (
            <div className="space-y-2.5">
              {sortedExams.map((exam) => {
                const isEditing = editingExamId === exam.id;
                return (
                  <div
                    key={exam.id}
                    className="p-3.5 rounded-[18px] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{ backgroundColor: 'var(--bg)' }}
                  >
                    {isEditing ? (
                      <div className="flex-1 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={editExamTitle}
                          onChange={(e) => setEditExamTitle(e.target.value)}
                          className="focus-ring flex-1 min-h-[38px] px-3 rounded-[12px] text-sm border border-[var(--border)]"
                          style={{ backgroundColor: 'var(--surface)' }}
                        />
                        <input
                          type="date"
                          value={editExamDate}
                          onChange={(e) => setEditExamDate(e.target.value)}
                          className="focus-ring min-h-[38px] px-3 rounded-[12px] text-sm border border-[var(--border)]"
                          style={{ backgroundColor: 'var(--surface)' }}
                        />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => saveEditExam(exam.id)}
                            aria-label="Save exam"
                            className="focus-ring w-9 h-9 rounded-full flex items-center justify-center"
                            style={{ backgroundColor: 'var(--habits)', color: '#FFFFFF' }}
                          >
                            <Check size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingExamId(null)}
                            aria-label="Cancel edit"
                            className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)]"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">{exam.title}</div>
                          <div className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatShortDate(exam.date)} ({exam.date})
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditExam(exam)}
                            aria-label={`Edit ${exam.title}`}
                            className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteExam(exam.id)}
                            aria-label={`Delete ${exam.title}`}
                            className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)]"
                            style={{ color: 'var(--error)' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleAddExamSubmit} className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <input
              type="text"
              value={newExamTitle}
              onChange={(e) => setNewExamTitle(e.target.value)}
              placeholder="Exam or milestone title..."
              className="focus-ring flex-1 min-h-[44px] px-3.5 rounded-[14px] text-sm border border-[var(--border)]"
              style={{ backgroundColor: 'var(--bg)' }}
            />
            <input
              type="date"
              value={newExamDate}
              onChange={(e) => setNewExamDate(e.target.value)}
              aria-label="Exam date"
              className="focus-ring min-h-[44px] px-3 rounded-[14px] text-sm border border-[var(--border)]"
              style={{ backgroundColor: 'var(--bg)' }}
            />
            <PillButton tone="rose" type="submit" className="min-h-[44px] px-5">
              <Plus size={15} />
              Add
            </PillButton>
          </form>
        </SoftCard>

        {/* Subjects */}
        <SoftCard className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile icon={BookOpen} tone="mint" size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold">Subjects</h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Used across tasks, focus sessions, notes, and charts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {subjects.map((s) => (
              <span
                key={s.id}
                className="inline-flex items-center gap-2 min-h-[36px] pl-2 pr-1.5 rounded-full text-xs font-semibold border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              >
                <button
                  type="button"
                  title="Change color"
                  aria-label={`Change color for ${s.name}`}
                  onClick={() => {
                    const idx = SUBJECT_SWATCHES.indexOf(s.accentColor);
                    const nextColor = SUBJECT_SWATCHES[(idx + 1) % SUBJECT_SWATCHES.length];
                    onUpdateSubject(s.id, { accentColor: nextColor });
                  }}
                  className="focus-ring w-5 h-5 rounded-full flex items-center justify-center cursor-pointer"
                >
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: s.accentColor }} />
                </button>
                {s.name}
                {subjects.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveSubject(s.id)}
                    aria-label={`Remove ${s.name}`}
                    className="focus-ring w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            ))}
          </div>

          <form onSubmit={handleAddSubject} className="flex gap-2.5">
            <input
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Add subject (e.g., Organic Chemistry)..."
              className="focus-ring flex-1 min-h-[44px] px-3.5 rounded-[14px] text-sm border border-[var(--border)]"
              style={{ backgroundColor: 'var(--bg)' }}
            />
            <PillButton tone="mint" type="submit" className="min-h-[44px] px-5">
              <Plus size={15} />
              Add
            </PillButton>
          </form>

          {/* Custom Tags Manager */}
          <div className="pt-4 border-t border-[var(--border)] space-y-3">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Study tags
            </div>
            <div className="flex flex-wrap gap-2">
              {settings.customTags.map((tg) => (
                <span
                  key={tg}
                  className="inline-flex items-center gap-1.5 min-h-[34px] pl-3 pr-1.5 rounded-full text-xs font-semibold border border-[var(--border)]"
                  style={{ backgroundColor: 'var(--bg)' }}
                >
                  {tg}
                  {settings.customTags.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          customTags: settings.customTags.filter((x) => x !== tg),
                        })
                      }
                      aria-label={`Remove tag ${tg}`}
                      className="focus-ring w-5 h-5 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <form onSubmit={handleAddTag} className="flex gap-2.5">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="Add tag (e.g., Lab, Essay)..."
                className="focus-ring flex-1 min-h-[42px] px-3.5 rounded-[14px] text-sm border border-[var(--border)]"
                style={{ backgroundColor: 'var(--bg)' }}
              />
              <PillButton tone="mint" variant="soft" type="submit" className="min-h-[42px] px-4">
                <Plus size={15} />
                Add tag
              </PillButton>
            </form>
          </div>
        </SoftCard>

        {/* Backup & Privacy */}
        <SoftCard className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <IconTile icon={Database} tone="amber" size="sm" />
              <div>
                <h2 className="font-display text-lg font-bold">Backup & privacy</h2>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Export or restore all your local data offline
                </p>
              </div>
            </div>
            <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {approxStorageKb} KB local
            </span>
          </div>

          <div
            className="text-xs tabular-nums pb-1"
            style={{ color: 'var(--text-secondary)' }}
          >
            {data.tasks.length} tasks · {data.habits.length} habits · {data.sessions.length} sessions · {data.notes.length} notes · {data.exams.length} countdowns
          </div>

          <div className="flex flex-wrap gap-2.5">
            <PillButton tone="amber" variant="soft" onClick={handleExportAll}>
              <Download size={15} />
              Export JSON
            </PillButton>
            <PillButton tone="rose" variant="soft" onClick={handleExportMarkdownBundle}>
              <Download size={15} />
              Export Notes (.md)
            </PillButton>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <PillButton tone="amber" variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload size={15} />
              Import JSON
            </PillButton>
            <PillButton tone="purple" variant="outline" onClick={onReplayOnboarding}>
              <RotateCcw size={15} />
              Replay intro
            </PillButton>
          </div>
          {importFeedback && (
            <p className="text-xs font-medium" style={{ color: 'var(--habits)' }}>
              {importFeedback}
            </p>
          )}

          <div className="pt-4 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Permanently erase all tasks, habits, sessions, exams, and notes on this device.
            </div>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="focus-ring min-h-[42px] px-4 rounded-full text-xs font-bold border inline-flex items-center justify-center gap-1.5 shrink-0 hover:bg-[var(--error-soft)] transition-colors"
              style={{ borderColor: 'var(--error)', color: 'var(--error)' }}
            >
              <Trash2 size={14} />
              Reset all data
            </button>
          </div>
        </SoftCard>

        {/* About */}
        <SoftCard className="flex items-start gap-3.5">
          <IconTile icon={Info} tone="mint" size="sm" />
          <div className="space-y-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            <div className="text-sm font-bold text-[var(--text-main)]">Arthovate Study 3.1</div>
            <p>
              Offline-first study workspace storing all tasks, habits, focus sessions, reminders, and notes privately in your browser&apos;s local storage. No cloud account or tracking required.
            </p>
          </div>
        </SoftCard>
      </div>

      {confirmDeleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm reset"
          onClick={() => setConfirmDeleteOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-[28px] p-6 space-y-4 border border-[var(--border)] animate-screen-in"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-bold">Reset all local data?</h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Export a JSON backup first if you want to keep your notes, habits, and focus history.
            </p>
            <div className="flex justify-end gap-2.5 pt-1">
              <PillButton tone="purple" variant="outline" onClick={() => setConfirmDeleteOpen(false)}>
                Cancel
              </PillButton>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onResetAll();
                }}
                className="focus-ring min-h-[44px] px-5 rounded-full text-sm font-bold text-white"
                style={{ backgroundColor: 'var(--error)' }}
              >
                Reset all
              </button>
            </div>
          </div>
        </div>
      )}
    </CurvedHeader>
  );
}
