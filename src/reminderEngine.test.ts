import assert from 'node:assert/strict';
import type { Habit, Reminder, Task } from './types';
import {
  applySnooze,
  buildCustomSnoozeTimeMs,
  categorizeReminders,
  formatReminderRepeatLabel,
  getLinkedModuleReminders,
  getNextReminderTriggerMs,
  getNextScheduledDelayMs,
  isReminderActiveOnDate,
  isReminderDueNow,
  markReminderTriggered,
  sanitizeReminders,
} from './reminderEngine';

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

const makeReminder = (overrides: Partial<Reminder> = {}): Reminder => ({
  id: 'r1',
  title: 'Revise notes',
  time: '18:00',
  repeat: 'none',
  enabled: true,
  ...overrides,
});

// 1. One-time reminder with explicit date fires once and does NOT repeat next day
test('one-time reminder fires only on target date and never repeats after trigger', () => {
  const withDate = makeReminder({ date: '2026-12-31', time: '18:00', repeat: 'none' });
  const nowMs = new Date(2026, 11, 31, 18, 0, 10, 0).getTime();
  assert.equal(isReminderDueNow(withDate, nowMs, '2026-12-31', '18:00'), true);
  assert.equal(isReminderActiveOnDate(withDate, '2027-01-01'), false);

  const triggered = markReminderTriggered(withDate, '2026-12-31');
  assert.equal(isReminderDueNow(triggered, nowMs, '2026-12-31', '18:00'), false);
  const nextDayMs = new Date(2027, 0, 1, 18, 0, 10, 0).getTime();
  assert.equal(isReminderDueNow(triggered, nextDayMs, '2027-01-01', '18:00'), false);

  // Legacy one-time reminder without explicit date also stops after triggering
  const legacy = makeReminder({ repeat: 'none', date: undefined });
  const legacyTriggered = markReminderTriggered(legacy, '2026-12-31');
  assert.equal(isReminderActiveOnDate(legacyTriggered, '2027-01-01'), false);
  assert.equal(isReminderDueNow(legacyTriggered, nextDayMs, '2027-01-01', '18:00'), false);
});

// 2. Daily, weekdays, and custom selected weekday scheduling
test('daily, weekdays, and custom weekday repeat rules resolve accurately', () => {
  // 2026-12-31 is Thursday (dow=4), 2027-01-02 is Saturday (dow=6), 2027-01-04 is Monday (dow=1)
  const daily = makeReminder({ repeat: 'daily' });
  assert.equal(isReminderActiveOnDate(daily, '2026-12-31'), true);
  assert.equal(isReminderActiveOnDate(daily, '2027-01-02'), true);

  const weekdays = makeReminder({ repeat: 'weekdays' });
  assert.equal(isReminderActiveOnDate(weekdays, '2026-12-31'), true);
  assert.equal(isReminderActiveOnDate(weekdays, '2027-01-02'), false);
  assert.equal(isReminderActiveOnDate(weekdays, '2027-01-04'), true);

  const custom = makeReminder({ repeat: 'custom', days: [1, 3, 5] });
  assert.equal(isReminderActiveOnDate(custom, '2026-12-31'), false);
  assert.equal(isReminderActiveOnDate(custom, '2027-01-01'), true);
  assert.equal(formatReminderRepeatLabel(custom), 'Mon, Wed, Fri');
});

// 3. Linked habit schedule & archive suppression
test('reminders linked to a habit respect archived state and habit scheduled weekdays', () => {
  const habits: Habit[] = [
    {
      id: 'h-mon-wed',
      title: 'Flashcards',
      schedule: [1, 3],
      targetType: 'count',
      targetValue: 1,
      unit: 'session',
      logs: {},
      createdAt: 1,
      archived: false,
    },
    {
      id: 'h-arch',
      title: 'Old habit',
      schedule: 'daily',
      targetType: 'count',
      targetValue: 1,
      unit: 'session',
      logs: {},
      createdAt: 1,
      archived: true,
    },
  ];
  const rScheduled = makeReminder({ repeat: 'daily', linkedHabitId: 'h-mon-wed' });
  assert.equal(isReminderActiveOnDate(rScheduled, '2027-01-04', habits), true); // Mon
  assert.equal(isReminderActiveOnDate(rScheduled, '2027-01-05', habits), false); // Tue

  const rArchived = makeReminder({ repeat: 'daily', linkedHabitId: 'h-arch' });
  assert.equal(isReminderActiveOnDate(rArchived, '2027-01-04', habits), false);
});

