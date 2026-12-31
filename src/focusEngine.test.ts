import assert from 'node:assert/strict';
import type { FocusSession, FocusTimerState, Subject } from './types';
import {
  buildPendingCompletion,
  computeActiveFocusMs,
  computeElapsedMs,
  computeLeftMs,
  DEFAULT_POMODORO_CONFIG,
  detectBackwardClockJump,
  filterSessionHistory,
  formatExactDuration,
  getFocusDashboardStats,
  getNextPomodoroPhase,
  getSubjectBreakdown,
  isTimerIdle,
  isTimerRunning,
  pauseTimer,
  pendingToFocusSession,
  resetTimerToIdle,
  sanitizeSessions,
  startOrResumeTimer,
  upsertUniqueSession,
} from './focusEngine';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

function makeIdleTimer(overrides?: Partial<FocusTimerState>): FocusTimerState {
  return {
    mode: 'pomodoro',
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
    ...overrides,
  };
}

const SUBJECTS: Subject[] = [
  { id: 's-math', name: 'Mathematics', accentColor: '#7664D8' },
  { id: 's-phys', name: 'Physics', accentColor: '#69B8A3' },
  { id: 's-eng', name: 'English', accentColor: '#F2CF82' },
];

// 1. Default Pomodoro configuration
test('default Pomodoro config is 25 / 5 / 15 / 4 cycles', () => {
  assert.equal(DEFAULT_POMODORO_CONFIG.pomodoroMinutes, 25);
  assert.equal(DEFAULT_POMODORO_CONFIG.shortBreakMinutes, 5);
  assert.equal(DEFAULT_POMODORO_CONFIG.longBreakMinutes, 15);
  assert.equal(DEFAULT_POMODORO_CONFIG.roundsBeforeLongBreak, 4);
});

// 2. Start, pause, resume excludes paused time completely
test('pause and resume strictly excludes paused time from active focus duration', () => {
  const t0 = 1_700_000_000_000;
  let timer = startOrResumeTimer(makeIdleTimer({ minutes: 25 }), t0);
  assert.equal(isTimerRunning(timer), true);
  assert.equal(isTimerIdle(timer), false);
  const stableSessionId = timer.sessionId;
  assert.ok(stableSessionId);

  // Run 10 minutes
  const t1 = t0 + 10 * 60_000;
  assert.equal(computeLeftMs(timer, t1), 15 * 60_000);
  assert.equal(computeActiveFocusMs(timer, t1), 10 * 60_000);

  // Pause for 30 minutes (wall clock advances, active time must NOT)
  timer = pauseTimer(timer, t1);
  assert.equal(isTimerRunning(timer), false);
  assert.equal(timer.pausedCount, 1);

  const t2 = t1 + 30 * 60_000;
  assert.equal(computeLeftMs(timer, t2), 15 * 60_000);
  assert.equal(computeActiveFocusMs(timer, t2), 10 * 60_000);

  // Resume for 15 minutes until completion
  timer = startOrResumeTimer(timer, t2);
  assert.equal(timer.sessionId, stableSessionId, 'Session ID stays stable across resume');
  assert.equal(timer.sessionStartedAt, t0, 'Original start timestamp preserved');

  const t3 = t2 + 15 * 60_000;
  assert.equal(computeLeftMs(timer, t3), 0);
  assert.equal(computeActiveFocusMs(timer, t3), 25 * 60_000);
});

// 3. Custom duration timer works accurately
test('custom focus duration (42m) tracks exact remaining and active ms', () => {
  const t0 = 1_700_000_000_000;
  const timer = startOrResumeTimer(makeIdleTimer({ mode: 'custom', minutes: 42 }), t0);
  const tMid = t0 + 17 * 60_000 + 30_000;
  assert.equal(computeLeftMs(timer, tMid), 24 * 60_000 + 30_000);
  assert.equal(computeActiveFocusMs(timer, tMid), 17 * 60_000 + 30_000);
  assert.equal(formatExactDuration(computeActiveFocusMs(timer, tMid)), '17m 30s');
});

// 4. Pomodoro cycle transitions and long break after configured cycles
test('Pomodoro cycle triggers long break after 4th focus session and wraps to cycle 1', () => {
  const cfg = {
    pomodoroMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    roundsBeforeLongBreak: 4,
  };
  assert.deepEqual(getNextPomodoroPhase('focus', 1, cfg), {
    nextPhase: 'shortBreak',
    nextCycle: 1,
    nextMinutes: 5,
    isLongBreak: false,
  });
  assert.deepEqual(getNextPomodoroPhase('shortBreak', 1, cfg), {
    nextPhase: 'focus',
    nextCycle: 2,
    nextMinutes: 25,
    isLongBreak: false,
  });
  assert.deepEqual(getNextPomodoroPhase('focus', 4, cfg), {
    nextPhase: 'longBreak',
    nextCycle: 4,
    nextMinutes: 15,
    isLongBreak: true,
  });
  assert.deepEqual(getNextPomodoroPhase('longBreak', 4, cfg), {
    nextPhase: 'focus',
    nextCycle: 1,
    nextMinutes: 25,
    isLongBreak: false,
  });

  // Custom 3 cycles
  const customCfg = { ...cfg, pomodoroMinutes: 50, shortBreakMinutes: 10, longBreakMinutes: 20, roundsBeforeLongBreak: 3 };
  assert.equal(getNextPomodoroPhase('focus', 3, customCfg).isLongBreak, true);
  assert.equal(getNextPomodoroPhase('focus', 3, customCfg).nextMinutes, 20);
});

