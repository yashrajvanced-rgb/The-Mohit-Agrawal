export type NavTab = 'today' | 'plan' | 'focus' | 'notes' | 'progress' | 'settings';

export type ThemeMode = 'system' | 'light' | 'dark';

export type AccentTheme = 'purple' | 'sage' | 'amber' | 'rose';

export type FocusEngineMode = 'dial' | 'pomodoro' | 'stopwatch' | 'custom';

export type FocusPhase = 'focus' | 'shortBreak' | 'longBreak';

export type RepeatRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'custom';

export type PlannerCategory =
  | 'Study'
  | 'Revision'
  | 'Classes'
  | 'Break'
  | 'Personal'
  | 'Exercise'
  | 'Other';

export type PlanActivityStatus =
  | 'planned'
  | 'started'
  | 'completed'
  | 'skipped'
  | 'rescheduled';

export interface Subject {
  id: string;
  name: string;
  accentColor: string;
}

export interface ExamCountdown {
  id: string;
  title: string;
  subjectId?: string;
  date: string; // YYYY-MM-DD
}

export interface Task {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM (24h)
  endTime?: string; // HH:MM (24h)
  plannedMinutes?: number;
  priority: 1 | 2 | 3;
  repeat: RepeatRule;
  customDays?: number[]; // 0=Sun..6=Sat when repeat === 'custom'
  repeatExceptions?: string[]; // YYYY-MM-DD occurrences skipped/split out
  done: boolean;
  planStatus?: PlanActivityStatus;
  statusByDate?: Record<string, PlanActivityStatus>; // preserves per-day history for recurring tasks
  tag?: string;
  category?: PlannerCategory;
  description?: string;
  topic?: string;
  notes?: string;
  subjectId?: string;
  reminderTime?: string; // HH:MM (24h)
  reminderEnabled?: boolean;
  rescheduledFrom?: string; // YYYY-MM-DD or HH:MM origin label
}

export type HabitCategory =
  | 'Study'
  | 'Reading'
  | 'Revision'
  | 'Health'
  | 'Personal Growth'
  | 'Productivity'
  | 'Daily Routine'
  | 'Other';

export interface Habit {
  id: string;
  title: string;
  description?: string;
  category?: HabitCategory;
  icon?: string;
  color?: string;
  schedule: 'daily' | 'weekdays' | number[];
  scheduleType?: 'daily' | 'weekdays' | 'custom' | 'weekly';
  weeklyTarget?: number;
  targetType: 'count' | 'minutes';
  targetValue: number;
  unit: string;
  subjectId?: string;
  reminderTime?: string; // HH:MM (24h)
  reminderDays?: number[]; // Optional 0=Sun..6=Sat; defaults to habit schedule when omitted
  reminderEnabled?: boolean;
  archived?: boolean;
  order?: number;
  createdAt?: number;
  logs: Record<string, number>;
}

export type ReminderRepeat = 'none' | 'daily' | 'weekdays' | 'custom';
export type ReminderPriority = 'low' | 'normal' | 'high';
export type ReminderStatus = 'active' | 'completed' | 'dismissed';

export interface Reminder {
  id: string;
  title: string;
  description?: string;
  date?: string; // YYYY-MM-DD (used for one-time reminders)
  time: string; // HH:MM (24h)
  repeat: ReminderRepeat;
  days?: number[]; // 0=Sun..6=Sat when repeat === 'custom'
  priority?: ReminderPriority;
  status?: ReminderStatus;
  completedAt?: number | null;
  enabled: boolean;
  subjectId?: string;
  linkedTaskId?: string;
  linkedHabitId?: string;
  focusMinutes?: number;
  snoozedUntil?: number | null; // epoch ms when snoozed
  snoozeCount?: number;
  lastTriggeredDate?: string; // YYYY-MM-DD
  createdAt?: number;
}

export type FocusSessionStatus = 'completed' | 'ended_early' | 'interrupted';

