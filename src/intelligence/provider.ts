import type {
  ExamCountdown,
  FocusSession,
  Habit,
  Note,
  QuizQuestion,
  RevisionItem,
  Subject,
  Task,
} from '../types';
import {
  analyzeFocus,
  analyzeHabits,
  buildSmartDailyPlan,
  buildTodayIntelligenceSummary,
  completeRevision,
  discoverRelatedNotes,
  extractQuestionsFromNote,
  getDueRevisions,
  gradeQuizAttempt,
  searchNotesLocal,
  type DueRevisionsResult,
  type ExtractedQuestion,
  type FocusIntelligenceResult,
  type HabitIntelligenceResult,
  type NoteSearchResult,
  type QuizGradeResult,
  type RelatedNoteResult,
  type RevisionCompletionResult,
  type RevisionRating,
  type SmartPlanResult,
  type TodayIntelligenceSummary,
} from './engine';

/**
 * Provider contract for Study Intelligence.
 * Currently implemented solely by `localIntelligenceProvider` (100% offline, ₹0 cost).
 * Future eligible cloud or on-device providers can implement this interface
 * without changing UI screens or local data storage.
 */
export interface StudyIntelligenceProvider {
  readonly id: string;
  readonly label: string;
  readonly isOffline: boolean;
  readonly costModel: 'free-local' | 'external-configured';

  generateDailyPlan(params: {
    tasks: Task[];
    revisions: RevisionItem[];
    exams: ExamCountdown[];
    subjects?: Subject[];
    availableMinutes: number;
    startHour: number;
    todayStr: string;
  }): SmartPlanResult;

  getDueRevisions(revisions: RevisionItem[], todayStr: string): DueRevisionsResult;

  completeRevision(
    item: RevisionItem,
    rating: RevisionRating,
    dateStr: string
  ): RevisionCompletionResult;

  analyzeHabits(habits: Habit[], todayStr: string): HabitIntelligenceResult;

  analyzeFocus(
    sessions: FocusSession[],
    subjects: Subject[],
    dailyTargetMinutes: number,
    todayStr: string
  ): FocusIntelligenceResult;

  searchNotes(notes: Note[], subjects: Subject[], query: string): NoteSearchResult[];

  discoverRelatedNotes(targetNote: Note, allNotes: Note[]): RelatedNoteResult[];

  extractQuestionsFromNote(note: Note): ExtractedQuestion[];

  gradeQuizAttempt(
    setId: string,
    questions: QuizQuestion[],
    answers: Record<string, string>,
    dateStr: string
  ): QuizGradeResult;

  buildTodaySummary(params: {
    tasks: Task[];
    habits: Habit[];
    sessions: FocusSession[];
    revisions: RevisionItem[];
    exams: ExamCountdown[];
    subjects: Subject[];
    dailyTargetMinutes: number;
    todayStr: string;
  }): TodayIntelligenceSummary;
}

/**
 * Abstract configuration slot for any future external AI provider.
 * Disabled by default — no API keys, endpoints, or external SDKs are connected.
 */
export interface FutureGenerativeProviderConfig {
  enabled: boolean;
  providerType: 'none' | 'on-device' | 'custom-endpoint';
  modelName?: string;
}

export const DEFAULT_FUTURE_PROVIDER_CONFIG: FutureGenerativeProviderConfig = {
  enabled: false,
  providerType: 'none',
};

export const localIntelligenceProvider: StudyIntelligenceProvider = {
  id: 'arthovate-local-engine-v1',
  label: 'Local Offline Engine',
  isOffline: true,
  costModel: 'free-local',
  generateDailyPlan: buildSmartDailyPlan,
  getDueRevisions,
  completeRevision,
  analyzeHabits,
  analyzeFocus,
  searchNotes: searchNotesLocal,
  discoverRelatedNotes,
  extractQuestionsFromNote,
  gradeQuizAttempt,
  buildTodaySummary: buildTodayIntelligenceSummary,
};
