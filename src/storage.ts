import type {
  AccentTheme,
  AppData,
  FocusEngineMode,
  FocusPhase,
  FocusTimerState,
  Flashcard,
  HabitCategory,
  QuizAttempt,
  QuizQuestion,
  QuizSet,
  Reminder,
  RevisionItem,
  Routine,
  RoutineHistoryEntry,
  RoutineImageDesign,
  RoutineTemplate,
  Settings,
  Subject,
} from './types';
import { sanitizePendingCompletion, sanitizeSessions } from './focusEngine';
import { sanitizeTasks } from './plannerEngine';
import { sanitizeReminders } from './reminderEngine';
import { sanitizeNotes } from './notesEngine';

const STORAGE_KEY = 'taara_observatory_data_v2';
const LEGACY_KEY = 'taara_app_data_v1';

export const DEFAULT_SUBJECTS: Subject[] = [
  { id: 'subj-core', name: 'Core Study', accentColor: '#7664D8' },
  { id: 'subj-reading', name: 'Reading', accentColor: '#A99AF5' },
  { id: 'subj-writing', name: 'Writing', accentColor: '#69B8A3' },
];

export const DEFAULT_SETTINGS: Settings = {
  onboardingDone: false,
  displayName: 'Student',
  goal: 'Exam preparation',
  dailyTargetMinutes: 120,
  pomodoroMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  roundsBeforeLongBreak: 4,
  theme: 'dark',
  accentTheme: 'purple',
  fontScale: 1,
  reducedMotion: false,
  hapticsEnabled: true,
  soundEnabled: true,
  notificationsEnabled: false,
  restDayPerWeek: true,
  customTags: ['Study', 'Reading', 'Coursework', 'Revision', 'Writing'],
  recentSearches: [],
  defaultFocusMode: 'dial',
  focusCyclesCompleted: 0,
};

export const DEFAULT_FOCUS_TIMER: FocusTimerState = {
  mode: 'dial',
  phase: 'focus',
  cycle: 1,
  minutes: 25,
  focusLength: 25,
  endAt: null,
  pausedLeft: 0,
  startedAt: null,
  elapsedPausedMs: 0,
  onBreak: false,
  taskId: null,
  taskTitle: '',
  subjectId: null,
  topic: '',
  sessionNote: '',
  sessionId: null,
  sessionStartedAt: null,
  activeAccumulatedMs: 0,
  lastResumedAt: null,
  pausedCount: 0,
  pendingCompletion: null,
};

const VALID_ACCENTS: AccentTheme[] = ['purple', 'sage', 'amber', 'rose'];
const VALID_MODES: FocusEngineMode[] = ['dial', 'pomodoro', 'stopwatch', 'custom'];
const VALID_PHASES: FocusPhase[] = ['focus', 'shortBreak', 'longBreak'];

export function createEmptyAppData(): AppData {
  return {
    subjects: [...DEFAULT_SUBJECTS],
    exams: [],
    tasks: [],
    habits: [],
    reminders: [],
    sessions: [],
    notes: [],
    revisions: [],
    flashcards: [],
    quizSets: [],
    quizQuestions: [],
    quizAttempts: [],
    routines: [],
    routineTemplates: [],
    routineHistory: [],
    routineDesigns: [],
    settings: { ...DEFAULT_SETTINGS },
    focusTimer: { ...DEFAULT_FOCUS_TIMER },
  };
}

