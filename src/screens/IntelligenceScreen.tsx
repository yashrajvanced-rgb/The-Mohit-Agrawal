import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Flame,
  GraduationCap,
  Layers,
  Lightbulb,
  Link2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  Timer,
  Trash2,
  TrendingDown,
  TrendingUp,
  Minus,
  Bell,
  BookOpen,
  History,
  XCircle,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  ExamCountdown,
  Flashcard,
  FocusSession,
  Habit,
  Note,
  QuizAttempt,
  QuizQuestion,
  QuizSet,
  RevisionItem,
  Subject,
  Task,
} from '../types';
import {
  DEFAULT_REVISION_INTERVALS,
  computeNextRevisionState,
  createRevisionItem,
  parseIntervalsInput,
  rescheduleRevision,
  type RevisionRating,
  type SuggestedBlock,
} from '../intelligence/engine';
import {
  DEFAULT_FUTURE_PROVIDER_CONFIG,
  localIntelligenceProvider,
} from '../intelligence/provider';
import {
  formatDurationCompact,
  formatShortDate,
  formatTimeDisplay,
  generateId,
  getTodayStr,
  timeToMinutes,
} from '../utils';
import { CurvedHeader, EmptyState, IconTile, PillButton, SegmentedPill, SoftCard } from '../components/ui';

export type IntelligenceTab = 'overview' | 'plan' | 'revision' | 'habits' | 'focus' | 'quiz';
type QuizSubTab = 'flashcards' | 'sets' | 'notes';

interface IntelligenceScreenProps {
  initialTab?: IntelligenceTab;
  tasks: Task[];
  habits: Habit[];
  sessions: FocusSession[];
  subjects: Subject[];
  exams: ExamCountdown[];
  notes: Note[];
  revisions: RevisionItem[];
  flashcards: Flashcard[];
  quizSets: QuizSet[];
  quizQuestions: QuizQuestion[];
  quizAttempts: QuizAttempt[];
  dailyTargetMinutes: number;
  onBack: () => void;
  onStartFocusForTask: (task?: Task) => void;
  onOpenNote: (noteId: string) => void;
  onApplySmartPlan: (blocks: SuggestedBlock[]) => void;
  onAddRevision: (item: RevisionItem) => void;
  onUpdateRevision: (id: string, updated: RevisionItem) => void;
  onDeleteRevision: (id: string) => void;
  onAddFlashcard: (card: Flashcard) => void;
  onUpdateFlashcard: (id: string, patch: Partial<Flashcard>) => void;
  onDeleteFlashcard: (id: string) => void;
  onAddQuizSet: (set: QuizSet) => void;
  onDeleteQuizSet: (id: string) => void;
  onAddQuizQuestion: (question: QuizQuestion) => void;
  onDeleteQuizQuestion: (id: string) => void;
  onRecordQuizAttempt: (attempt: QuizAttempt) => void;
  onNotify: (message: string) => void;
}

const TAB_OPTIONS: { id: IntelligenceTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'plan', label: 'Smart Plan' },
  { id: 'revision', label: 'Revision' },
  { id: 'habits', label: 'Habits' },
  { id: 'focus', label: 'Focus' },
  { id: 'quiz', label: 'Quiz & Cards' },
];