export interface FocusSession {
  id: string;
  date: string; // YYYY-MM-DD
  startedAt: number;
  endedAt: number;
  durationMinutes: number;
  durationSeconds?: number;
  tag: string;
  subjectId?: string;
  topic?: string;
  notes?: string;
  taskId?: string | null;
  goal?: string;
  mode?: string;
  status?: FocusSessionStatus;
  pausedCount?: number;
  completed: boolean;
}

export interface NoteVersion {
  timestamp: number;
  content: string;
}

export type NoteColor = 'paper' | 'lavender' | 'mint' | 'rose' | 'amber' | 'sky';

export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  subjectId?: string;
  chapter?: string;
  topic?: string;
  templateId?: string;
  linkedNoteIds?: string[];
  folder?: string;
  color?: NoteColor;
  pinned: boolean;
  favorite?: boolean;
  archived?: boolean;
  trashedAt?: number | null;
  createdAt: number;
  updatedAt: number;
  versions?: NoteVersion[];
}

export interface Settings {
  onboardingDone: boolean;
  displayName: string;
  goal: string;
  dailyTargetMinutes: number;
  pomodoroMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  roundsBeforeLongBreak: number;
  theme: ThemeMode;
  accentTheme: AccentTheme;
  fontScale: number;
  reducedMotion: boolean;
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  restDayPerWeek: boolean;
  customTags: string[];
  recentSearches: string[];
  defaultFocusMode: FocusEngineMode;
  focusCyclesCompleted: number;
}

/** Wall-clock timer state persisted so focus countdown and stopwatch stay accurate across reloads/backgrounding. */
export interface FocusTimerState {
  mode: FocusEngineMode;
  phase: FocusPhase;
  cycle: number; // 1..roundsBeforeLongBreak
  minutes: number; // 1..180
  focusLength: number; // remembered focus length while on break
  endAt: number | null; // epoch ms when countdown is running
  pausedLeft: number; // remaining ms when countdown is paused
  startedAt: number | null; // epoch ms when stopwatch is running
  elapsedPausedMs: number; // accumulated ms when stopwatch is paused
  onBreak: boolean;
  taskId: string | null;
  taskTitle: string;
  subjectId?: string | null;
  topic?: string;
  sessionNote?: string;
  // Timestamp-authoritative active focus tracking (excludes all paused time)
  sessionId?: string | null;
  sessionStartedAt?: number | null; // real start timestamp of the current active session
  activeAccumulatedMs?: number; // accumulated active focus ms before current running segment
  lastResumedAt?: number | null; // epoch ms when current running segment began (or resumed)
  pausedCount?: number;
  pendingCompletion?: PendingFocusCompletion | null;
}

export interface PendingFocusCompletion {
  id: string;
  date: string; // YYYY-MM-DD
  startedAt: number;
  endedAt: number;
  activeDurationMs: number;
  mode: FocusEngineMode;
  phase: FocusPhase;
  subjectId?: string | null;
  taskId: string | null;
  taskTitle: string;
  topic?: string;
  notes?: string;
  tag: string;
  pausedCount: number;
  status: FocusSessionStatus;
  completedNaturally: boolean;
  recovered: boolean; // true when a countdown expired while closed/backgrounded
  cycleAtStart: number;
}

export interface RevisionHistoryEntry {
  date: string; // YYYY-MM-DD
  rating: 'hard' | 'good' | 'easy';
  intervalUsed: number; // days until next review
}

export interface RevisionItem {
  id: string;
  title: string;
  subjectId?: string;
  noteId?: string;
  intervals: number[]; // configurable spaced-repetition day intervals
  stage: number; // current index into intervals
  nextReviewDate: string; // YYYY-MM-DD
  reminderTime?: string; // HH:MM (24h)
  reminderEnabled?: boolean;
  history: RevisionHistoryEntry[];
  createdAt: number;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  subjectId?: string;
  noteId?: string;
  tags: string[];
  mastery: 'new' | 'learning' | 'known';
  lastReviewedAt?: number;
  createdAt: number;
}

