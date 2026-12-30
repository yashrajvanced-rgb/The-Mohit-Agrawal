import assert from 'node:assert/strict';
import {
  DEFAULT_REVISION_INTERVALS,
  analyzeFocus,
  analyzeHabits,
  buildSmartDailyPlan,
  buildTodayIntelligenceSummary,
  completeRevision,
  createRevisionItem,
  discoverRelatedNotes,
  extractQuestionsFromNote,
  getDueRevisions,
  gradeQuizAttempt,
  parseIntervalsInput,
  rescheduleRevision,
  searchNotesLocal,
} from '../engine';
import {
  DEFAULT_FUTURE_PROVIDER_CONFIG,
  localIntelligenceProvider,
} from '../provider';
import { addDays, daysBetween, getLastNDays, taskOccursOnDate } from '../../utils';
import { createEmptyAppData, loadAppData, saveAppData } from '../../storage';
import type { ExamCountdown, FocusSession, Habit, Note, QuizQuestion, Subject, Task } from '../../types';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}`);
    console.error(err);
  }
}

const TODAY = '2026-05-15';
const SUBJECTS: Subject[] = [
  { id: 'subj-math', name: 'Mathematics', accentColor: '#7664D8' },
  { id: 'subj-phys', name: 'Physics', accentColor: '#126B4E' },
];

// 1. Offline provider & AI-ready contract
test('Provider runs offline at ₹0 with future external AI disabled', () => {
  assert.equal(localIntelligenceProvider.isOffline, true);
  assert.equal(localIntelligenceProvider.costModel, 'free-local');
  assert.equal(DEFAULT_FUTURE_PROVIDER_CONFIG.enabled, false);
  assert.equal(DEFAULT_FUTURE_PROVIDER_CONFIG.providerType, 'none');
});

// 2. Date calculations & task occurrence
test('Date utilities compute addDays, daysBetween, and window lengths accurately', () => {
  assert.equal(addDays('2026-05-15', 1), '2026-05-16');
  assert.equal(addDays('2026-05-31', 1), '2026-06-01');
  assert.equal(daysBetween('2026-05-10', '2026-05-15'), 5);
  assert.equal(getLastNDays(7, TODAY).length, 7);
  assert.equal(getLastNDays(7, TODAY)[6], TODAY);

  const weekdayTask: Task = {
    id: 't-wk',
    title: 'Practice',
    date: '2026-05-11', // Monday
    priority: 2,
    repeat: 'weekdays',
    done: false,
  };
  assert.equal(taskOccursOnDate(weekdayTask, '2026-05-15'), true); // Friday
  assert.equal(taskOccursOnDate(weekdayTask, '2026-05-16'), false); // Saturday
});

// 3. Revision Intelligence & duplicate prevention
test('parseIntervalsInput sanitizes, deduplicates, and sorts intervals', () => {
  assert.deepEqual(parseIntervalsInput('7, 1, 3, 3, 14'), [1, 3, 7, 14]);
  assert.deepEqual(parseIntervalsInput('invalid'), DEFAULT_REVISION_INTERVALS);
});

test('Revision scheduling progresses cleanly on good/easy/hard and blocks duplicate reviews', () => {
  const item = createRevisionItem({
    id: 'rev-1',
    title: 'Integration by Parts',
    subjectId: 'subj-math',
    intervals: [1, 3, 7, 14],
    startDate: TODAY,
    dueImmediately: true,
  });

  const due = getDueRevisions([item], TODAY);
  assert.equal(due.dueCount, 1);
  assert.equal(due.dueToday.length, 1);

  const first = completeRevision(item, 'good', TODAY);
  assert.equal(first.duplicatePrevented, false);
  assert.equal(first.intervalUsed, 1);
  assert.equal(first.item.stage, 1);
  assert.equal(first.item.nextReviewDate, '2026-05-16');
  assert.equal(first.item.history.length, 1);

  // Duplicate review same day must be prevented
  const dup = completeRevision(first.item, 'easy', TODAY);
  assert.equal(dup.duplicatePrevented, true);
  assert.equal(dup.item.history.length, 1);
  assert.equal(dup.item.nextReviewDate, '2026-05-16');

  // Easy review on next day jumps forward
  const easy = completeRevision(first.item, 'easy', '2026-05-16');
  assert.equal(easy.duplicatePrevented, false);
  assert.equal(easy.intervalUsed, 7);
  assert.equal(easy.item.nextReviewDate, '2026-05-23');

  // Hard resets to stage 0
  const hard = completeRevision(easy.item, 'hard', '2026-05-23');
  assert.equal(hard.item.stage, 0);
  assert.equal(hard.intervalUsed, 1);
  assert.equal(hard.item.nextReviewDate, '2026-05-24');

  // Manual reschedule updates nextReviewDate
  const moved = rescheduleRevision(hard.item, '2026-05-28');
  assert.equal(moved.nextReviewDate, '2026-05-28');
});

// 4. Smart Daily Planner (pure, conflict-free, priority/exam aware)
test('Smart Daily Planner avoids existing calendar conflicts and never mutates input tasks', () => {
  const tasks: Task[] = [
    {
      id: 't-fixed',
      title: 'Morning Lab',
      date: TODAY,
      time: '09:00',
      endTime: '10:00',
      priority: 2,
      repeat: 'none',
      done: false,
    },
    {
      id: 't-low',
      title: 'Tidy notes',
      date: TODAY,
      plannedMinutes: 30,
      priority: 3,
      repeat: 'none',
      done: false,
    },
    {
      id: 't-high',
      title: 'Physics problem set',
      date: addDays(TODAY, -1), // overdue
      plannedMinutes: 45,
      priority: 1,
      repeat: 'none',
      done: false,
      subjectId: 'subj-phys',
    },
    {
      id: 't-done',
      title: 'Already completed',
      date: TODAY,
      priority: 1,
      repeat: 'none',
      done: true,
    },
  ];
  const exams: ExamCountdown[] = [
    { id: 'ex-1', title: 'Physics Midterm', subjectId: 'subj-phys', date: addDays(TODAY, 5) },
  ];
  const snapshot = JSON.stringify(tasks);

  const plan = buildSmartDailyPlan({
    tasks,
    revisions: [],
    exams,
    subjects: SUBJECTS,
    availableMinutes: 120,
    startHour: 9,
    todayStr: TODAY,
  });

  // Never mutates input tasks
  assert.equal(JSON.stringify(tasks), snapshot);
  // Prioritizes overdue P1 exam-linked task first
  assert.equal(plan.blocks[0]?.sourceId, 't-high');
  // Avoided the 09:00-10:00 conflict (leaves 10m breather -> 10:10)
  assert.equal(plan.blocks[0]?.startTime, '10:10');
  assert.ok(plan.conflictsAvoided >= 1);
  // Completed task excluded
  assert.equal(plan.blocks.some((b) => b.sourceId === 't-done'), false);
});

// 5. Habit Intelligence
test('Habit Intelligence computes real weekly/monthly consistency, missed days, and empty state', () => {
  const emptyResult = analyzeHabits([], TODAY);
  assert.equal(emptyResult.hasData, false);
  assert.equal(emptyResult.overallWeeklyPct, 0);

  const logs: Record<string, number> = {};
  const last7 = getLastNDays(7, TODAY);
  // Complete 5 of 7 days (miss days index 1 and 3)
  last7.forEach((d, i) => {
    if (i !== 1 && i !== 3) logs[d] = 1;
  });
  const habit: Habit = {
    id: 'h-1',
    title: 'Daily Reading',
    schedule: 'daily',
    targetType: 'count',
    targetValue: 1,
    unit: 'session',
    logs,
  };

  const result = analyzeHabits([habit], TODAY);
  assert.equal(result.hasData, true);
  assert.equal(result.overallWeeklyPct, Math.round((5 / 7) * 100));
  assert.equal(result.missedThisWeekCount, 2);
  assert.deepEqual(result.items[0].missedDates, [last7[1], last7[3]]);
});

// 6. Focus Intelligence (no fabricated insights when empty)
test('Focus Intelligence returns empty state with no sessions and accurate stats with real data', () => {
  const empty = analyzeFocus([], SUBJECTS, 120, TODAY);
  assert.equal(empty.hasData, false);
  assert.equal(empty.suggestions.length, 0);
  assert.equal(empty.peakHourWindow, null);

  const [y, m, d] = TODAY.split('-').map(Number);
  const start9 = new Date(y, m - 1, d, 9, 15, 0).getTime();
  const sessions: FocusSession[] = [
    {
      id: 's-1',
      date: TODAY,
      startedAt: start9,
      endedAt: start9 + 40 * 60_000,
      durationMinutes: 40,
      tag: 'Study',
      subjectId: 'subj-math',
      completed: true,
    },
    {
      id: 's-2',
      date: addDays(TODAY, -1),
      startedAt: start9,
      endedAt: start9 + 20 * 60_000,
      durationMinutes: 20,
      tag: 'Study',
      subjectId: 'subj-phys',
      completed: false,
    },
  ];

  const stats = analyzeFocus(sessions, SUBJECTS, 60, TODAY);
  assert.equal(stats.hasData, true);
  assert.equal(stats.totalMinutes, 60);
  assert.equal(stats.avgSessionMinutes, 30);
  assert.equal(stats.completionRatePct, 50);
  assert.equal(stats.bySubject[0].name, 'Mathematics');
  assert.equal(stats.bySubject[0].minutes, 40);
  assert.ok(stats.peakHourWindow !== null);
});

// 7. Notes Intelligence
test('Notes search excludes trashed notes, discovers related notes, and extracts Q:/A: lines', () => {
  const notes: Note[] = [
    {
      id: 'n-1',
      title: 'Thermodynamics Basics',
      content: 'Connects with [[Entropy Laws]].\nQ: What is the first law?\nA: Energy is conserved.\nWhy does entropy increase?',
      tags: ['physics', 'exam'],
      subjectId: 'subj-phys',
      pinned: true,
      createdAt: 1,
      updatedAt: 2,
    },
    {
      id: 'n-2',
      title: 'Entropy Laws',
      content: 'Second law thermodynamics heat flow.',
      tags: ['physics'],
      subjectId: 'subj-phys',
      pinned: false,
      createdAt: 1,
      updatedAt: 3,
    },
    {
      id: 'n-trash',
      title: 'Thermodynamics Old Draft',
      content: 'Trashed note should never appear.',
      tags: ['physics'],
      subjectId: 'subj-phys',
      pinned: false,
      trashedAt: 100,
      createdAt: 1,
      updatedAt: 1,
    },
  ];

  const searchRes = searchNotesLocal(notes, SUBJECTS, 'thermodynamics');
  assert.equal(searchRes.some((r) => r.note.id === 'n-trash'), false);
  assert.equal(searchRes[0].note.id, 'n-1');

  const related = discoverRelatedNotes(notes[0], notes);
  assert.equal(related.length, 1);
  assert.equal(related[0].note.id, 'n-2');
  assert.ok(related[0].reasons.includes('Linked from this note'));

  const extracted = extractQuestionsFromNote(notes[0]);
  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].prompt, 'What is the first law?');
  assert.equal(extracted[0].suggestedAnswer, 'Energy is conserved.');
  assert.equal(extracted[1].prompt, 'Why does entropy increase?');
});

// 8. Quiz grading
test('gradeQuizAttempt grades MCQ and short-answer case-insensitively and tracks missed IDs', () => {
  const qs: QuizQuestion[] = [
    {
      id: 'q-1',
      setId: 'set-1',
      prompt: 'SI unit of force?',
      options: ['Newton', 'Joule', 'Watt'],
      correctAnswer: 'Newton',
      createdAt: 1,
    },
    {
      id: 'q-2',
      setId: 'set-1',
      prompt: 'Formula for force?',
      correctAnswer: 'F = ma',
      createdAt: 2,
    },
    {
      id: 'q-3',
      setId: 'set-1',
      prompt: 'Speed of light approx?',
      correctAnswer: '3e8 m/s',
      createdAt: 3,
    },
  ];

  const graded = gradeQuizAttempt(
    'set-1',
    qs,
    { 'q-1': '  newton ', 'q-2': 'f = ma', 'q-3': '100 m/s' },
    TODAY
  );
  assert.equal(graded.attempt.correct, 2);
  assert.equal(graded.attempt.total, 3);
  assert.equal(graded.scorePct, 67);
  assert.deepEqual(graded.attempt.missedQuestionIds, ['q-3']);
});

// 9. Storage migration & persistence round-trip
test('Legacy localStorage data migrates safely with empty Study Intelligence arrays', () => {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  (globalThis as unknown as { localStorage: typeof mockLocalStorage; window: { localStorage: typeof mockLocalStorage } }).localStorage = mockLocalStorage;
  (globalThis as unknown as { window: { localStorage: typeof mockLocalStorage } }).window = {
    localStorage: mockLocalStorage,
  };

  const legacy = createEmptyAppData() as unknown as Record<string, unknown>;
  delete legacy.revisions;
  delete legacy.flashcards;
  delete legacy.quizSets;
  delete legacy.quizQuestions;
  delete legacy.quizAttempts;
  store.set('taara_observatory_data_v2', JSON.stringify(legacy));

  const loaded = loadAppData();
  assert.deepEqual(loaded.revisions, []);
  assert.deepEqual(loaded.flashcards, []);
  assert.deepEqual(loaded.quizSets, []);
  assert.deepEqual(loaded.quizQuestions, []);
  assert.deepEqual(loaded.quizAttempts, []);

  // Round-trip save with a revision item
  const rev = createRevisionItem({ title: 'Optics', startDate: TODAY, dueImmediately: true });
  saveAppData({ ...loaded, revisions: [rev] });

  const reloaded = loadAppData();
  assert.equal(reloaded.revisions.length, 1);
  assert.equal(reloaded.revisions[0].title, 'Optics');
});

// 10. Today Intelligence summary
test('buildTodayIntelligenceSummary prioritizes overdue revisions and reports honest insights', () => {
  const overdueRev = createRevisionItem({
    title: 'Matrices',
    startDate: addDays(TODAY, -2),
    dueImmediately: true,
  });
  const summary = buildTodayIntelligenceSummary({
    tasks: [],
    habits: [],
    sessions: [],
    revisions: [overdueRev],
    exams: [],
    subjects: SUBJECTS,
    dailyTargetMinutes: 120,
    todayStr: TODAY,
  });
  assert.equal(summary.overdueRevisionsCount, 1);
  assert.equal(summary.dueRevisionsCount, 1);
  assert.equal(summary.hasRealInsights, true);
  assert.ok(summary.recommendation.includes('overdue revision'));
  assert.equal(summary.habitInsight, 'No habit logs yet');
  assert.equal(summary.focusInsight, 'No focus sessions recorded yet');
});

console.log(`\nStudy Intelligence test summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
