import assert from 'node:assert/strict';
import {
  ALL_DAYS,
  DEFAULT_PRIORITY_ORDER,
  buildRoutineSchedule,
  computeDurationMinutes,
  computeSleepDurationMinutes,
  copyDayActivities,
  generateFocusCycles,
  getCurrentAndNextActivity,
  getRoutineInsights,
  moveActivityAndReflow,
  parseNaturalRoutine,
  parseRoutineCommand,
} from '../engine';
import { createEmptyAppData, loadAppData, saveAppData } from '../../storage';
import type { Routine, RoutineActivity, Subject } from '../../types';
import { timeToMinutes } from '../../utils';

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

const SUBJECTS: Subject[] = [
  { id: 'subj-acc', name: 'Accounts', accentColor: '#7664D8' },
  { id: 'subj-math', name: 'Math', accentColor: '#126B4E' },
];

// 1. Overnight sleep calculation
test('computeSleepDurationMinutes handles overnight sleep accurately', () => {
  assert.equal(computeSleepDurationMinutes('22:00', '05:00'), 420);
  assert.equal(computeSleepDurationMinutes('23:30', '06:00'), 390);
  assert.equal(computeDurationMinutes('23:00', '01:00'), 120);
});

// 2. English natural-language routine extraction (spec scenario)
test('parseNaturalRoutine parses complete English day description accurately', () => {
  const input =
    'I wake up at 5 AM. I freshen up and exercise. I study from 7 AM to 12 PM. I have lunch at 12:30. At 1 PM I pick up my brother from school. I play from 4 PM to 5 PM. I study again from 6 PM to 9 PM and sleep at 10 PM.';
  const res = parseNaturalRoutine(input, SUBJECTS);

  assert.equal(res.wakeTime, '05:00');
  assert.equal(res.sleepTime, '22:00');
  assert.ok(res.activities.length >= 6, `Expected >=6 activities, got ${res.activities.length}`);
  assert.ok(res.activities.some((a) => a.startTime === '07:00' && a.endTime === '12:00' && a.category === 'study'));
  assert.ok(res.activities.some((a) => a.startTime === '12:30' && a.category === 'meal'));
  assert.ok(res.activities.some((a) => a.startTime === '13:00' && a.fixed === true));
  assert.ok(res.activities.some((a) => a.startTime === '16:00' && a.endTime === '17:00'));
  assert.ok(res.activities.some((a) => a.startTime === '18:00' && a.endTime === '21:00' && a.category === 'study'));
});

// 3. Hindi / Hinglish natural-language parsing
test('parseNaturalRoutine parses common Hindi/Hinglish time expressions', () => {
  const input = 'Main subah 5 baje uthta hu. 7 se 9 baje padhai karta hu. 12:30 lunch. 4 se 5 baje khelta hu. Raat 10 baje sota hu.';
  const res = parseNaturalRoutine(input, SUBJECTS);

  assert.equal(res.wakeTime, '05:00');
  assert.equal(res.sleepTime, '22:00');
  assert.ok(res.activities.some((a) => a.category === 'study' && a.startTime === '07:00' && a.endTime === '09:00'));
  assert.ok(res.activities.some((a) => a.category === 'meal' && a.startTime === '12:30'));
});

// 4. Clarification prompt for time-less fixed commitments
test('parseNaturalRoutine asks clarification instead of guessing fixed commitment time', () => {
  const res = parseNaturalRoutine('I have tuition.');
  assert.ok(res.clarifications.length >= 1);
  assert.ok(res.clarifications[0].toLowerCase().includes('tuition'));
});

// 5. Intelligent scheduler: conflicts, overload, buffers & free gaps
test('buildRoutineSchedule detects conflicts, past-sleep overflow, buffers, and free windows', () => {
  const acts: RoutineActivity[] = [
    {
      id: 'a-1',
      title: 'School',
      category: 'commitment',
      startTime: '08:00',
      endTime: '13:00',
      durationMinutes: 300,
      fixed: true,
      priority: 1,
      days: ALL_DAYS,
      travelMinutes: 20,
    },
    {
      id: 'a-2',
      title: 'Overlapping Call',
      category: 'personal',
      startTime: '12:30',
      endTime: '13:30',
      durationMinutes: 60,
      fixed: false,
      priority: 2,
      days: ALL_DAYS,
    },
    {
      id: 'a-3',
      title: 'Late Study',
      category: 'study',
      startTime: '21:30',
      endTime: '23:00',
      durationMinutes: 90,
      fixed: false,
      priority: 1,
      days: ALL_DAYS,
    },
  ];
  const routine: Routine = {
    id: 'r-1',
    name: 'Test',
    wakeTime: '06:00',
    sleepTime: '22:00',
    sameEveryDay: true,
    dailyStudyGoalMinutes: 180,
    priorityOrder: [...DEFAULT_PRIORITY_ORDER],
    activities: acts,
    active: true,
    createdAt: 1,
    updatedAt: 1,
  };

  const sched = buildRoutineSchedule(routine, 1);
  assert.equal(sched.sleepMinutes, 480);
  assert.equal(sched.conflicts.length, 1);
  assert.equal(sched.conflicts[0].overlapMinutes, 30);
  assert.equal(sched.unscheduled.length, 1);
  assert.equal(sched.unscheduled[0].activity.id, 'a-3');
  assert.equal(sched.status, 'overloaded');
  assert.ok(sched.slots.some((s) => s.kind === 'buffer' && s.bufferType === 'travel'));
  assert.ok(sched.slots.some((s) => s.kind === 'free'));
  assert.ok(sched.slots.some((s) => s.kind === 'sleep'));
});

