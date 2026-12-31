import assert from 'node:assert/strict';
import type { Habit } from './types';
import {
  HABIT_CATEGORIES,
  formatReminderDaysLabel,
  getAggregateMonthCalendar,
  getHabitBestStreak,
  getHabitCurrentStreak,
  getHabitDashboardInsights,
  getHabitOverallStats,
  getHabitTotalCompletedDays,
  getHabitWeeklyStats,
  getMonthCalendar,
  isHabitReminderDue,
} from './habitStats';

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

function makeHabit(overrides: Partial<Habit>): Habit {
  return {
    id: 'hab-test',
    title: 'Test Habit',
    schedule: 'daily',
    scheduleType: 'daily',
    targetType: 'count',
    targetValue: 1,
    unit: 'time',
    createdAt: new Date(2026, 11, 1).getTime(),
    logs: {},
    ...overrides,
  };
}

// 1. All 8 requested categories exist
test('HABIT_CATEGORIES contains all 8 required categories', () => {
  assert.deepEqual(HABIT_CATEGORIES, [
    'Study',
    'Reading',
    'Revision',
    'Health',
    'Personal Growth',
    'Productivity',
    'Daily Routine',
    'Other',
  ]);
});

// 2. Daily streak ignores today-pending and counts consecutive days accurately
test('Daily habit streak does not break when today is still pending', () => {
  const habit = makeHabit({
    logs: {
      '2026-12-28': 1,
      '2026-12-29': 1,
      '2026-12-30': 1,
    },
  });
  assert.equal(getHabitCurrentStreak(habit, '2026-12-31'), 3);
  assert.equal(getHabitBestStreak(habit, '2026-12-31'), 3);

  // Completing today increases streak to 4
  const completedToday = makeHabit({ ...habit, logs: { ...habit.logs, '2026-12-31': 1 } });
  assert.equal(getHabitCurrentStreak(completedToday, '2026-12-31'), 4);
  assert.equal(getHabitBestStreak(completedToday, '2026-12-31'), 4);
});

// 3. Custom weekday schedule: unscheduled days must NEVER break a streak
test('Custom Mon/Wed/Fri schedule preserves streak across unscheduled days', () => {
  const habit = makeHabit({
    schedule: [1, 3, 5], // Mon, Wed, Fri
    scheduleType: 'custom',
    logs: {
      '2026-12-21': 1, // Mon
      '2026-12-23': 1, // Wed
      '2026-12-25': 1, // Fri
      '2026-12-28': 1, // Mon
      '2026-12-30': 1, // Wed
    },
  });
  // Thursday Dec 31 is unscheduled — streak must stay 5!
  assert.equal(getHabitCurrentStreak(habit, '2026-12-31'), 5);
  assert.equal(getHabitBestStreak(habit, '2026-12-31'), 5);
});

// 4. Weekly frequency schedule (3x/week) tracks consecutive completed weeks
test('Weekly target habit tracks consecutive weeks accurately', () => {
  const habit = makeHabit({
    schedule: 'daily',
    scheduleType: 'weekly',
    weeklyTarget: 3,
    logs: {
      // Week 1 (Dec 14 - Dec 20)
      '2026-12-14': 1,
      '2026-12-16': 1,
      '2026-12-18': 1,
      // Week 2 (Dec 21 - Dec 27)
      '2026-12-21': 1,
      '2026-12-22': 1,
      '2026-12-26': 1,
      // Week 3 (Dec 28 - Jan 3): only 1 so far (in progress)
      '2026-12-29': 1,
    },
  });
  assert.equal(getHabitCurrentStreak(habit, '2026-12-31'), 2);
  assert.equal(getHabitBestStreak(habit, '2026-12-31'), 2);
});

// 5. Future days are never counted in streaks, total days, or rates
test('Future dates are excluded from streaks, totals, and completion rates', () => {
  const habit = makeHabit({
    createdAt: new Date(2026, 11, 28).getTime(),
    logs: {
      '2026-12-29': 1,
      '2026-12-30': 1,
      '2027-01-05': 1, // future log should be ignored
      '2027-01-06': 1,
    },
  });
  assert.equal(getHabitTotalCompletedDays(habit, '2026-12-31'), 2);
  assert.equal(getHabitCurrentStreak(habit, '2026-12-31'), 2);
  const weekly = getHabitWeeklyStats(habit, '2026-12-31');
  assert.equal(weekly.completed, 2);
  assert.equal(weekly.scheduled, 4); // Dec 28..31
});