// 5. Stopwatch mode start/pause/resume/reset
test('stopwatch tracks active elapsed time accurately and excludes pauses', () => {
  const t0 = 1_700_000_000_000;
  let sw = makeIdleTimer({ mode: 'stopwatch' });
  assert.equal(isTimerIdle(sw), true);

  sw = startOrResumeTimer(sw, t0);
  const t1 = t0 + 8 * 60_000 + 20_000;
  assert.equal(computeElapsedMs(sw, t1), 8 * 60_000 + 20_000);

  sw = pauseTimer(sw, t1);
  const t2 = t1 + 12 * 60_000;
  assert.equal(computeElapsedMs(sw, t2), 8 * 60_000 + 20_000);

  sw = startOrResumeTimer(sw, t2);
  const t3 = t2 + 4 * 60_000 + 40_000;
  assert.equal(computeElapsedMs(sw, t3), 13 * 60_000);

  sw = resetTimerToIdle(sw);
  assert.equal(isTimerIdle(sw), true);
  assert.equal(computeElapsedMs(sw, t3), 0);
});

// 6. Clock jump safety (backward & massive forward jump)
test('device clock backward/forward jumps are safely clamped', () => {
  const t0 = 1_700_000_000_000;
  const timer = startOrResumeTimer(makeIdleTimer({ minutes: 25 }), t0);

  // Clock jumps backward 2 hours
  const tBack = t0 - 2 * 60 * 60_000;
  assert.equal(detectBackwardClockJump(timer, tBack), true);
  assert.equal(computeActiveFocusMs(timer, tBack), 0);
  assert.equal(computeLeftMs(timer, tBack), 25 * 60_000);

  // Clock jumps forward 8 hours (active time capped at scheduled 25m)
  const tFwd = t0 + 8 * 60 * 60_000;
  assert.equal(computeActiveFocusMs(timer, tFwd), 25 * 60_000);
  assert.equal(computeLeftMs(timer, tFwd), 0);
});

// 7. Pending completion, recovery, deduplication, and subject/topic/note preservation
test('completion and recovery preserve subject/topic/notes and prevent duplicates', () => {
  const t0 = 1_700_000_000_000;
  const timer = startOrResumeTimer(
    makeIdleTimer({
      minutes: 25,
      subjectId: 's-math',
      topic: 'Linear Algebra',
      sessionNote: 'Eigenvalues',
    }),
    t0
  );

  // Expired while app closed (recovered 2h late)
  const recovered = buildPendingCompletion(timer, t0 + 2 * 60 * 60_000, {
    completedNaturally: true,
    recovered: true,
    tag: 'Study',
  });
  assert.equal(recovered.status, 'interrupted');
  assert.equal(recovered.recovered, true);
  assert.equal(recovered.activeDurationMs, 25 * 60_000);
  assert.equal(recovered.endedAt, t0 + 25 * 60_000);
  assert.equal(recovered.subjectId, 's-math');
  assert.equal(recovered.topic, 'Linear Algebra');

  const session = pendingToFocusSession(recovered, {
    notes: 'Finished chapter 3 exercises',
    status: 'completed',
  });
  assert.equal(session.durationMinutes, 25);
  assert.equal(session.durationSeconds, 1500);
  assert.equal(session.completed, true);
  assert.equal(session.notes, 'Finished chapter 3 exercises');

  // Deduplication prevents double-saving on double-click/reload
  const list1 = upsertUniqueSession([], session);
  const list2 = upsertUniqueSession(list1, session);
  assert.equal(list2.length, 1);
});