// 6. moveActivityAndReflow protects fixed commitments and shifts flexible blocks
test('moveActivityAndReflow pushes overlapping flexible block without moving fixed commitment', () => {
  const routine: Routine = {
    id: 'r-2',
    name: 'Reflow Test',
    wakeTime: '06:00',
    sleepTime: '22:00',
    sameEveryDay: true,
    dailyStudyGoalMinutes: 120,
    priorityOrder: [...DEFAULT_PRIORITY_ORDER],
    activities: [
      { id: 'f1', title: 'Study A', category: 'study', startTime: '16:00', endTime: '17:00', durationMinutes: 60, fixed: false, priority: 1, days: ALL_DAYS },
      { id: 'f2', title: 'Walk', category: 'exercise', startTime: '17:15', endTime: '18:00', durationMinutes: 45, fixed: false, priority: 2, days: ALL_DAYS },
      { id: 'fix', title: 'Dinner', category: 'meal', startTime: '20:00', endTime: '20:30', durationMinutes: 30, fixed: true, priority: 1, days: ALL_DAYS },
    ],
    active: true,
    createdAt: 1,
    updatedAt: 1,
  };

  const res = moveActivityAndReflow(routine, 'f1', '17:00', 1);
  assert.ok(res.reflowedIds.includes('f2'));
  const dinner = res.routine.activities.find((a) => a.id === 'fix')!;
  assert.equal(dinner.startTime, '20:00'); // untouched!
});

// 7. Focus cycles strictly clamped inside parent study block
test('generateFocusCycles never exceeds parent study block end time', () => {
  const study: RoutineActivity = {
    id: 's1',
    title: 'Accounts Study',
    category: 'study',
    startTime: '07:00',
    endTime: '09:00',
    durationMinutes: 120,
    fixed: false,
    priority: 1,
    days: ALL_DAYS,
    focusMethod: '50/15',
  };
  const cycles = generateFocusCycles(study);
  const sumMins = cycles.reduce((sum, c) => sum + c.durationMinutes, 0);
  assert.equal(sumMins, 120);
  const lastEnd = timeToMinutes(cycles[cycles.length - 1].endTime);
  assert.equal(lastEnd, timeToMinutes('09:00'));
});

// 8. Natural-language modification command parser
test('parseRoutineCommand previews Move, Add, and Make Sunday lighter cleanly', () => {
  const routine: Routine = {
    id: 'r-3',
    name: 'Cmd Test',
    wakeTime: '06:00',
    sleepTime: '22:00',
    sameEveryDay: true,
    dailyStudyGoalMinutes: 180,
    priorityOrder: [...DEFAULT_PRIORITY_ORDER],
    activities: [
      { id: 'es', title: 'Evening Study', category: 'study', startTime: '18:00', endTime: '20:00', durationMinutes: 120, fixed: false, priority: 1, days: ALL_DAYS },
    ],
    active: true,
    createdAt: 1,
    updatedAt: 1,
  };

  const move = parseRoutineCommand('Move my evening study to 7 PM', routine, 1);
  assert.equal(move.ok, true);
  assert.equal(move.needsConfirmation, true);
  assert.equal(move.proposedRoutine.activities.find((a) => a.id === 'es')!.startTime, '19:00');

  const add = parseRoutineCommand('Add 30 minutes of walking at 6 AM', routine, 1);
  assert.equal(add.ok, true);
  assert.equal(add.proposedRoutine.activities.length, 2);

  const lighter = parseRoutineCommand('Make Sunday lighter', routine, 1);
  assert.equal(lighter.ok, true);
  const sunStudy = lighter.proposedRoutine.activities.find((a) => a.days.includes(0) && a.category === 'study')!;
  assert.equal(sunStudy.durationMinutes, 60);
});