// 6. Monthly calendar cell statuses & future date classification
test('Monthly calendar accurately classifies completed, missed, today, future, and off days', () => {
  const habit = makeHabit({
    schedule: 'weekdays',
    scheduleType: 'weekdays',
    createdAt: new Date(2026, 11, 28).getTime(),
    logs: {
      '2026-12-28': 1, // Mon completed
      '2026-12-30': 1, // Wed completed
      // Tue Dec 29 missed
      // Thu Dec 31 today_pending
    },
  });
  const cal = getMonthCalendar(habit, 2026, 11, '2026-12-31');
  const find = (d: string) => cal.cells.find((c) => c.dateStr === d)!;

  assert.equal(find('2026-12-28').status, 'completed');
  assert.equal(find('2026-12-29').status, 'missed');
  assert.equal(find('2026-12-30').status, 'completed');
  assert.equal(find('2026-12-31').status, 'today_pending');

  // Next month (Jan 2027) classifies weekday as future_scheduled & weekend as unscheduled
  const janCal = getMonthCalendar(habit, 2027, 0, '2026-12-31');
  const jan1 = janCal.cells.find((c) => c.dateStr === '2027-01-01')!; // Fri
  const jan2 = janCal.cells.find((c) => c.dateStr === '2027-01-02')!; // Sat
  assert.equal(jan1.status, 'future_scheduled');
  assert.equal(jan2.status, 'unscheduled');
});

// 7. Aggregate monthly calendar counts across active habits (excludes archived)
test('Aggregate calendar excludes archived habits and tracks partial/all_done days', () => {
  const h1 = makeHabit({ id: 'h1', createdAt: new Date(2026, 11, 28).getTime(), logs: { '2026-12-29': 1, '2026-12-30': 1 } });
  const h2 = makeHabit({ id: 'h2', createdAt: new Date(2026, 11, 28).getTime(), logs: { '2026-12-29': 1 } });
  const archived = makeHabit({ id: 'h3', archived: true, logs: { '2026-12-29': 1 } });
  const agg = getAggregateMonthCalendar([h1, h2, archived], 2026, 11, '2026-12-31');
  const dec29 = agg.cells.find((c) => c.dateStr === '2026-12-29')!;
  const dec30 = agg.cells.find((c) => c.dateStr === '2026-12-30')!;
  assert.equal(dec29.status, 'all_done');
  assert.equal(dec29.completedCount, 2);
  assert.equal(dec29.scheduledCount, 2);
  assert.equal(dec30.status, 'partial');
  assert.equal(dec30.completedCount, 1);
});

// 8. Factual insights do not fabricate prior-week delta without enough data
test('Insights return null weeklyDeltaPct when prior week has insufficient history', () => {
  const freshHabit = makeHabit({
    createdAt: new Date(2026, 11, 29).getTime(),
    logs: { '2026-12-29': 1, '2026-12-30': 1 },
  });
  const insights = getHabitDashboardInsights([freshHabit], '2026-12-31');
  assert.equal(insights.totalCompletedHabitDays, 2);
  assert.equal(insights.previousWeekConsistencyPct, null);
  assert.equal(insights.weeklyDeltaPct, null);

  // Overall stats reflect real scheduled days (29, 30, 31)
  const overall = getHabitOverallStats(freshHabit, '2026-12-31');
  assert.equal(overall.scheduled, 3);
  assert.equal(overall.completed, 2);
  assert.equal(overall.rate, 67);
});

// 9. Factual insights compute real week-over-week improvement with sufficient history
test('Insights compute real week-over-week improvement when prior week has >=3 scheduled days', () => {
  const h = makeHabit({
    createdAt: new Date(2026, 11, 10).getTime(),
    logs: {
      // Prior week (Dec 18-24): 2/7 = 29%
      '2026-12-19': 1,
      '2026-12-21': 1,
      // Current week (Dec 25-31): 6/7 = 86%
      '2026-12-25': 1,
      '2026-12-26': 1,
      '2026-12-27': 1,
      '2026-12-28': 1,
      '2026-12-29': 1,
      '2026-12-30': 1,
    },
  });
  const insights = getHabitDashboardInsights([h], '2026-12-31');
  assert.equal(insights.weeklyConsistencyPct, 86);
  assert.equal(insights.previousWeekConsistencyPct, 29);
  assert.equal(insights.weeklyDeltaPct, 57);
  assert.ok(insights.mostConsistentHabit);
});

// 10. Schedule-aware reminders respect archived state, reminderDays, and habit schedule
test('isHabitReminderDue honours archived state, reminderDays, and schedule fallback', () => {
  const weekdayHabit = makeHabit({
    schedule: 'weekdays',
    scheduleType: 'weekdays',
    reminderEnabled: true,
    reminderTime: '08:30',
  });
  // Thursday (dow=4) at 08:30 -> true
  assert.equal(isHabitReminderDue(weekdayHabit, '2026-12-31', '08:30', 4), true);
  // Saturday (dow=6) at 08:30 -> false
  assert.equal(isHabitReminderDue(weekdayHabit, '2027-01-02', '08:30', 6), false);
  // Wrong time -> false
  assert.equal(isHabitReminderDue(weekdayHabit, '2026-12-31', '08:31', 4), false);

  // Custom reminderDays overrides schedule
  const customRem = makeHabit({ ...weekdayHabit, reminderDays: [0, 6] });
  assert.equal(isHabitReminderDue(customRem, '2026-12-31', '08:30', 4), false);
  assert.equal(isHabitReminderDue(customRem, '2027-01-02', '08:30', 6), true);
  assert.equal(formatReminderDaysLabel(customRem), 'Sun, Sat');

  // Archived never fires
  assert.equal(isHabitReminderDue({ ...customRem, archived: true }, '2027-01-02', '08:30', 6), false);
});

console.log(`\nHabit Tracker 2.0 Tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