export function loadAppData(): AppData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return createEmptyAppData();
    const parsed = JSON.parse(raw) as Partial<AppData>;

    const rawAccent = parsed.settings?.accentTheme as string | undefined;
    // Migrate legacy 'grove' or 'indigo' cleanly to the restored 'purple' identity
    const normalizedAccent = rawAccent === 'indigo' || rawAccent === 'grove' ? 'purple' : rawAccent;
    const accentTheme: AccentTheme =
      normalizedAccent && VALID_ACCENTS.includes(normalizedAccent as AccentTheme)
        ? (normalizedAccent as AccentTheme)
        : DEFAULT_SETTINGS.accentTheme;

    const rawDefaultMode = parsed.settings?.defaultFocusMode;
    const defaultFocusMode: FocusEngineMode =
      rawDefaultMode && VALID_MODES.includes(rawDefaultMode)
        ? rawDefaultMode
        : DEFAULT_SETTINGS.defaultFocusMode;

    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings ?? {}),
      displayName:
        typeof parsed.settings?.displayName === 'string' && parsed.settings.displayName.trim()
          ? parsed.settings.displayName.trim()
          : DEFAULT_SETTINGS.displayName,
      accentTheme,
      defaultFocusMode,
      soundEnabled:
        typeof parsed.settings?.soundEnabled === 'boolean'
          ? parsed.settings.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      customTags: Array.isArray(parsed.settings?.customTags)
        ? parsed.settings!.customTags
        : DEFAULT_SETTINGS.customTags,
      recentSearches: Array.isArray(parsed.settings?.recentSearches)
        ? parsed.settings!.recentSearches.filter((x) => typeof x === 'string').slice(0, 8)
        : [],
      focusCyclesCompleted:
        typeof parsed.settings?.focusCyclesCompleted === 'number' && parsed.settings.focusCyclesCompleted >= 0
          ? parsed.settings.focusCyclesCompleted
          : 0,
      theme: parsed.settings?.theme ?? DEFAULT_SETTINGS.theme,
      dailyTargetMinutes:
        typeof parsed.settings?.dailyTargetMinutes === 'number' && parsed.settings.dailyTargetMinutes >= 30
          ? Math.min(720, parsed.settings.dailyTargetMinutes)
          : DEFAULT_SETTINGS.dailyTargetMinutes,
    };

    const subjects =
      Array.isArray(parsed.subjects) && parsed.subjects.length > 0
        ? parsed.subjects
        : [...DEFAULT_SUBJECTS];

    const savedTimer = parsed.focusTimer;
    const mode: FocusEngineMode =
      savedTimer?.mode && VALID_MODES.includes(savedTimer.mode) ? savedTimer.mode : 'dial';
    const onBreak = Boolean(savedTimer?.onBreak);
    const phase: FocusPhase =
      savedTimer?.phase && VALID_PHASES.includes(savedTimer.phase)
        ? savedTimer.phase
        : onBreak
          ? 'shortBreak'
          : 'focus';

    const focusTimer: FocusTimerState = {
      mode,
      phase,
      cycle:
        typeof savedTimer?.cycle === 'number' && savedTimer.cycle >= 1
          ? Math.min(12, Math.round(savedTimer.cycle))
          : 1,
      minutes:
        typeof savedTimer?.minutes === 'number'
          ? Math.max(1, Math.min(180, Math.round(savedTimer.minutes)))
          : DEFAULT_FOCUS_TIMER.minutes,
      focusLength:
        typeof savedTimer?.focusLength === 'number'
          ? Math.max(1, Math.min(180, Math.round(savedTimer.focusLength)))
          : DEFAULT_FOCUS_TIMER.focusLength,
      endAt: typeof savedTimer?.endAt === 'number' && savedTimer.endAt > 0 ? savedTimer.endAt : null,
      pausedLeft:
        typeof savedTimer?.pausedLeft === 'number' && savedTimer.pausedLeft > 0 ? savedTimer.pausedLeft : 0,
      startedAt:
        typeof savedTimer?.startedAt === 'number' && savedTimer.startedAt > 0 ? savedTimer.startedAt : null,
      elapsedPausedMs:
        typeof savedTimer?.elapsedPausedMs === 'number' && savedTimer.elapsedPausedMs > 0
          ? savedTimer.elapsedPausedMs
          : 0,
      onBreak,
      taskId: typeof savedTimer?.taskId === 'string' ? savedTimer.taskId : null,
      taskTitle: typeof savedTimer?.taskTitle === 'string' ? savedTimer.taskTitle : '',
      subjectId: typeof savedTimer?.subjectId === 'string' && savedTimer.subjectId.trim() ? savedTimer.subjectId : null,
      topic: typeof savedTimer?.topic === 'string' ? savedTimer.topic : '',
      sessionNote: typeof savedTimer?.sessionNote === 'string' ? savedTimer.sessionNote : '',
      sessionId: typeof savedTimer?.sessionId === 'string' && savedTimer.sessionId.trim() ? savedTimer.sessionId : null,
      sessionStartedAt:
        typeof savedTimer?.sessionStartedAt === 'number' && Number.isFinite(savedTimer.sessionStartedAt) && savedTimer.sessionStartedAt > 0
          ? savedTimer.sessionStartedAt
          : null,
      activeAccumulatedMs:
        typeof savedTimer?.activeAccumulatedMs === 'number' && Number.isFinite(savedTimer.activeAccumulatedMs) && savedTimer.activeAccumulatedMs > 0
          ? savedTimer.activeAccumulatedMs
          : 0,
      lastResumedAt:
        typeof savedTimer?.lastResumedAt === 'number' && Number.isFinite(savedTimer.lastResumedAt) && savedTimer.lastResumedAt > 0
          ? savedTimer.lastResumedAt
          : null,
      pausedCount:
        typeof savedTimer?.pausedCount === 'number' && Number.isFinite(savedTimer.pausedCount) && savedTimer.pausedCount >= 0
          ? Math.round(savedTimer.pausedCount)
          : 0,
      pendingCompletion: sanitizePendingCompletion(savedTimer?.pendingCompletion),
    };

    const reminders: Reminder[] = sanitizeReminders(parsed.reminders);

    const VALID_HABIT_CATEGORIES = new Set([
      'Study',
      'Reading',
      'Revision',
      'Health',
      'Personal Growth',
      'Productivity',
      'Daily Routine',
      'Other',
    ]);

    const habits = Array.isArray(parsed.habits)
      ? parsed.habits
          .filter((h) => Boolean(h) && typeof h.id === 'string' && typeof h.title === 'string')
          .map((h, idx) => {
            const safeLogs: Record<string, number> = {};
            if (h.logs && typeof h.logs === 'object') {
              for (const [k, v] of Object.entries(h.logs)) {
                if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
                  safeLogs[k] = v;
                }
              }
            }
            const safeReminderDays = Array.isArray(h.reminderDays)
              ? Array.from(
                  new Set(h.reminderDays.filter((d) => typeof d === 'number' && d >= 0 && d <= 6).map((d) => Math.floor(d)))
                ).sort((a, b) => a - b)
              : undefined;
            const safeCategory: HabitCategory | undefined =
              typeof h.category === 'string' && VALID_HABIT_CATEGORIES.has(h.category)
                ? (h.category as HabitCategory)
                : undefined;

            return {
              ...h,
              category: safeCategory,
              targetValue:
                typeof h.targetValue === 'number' && Number.isFinite(h.targetValue) && h.targetValue >= 1
                  ? Math.round(h.targetValue)
                  : 1,
              archived: Boolean(h.archived),
              order: typeof h.order === 'number' ? h.order : idx,
              reminderEnabled: Boolean(h.reminderEnabled),
              reminderDays: safeReminderDays && safeReminderDays.length > 0 ? safeReminderDays : undefined,
              logs: safeLogs,
            };
          })
      : [];

    const notes = sanitizeNotes(parsed.notes);

    const revisions: RevisionItem[] = Array.isArray(parsed.revisions)
      ? parsed.revisions.filter(
          (r): r is RevisionItem =>
            Boolean(r) && typeof r.id === 'string' && typeof r.title === 'string' && typeof r.nextReviewDate === 'string'
        ).map((r) => ({
          ...r,
          intervals: Array.isArray(r.intervals) && r.intervals.length > 0 ? r.intervals : [1, 3, 7, 14, 30],
          stage: typeof r.stage === 'number' && r.stage >= 0 ? r.stage : 0,
          history: Array.isArray(r.history) ? r.history : [],
        }))
      : [];

    const flashcards: Flashcard[] = Array.isArray(parsed.flashcards)
      ? parsed.flashcards.filter(
          (c): c is Flashcard => Boolean(c) && typeof c.id === 'string' && typeof c.front === 'string'
        )
      : [];

    const quizSets: QuizSet[] = Array.isArray(parsed.quizSets)
      ? parsed.quizSets.filter((q): q is QuizSet => Boolean(q) && typeof q.id === 'string' && typeof q.title === 'string')
      : [];

    const quizQuestions: QuizQuestion[] = Array.isArray(parsed.quizQuestions)
      ? parsed.quizQuestions.filter(
          (q): q is QuizQuestion =>
            Boolean(q) && typeof q.id === 'string' && typeof q.setId === 'string' && typeof q.prompt === 'string'
        )
      : [];

    const quizAttempts: QuizAttempt[] = Array.isArray(parsed.quizAttempts)
      ? parsed.quizAttempts.filter((a): a is QuizAttempt => Boolean(a) && typeof a.id === 'string' && typeof a.setId === 'string')
      : [];

    const routines: Routine[] = Array.isArray(parsed.routines)
      ? parsed.routines
          .filter(
            (r): r is Routine =>
              Boolean(r) && typeof r.id === 'string' && typeof r.name === 'string' && Array.isArray(r.activities)
          )
          .map((r) => ({
            ...r,
            sleepTime: typeof r.sleepTime === 'string' ? r.sleepTime : '22:30',
            wakeTime: typeof r.wakeTime === 'string' ? r.wakeTime : '06:00',
            sameEveryDay: r.sameEveryDay !== false,
            dailyStudyGoalMinutes:
              typeof r.dailyStudyGoalMinutes === 'number' && r.dailyStudyGoalMinutes >= 0
                ? r.dailyStudyGoalMinutes
                : 180,
            priorityOrder:
              Array.isArray(r.priorityOrder) && r.priorityOrder.length > 0
                ? r.priorityOrder
                : [
                    'sleep',
                    'commitment',
                    'travel',
                    'morning',
                    'meal',
                    'study',
                    'exercise',
                    'personal',
                    'flexible',
                    'break',
                  ],
            activities: r.activities.filter(
              (a) => Boolean(a) && typeof a.id === 'string' && typeof a.title === 'string' && typeof a.startTime === 'string'
            ),
            active: Boolean(r.active),
          }))
      : [];

    const routineTemplates: RoutineTemplate[] = Array.isArray(parsed.routineTemplates)
      ? parsed.routineTemplates.filter(
          (t): t is RoutineTemplate => Boolean(t) && typeof t.id === 'string' && typeof t.name === 'string' && Boolean(t.routine)
        )
      : [];

    const routineHistory: RoutineHistoryEntry[] = Array.isArray(parsed.routineHistory)
      ? parsed.routineHistory.filter(
          (h): h is RoutineHistoryEntry =>
            Boolean(h) && typeof h.id === 'string' && typeof h.date === 'string' && typeof h.activityId === 'string'
        )
      : [];

    const routineDesigns: RoutineImageDesign[] = Array.isArray(parsed.routineDesigns)
      ? parsed.routineDesigns.filter(
          (d): d is RoutineImageDesign =>
            Boolean(d) && typeof d.id === 'string' && typeof d.routineId === 'string' && typeof d.dataUrl === 'string'
        )
      : [];

    return {
      subjects,
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      tasks: sanitizeTasks(parsed.tasks),
      habits,
      reminders,
      sessions: sanitizeSessions(parsed.sessions),
      notes,
      revisions,
      flashcards,
      quizSets,
      quizQuestions,
      quizAttempts,
      routines,
      routineTemplates,
      routineHistory,
      routineDesigns,
      settings,
      focusTimer,
    };
  } catch {
    return createEmptyAppData();
  }
}

export function saveAppData(data: AppData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota issues
  }
}

export function clearAppData(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_KEY);
  } catch {
    // ignore
  }
}