export interface QuizSet {
  id: string;
  title: string;
  description?: string;
  subjectId?: string;
  createdAt: number;
}

export interface QuizQuestion {
  id: string;
  setId: string;
  prompt: string;
  options?: string[]; // 2..4 options for MCQ; omit/empty for short-answer self-check
  correctAnswer: string;
  explanation?: string;
  subjectId?: string;
  noteId?: string;
  createdAt: number;
}

export interface QuizAttempt {
  id: string;
  setId: string;
  date: string; // YYYY-MM-DD
  completedAt: number;
  total: number;
  correct: number;
  missedQuestionIds: string[];
  answers: Record<string, string>;
}

export type RoutineCategory =
  | 'sleep'
  | 'morning'
  | 'commitment'
  | 'meal'
  | 'study'
  | 'exercise'
  | 'personal'
  | 'travel'
  | 'break'
  | 'flexible';

export type RoutineStatus = 'pending' | 'in_progress' | 'completed' | 'skipped' | 'rescheduled';

export type RoutineFocusMethod = '25/5' | '50/15' | 'custom' | 'stopwatch';

export interface RoutineActivity {
  id: string;
  title: string;
  category: RoutineCategory;
  startTime: string; // HH:MM (24h)
  endTime: string; // HH:MM (24h)
  durationMinutes: number;
  fixed: boolean;
  priority: 1 | 2 | 3;
  days: number[]; // 0=Sun..6=Sat
  prepMinutes?: number;
  travelMinutes?: number;
  reminderEnabled?: boolean;
  reminderTime?: string; // HH:MM (24h)
  subjectId?: string;
  topic?: string;
  objective?: string;
  focusMethod?: RoutineFocusMethod;
  customFocusMinutes?: number;
  customBreakMinutes?: number;
  linkedHabitId?: string;
  linkedTaskId?: string;
  statusOverrides?: Record<string, RoutineStatus>; // dateStr -> status
  note?: string;
  order?: number;
}

export interface Routine {
  id: string;
  name: string;
  sleepTime: string; // HH:MM (24h)
  wakeTime: string; // HH:MM (24h)
  sameEveryDay: boolean;
  weekendSleepTime?: string;
  weekendWakeTime?: string;
  dailyStudyGoalMinutes: number;
  priorityOrder: RoutineCategory[];
  activities: RoutineActivity[];
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface RoutineTemplate {
  id: string;
  name: string;
  description: string;
  kind: 'school' | 'weekend' | 'exam' | 'light' | 'custom';
  routine: Omit<Routine, 'id' | 'createdAt' | 'updatedAt' | 'active'>;
}

export interface RoutineHistoryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  routineId: string;
  activityId: string;
  status: RoutineStatus;
  actualMinutes?: number;
  timestamp: number;
}

export type RoutineImageTheme = 'dark' | 'light';
export type RoutineImageLayout = 'poster' | 'compact' | 'agenda';

export interface RoutineImageDesign {
  id: string;
  routineId: string;
  routineTitle: string;
  date: string; // YYYY-MM-DD
  dayLabel: string;
  theme: RoutineImageTheme;
  layout: RoutineImageLayout;
  dataUrl: string; // Stored PNG/JPEG preview & export asset
  width: number;
  height: number;
  activityCount: number;
  createdAt: number;
}

export interface AppData {
  subjects: Subject[];
  exams: ExamCountdown[];
  tasks: Task[];
  habits: Habit[];
  reminders: Reminder[];
  sessions: FocusSession[];
  notes: Note[];
  revisions: RevisionItem[];
  flashcards: Flashcard[];
  quizSets: QuizSet[];
  quizQuestions: QuizQuestion[];
  quizAttempts: QuizAttempt[];
  routines: Routine[];
  routineTemplates: RoutineTemplate[];
  routineHistory: RoutineHistoryEntry[];
  routineDesigns: RoutineImageDesign[];
  settings: Settings;
  focusTimer: FocusTimerState;
}

export interface UndoEntry {
  id: string;
  message: string;
  restore: () => void;
}
