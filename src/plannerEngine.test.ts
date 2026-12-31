import assert from 'node:assert/strict';
import type { FocusSession, Subject, Task } from './types';
import {
  detectScheduleConflicts,
  findAvailableSlots,
  getDayPlanDashboard,
  getSmartPlannerSuggestions,
  getTaskStatusOnDate,
  getWeeklyPlanSummary,
  isPlannerReminderDue,
  isTaskMissedOnDate,
  layoutTimelineBlocks,
  PLANNER_CATEGORIES,
  sanitizeTasks,
} from './plannerEngine';
import { taskOccursOnDate } from './utils';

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

const SUBJECTS: Subject[] = [
  { id: 's-math', name: 'Math', accentColor: '#7664D8' },
  { id: 's-bio', name: 'Biology', accentColor: '#69B8A3' },
];

// 1. All 7 categories defined
test('PLANNER_CATEGORIES contains all 7 requested categories', () => {
  assert.deepEqual(PLANNER_CATEGORIES, [
    'Study',
    'Revision',
    'Classes',
    'Break',
    'Personal',
    'Exercise',
    'Other',
  ]);
});

// 2. Overlap, duplicate, invalid time, and open slot suggestion detection
test('detectScheduleConflicts flags invalid times, overlaps, duplicates, and suggests real free slots', () => {
  const existing: Task[] = [
    {
      id: 't1',
      title: 'Physics lecture',
      date: '2026-12-31',
      time: '09:00',
      endTime: '10:30',
      priority: 1,
      repeat: 'none',
      done: false,
      category: 'Classes',
    },
  ];

  // Invalid end <= start
  const bad = detectScheduleConflicts(
    { title: 'Oops', date: '2026-12-31', startTime: '11:00', endTime: '10:00' },
    existing
  );
  assert.equal(bad.conflicts[0].kind, 'invalid_time');
  assert.equal(bad.conflicts[0].blocking, true);

  // Overlap
  const overlap = detectScheduleConflicts(
    { title: 'Math practice', date: '2026-12-31', startTime: '10:00', endTime: '11:00' },
    existing
  );
  assert.equal(overlap.conflicts[0].kind, 'overlap');
  assert.equal(overlap.conflicts[0].blocking, false);
  assert.ok(overlap.suggestedSlots.length > 0);
  assert.equal(overlap.suggestedSlots[0].startTime, '06:00');

  // Duplicate
  const dup = detectScheduleConflicts(
    { title: 'physics lecture', date: '2026-12-31', startTime: '09:00', endTime: '10:30' },
    existing
  );
  assert.equal(dup.conflicts[0].kind, 'duplicate');
});

// 3. Available slot finder avoids busy blocks and skipped blocks stay free
test('findAvailableSlots ignores skipped blocks and finds real contiguous gaps', () => {
  const tasks: Task[] = [
    { id: '1', title: 'Block A', date: '2026-12-31', time: '08:00', endTime: '10:00', priority: 2, repeat: 'none', done: false },
    { id: '2', title: 'Skipped', date: '2026-12-31', time: '10:00', endTime: '11:00', priority: 2, repeat: 'none', done: false, planStatus: 'skipped' },
    { id: '3', title: 'Block B', date: '2026-12-31', time: '11:00', endTime: '12:00', priority: 2, repeat: 'none', done: false },
  ];

  const slots = findAvailableSlots(tasks, 60, { minStartMin: 8 * 60, maxEndMin: 14 * 60 });
  assert.equal(slots[0].startTime, '10:00');
  assert.equal(slots[0].endTime, '11:00');
  assert.equal(slots[1].startTime, '12:00');
});

// 4. Recurring tasks, custom weekdays, repeatExceptions, and historical preservation
test('recurring tasks honor customDays, repeatExceptions, and per-date statusByDate without rewriting history', () => {
  const recurring: Task = {
    id: 'r1',
    title: 'Morning revision',
    date: '2026-12-01',
    time: '07:00',
    endTime: '07:45',
    priority: 1,
    repeat: 'custom',
    customDays: [1, 3, 5], // Mon, Wed, Fri
    repeatExceptions: ['2026-12-30'], // Wed excluded
    done: false,
    statusByDate: {
      '2026-12-28': 'completed', // Mon completed historically
    },
  };

  assert.equal(taskOccursOnDate(recurring, '2026-12-28'), true); // Mon
  assert.equal(taskOccursOnDate(recurring, '2026-12-29'), false); // Tue
  assert.equal(taskOccursOnDate(recurring, '2026-12-30'), false); // Wed exception
  assert.equal(taskOccursOnDate(recurring, '2027-01-01'), true); // Fri

  assert.equal(getTaskStatusOnDate(recurring, '2026-12-28'), 'completed');
  assert.equal(getTaskStatusOnDate(recurring, '2027-01-01'), 'planned');
});