function addMinutesToHHMM(hhmm: string, mins: number): string {
  const total = Math.max(0, Math.min(23 * 60 + 59, timeToMinutes(hhmm) + mins));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function IntelligenceScreen({
  initialTab = 'overview',
  tasks,
  habits,
  sessions,
  subjects,
  exams,
  notes,
  revisions,
  flashcards,
  quizSets,
  quizQuestions,
  quizAttempts,
  dailyTargetMinutes,
  onBack,
  onStartFocusForTask,
  onOpenNote,
  onApplySmartPlan,
  onAddRevision,
  onUpdateRevision,
  onDeleteRevision,
  onAddFlashcard,
  onUpdateFlashcard,
  onDeleteFlashcard,
  onAddQuizSet,
  onDeleteQuizSet,
  onAddQuizQuestion,
  onDeleteQuizQuestion,
  onRecordQuizAttempt,
  onNotify,
}: IntelligenceScreenProps) {
  const [tab, setTab] = useState<IntelligenceTab>(initialTab);
  const todayStr = getTodayStr();
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const noteMap = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Core derived intelligence (100% offline, deterministic)
  const todaySummary = useMemo(
    () =>
      localIntelligenceProvider.buildTodaySummary({
        tasks,
        habits,
        sessions,
        revisions,
        exams,
        subjects,
        dailyTargetMinutes,
        todayStr,
      }),
    [tasks, habits, sessions, revisions, exams, subjects, dailyTargetMinutes, todayStr]
  );

  const dueRevs = useMemo(
    () => localIntelligenceProvider.getDueRevisions(revisions, todayStr),
    [revisions, todayStr]
  );

  const habitAnalysis = useMemo(
    () => localIntelligenceProvider.analyzeHabits(habits, todayStr),
    [habits, todayStr]
  );

  const focusAnalysis = useMemo(
    () => localIntelligenceProvider.analyzeFocus(sessions, subjects, dailyTargetMinutes, todayStr),
    [sessions, subjects, dailyTargetMinutes, todayStr]
  );

  // =========================================================================
  // Smart Plan state (editable suggestions — never mutates schedule unconfirmed)
  // =========================================================================
  const [availableMinutes, setAvailableMinutes] = useState(
    Math.max(60, Math.min(480, dailyTargetMinutes || 180))
  );
  const [startHour, setStartHour] = useState(() => {
    const h = new Date().getHours();
    return Math.max(6, Math.min(20, h >= 6 && h < 20 ? h + 1 : 9));
  });
  const [planVersion, setPlanVersion] = useState(0);
  const basePlan = useMemo(
    () =>
      localIntelligenceProvider.generateDailyPlan({
        tasks,
        revisions,
        exams,
        subjects,
        availableMinutes,
        startHour,
        todayStr,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, revisions, exams, subjects, availableMinutes, startHour, todayStr, planVersion]
  );
  const [editableBlocks, setEditableBlocks] = useState<SuggestedBlock[]>(basePlan.blocks);
  useEffect(() => {
    setEditableBlocks(basePlan.blocks);
  }, [basePlan]);

  const selectedBlocks = editableBlocks.filter((b) => b.selected);
  const selectedTotalMinutes = selectedBlocks.reduce((sum, b) => sum + b.durationMinutes, 0);

  // =========================================================================
  // Revision state
  // =========================================================================
  const [defaultIntervalsText, setDefaultIntervalsText] = useState(
    DEFAULT_REVISION_INTERVALS.join(', ')
  );
  const [revFilter, setRevFilter] = useState<'due' | 'upcoming' | 'all'>('due');
  const [showAddRev, setShowAddRev] = useState(false);
  const [revTitle, setRevTitle] = useState('');
  const [revSubjectId, setRevSubjectId] = useState('');
  const [revNoteId, setRevNoteId] = useState('');
  const [revCustomIntervals, setRevCustomIntervals] = useState('');
  const [revDueNow, setRevDueNow] = useState(true);
  const [revReminderEnabled, setRevReminderEnabled] = useState(false);
  const [revReminderTime, setRevReminderTime] = useState('19:00');
  const [expandedRevHistoryId, setExpandedRevHistoryId] = useState<string | null>(null);

  const visibleRevisions = useMemo(() => {
    if (revFilter === 'due') return [...dueRevs.overdue, ...dueRevs.dueToday];
    if (revFilter === 'upcoming') return dueRevs.upcoming;
    return [...dueRevs.overdue, ...dueRevs.dueToday, ...dueRevs.upcoming];
  }, [revFilter, dueRevs]);

  const handleCreateRevision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!revTitle.trim()) return;
    const intervals = parseIntervalsInput(revCustomIntervals.trim() || defaultIntervalsText);
    const item = createRevisionItem({
      title: revTitle.trim(),
      subjectId: revSubjectId || undefined,
      noteId: revNoteId || undefined,
      intervals,
      startDate: todayStr,
      dueImmediately: revDueNow,
      reminderEnabled: revReminderEnabled,
      reminderTime: revReminderTime,
    });
    onAddRevision(item);
    setRevTitle('');
    setRevNoteId('');
    setRevCustomIntervals('');
    setShowAddRev(false);
    onNotify(`Added revision "${item.title}"`);
  };

  const handleReviewRevision = (item: RevisionItem, rating: RevisionRating) => {
    const result = localIntelligenceProvider.completeRevision(item, rating, todayStr);
    if (result.duplicatePrevented) {
      onNotify(`Already reviewed "${item.title}" today.`);
      return;
    }
    onUpdateRevision(item.id, result.item);
    onNotify(
      `Reviewed "${item.title}" (${rating}) · Next in ${result.intervalUsed}d (${formatShortDate(result.item.nextReviewDate)})`
    );
  };

  // =========================================================================
  // Quiz, Flashcards & Note Questions state
  // =========================================================================
  const [quizSubTab, setQuizSubTab] = useState<QuizSubTab>('flashcards');

  // Flashcards
  const [cardSubjectFilter, setCardSubjectFilter] = useState('all');
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [cardSubjectId, setCardSubjectId] = useState('');
  const [flippedCardIds, setFlippedCardIds] = useState<Record<string, boolean>>({});
  const [showAddCard, setShowAddCard] = useState(false);

  const filteredCards = useMemo(
    () =>
      flashcards.filter((c) => cardSubjectFilter === 'all' || c.subjectId === cardSubjectFilter),
    [flashcards, cardSubjectFilter]
  );

  // Quiz Sets
  const [newSetTitle, setNewSetTitle] = useState('');
  const [newSetSubjectId, setNewSetSubjectId] = useState('');
  const [activeSetId, setActiveSetId] = useState<string | null>(quizSets[0]?.id ?? null);
  const [qPrompt, setQPrompt] = useState('');
  const [qType, setQType] = useState<'mcq' | 'short'>('mcq');
  const [qOptionsText, setQOptionsText] = useState('');
  const [qAnswer, setQAnswer] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [testMode, setTestMode] = useState<{
    setId: string;
    questions: QuizQuestion[];
    answers: Record<string, string>;
    isRetry: boolean;
  } | null>(null);
  const [lastGrade, setLastGrade] = useState<{
    setId: string;
    scorePct: number;
    correct: number;
    total: number;
    missedIds: string[];
    results: { questionId: string; userAnswer: string; correctAnswer: string; isCorrect: boolean }[];
  } | null>(null);

  useEffect(() => {
    if (!activeSetId && quizSets[0]) setActiveSetId(quizSets[0].id);
    if (activeSetId && !quizSets.some((s) => s.id === activeSetId)) {
      setActiveSetId(quizSets[0]?.id ?? null);
    }
  }, [quizSets, activeSetId]);

  const activeSetQuestions = useMemo(
    () => quizQuestions.filter((q) => q.setId === activeSetId),
    [quizQuestions, activeSetId]
  );

  const activeSetAttempts = useMemo(
    () =>
      quizAttempts
        .filter((a) => a.setId === activeSetId)
        .slice()
        .sort((a, b) => b.completedAt - a.completedAt),
    [quizAttempts, activeSetId]
  );

  // Notes Intelligence
  const [noteQuery, setNoteQuery] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const noteSearchResults = useMemo(
    () => localIntelligenceProvider.searchNotes(notes, subjects, noteQuery),
    [notes, subjects, noteQuery]
  );
  const selectedNote = useMemo(
    () =>
      (selectedNoteId ? noteMap.get(selectedNoteId) : undefined) ??
      noteSearchResults[0]?.note ??
      null,
    [selectedNoteId, noteMap, noteSearchResults]
  );
  const relatedNotes = useMemo(
    () => (selectedNote ? localIntelligenceProvider.discoverRelatedNotes(selectedNote, notes) : []),
    [selectedNote, notes]
  );
  const extractedQuestions = useMemo(
    () => (selectedNote ? localIntelligenceProvider.extractQuestionsFromNote(selectedNote) : []),
    [selectedNote]
  );

  const handleCreateFlashcard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardFront.trim() || !cardBack.trim()) return;
    onAddFlashcard({
      id: generateId(),
      front: cardFront.trim(),
      back: cardBack.trim(),
      subjectId: cardSubjectId || undefined,
      tags: [],
      mastery: 'new',
      createdAt: Date.now(),
    });
    setCardFront('');
    setCardBack('');
    setShowAddCard(false);
    onNotify('Flashcard saved');
  };

  const handleCreateSet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSetTitle.trim()) return;
    const set: QuizSet = {
      id: generateId(),
      title: newSetTitle.trim(),
      subjectId: newSetSubjectId || undefined,
      createdAt: Date.now(),
    };
    onAddQuizSet(set);
    setActiveSetId(set.id);
    setNewSetTitle('');
    onNotify(`Created quiz set "${set.title}"`);
  };

  const handleCreateQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSetId || !qPrompt.trim() || !qAnswer.trim()) return;
    const parsedOptions =
      qType === 'mcq'
        ? qOptionsText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 4)
        : undefined;
    if (qType === 'mcq' && (!parsedOptions || parsedOptions.length < 2)) {
      onNotify('Enter at least 2 options (one per line) for MCQ.');
      return;
    }
    const set = quizSets.find((s) => s.id === activeSetId);
    onAddQuizQuestion({
      id: generateId(),
      setId: activeSetId,
      prompt: qPrompt.trim(),
      options: parsedOptions,
      correctAnswer: qAnswer.trim(),
      explanation: qExplanation.trim() || undefined,
      subjectId: set?.subjectId,
      createdAt: Date.now(),
    });
    setQPrompt('');
    setQOptionsText('');
    setQAnswer('');
    setQExplanation('');
    onNotify('Question added');
  };

  const handleSubmitQuiz = () => {
    if (!testMode) return;
    const graded = localIntelligenceProvider.gradeQuizAttempt(
      testMode.setId,
      testMode.questions,
      testMode.answers,
      todayStr
    );
    onRecordQuizAttempt(graded.attempt);
    setLastGrade({
      setId: testMode.setId,
      scorePct: graded.scorePct,
      correct: graded.attempt.correct,
      total: graded.attempt.total,
      missedIds: graded.attempt.missedQuestionIds,
      results: graded.results,
    });
    setTestMode(null);
    onNotify(`Scored ${graded.attempt.correct}/${graded.attempt.total} (${graded.scorePct}%)`);
  };

  return (
    <CurvedHeader
      tone="purple"
      title="Study Intelligence"
      subtitle="Local Offline Engine · ₹0 · No external API"
      actions={
        <PillButton variant="outline" onClick={onBack} ariaLabel="Back to Today">
          <ArrowLeft size={16} />
          Back
        </PillButton>
      }
      heroHeight={240}
    >
      {/* Scrollable tab strip */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 no-scrollbar" role="tablist">
        {TAB_OPTIONS.map((opt) => {
          const active = tab === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(opt.id)}
              className="focus-ring motion-press min-h-[40px] px-4 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer border"
              style={{
                backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                color: active ? 'var(--on-primary)' : 'var(--text-secondary)',
                borderColor: active ? 'var(--primary)' : 'var(--border)',
                boxShadow: active ? 'var(--primary-glow)' : 'var(--shadow-card)',
              }}
            >
              {opt.label}
              {opt.id === 'revision' && dueRevs.dueCount > 0 ? ` (${dueRevs.dueCount})` : ''}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: OVERVIEW                                                     */}
      {/* =================================================================== */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <SoftCard
            tinted="purple"
            className="border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <IconTile icon={Sparkles} tone="purple" size="md" />
              <div className="min-w-0 space-y-1">
                <div
                  className="text-[11px] font-bold uppercase tracking-[0.06em]"
                  style={{ color: 'var(--primary)' }}
                >
                  Today’s recommendation
                </div>
                <p className="font-display text-[17px] font-bold leading-snug" style={{ color: 'var(--text-main)' }}>
                  {todaySummary.recommendation}
                </p>
                <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  Computed locally on this device from your saved tasks, revisions, habits, and focus sessions.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <PillButton tone="purple" onClick={() => setTab('plan')}>
                <CalendarClock size={15} />
                Open Smart Plan
              </PillButton>
            </div>
          </SoftCard>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Priority Task */}
            <SoftCard className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <IconTile icon={CheckCircle2} tone="sky" size="sm" />
                  <span className="font-display font-bold text-[15px]">Priority task</span>
                </div>
                {todaySummary.priorityTask && (
                  <span
                    className="text-[11px] font-bold px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
                  >
                    P{todaySummary.priorityTask.priority}
                  </span>
                )}
              </div>
              {todaySummary.priorityTask ? (
                <>
                  <p className="text-[15px] font-semibold" style={{ color: 'var(--text-main)' }}>
                    {todaySummary.priorityTask.title}
                  </p>
                  <p className="text-[13px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    Due {formatShortDate(todaySummary.priorityTask.date)}
                    {todaySummary.priorityTask.time
                      ? ` · ${formatTimeDisplay(todaySummary.priorityTask.time)}`
                      : ''}
                    {todaySummary.priorityTask.plannedMinutes
                      ? ` · ${todaySummary.priorityTask.plannedMinutes}m`
                      : ''}
                  </p>
                  <PillButton
                    variant="soft"
                    tone="purple"
                    onClick={() => onStartFocusForTask(todaySummary.priorityTask!)}
                  >
                    <Play size={14} fill="currentColor" />
                    Start focus
                  </PillButton>
                </>
              ) : (
                <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                  No pending tasks due today.
                </p>
              )}
            </SoftCard>

            {/* Revisions Due */}
            <SoftCard className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <IconTile icon={RotateCcw} tone="rose" size="sm" />
                  <span className="font-display font-bold text-[15px]">Revisions due</span>
                </div>
                <span className="text-[15px] font-bold tabular-nums" style={{ color: dueRevs.dueCount > 0 ? 'var(--notes)' : 'var(--text-secondary)' }}>
                  {dueRevs.dueCount}
                </span>
              </div>
              <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                {dueRevs.overdue.length > 0
                  ? `${dueRevs.overdue.length} overdue · ${dueRevs.dueToday.length} due today.`
                  : dueRevs.dueToday.length > 0
                    ? `${dueRevs.dueToday.length} topic${dueRevs.dueToday.length === 1 ? '' : 's'} ready for spaced review today.`
                    : revisions.length > 0
                      ? 'All caught up. Upcoming reviews are scheduled.'
                      : 'Add topics to track transparent spaced repetition.'}
              </p>
              <PillButton variant="soft" tone="rose" onClick={() => setTab('revision')}>
                <RotateCcw size={14} />
                {dueRevs.dueCount > 0 ? 'Review now' : 'Manage revisions'}
              </PillButton>
            </SoftCard>

            {/* Habit Insight */}
            <SoftCard className="space-y-3" onClick={() => setTab('habits')}>
              <div className="flex items-center gap-2.5">
                <IconTile icon={Target} tone="mint" size="sm" />
                <span className="font-display font-bold text-[15px]">Habit insight</span>
              </div>
              <p className="text-[15px] font-semibold tabular-nums" style={{ color: 'var(--text-main)' }}>
                {todaySummary.habitInsight}
              </p>
              <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                {habitAnalysis.suggestions[0] ?? 'Tap to inspect weekly trends and missed scheduled days.'}
              </p>
            </SoftCard>

            {/* Focus Insight */}
            <SoftCard className="space-y-3" onClick={() => setTab('focus')}>
              <div className="flex items-center gap-2.5">
                <IconTile icon={Timer} tone="amber" size="sm" />
                <span className="font-display font-bold text-[15px]">Focus insight</span>
              </div>
              <p className="text-[15px] font-semibold tabular-nums" style={{ color: 'var(--text-main)' }}>
                {todaySummary.focusInsight}
              </p>
              <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                {focusAnalysis.suggestions[0] ?? 'Tap to view real subject breakdowns and study patterns.'}
              </p>
            </SoftCard>
          </div>

          {/* Notes & Quiz Shortcut + Offline Engine Transparency Card */}
          <SoftCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <IconTile icon={GraduationCap} tone="violet" size="md" />
              <div className="min-w-0">
                <div className="font-display font-bold text-[15px]">
                  Notes search, Flashcards & Manual Quizzes
                </div>
                <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                  {flashcards.length} flashcards · {quizSets.length} quiz sets · {notes.filter((n) => !n.trashedAt).length} searchable notes
                </p>
              </div>
            </div>
            <PillButton variant="soft" tone="violet" onClick={() => setTab('quiz')}>
              Open workspace
            </PillButton>
          </SoftCard>

          <SoftCard className="flex items-start gap-3">
            <ShieldCheck size={19} style={{ color: 'var(--habits)' }} className="shrink-0 mt-0.5" />
            <div className="space-y-1 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              <div className="font-semibold" style={{ color: 'var(--text-main)' }}>
                Active engine: {localIntelligenceProvider.label} (offline, ₹0)
              </div>
              <p>
                Zero paid APIs, servers, or API keys are used. All analysis runs deterministically in your browser on saved data. Future provider slot: <span className="font-semibold">{DEFAULT_FUTURE_PROVIDER_CONFIG.providerType}</span> (disabled).
              </p>
            </div>
          </SoftCard>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: SMART DAILY PLANNER                                          */}
      {/* =================================================================== */}
      {tab === 'plan' && (
        <div className="space-y-4">
          <SoftCard className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[18px] font-bold">Smart Daily Planner</h2>
                <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                  Suggestions respect priority, due dates, exams, and existing scheduled blocks. Nothing changes until you confirm.
                </p>
              </div>
              <PillButton
                variant="outline"
                onClick={() => setPlanVersion((v) => v + 1)}
              >
                <RefreshCw size={15} />
                Regenerate
              </PillButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <label className="space-y-1.5 block">
                <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Available study time: <strong style={{ color: 'var(--text-main)' }}>{formatDurationCompact(availableMinutes)}</strong>
                </span>
                <input
                  type="range"
                  min={60}
                  max={480}
                  step={15}
                  value={availableMinutes}
                  onChange={(e) => setAvailableMinutes(Number(e.target.value))}
                  className="w-full accent-[var(--primary)]"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Start planning from
                </span>
                <select
                  value={startHour}
                  onChange={(e) => setStartHour(Number(e.target.value))}
                  className="focus-ring w-full min-h-[42px] px-3 rounded-[14px] border border-[var(--border)] text-[14px] font-medium"
                  style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                >
                  {Array.from({ length: 15 }, (_, i) => i + 6).map((h) => (
                    <option key={h} value={h}>
                      {formatTimeDisplay(`${String(h).padStart(2, '0')}:00`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <p className="text-[13px] font-medium" style={{ color: 'var(--accent)' }}>
              {basePlan.summary}
            </p>
          </SoftCard>

          {editableBlocks.length === 0 ? (
            <EmptyState
              tone="purple"
              icon={CalendarClock}
              title="No unscheduled blocks to suggest"
              description="Add an unscheduled task or mark a revision due, then regenerate your daily study plan."
            />
          ) : (
            <div className="space-y-3">
              {editableBlocks.map((block) => {
                const subj = block.subjectId ? subjectMap.get(block.subjectId) : undefined;
                return (
                  <SoftCard
                    key={block.id}
                    className={`motion-row border transition-opacity ${
                      block.selected ? 'border-[var(--border)]' : 'border-transparent opacity-60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setEditableBlocks((prev) =>
                            prev.map((b) => (b.id === block.id ? { ...b, selected: !b.selected } : b))
                          )
                        }
                        aria-label={block.selected ? `Exclude ${block.title}` : `Include ${block.title}`}
                        className="focus-ring w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 border-2 cursor-pointer"
                        style={{
                          backgroundColor: block.selected ? 'var(--primary)' : 'transparent',
                          borderColor: block.selected ? 'var(--primary)' : 'var(--border-strong)',
                          color: '#FFFFFF',
                        }}
                      >
                        {block.selected && <Check size={14} strokeWidth={3} />}
                      </button>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="font-semibold text-[15px]" style={{ color: 'var(--text-main)' }}>
                            {block.title}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] font-bold">
                            {subj && (
                              <span
                                className="px-2 py-0.5 rounded-full"
                                style={{ backgroundColor: `${subj.accentColor}22`, color: subj.accentColor }}
                              >
                                {subj.name}
                              </span>
                            )}
                            <span
                              className="px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
                            >
                              {block.sourceType === 'revision' ? 'Revision' : `P${block.priority}`}
                            </span>
                          </div>
                        </div>

                        <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          {block.reason}
                        </p>

                        <div className="flex items-center gap-3 flex-wrap pt-1">
                          <label className="inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                            Start
                            <input
                              type="time"
                              value={block.startTime}
                              onChange={(e) => {
                                const startTime = e.target.value;
                                if (!startTime) return;
                                setEditableBlocks((prev) =>
                                  prev.map((b) =>
                                    b.id === block.id
                                      ? {
                                          ...b,
                                          startTime,
                                          endTime: addMinutesToHHMM(startTime, b.durationMinutes),
                                        }
                                      : b
                                  )
                                );
                              }}
                              className="focus-ring px-2.5 py-1.5 rounded-[10px] border border-[var(--border)] text-[12px] tabular-nums"
                              style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                            />
                          </label>

                          <label className="inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                            Minutes
                            <input
                              type="number"
                              min={15}
                              max={180}
                              step={5}
                              value={block.durationMinutes}
                              onChange={(e) => {
                                const mins = Math.max(15, Math.min(180, Number(e.target.value) || 15));
                                setEditableBlocks((prev) =>
                                  prev.map((b) =>
                                    b.id === block.id
                                      ? {
                                          ...b,
                                          durationMinutes: mins,
                                          endTime: addMinutesToHHMM(b.startTime, mins),
                                        }
                                      : b
                                  )
                                );
                              }}
                              className="focus-ring w-16 px-2.5 py-1.5 rounded-[10px] border border-[var(--border)] text-[12px] tabular-nums"
                              style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                            />
                          </label>

                          <span className="text-[12px] font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            → {formatTimeDisplay(block.endTime)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </SoftCard>
                );
              })}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <p className="text-[13px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  Selected: <strong>{selectedBlocks.length}</strong> block{selectedBlocks.length === 1 ? '' : 's'} ({formatDurationCompact(selectedTotalMinutes)})
                </p>
                <PillButton
                  tone="purple"
                  disabled={selectedBlocks.length === 0}
                  onClick={() => onApplySmartPlan(selectedBlocks)}
                >
                  <Check size={16} />
                  Confirm & Apply to Schedule
                </PillButton>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: REVISION INTELLIGENCE                                        */}
      {/* =================================================================== */}
      {tab === 'revision' && (
        <div className="space-y-4">
          <SoftCard className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[18px] font-bold">Spaced Revision Scheduler</h2>
                <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  Transparent rules: <strong>Hard</strong> resets to first interval · <strong>Good</strong> uses current interval & advances · <strong>Easy</strong> jumps ahead. Duplicate reviews on the same day are blocked.
                </p>
              </div>
              <PillButton tone="purple" onClick={() => setShowAddRev((v) => !v)}>
                <Plus size={16} />
                {showAddRev ? 'Close form' : 'Add topic'}
              </PillButton>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <label className="flex items-center gap-2 text-[12px] font-semibold flex-1 min-w-0" style={{ color: 'var(--text-secondary)' }}>
                <span className="whitespace-nowrap">Default intervals (days)</span>
                <input
                  type="text"
                  value={defaultIntervalsText}
                  onChange={(e) => setDefaultIntervalsText(e.target.value)}
                  placeholder="1, 3, 7, 14, 30"
                  className="focus-ring flex-1 min-w-0 px-3 py-2 rounded-[12px] border border-[var(--border)] text-[13px] tabular-nums"
                  style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                />
              </label>

              <SegmentedPill
                tone="purple"
                value={revFilter}
                onChange={setRevFilter}
                options={[
                  { id: 'due', label: `Due (${dueRevs.dueCount})` },
                  { id: 'upcoming', label: `Upcoming (${dueRevs.upcoming.length})` },
                  { id: 'all', label: `All (${revisions.length})` },
                ]}
              />
            </div>

            {showAddRev && (
              <form
                onSubmit={handleCreateRevision}
                className="pt-3 mt-2 border-t border-[var(--border)] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={revTitle}
                    onChange={(e) => setRevTitle(e.target.value)}
                    placeholder="Topic to revise (e.g., Thermodynamics Laws)"
                    className="focus-ring w-full px-3.5 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px]"
                    style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                  />
                  <select
                    value={revSubjectId}
                    onChange={(e) => setRevSubjectId(e.target.value)}
                    className="focus-ring w-full px-3 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px]"
                    style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                  >
                    <option value="">No subject</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={revNoteId}
                    onChange={(e) => setRevNoteId(e.target.value)}
                    className="focus-ring w-full px-3 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px]"
                    style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                  >
                    <option value="">Link to note (optional)</option>
                    {notes
                      .filter((n) => !n.trashedAt)
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.title || 'Untitled note'}
                        </option>
                      ))}
                  </select>
                  <input
                    type="text"
                    value={revCustomIntervals}
                    onChange={(e) => setRevCustomIntervals(e.target.value)}
                    placeholder={`Custom intervals (default: ${defaultIntervalsText})`}
                    className="focus-ring w-full px-3.5 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px] tabular-nums"
                    style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[13px]">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={revDueNow}
                      onChange={(e) => setRevDueNow(e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                    Due today
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={revReminderEnabled}
                      onChange={(e) => setRevReminderEnabled(e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                    Reminder
                  </label>
                  {revReminderEnabled && (
                    <input
                      type="time"
                      value={revReminderTime}
                      onChange={(e) => setRevReminderTime(e.target.value)}
                      className="focus-ring px-2.5 py-1 rounded-[10px] border border-[var(--border)] text-[13px]"
                      style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                    />
                  )}
                </div>

                <div className="flex justify-end">
                  <PillButton type="submit" tone="purple">
                    Save topic
                  </PillButton>
                </div>
              </form>
            )}
          </SoftCard>

          {visibleRevisions.length === 0 ? (
            <EmptyState
              tone="rose"
              icon={RotateCcw}
              title={revFilter === 'due' ? 'No revisions due right now' : 'No revision topics yet'}
              description="Add topics with configurable spaced-repetition intervals to keep long-term recall organized."
              actionLabel="Add topic"
              onAction={() => setShowAddRev(true)}
            />
          ) : (
            <div className="space-y-3">
              {visibleRevisions.map((item) => {
                const subj = item.subjectId ? subjectMap.get(item.subjectId) : undefined;
                const linkedNote = item.noteId ? noteMap.get(item.noteId) : undefined;
                const isOverdue = item.nextReviewDate < todayStr;
                const isDueToday = item.nextReviewDate === todayStr;
                const reviewedToday = item.history.some((h) => h.date === todayStr);
                const hardNext = computeNextRevisionState(item, 'hard', todayStr);
                const goodNext = computeNextRevisionState(item, 'good', todayStr);
                const easyNext = computeNextRevisionState(item, 'easy', todayStr);
                const historyOpen = expandedRevHistoryId === item.id;

                return (
                  <SoftCard key={item.id} className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[16px]" style={{ color: 'var(--text-main)' }}>
                            {item.title}
                          </span>
                          <span
                            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                            style={{
                              backgroundColor: isOverdue
                                ? 'var(--notes-tint)'
                                : isDueToday
                                  ? 'var(--primary-tint)'
                                  : 'var(--surface-raised)',
                              color: isOverdue
                                ? 'var(--notes)'
                                : isDueToday
                                  ? 'var(--primary)'
                                  : 'var(--text-secondary)',
                            }}
                          >
                            {isOverdue
                              ? `Overdue · ${formatShortDate(item.nextReviewDate)}`
                              : isDueToday
                                ? 'Due today'
                                : formatShortDate(item.nextReviewDate)}
                          </span>
                          {subj && (
                            <span
                              className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: `${subj.accentColor}22`, color: subj.accentColor }}
                            >
                              {subj.name}
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          Intervals: [{item.intervals.join(', ')}]d · Stage {item.stage + 1}/{item.intervals.length} · {item.history.length} review{item.history.length === 1 ? '' : 's'}
                        </p>
                        {linkedNote && (
                          <button
                            type="button"
                            onClick={() => onOpenNote(linkedNote.id)}
                            className="focus-ring inline-flex items-center gap-1 text-[12px] font-semibold cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                          >
                            <Link2 size={13} />
                            Open note: {linkedNote.title || 'Untitled'}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const nextEnabled = !item.reminderEnabled;
                            onUpdateRevision(item.id, {
                              ...item,
                              reminderEnabled: nextEnabled,
                              reminderTime: item.reminderTime || '19:00',
                            });
                            onNotify(nextEnabled ? `Reminder enabled (${item.reminderTime || '19:00'})` : 'Reminder off');
                          }}
                          title="Toggle reminder"
                          aria-label={`Toggle reminder for ${item.title}`}
                          className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                          style={{ color: item.reminderEnabled ? 'var(--primary)' : 'var(--text-secondary)' }}
                        >
                          <Bell size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRevision(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Rating controls */}
                    <div className="flex flex-wrap items-center gap-2">
                      {reviewedToday ? (
                        <span
                          className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-full"
                          style={{ backgroundColor: 'var(--habits-tint)', color: 'var(--habits)' }}
                        >
                          <CheckCircle2 size={14} />
                          Reviewed today (duplicate blocked)
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReviewRevision(item, 'hard')}
                            className="focus-ring motion-press min-h-[38px] px-3.5 rounded-full text-[12px] font-semibold cursor-pointer"
                            style={{ backgroundColor: 'var(--notes-tint)', color: 'var(--notes)' }}
                          >
                            Hard ({hardNext.intervalDays}d)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewRevision(item, 'good')}
                            className="focus-ring motion-press min-h-[38px] px-3.5 rounded-full text-[12px] font-semibold cursor-pointer"
                            style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
                          >
                            Good ({goodNext.intervalDays}d)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewRevision(item, 'easy')}
                            className="focus-ring motion-press min-h-[38px] px-3.5 rounded-full text-[12px] font-semibold cursor-pointer"
                            style={{ backgroundColor: 'var(--habits-tint)', color: 'var(--habits)' }}
                          >
                            Easy ({easyNext.intervalDays}d)
                          </button>
                        </>
                      )}

                      <label className="ml-auto inline-flex items-center gap-1.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                        Reschedule
                        <input
                          type="date"
                          value={item.nextReviewDate}
                          onChange={(e) => {
                            if (!e.target.value) return;
                            onUpdateRevision(item.id, rescheduleRevision(item, e.target.value));
                            onNotify(`Rescheduled to ${formatShortDate(e.target.value)}`);
                          }}
                          className="focus-ring px-2 py-1 rounded-[10px] border border-[var(--border)] text-[12px] tabular-nums"
                          style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                        />
                      </label>
                    </div>

                    {item.history.length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setExpandedRevHistoryId(historyOpen ? null : item.id)}
                          className="focus-ring inline-flex items-center gap-1 text-[12px] font-semibold cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <History size={13} />
                          Completion history
                          {historyOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                        {historyOpen && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {item.history
                              .slice()
                              .reverse()
                              .map((h, idx) => (
                                <span
                                  key={`${h.date}-${idx}`}
                                  className="text-[11px] px-2.5 py-1 rounded-full tabular-nums"
                                  style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-secondary)' }}
                                >
                                  {formatShortDate(h.date)} · {h.rating} (+{h.intervalUsed}d)
                                </span>
                              ))}
                          </div>
                        )}
                      </div>
                    )}
                  </SoftCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: HABIT INTELLIGENCE                                           */}
      {/* =================================================================== */}
      {tab === 'habits' && (
        <div className="space-y-4">
          {!habitAnalysis.hasData && habitAnalysis.items.length === 0 ? (
            <EmptyState
              tone="mint"
              icon={Target}
              title="No habits tracked yet"
              description="Add a habit on Today or the Habits page to unlock weekly consistency, trends, and missed-day analysis."
            />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <SoftCard className="space-y-1 p-4">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Weekly consistency
                  </div>
                  <div className="font-display text-[24px] font-bold tabular-nums" style={{ color: 'var(--habits)' }}>
                    {habitAnalysis.overallWeeklyPct}%
                  </div>
                </SoftCard>
                <SoftCard className="space-y-1 p-4">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Monthly consistency
                  </div>
                  <div className="font-display text-[24px] font-bold tabular-nums" style={{ color: 'var(--primary)' }}>
                    {habitAnalysis.overallMonthlyPct}%
                  </div>
                </SoftCard>
                <SoftCard className="space-y-1 p-4">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    7-day trend
                  </div>
                  <div className="font-display text-[18px] font-bold inline-flex items-center gap-1.5 mt-1">
                    {habitAnalysis.overallTrend === 'up' && (
                      <>
                        <TrendingUp size={18} style={{ color: 'var(--habits)' }} />
                        Up
                      </>
                    )}
                    {habitAnalysis.overallTrend === 'down' && (
                      <>
                        <TrendingDown size={18} style={{ color: 'var(--notes)' }} />
                        Down
                      </>
                    )}
                    {habitAnalysis.overallTrend === 'steady' && (
                      <>
                        <Minus size={18} style={{ color: 'var(--accent)' }} />
                        Steady
                      </>
                    )}
                    {habitAnalysis.overallTrend === 'insufficient' && (
                      <span className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                        More logs needed
                      </span>
                    )}
                  </div>
                </SoftCard>
                <SoftCard className="space-y-1 p-4">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Missed (last 7d)
                  </div>
                  <div className="font-display text-[24px] font-bold tabular-nums" style={{ color: habitAnalysis.missedThisWeekCount > 0 ? 'var(--notes)' : 'var(--text-main)' }}>
                    {habitAnalysis.missedThisWeekCount}
                  </div>
                </SoftCard>
              </div>

              {habitAnalysis.suggestions.length > 0 && (
                <SoftCard tinted="mint" className="space-y-2">
                  <div className="flex items-center gap-2 text-[13px] font-bold" style={{ color: 'var(--habits)' }}>
                    <Lightbulb size={16} />
                    Practical suggestions (from saved logs)
                  </div>
                  <ul className="space-y-1.5 text-[13px]" style={{ color: 'var(--text-main)' }}>
                    {habitAnalysis.suggestions.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </SoftCard>
              )}

              <div className="space-y-3">
                {habitAnalysis.items.map((item) => (
                  <SoftCard key={item.habit.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="font-semibold text-[16px]" style={{ color: 'var(--text-main)' }}>
                        {item.habit.title}
                      </div>
                      <div className="flex items-center gap-2 text-[12px] font-bold tabular-nums">
                        <span className="inline-flex items-center gap-1" style={{ color: 'var(--money)' }}>
                          <Flame size={14} />
                          {item.streak}d
                        </span>
                        <span
                          className="px-2.5 py-0.5 rounded-full"
                          style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-secondary)' }}
                        >
                          {item.trend === 'up'
                            ? 'Trending up'
                            : item.trend === 'down'
                              ? 'Trending down'
                              : item.trend === 'steady'
                                ? 'Steady'
                                : 'Early data'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px] tabular-nums">
                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span style={{ color: 'var(--text-secondary)' }}>Last 7 days ({item.weeklyCompleted}/{item.weeklyScheduled})</span>
                          <span className="font-bold">{item.weeklyPct}%</span>
                        </div>
                        <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-raised)' }}>
                          <div className="h-full rounded-full" style={{ width: `${item.weeklyPct}%`, backgroundColor: 'var(--habits)' }} />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span style={{ color: 'var(--text-secondary)' }}>Last 30 days ({item.monthlyCompleted}/{item.monthlyScheduled})</span>
                          <span className="font-bold">{item.monthlyPct}%</span>
                        </div>
                        <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-raised)' }}>
                          <div className="h-full rounded-full" style={{ width: `${item.monthlyPct}%`, backgroundColor: 'var(--primary)' }} />
                        </div>
                      </div>
                    </div>

                    {item.missedDates.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-semibold mr-1" style={{ color: 'var(--text-secondary)' }}>
                          Missed:
                        </span>
                        {item.missedDates.map((d) => (
                          <span
                            key={d}
                            className="px-2 py-0.5 rounded-full font-semibold tabular-nums"
                            style={{ backgroundColor: 'var(--notes-tint)', color: 'var(--notes)' }}
                          >
                            {formatShortDate(d)}
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                      {item.suggestion}
                    </p>
                  </SoftCard>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: FOCUS INTELLIGENCE                                           */}
      {/* =================================================================== */}
      {tab === 'focus' && (
        <div className="space-y-4">
          {!focusAnalysis.hasData ? (
            <EmptyState
              tone="amber"
              icon={Timer}
              title="No focus sessions recorded yet"
              description="Complete at least one focus session to see real study time by subject, peak hours, weekly patterns, and honest recommendations."
              actionLabel="Start focus"
              onAction={() => onStartFocusForTask()}
            />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <SoftCard className="space-y-1 p-4">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Total logged
                  </div>
                  <div className="font-display text-[22px] font-bold tabular-nums" style={{ color: 'var(--primary)' }}>
                    {formatDurationCompact(focusAnalysis.totalMinutes)}
                  </div>
                </SoftCard>
                <SoftCard className="space-y-1 p-4">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Avg session
                  </div>
                  <div className="font-display text-[22px] font-bold tabular-nums">
                    {focusAnalysis.avgSessionMinutes}m
                  </div>
                </SoftCard>
                <SoftCard className="space-y-1 p-4">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Sessions
                  </div>
                  <div className="font-display text-[22px] font-bold tabular-nums">
                    {focusAnalysis.sessionCount}
                  </div>
                </SoftCard>
                <SoftCard className="space-y-1 p-4">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Peak window
                  </div>
                  <div className="font-display text-[13px] font-bold tabular-nums mt-1 leading-tight">
                    {focusAnalysis.peakHourWindow ?? '—'}
                  </div>
                </SoftCard>
              </div>

              {focusAnalysis.suggestions.length > 0 && (
                <SoftCard tinted="purple" className="space-y-2">
                  <div className="flex items-center gap-2 text-[13px] font-bold" style={{ color: 'var(--primary)' }}>
                    <Lightbulb size={16} />
                    Focus recommendations (real sessions only)
                  </div>
                  <ul className="space-y-1.5 text-[13px]" style={{ color: 'var(--text-main)' }}>
                    {focusAnalysis.suggestions.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </SoftCard>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Subject breakdown */}
                <SoftCard className="space-y-3">
                  <h3 className="font-display font-bold text-[16px]">Study time by subject</h3>
                  <div className="space-y-3">
                    {focusAnalysis.bySubject.map((stat) => (
                      <div key={stat.subjectId} className="space-y-1">
                        <div className="flex justify-between text-[13px] tabular-nums">
                          <span className="font-semibold">{stat.name}</span>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {formatDurationCompact(stat.minutes)} ({stat.sharePct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-raised)' }}>
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${stat.sharePct}%`, backgroundColor: stat.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </SoftCard>

                {/* Weekly day-of-week pattern */}
                <SoftCard className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-[16px]">Day-of-week pattern</h3>
                    {focusAnalysis.peakDayLabel && (
                      <span className="text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
                        Peak: {focusAnalysis.peakDayLabel}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
                    {(() => {
                      const maxMins = Math.max(1, ...focusAnalysis.byDayOfWeek.map((d) => d.minutes));
                      return focusAnalysis.byDayOfWeek.map((d) => {
                        const pct = Math.round((d.minutes / maxMins) * 100);
                        return (
                          <div key={d.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                            <span className="text-[10px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                              {d.minutes > 0 ? `${d.minutes}m` : ''}
                            </span>
                            <div
                              className="w-full rounded-t-[8px] transition-all duration-300"
                              style={{
                                height: `${d.minutes > 0 ? Math.max(10, pct) : 4}%`,
                                backgroundColor:
                                  d.label === focusAnalysis.peakDayLabel
                                    ? 'var(--primary)'
                                    : d.minutes > 0
                                      ? 'var(--primary-soft)'
                                      : 'var(--surface-raised)',
                              }}
                            />
                            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                              {d.label}
                            </span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </SoftCard>
              </div>

              <SoftCard className="space-y-2.5">
                <h3 className="font-display font-bold text-[16px]">Recent session history</h3>
                <div className="divide-y divide-[var(--border)]">
                  {focusAnalysis.recentSessions.map((s) => {
                    const subj = s.subjectId ? subjectMap.get(s.subjectId) : undefined;
                    return (
                      <div key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{s.goal || s.tag || 'Focus session'}</div>
                          <div className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatShortDate(s.date)} · {subj?.name || s.tag} · {s.completed ? 'Completed' : 'Saved early'}
                          </div>
                        </div>
                        <span className="font-bold tabular-nums shrink-0" style={{ color: 'var(--primary)' }}>
                          {formatDurationCompact(s.durationMinutes)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </SoftCard>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 6: QUIZ, FLASHCARDS & NOTE QUESTIONS                            */}
      {/* =================================================================== */}
      {tab === 'quiz' && (
        <div className="space-y-4">
          <SegmentedPill
            tone="violet"
            value={quizSubTab}
            onChange={setQuizSubTab}
            options={[
              { id: 'flashcards', label: `Flashcards (${flashcards.length})`, icon: Layers },
              { id: 'sets', label: `Quiz Sets (${quizSets.length})`, icon: GraduationCap },
              { id: 'notes', label: 'Note Search', icon: BookOpen },
            ]}
          />

          {/* --- FLASHCARDS --- */}
          {quizSubTab === 'flashcards' && (
            <div className="space-y-4">
              <SoftCard className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-[17px] font-bold">Manual Flashcards</h2>
                    <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      Created by you or extracted from your own Q:/? note lines — not AI-generated.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={cardSubjectFilter}
                      onChange={(e) => setCardSubjectFilter(e.target.value)}
                      className="focus-ring px-3 py-2 rounded-[12px] border border-[var(--border)] text-[13px]"
                      style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                    >
                      <option value="all">All subjects</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <PillButton tone="violet" onClick={() => setShowAddCard((v) => !v)}>
                      <Plus size={15} />
                      {showAddCard ? 'Close' : 'New card'}
                    </PillButton>
                  </div>
                </div>

                {showAddCard && (
                  <form onSubmit={handleCreateFlashcard} className="space-y-3 pt-3 border-t border-[var(--border)]">
                    <textarea
                      required
                      rows={2}
                      value={cardFront}
                      onChange={(e) => setCardFront(e.target.value)}
                      placeholder="Front (question or term)"
                      className="focus-ring w-full px-3.5 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px]"
                      style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                    />
                    <textarea
                      required
                      rows={2}
                      value={cardBack}
                      onChange={(e) => setCardBack(e.target.value)}
                      placeholder="Back (answer or definition)"
                      className="focus-ring w-full px-3.5 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px]"
                      style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                    />
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <select
                        value={cardSubjectId}
                        onChange={(e) => setCardSubjectId(e.target.value)}
                        className="focus-ring px-3 py-2 rounded-[12px] border border-[var(--border)] text-[13px]"
                        style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                      >
                        <option value="">No subject</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <PillButton type="submit" tone="violet">
                        Save flashcard
                      </PillButton>
                    </div>
                  </form>
                )}
              </SoftCard>

              {filteredCards.length === 0 ? (
                <EmptyState
                  tone="violet"
                  icon={Layers}
                  title="No flashcards yet"
                  description="Create your first card manually or extract questions directly from your saved notes."
                  actionLabel="Create flashcard"
                  onAction={() => setShowAddCard(true)}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredCards.map((card) => {
                    const flipped = Boolean(flippedCardIds[card.id]);
                    const subj = card.subjectId ? subjectMap.get(card.subjectId) : undefined;
                    return (
                      <SoftCard key={card.id} className="space-y-3 flex flex-col justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            setFlippedCardIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                          }
                          className="focus-ring text-left space-y-2 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider">
                            <span style={{ color: flipped ? 'var(--habits)' : 'var(--violet)' }}>
                              {flipped ? 'Answer' : 'Prompt (tap to flip)'}
                            </span>
                            {subj && <span style={{ color: subj.accentColor }}>{subj.name}</span>}
                          </div>
                          <p className="text-[15px] font-semibold leading-snug" style={{ color: 'var(--text-main)' }}>
                            {flipped ? card.back : card.front}
                          </p>
                        </button>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                          <div className="flex gap-1.5">
                            {(['new', 'learning', 'known'] as const).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() =>
                                  onUpdateFlashcard(card.id, { mastery: m, lastReviewedAt: Date.now() })
                                }
                                className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer"
                                style={{
                                  backgroundColor:
                                    card.mastery === m
                                      ? m === 'known'
                                        ? 'var(--habits-tint)'
                                        : m === 'learning'
                                          ? 'var(--money-tint)'
                                          : 'var(--primary-tint)'
                                      : 'var(--surface-raised)',
                                  color:
                                    card.mastery === m
                                      ? m === 'known'
                                        ? 'var(--habits)'
                                        : m === 'learning'
                                          ? 'var(--money)'
                                          : 'var(--primary)'
                                      : 'var(--text-secondary)',
                                }}
                              >
                                {m}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteFlashcard(card.id)}
                            aria-label="Delete flashcard"
                            className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </SoftCard>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* --- QUIZ SETS --- */}
          {quizSubTab === 'sets' && (
            <div className="space-y-4">
              {testMode ? (
                <SoftCard className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-[18px] font-bold">
                        {testMode.isRetry ? 'Retry Missed Questions' : 'Self-Test Session'}
                      </h2>
                      <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                        Manually created — not AI-generated · {testMode.questions.length} question{testMode.questions.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <PillButton variant="outline" onClick={() => setTestMode(null)}>
                      Cancel
                    </PillButton>
                  </div>

                  <div className="space-y-4">
                    {testMode.questions.map((q, idx) => (
                      <div key={q.id} className="p-4 rounded-[18px] border border-[var(--border)] space-y-2.5" style={{ backgroundColor: 'var(--surface-raised)' }}>
                        <div className="font-semibold text-[15px]">
                          {idx + 1}. {q.prompt}
                        </div>
                        {q.options && q.options.length >= 2 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt) => {
                              const picked = testMode.answers[q.id] === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setTestMode((prev) =>
                                      prev ? { ...prev, answers: { ...prev.answers, [q.id]: opt } } : prev
                                    )
                                  }
                                  className="focus-ring text-left px-3.5 py-2.5 rounded-[12px] text-[13px] font-medium border cursor-pointer"
                                  style={{
                                    backgroundColor: picked ? 'var(--primary-tint)' : 'var(--surface)',
                                    borderColor: picked ? 'var(--primary)' : 'var(--border)',
                                    color: picked ? 'var(--primary)' : 'var(--text-main)',
                                  }}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <input
                            type="text"
                            value={testMode.answers[q.id] ?? ''}
                            onChange={(e) =>
                              setTestMode((prev) =>
                                prev ? { ...prev, answers: { ...prev.answers, [q.id]: e.target.value } } : prev
                              )
                            }
                            placeholder="Type your answer..."
                            className="focus-ring w-full px-3.5 py-2.5 rounded-[12px] border border-[var(--border)] text-[14px]"
                            style={{ backgroundColor: 'var(--surface)', color: 'var(--text-main)' }}
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <PillButton tone="violet" onClick={handleSubmitQuiz}>
                      <Check size={16} />
                      Grade Self-Test
                    </PillButton>
                  </div>
                </SoftCard>
              ) : (
                <>
                  {lastGrade && lastGrade.setId === activeSetId && (
                    <SoftCard tinted={lastGrade.missedIds.length === 0 ? 'mint' : 'purple'} className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-display text-[18px] font-bold tabular-nums">
                            Last Result: {lastGrade.correct}/{lastGrade.total} ({lastGrade.scorePct}%)
                          </div>
                          <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                            {lastGrade.missedIds.length === 0
                              ? 'Perfect score!'
                              : `${lastGrade.missedIds.length} question${lastGrade.missedIds.length === 1 ? '' : 's'} missed — review below or retry.`}
                          </p>
                        </div>
                        {lastGrade.missedIds.length > 0 && (
                          <PillButton
                            tone="rose"
                            onClick={() => {
                              const missedQs = activeSetQuestions.filter((q) =>
                                lastGrade.missedIds.includes(q.id)
                              );
                              if (missedQs.length === 0) return;
                              setTestMode({
                                setId: lastGrade.setId,
                                questions: missedQs,
                                answers: {},
                                isRetry: true,
                              });
                            }}
                          >
                            <RotateCcw size={14} />
                            Retry Missed ({lastGrade.missedIds.length})
                          </PillButton>
                        )}
                      </div>

                      <div className="space-y-2">
                        {lastGrade.results.map((r) => {
                          const q = activeSetQuestions.find((item) => item.id === r.questionId);
                          if (!q) return null;
                          return (
                            <div
                              key={r.questionId}
                              className="p-3 rounded-[14px] text-[13px] flex items-start gap-2.5"
                              style={{ backgroundColor: 'var(--surface)' }}
                            >
                              {r.isCorrect ? (
                                <CheckCircle2 size={16} style={{ color: 'var(--habits)' }} className="shrink-0 mt-0.5" />
                              ) : (
                                <XCircle size={16} style={{ color: 'var(--notes)' }} className="shrink-0 mt-0.5" />
                              )}
                              <div className="space-y-0.5 min-w-0">
                                <div className="font-semibold">{q.prompt}</div>
                                <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                                  Your answer: <strong>{r.userAnswer || '(blank)'}</strong>
                                  {!r.isCorrect && (
                                    <> · Correct: <strong style={{ color: 'var(--habits)' }}>{r.correctAnswer}</strong></>
                                  )}
                                </div>
                                {q.explanation && (
                                  <div className="text-[12px]" style={{ color: 'var(--accent)' }}>
                                    {q.explanation}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </SoftCard>
                  )}

                  <SoftCard className="space-y-3">
                    <div>
                      <h2 className="font-display text-[17px] font-bold">Manual Quiz Workspace</h2>
                      <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                        Manually created — not AI-generated. Organize question sets, run self-tests, and track every attempt locally.
                      </p>
                    </div>
                    <form onSubmit={handleCreateSet} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={newSetTitle}
                        onChange={(e) => setNewSetTitle(e.target.value)}
                        placeholder="New quiz set title (e.g., Organic Chemistry Ch. 2)"
                        className="focus-ring flex-1 px-3.5 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px]"
                        style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                      />
                      <select
                        value={newSetSubjectId}
                        onChange={(e) => setNewSetSubjectId(e.target.value)}
                        className="focus-ring px-3 py-2.5 rounded-[14px] border border-[var(--border)] text-[14px]"
                        style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                      >
                        <option value="">No subject</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <PillButton type="submit" tone="violet">
                        <Plus size={15} />
                        Create set
                      </PillButton>
                    </form>

                    {quizSets.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {quizSets.map((set) => {
                          const count = quizQuestions.filter((q) => q.setId === set.id).length;
                          const active = activeSetId === set.id;
                          return (
                            <button
                              key={set.id}
                              type="button"
                              onClick={() => {
                                setActiveSetId(set.id);
                                setLastGrade(null);
                              }}
                              className="focus-ring px-3.5 py-2 rounded-full text-[13px] font-semibold border cursor-pointer"
                              style={{
                                backgroundColor: active ? 'var(--primary)' : 'var(--surface-raised)',
                                color: active ? 'var(--on-primary)' : 'var(--text-main)',
                                borderColor: active ? 'var(--primary)' : 'var(--border)',
                              }}
                            >
                              {set.title} ({count})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </SoftCard>

                  {activeSetId && (
                    <SoftCard className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="font-display font-bold text-[16px]">
                          {quizSets.find((s) => s.id === activeSetId)?.title} · {activeSetQuestions.length} questions
                        </div>
                        <div className="flex items-center gap-2">
                          <PillButton
                            tone="purple"
                            disabled={activeSetQuestions.length === 0}
                            onClick={() =>
                              setTestMode({
                                setId: activeSetId,
                                questions: activeSetQuestions,
                                answers: {},
                                isRetry: false,
                              })
                            }
                          >
                            <Play size={14} fill="currentColor" />
                            Start Self-Test
                          </PillButton>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteQuizSet(activeSetId);
                              setLastGrade(null);
                            }}
                            aria-label="Delete quiz set"
                            className="focus-ring w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                            style={{ color: 'var(--notes)' }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>

                      <form onSubmit={handleCreateQuestion} className="space-y-3 p-4 rounded-[18px] border border-[var(--border)]" style={{ backgroundColor: 'var(--surface-raised)' }}>
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[13px] font-bold">Add manual question</span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setQType('mcq')}
                              className="focus-ring px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer"
                              style={{
                                backgroundColor: qType === 'mcq' ? 'var(--primary)' : 'var(--surface)',
                                color: qType === 'mcq' ? 'var(--on-primary)' : 'var(--text-secondary)',
                              }}
                            >
                              MCQ
                            </button>
                            <button
                              type="button"
                              onClick={() => setQType('short')}
                              className="focus-ring px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer"
                              style={{
                                backgroundColor: qType === 'short' ? 'var(--primary)' : 'var(--surface)',
                                color: qType === 'short' ? 'var(--on-primary)' : 'var(--text-secondary)',
                              }}
                            >
                              Short answer
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          required
                          value={qPrompt}
                          onChange={(e) => setQPrompt(e.target.value)}
                          placeholder="Question prompt"
                          className="focus-ring w-full px-3.5 py-2 rounded-[12px] border border-[var(--border)] text-[14px]"
                          style={{ backgroundColor: 'var(--surface)', color: 'var(--text-main)' }}
                        />

                        {qType === 'mcq' && (
                          <textarea
                            rows={3}
                            value={qOptionsText}
                            onChange={(e) => setQOptionsText(e.target.value)}
                            placeholder="Options (one per line, 2–4 options)"
                            className="focus-ring w-full px-3.5 py-2 rounded-[12px] border border-[var(--border)] text-[13px]"
                            style={{ backgroundColor: 'var(--surface)', color: 'var(--text-main)' }}
                          />
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            required
                            value={qAnswer}
                            onChange={(e) => setQAnswer(e.target.value)}
                            placeholder="Correct answer (exact match)"
                            className="focus-ring w-full px-3.5 py-2 rounded-[12px] border border-[var(--border)] text-[14px]"
                            style={{ backgroundColor: 'var(--surface)', color: 'var(--text-main)' }}
                          />
                          <input
                            type="text"
                            value={qExplanation}
                            onChange={(e) => setQExplanation(e.target.value)}
                            placeholder="Explanation (optional)"
                            className="focus-ring w-full px-3.5 py-2 rounded-[12px] border border-[var(--border)] text-[14px]"
                            style={{ backgroundColor: 'var(--surface)', color: 'var(--text-main)' }}
                          />
                        </div>

                        <div className="flex justify-end">
                          <PillButton type="submit" variant="soft" tone="violet">
                            <Plus size={14} />
                            Add question
                          </PillButton>
                        </div>
                      </form>

                      {activeSetQuestions.length > 0 && (
                        <div className="divide-y divide-[var(--border)]">
                          {activeSetQuestions.map((q, idx) => (
                            <div key={q.id} className="py-3 flex items-start justify-between gap-3 text-[13px]">
                              <div className="space-y-0.5 min-w-0">
                                <div className="font-semibold">
                                  {idx + 1}. {q.prompt}
                                </div>
                                <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                                  Answer: <strong style={{ color: 'var(--habits)' }}>{q.correctAnswer}</strong>
                                  {q.options ? ` · ${q.options.length} options` : ' · Short answer'}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteQuizQuestion(q.id)}
                                aria-label="Delete question"
                                className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer shrink-0"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {activeSetAttempts.length > 0 && (
                        <div className="pt-3 border-t border-[var(--border)] space-y-2">
                          <div className="text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                            Attempt history
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {activeSetAttempts.slice(0, 8).map((a) => {
                              const pct = a.total > 0 ? Math.round((a.correct / a.total) * 100) : 0;
                              return (
                                <span
                                  key={a.id}
                                  className="text-[12px] px-3 py-1 rounded-full tabular-nums font-semibold"
                                  style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                                >
                                  {formatShortDate(a.date)} · {a.correct}/{a.total} ({pct}%)
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </SoftCard>
                  )}
                </>
              )}
            </div>
          )}

          {/* --- NOTES SEARCH, RELATED DISCOVERY & QUESTION EXTRACTION --- */}
          {quizSubTab === 'notes' && (
            <div className="space-y-4">
              <SoftCard className="space-y-3">
                <div className="relative">
                  <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-secondary)' }} />
                  <input
                    type="search"
                    value={noteQuery}
                    onChange={(e) => setNoteQuery(e.target.value)}
                    placeholder="Full-text local search across titles, tags, subjects, and content..."
                    className="focus-ring w-full pl-10 pr-4 py-3 rounded-[16px] border border-[var(--border)] text-[14px]"
                    style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-main)' }}
                  />
                </div>
                <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  Showing {noteSearchResults.length} note{noteSearchResults.length === 1 ? '' : 's'} (excludes Trash). Question extraction finds explicit <strong>Q:</strong> or <strong>?</strong> lines from your own text — not AI-generated.
                </p>
              </SoftCard>

              {noteSearchResults.length === 0 ? (
                <EmptyState
                  tone="purple"
                  icon={BookOpen}
                  title="No matching notes"
                  description="Try a different keyword or add study notes with Q:/A: lines to extract questions locally."
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2.5">
                    {noteSearchResults.slice(0, 12).map((res) => {
                      const active = selectedNote?.id === res.note.id;
                      const subj = res.note.subjectId ? subjectMap.get(res.note.subjectId) : undefined;
                      return (
                        <SoftCard
                          key={res.note.id}
                          onClick={() => setSelectedNoteId(res.note.id)}
                          className={`border ${active ? 'border-[var(--primary)]' : 'border-transparent'} space-y-1.5`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[15px] truncate">{res.note.title || 'Untitled note'}</span>
                            {subj && (
                              <span className="text-[11px] font-bold shrink-0" style={{ color: subj.accentColor }}>
                                {subj.name}
                              </span>
                            )}
                          </div>
                          {res.snippet && (
                            <p className="text-[12px] line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                              {res.snippet}
                            </p>
                          )}
                          {res.matchedFields.length > 0 && (
                            <div className="text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                              Matched in: {res.matchedFields.join(', ')}
                            </div>
                          )}
                        </SoftCard>
                      );
                    })}
                  </div>

                  {selectedNote && (
                    <div className="space-y-4">
                      <SoftCard className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display font-bold text-[16px] truncate">
                            {selectedNote.title || 'Untitled note'}
                          </h3>
                          <PillButton variant="soft" tone="purple" onClick={() => onOpenNote(selectedNote.id)}>
                            Open note
                          </PillButton>
                        </div>

                        <div className="space-y-2">
                          <div className="text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                            Related notes ({relatedNotes.length})
                          </div>
                          {relatedNotes.length === 0 ? (
                            <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                              No related notes detected yet. Add shared subjects, tags, or [[wiki-links]].
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {relatedNotes.map((rel) => (
                                <button
                                  key={rel.note.id}
                                  type="button"
                                  onClick={() => setSelectedNoteId(rel.note.id)}
                                  className="focus-ring w-full text-left p-3 rounded-[14px] hover:opacity-90 cursor-pointer"
                                  style={{ backgroundColor: 'var(--surface-raised)' }}
                                >
                                  <div className="font-semibold text-[13px]">{rel.note.title || 'Untitled'}</div>
                                  <div className="text-[11px]" style={{ color: 'var(--accent)' }}>
                                    {rel.reasons.join(' · ')}
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </SoftCard>

                      <SoftCard className="space-y-3">
                        <div className="text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                          Extracted questions ({extractedQuestions.length})
                        </div>
                        {extractedQuestions.length === 0 ? (
                          <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                            No lines ending in <strong>?</strong> or starting with <strong>Q:</strong> found in this note.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {extractedQuestions.map((eq) => (
                              <div key={eq.id} className="p-3 rounded-[14px] space-y-2" style={{ backgroundColor: 'var(--surface-raised)' }}>
                                <div className="text-[13px] font-semibold">{eq.prompt}</div>
                                {eq.suggestedAnswer && (
                                  <div className="text-[12px]" style={{ color: 'var(--habits)' }}>
                                    A: {eq.suggestedAnswer}
                                  </div>
                                )}
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onAddFlashcard({
                                        id: generateId(),
                                        front: eq.prompt,
                                        back: eq.suggestedAnswer || 'Add your answer here',
                                        subjectId: selectedNote.subjectId,
                                        noteId: selectedNote.id,
                                        tags: [...selectedNote.tags],
                                        mastery: 'new',
                                        createdAt: Date.now(),
                                      });
                                      onNotify('Saved as flashcard');
                                    }}
                                    className="focus-ring px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer"
                                    style={{ backgroundColor: 'var(--violet-tint)', color: 'var(--violet)' }}
                                  >
                                    Save as Flashcard
                                  </button>
                                  {activeSetId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onAddQuizQuestion({
                                          id: generateId(),
                                          setId: activeSetId,
                                          prompt: eq.prompt,
                                          correctAnswer: eq.suggestedAnswer || 'Review answer',
                                          subjectId: selectedNote.subjectId,
                                          noteId: selectedNote.id,
                                          createdAt: Date.now(),
                                        });
                                        onNotify('Added to active quiz set');
                                      }}
                                      className="focus-ring px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer"
                                      style={{ backgroundColor: 'var(--primary-tint)', color: 'var(--primary)' }}
                                    >
                                      Add to Quiz Set
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </SoftCard>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </CurvedHeader>
  );
}