// 9. Daily execution & recovery status
test('getCurrentAndNextActivity identifies current, next, missed, and completed counts', () => {
  const routine: Routine = {
    id: 'r-4',
    name: 'Exec',
    wakeTime: '06:00',
    sleepTime: '22:00',
    sameEveryDay: true,
    dailyStudyGoalMinutes: 120,
    priorityOrder: [...DEFAULT_PRIORITY_ORDER],
    activities: [
      { id: 'm1', title: 'Morning Study', category: 'study', startTime: '07:00', endTime: '08:00', durationMinutes: 60, fixed: false, priority: 1, days: ALL_DAYS },
      { id: 'm2', title: 'Breakfast', category: 'meal', startTime: '08:30', endTime: '09:00', durationMinutes: 30, fixed: true, priority: 1, days: ALL_DAYS, statusOverrides: { '2026-05-15': 'completed' } },
      { id: 'm3', title: 'School', category: 'commitment', startTime: '10:00', endTime: '14:00', durationMinutes: 240, fixed: true, priority: 1, days: ALL_DAYS },
      { id: 'm4', title: 'Sports', category: 'exercise', startTime: '16:00', endTime: '17:00', durationMinutes: 60, fixed: false, priority: 2, days: ALL_DAYS },
    ],
    active: true,
    createdAt: 1,
    updatedAt: 1,
  };
  const sched = buildRoutineSchedule(routine, 5);
  const live = getCurrentAndNextActivity(sched, '2026-05-15', 11 * 60);
  assert.equal(live.current?.id, 'm3');
  assert.equal(live.next?.id, 'm4');
  assert.equal(live.missed.length, 1);
  assert.equal(live.missed[0].id, 'm1');
  assert.equal(live.completedCount, 1);
  assert.equal(live.progressPct, 25);
});

// 10. Weekly copy & real-data insights
test('copyDayActivities copies independent schedules and getRoutineInsights avoids fake scores', () => {
  const routine: Routine = {
    id: 'r-5',
    name: 'Week Test',
    wakeTime: '06:00',
    sleepTime: '22:00',
    sameEveryDay: true,
    dailyStudyGoalMinutes: 180,
    priorityOrder: [...DEFAULT_PRIORITY_ORDER],
    activities: [
      { id: 'w1', title: 'Mon Study', category: 'study', startTime: '07:00', endTime: '08:00', durationMinutes: 60, fixed: false, priority: 1, days: [1] },
    ],
    active: true,
    createdAt: 1,
    updatedAt: 1,
  };
  const copied = copyDayActivities(routine, 1, [2, 3]);
  assert.ok(buildRoutineSchedule(copied, 2).activities.length === 1);
  assert.ok(buildRoutineSchedule(copied, 3).activities.length === 1);
  assert.ok(buildRoutineSchedule(copied, 4).activities.length === 0);

  const insights = getRoutineInsights(copied, buildRoutineSchedule(copied, 1), [], []);
  assert.ok(insights.length >= 1);
  assert.ok(insights.some((x) => x.includes('below your')));
});

// 11. Storage migration & persistence round-trip
test('Legacy localStorage migrates safely with empty routine arrays and persists round-trip', () => {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  };
  (globalThis as unknown as { localStorage: typeof mockLocalStorage; window: { localStorage: typeof mockLocalStorage } }).localStorage = mockLocalStorage;
  (globalThis as unknown as { window: { localStorage: typeof mockLocalStorage } }).window = { localStorage: mockLocalStorage };

  const legacy = createEmptyAppData() as unknown as Record<string, unknown>;
  delete legacy.routines;
  delete legacy.routineTemplates;
  delete legacy.routineHistory;
  delete legacy.routineDesigns;
  store.set('taara_observatory_data_v2', JSON.stringify(legacy));

  const loaded = loadAppData();
  assert.deepEqual(loaded.routines, []);
  assert.deepEqual(loaded.routineHistory, []);
  assert.deepEqual(loaded.routineDesigns, []);

  const r: Routine = {
    id: 'r-save',
    name: 'Saved Day',
    wakeTime: '05:30',
    sleepTime: '22:00',
    sameEveryDay: true,
    dailyStudyGoalMinutes: 240,
    priorityOrder: [...DEFAULT_PRIORITY_ORDER],
    activities: [],
    active: true,
    createdAt: 1,
    updatedAt: 1,
  };
  saveAppData({ ...loaded, routines: [r] });
  const reloaded = loadAppData();
  assert.equal(reloaded.routines.length, 1);
  assert.equal(reloaded.routines[0].name, 'Saved Day');
});

console.log(`\nDay Architect 2.0 test summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