// 4. Snooze replacement (5m, 10m, 30m, custom HH:MM) preserves original time/repeat
test('applySnooze replaces prior snooze and preserves original schedule and repeat', () => {
  const baseMs = new Date(2026, 11, 31, 18, 0, 0, 0).getTime();
  const base = makeReminder({ time: '18:00', repeat: 'weekdays', snoozeCount: 0 });
  const s1 = applySnooze(base, baseMs, { minutes: 5 });
  assert.equal(s1.time, '18:00');
  assert.equal(s1.repeat, 'weekdays');
  assert.equal(s1.snoozeCount, 1);
  assert.equal(s1.snoozedUntil, baseMs + 5 * 60_000);

  const s2 = applySnooze(s1, baseMs, { minutes: 30 });
  assert.equal(s2.snoozeCount, 2);
  assert.equal(s2.snoozedUntil, baseMs + 30 * 60_000);

  assert.equal(isReminderDueNow(s2, baseMs + 20 * 60_000, '2026-12-31', '18:20'), false);
  assert.equal(isReminderDueNow(s2, baseMs + 30 * 60_000, '2026-12-31', '18:30'), true);

  // Custom snooze time later today vs. earlier (wraps to tomorrow)
  const laterToday = buildCustomSnoozeTimeMs(baseMs, '19:15');
  assert.equal(laterToday, new Date(2026, 11, 31, 19, 15, 0, 0).getTime());
  const tomorrow = buildCustomSnoozeTimeMs(baseMs, '08:00');
  assert.equal(tomorrow, new Date(2027, 0, 1, 8, 0, 0, 0).getTime());
  assert.equal(buildCustomSnoozeTimeMs(baseMs, '25:99'), null);
});

// 5. getNextReminderTriggerMs & getNextScheduledDelayMs (DST-safe local time)
test('getNextReminderTriggerMs and getNextScheduledDelayMs pick earliest upcoming local trigger', () => {
  const nowMs = new Date(2026, 11, 31, 17, 0, 0, 0).getTime();
  const rLate = makeReminder({ id: 'r-late', time: '20:00', repeat: 'daily' });
  const rSoon = makeReminder({ id: 'r-soon', time: '17:30', repeat: 'daily' });
  const rOff = makeReminder({ id: 'r-off', time: '17:10', repeat: 'daily', enabled: false });
  const rDoneToday = makeReminder({
    id: 'r-done',
    time: '17:15',
    repeat: 'daily',
    lastTriggeredDate: '2026-12-31',
  });

  const nextMs = getNextReminderTriggerMs(rDoneToday, nowMs);
  assert.equal(nextMs, new Date(2027, 0, 1, 17, 15, 0, 0).getTime());

  const earliest = getNextScheduledDelayMs([rLate, rSoon, rOff, rDoneToday], nowMs);
  assert.ok(earliest);
  assert.equal(earliest.reminder.id, 'r-soon');
  assert.equal(earliest.delayMs, 30 * 60_000);
});