// 8. Real focus dashboard statistics (no fabricated numbers)
test('focus dashboard computes exact today, week, month, average, and longest completed stats', () => {
  const today = '2026-12-31';
  const sessions: FocusSession[] = [
    {
      id: 'a',
      date: '2026-12-31',
      startedAt: 1000,
      endedAt: 2000,
      durationMinutes: 25,
      tag: 'Study',
      subjectId: 's-math',
      status: 'completed',
      completed: true,
    },
    {
      id: 'b',
      date: '2026-12-31',
      startedAt: 3000,
      endedAt: 4000,
      durationMinutes: 40,
      tag: 'Study',
      subjectId: 's-phys',
      status: 'ended_early',
      completed: false,
    },
    {
      id: 'c',
      date: '2026-12-27',
      startedAt: 5000,
      endedAt: 6000,
      durationMinutes: 50,
      tag: 'Study',
      subjectId: 's-math',
      status: 'completed',
      completed: true,
    },
    {
      id: 'd',
      date: '2026-12-10',
      startedAt: 7000,
      endedAt: 8000,
      durationMinutes: 30,
      tag: 'Study',
      status: 'completed',
      completed: true,
    },
    // Future date must be ignored
    {
      id: 'future',
      date: '2027-01-05',
      startedAt: 9000,
      endedAt: 10000,
      durationMinutes: 90,
      tag: 'Study',
      status: 'completed',
      completed: true,
    },
  ];

  const stats = getFocusDashboardStats(sessions, today);
  assert.equal(stats.todayMinutes, 65);
  assert.equal(stats.todayCompletedSessions, 1);
  assert.equal(stats.todayTotalSessions, 2);
  assert.equal(stats.weekMinutes, 115);
  assert.equal(stats.weekSessions, 3);
  assert.equal(stats.monthMinutes, 145);
  assert.equal(stats.monthSessions, 4);
  assert.equal(stats.averageSessionMinutes, 36); // (25+40+50+30)/4 = 36.25 -> 36
  assert.equal(stats.longestCompletedMinutes, 50); // ignores ended_early 40m and future 90m
});

// 9. Subject-wise breakdown & Unassigned handling + empty data
test('subject breakdown calculates exact weekly/monthly distribution and handles empty/unassigned', () => {
  const today = '2026-12-31';
  const empty = getSubjectBreakdown([], SUBJECTS, 'week', today);
  assert.equal(empty.items.length, 0);
  assert.equal(empty.totalMinutes, 0);

  const sessions: FocusSession[] = [
    { id: '1', date: '2026-12-31', startedAt: 1, endedAt: 2, durationMinutes: 50, tag: 'Study', subjectId: 's-math', completed: true },
    { id: '2', date: '2026-12-30', startedAt: 1, endedAt: 2, durationMinutes: 25, tag: 'Study', subjectId: 's-phys', completed: true },
    { id: '3', date: '2026-12-29', startedAt: 1, endedAt: 2, durationMinutes: 25, tag: 'Study', completed: true }, // Unassigned
    { id: '4', date: '2026-12-12', startedAt: 1, endedAt: 2, durationMinutes: 100, tag: 'Study', subjectId: 's-eng', completed: true },
  ];

  const week = getSubjectBreakdown(sessions, SUBJECTS, 'week', today);
  assert.equal(week.totalMinutes, 100);
  assert.equal(week.items.length, 3);
  assert.equal(week.items[0].name, 'Mathematics');
  assert.equal(week.items[0].percentage, 50);
  assert.equal(week.items.find((i) => i.subjectId === null)?.name, 'Unassigned');
  assert.equal(week.items.find((i) => i.subjectId === null)?.percentage, 25);

  const month = getSubjectBreakdown(sessions, SUBJECTS, 'month', today);
  assert.equal(month.totalMinutes, 200);
  assert.equal(month.items[0].name, 'English');
  assert.equal(month.items[0].percentage, 50);
});

// 10. Session history filtering & sanitization preserve legacy records safely
test('history filtering and sanitizeSessions preserve legacy records and drop duplicates/corrupt entries', () => {
  const sanitized = sanitizeSessions([
    { id: 'old-1', date: '2026-12-30', startedAt: 100, endedAt: 1600, durationMinutes: 25, tag: 'Study', completed: true },
    { id: 'old-1', date: '2026-12-30', startedAt: 100, endedAt: 1600, durationMinutes: 25, tag: 'Study', completed: true }, // duplicate
    { id: '', date: '2026-12-30', startedAt: 0, endedAt: 0, durationMinutes: 10, tag: 'Bad', completed: false }, // invalid id
    { id: 'bad-date', date: 'not-a-date', startedAt: 0, endedAt: 0, durationMinutes: 10, tag: 'Bad', completed: false },
    { id: 'early-1', date: '2026-12-31', startedAt: 200, endedAt: 1200, durationMinutes: 15, tag: 'Study', subjectId: 's-math', completed: false },
  ]);

  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].status, 'completed');
  assert.equal(sanitized[1].status, 'ended_early');

  const onlyMath = filterSessionHistory(
    sanitized,
    { subjectFilter: 's-math', rangeFilter: 'week', statusFilter: 'all' },
    '2026-12-31'
  );
  assert.equal(onlyMath.length, 1);
  assert.equal(onlyMath[0].id, 'early-1');

  const onlyUnassigned = filterSessionHistory(
    sanitized,
    { subjectFilter: 'unassigned', rangeFilter: 'week', statusFilter: 'all' },
    '2026-12-31'
  );
  assert.equal(onlyUnassigned.length, 1);
  assert.equal(onlyUnassigned[0].id, 'old-1');
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