// 5. Dashboard stats, current activity, next upcoming, and never auto-completing past items
test('getDayPlanDashboard and isTaskMissedOnDate use real statuses and never auto-complete', () => {
  const tasks: Task[] = [
    { id: 'past', title: 'Morning drill', date: '2026-12-31', time: '07:00', endTime: '08:00', priority: 1, repeat: 'none', done: false },
    { id: 'cur', title: 'Active study', date: '2026-12-31', time: '10:00', endTime: '11:30', priority: 1, repeat: 'none', done: false, planStatus: 'started' },
    { id: 'next', title: 'Review notes', date: '2026-12-31', time: '13:00', endTime: '14:00', priority: 2, repeat: 'none', done: false },
    { id: 'done', title: 'Read chapter', date: '2026-12-31', time: '08:00', endTime: '09:00', priority: 2, repeat: 'none', done: true, planStatus: 'completed' },
  ];

  // Now = 10:30 AM (630 mins)
  const dash = getDayPlanDashboard(tasks, '2026-12-31', '2026-12-31', 630);
  assert.equal(dash.currentActivity?.id, 'cur');
  assert.equal(dash.nextActivity?.id, 'next');
  assert.equal(dash.completedCount, 1);
  assert.equal(dash.remainingCount, 3);
  assert.equal(dash.startedCount, 1);
  assert.equal(dash.totalScheduledMinutes, 270);
  assert.equal(dash.availableUnscheduledMinutes, 1440 - 270);
  assert.equal(dash.completionPct, 25);

  assert.equal(isTaskMissedOnDate(tasks[0], '2026-12-31', '2026-12-31', 630), true);
  assert.equal(isTaskMissedOnDate(tasks[3], '2026-12-31', '2026-12-31', 630), false);
});

// 6. Side-by-side timeline lane layout prevents overlapping blocks from covering each other
test('layoutTimelineBlocks assigns separate lanes to overlapping blocks', () => {
  const tasks: Task[] = [
    { id: 'a', title: 'A', date: '2026-12-31', time: '09:00', endTime: '11:00', priority: 2, repeat: 'none', done: false },
    { id: 'b', title: 'B', date: '2026-12-31', time: '10:00', endTime: '12:00', priority: 2, repeat: 'none', done: false },
    { id: 'c', title: 'C', date: '2026-12-31', time: '14:00', endTime: '15:00', priority: 2, repeat: 'none', done: false },
  ];
  const layout = layoutTimelineBlocks(tasks);
  assert.equal(layout.length, 3);
  const a = layout.find((x) => x.task.id === 'a')!;
  const b = layout.find((x) => x.task.id === 'b')!;
  const c = layout.find((x) => x.task.id === 'c')!;
  assert.equal(a.laneCount, 2);
  assert.equal(b.laneCount, 2);
  assert.notEqual(a.lane, b.lane);
  assert.equal(c.laneCount, 1);
  assert.equal(c.hasOverlap, false);
});

// 7. Weekly summary, smart rule-based suggestions, reminders, and task sanitization
test('weekly summary, rule-based suggestions, reminders, and sanitization work accurately', () => {
  const tasks: Task[] = [
    { id: 'flex', title: 'Unscheduled essay', date: '2026-12-31', priority: 1, repeat: 'none', done: false },
    {
      id: 'long',
      title: 'Deep physics',
      date: '2026-12-31',
      time: '09:00',
      endTime: '11:30',
      priority: 1,
      repeat: 'none',
      done: false,
      category: 'Study',
      subjectId: 's-math',
      reminderEnabled: true,
      reminderTime: '08:45',
    },
  ];
  const sessions: FocusSession[] = [
    { id: 'fs1', date: '2026-12-30', startedAt: 1, endedAt: 2, durationMinutes: 120, tag: 'Study', subjectId: 's-math', completed: true },
  ];

  const week = getWeeklyPlanSummary(tasks, '2026-12-28', '2026-12-31');
  assert.equal(week.length, 7);
  const thu = week.find((d) => d.dateStr === '2026-12-31')!;
  assert.equal(thu.plannedStudyMinutes, 150);
  assert.equal(thu.importantCount, 2);
  assert.equal(thu.unscheduledCount, 1);

  const suggs = getSmartPlannerSuggestions(tasks, SUBJECTS, sessions, '2026-12-31', '2026-12-31', 480);
  assert.ok(suggs.some((s) => s.kind === 'unscheduled_task'));
  assert.ok(suggs.some((s) => s.kind === 'add_break'));
  assert.ok(suggs.some((s) => s.kind === 'low_subject'));

  assert.equal(isPlannerReminderDue(tasks[1], '2026-12-31', '08:45'), true);
  assert.equal(isPlannerReminderDue(tasks[1], '2026-12-31', '09:00'), false);

  const cleaned = sanitizeTasks([
    tasks[1],
    tasks[1], // duplicate ID dropped
    { id: '', title: 'Bad', date: '2026-12-31' }, // invalid ID dropped
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].reminderTime, '08:45');
});

console.log(`\nPlanner 2.0 Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