// 6. categorizeReminders separates today, upcoming, completed, disabled + search
test('categorizeReminders buckets reminders cleanly and filters by title or description', () => {
  const list: Reminder[] = [
    makeReminder({ id: 'today-hi', time: '09:00', repeat: 'daily', priority: 'high', title: 'Math drill' }),
    makeReminder({ id: 'today-lo', time: '09:00', repeat: 'daily', priority: 'low', title: 'Math notes', description: 'Chapters 3-4' }),
    makeReminder({ id: 'upcoming', time: '10:00', repeat: 'none', date: '2027-01-05', title: 'Bio exam prep' }),
    makeReminder({ id: 'done', time: '08:00', repeat: 'none', status: 'completed', completedAt: 500, title: 'Morning walk' }),
    makeReminder({ id: 'off', time: '11:00', repeat: 'daily', enabled: false, title: 'Paused alert' }),
  ];

  const all = categorizeReminders(list, '2026-12-31', '');
  assert.deepEqual(all.today.map((r) => r.id), ['today-hi', 'today-lo']);
  assert.deepEqual(all.upcoming.map((r) => r.id), ['upcoming']);
  assert.deepEqual(all.completed.map((r) => r.id), ['done']);
  assert.deepEqual(all.disabled.map((r) => r.id), ['off']);

  const searched = categorizeReminders(list, '2026-12-31', 'chapters');
  assert.deepEqual(searched.today.map((r) => r.id), ['today-lo']);
  assert.equal(searched.upcoming.length, 0);
});

// 7. getLinkedModuleReminders pulls read-only active Habit & Planner reminders
test('getLinkedModuleReminders returns unified sorted habit and planner reminders without duplicating', () => {
  const habits: Habit[] = [
    {
      id: 'h1',
      title: 'Read 20 pages',
      schedule: 'daily',
      targetType: 'count',
      targetValue: 20,
      unit: 'pages',
      logs: {},
      createdAt: 1,
      reminderEnabled: true,
      reminderTime: '20:30',
    },
    {
      id: 'h2',
      title: 'Archived habit',
      schedule: 'daily',
      targetType: 'count',
      targetValue: 1,
      unit: 'session',
      logs: {},
      createdAt: 1,
      archived: true,
      reminderEnabled: true,
      reminderTime: '07:00',
    },
  ];
  const tasks: Task[] = [
    {
      id: 't1',
      title: 'Physics problem set',
      date: '2026-12-31',
      time: '16:00',
      priority: 1,
      repeat: 'none',
      done: false,
      reminderEnabled: true,
      reminderTime: '15:50',
    },
    {
      id: 't2',
      title: 'Completed task',
      date: '2026-12-31',
      priority: 2,
      repeat: 'none',
      done: true,
      reminderEnabled: true,
      reminderTime: '10:00',
    },
  ];

  const items = getLinkedModuleReminders(habits, tasks, '2026-12-31');
  assert.deepEqual(
    items.map((x) => `${x.source}:${x.sourceId}:${x.time}`),
    ['planner:t1:15:50', 'habit:h1:20:30']
  );
});

// 8. sanitizeReminders deduplicates IDs, filters corrupt records, preserves legacy items
test('sanitizeReminders drops invalid entries, deduplicates IDs, and normalizes legacy fields', () => {
  const raw = [
    { id: 'r1', title: 'Valid legacy', time: '09:30', repeat: 'daily', enabled: true },
    { id: 'r1', title: 'Duplicate ID', time: '10:00', repeat: 'daily', enabled: true },
    { id: 'r2', title: '', time: '10:00', repeat: 'daily', enabled: true },
    { id: 'r3', title: 'Bad time', time: '99:99', repeat: 'daily', enabled: true },
    {
      id: 'r4',
      title: 'Custom days',
      time: '14:15',
      repeat: 'custom',
      days: [5, 1, 9, 1],
      priority: 'high',
      focusMinutes: 999,
      enabled: true,
    },
  ];
  const clean = sanitizeReminders(raw);
  assert.equal(clean.length, 2);
  assert.equal(clean[0].id, 'r1');
  assert.equal(clean[0].priority, 'normal');
  assert.equal(clean[0].status, 'active');
  assert.deepEqual(clean[1].days, [1, 5]);
  assert.equal(clean[1].priority, 'high');
  assert.equal(clean[1].focusMinutes, 180);
});

console.log(`\nReminder Engine tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
