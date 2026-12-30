import assert from 'node:assert/strict';
import {
  calculateDayProgress,
  formatDurationAccessible,
  formatDurationHoursMins,
  formatLocalTimeWithSeconds,
  getLocalDayBounds,
  msUntilNextSecond,
} from './dayClock';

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

function sumPartsSeconds(parts: { hours: number; minutes: number; seconds: number }): number {
  return parts.hours * 3600 + parts.minutes * 60 + parts.seconds;
}

// 1. Prompt's reference example: 11:55:42 AM
test('Exact prompt example (11:55:42 AM)', () => {
  const dt = new Date(2026, 11, 30, 11, 55, 42, 350);
  const snap = calculateDayProgress(dt);

  assert.deepEqual(snap.elapsedParts, { hours: 11, minutes: 55, seconds: 42 });
  assert.deepEqual(snap.remainingParts, { hours: 12, minutes: 4, seconds: 18 });
  assert.equal(formatDurationHoursMins(snap.elapsedParts), '11h 55m');
  assert.equal(formatDurationHoursMins(snap.remainingParts), '12h 04m');
  assert.equal(snap.progressLabel, '49.7%');
  assert.equal(snap.elapsedMs + snap.remainingMs, snap.totalDayMs);
  assert.equal(
    sumPartsSeconds(snap.elapsedParts) + sumPartsSeconds(snap.remainingParts),
    Math.round(snap.totalDayMs / 1000)
  );
});

// 2. Morning (06:30:15 AM)
test('Morning time calculation', () => {
  const dt = new Date(2026, 4, 15, 6, 30, 15, 0);
  const snap = calculateDayProgress(dt);
  assert.deepEqual(snap.elapsedParts, { hours: 6, minutes: 30, seconds: 15 });
  assert.equal(snap.elapsedMs + snap.remainingMs, snap.totalDayMs);
  assert.equal(
    sumPartsSeconds(snap.elapsedParts) + sumPartsSeconds(snap.remainingParts),
    Math.round(snap.totalDayMs / 1000)
  );
  assert.ok(snap.progressPercent >= 25 && snap.progressPercent <= 30);
});

// 3. Afternoon (15:00:00)
test('Afternoon time calculation', () => {
  const dt = new Date(2026, 6, 1, 15, 0, 0, 0);
  const snap = calculateDayProgress(dt);
  assert.deepEqual(snap.elapsedParts, { hours: 15, minutes: 0, seconds: 0 });
  assert.equal(snap.progressLabel, '62.5%');
  assert.equal(snap.elapsedMs + snap.remainingMs, snap.totalDayMs);
});

// 4. Evening (19:45:30)
test('Evening time calculation', () => {
  const dt = new Date(2026, 8, 10, 19, 45, 30, 500);
  const snap = calculateDayProgress(dt);
  assert.deepEqual(snap.elapsedParts, { hours: 19, minutes: 45, seconds: 30 });
  assert.equal(snap.elapsedMs + snap.remainingMs, snap.totalDayMs);
  assert.equal(
    sumPartsSeconds(snap.elapsedParts) + sumPartsSeconds(snap.remainingParts),
    Math.round(snap.totalDayMs / 1000)
  );
});

// 5. Late-night (23:59:59.900)
test('Late-night never shows negative remaining time or >100%', () => {
  const dt = new Date(2026, 11, 30, 23, 59, 59, 900);
  const snap = calculateDayProgress(dt);
  assert.ok(snap.remainingMs >= 0);
  assert.ok(snap.progressPercent <= 100 && snap.progressPercent >= 99.9);
  assert.deepEqual(snap.elapsedParts, { hours: 23, minutes: 59, seconds: 59 });
  assert.deepEqual(snap.remainingParts, { hours: 0, minutes: 0, seconds: 1 });
  assert.equal(snap.elapsedMs + snap.remainingMs, snap.totalDayMs);
});

// 6. Midnight rollover (23:59:59 -> 00:00:00 next day)
test('Midnight rollover resets elapsed, progress, and advances localDateKey', () => {
  const before = calculateDayProgress(new Date(2026, 11, 30, 23, 59, 59, 500));
  const after = calculateDayProgress(new Date(2026, 11, 31, 0, 0, 0, 120));

  assert.equal(before.localDateKey, '2026-12-30');
  assert.equal(after.localDateKey, '2026-12-31');
  assert.deepEqual(after.elapsedParts, { hours: 0, minutes: 0, seconds: 0 });
  assert.equal(after.progressLabel, '0.0%');
  assert.equal(
    sumPartsSeconds(after.remainingParts),
    Math.round(after.totalDayMs / 1000)
  );
  assert.equal(after.startOfDayMs, before.nextStartOfDayMs);
});

// 7. Month & year rollover (Dec 31 23:59:59 -> Jan 1 00:00:00)
test('Year boundary rollover works cleanly', () => {
  const before = calculateDayProgress(new Date(2026, 11, 31, 23, 59, 59, 0));
  const after = calculateDayProgress(new Date(2027, 0, 1, 0, 0, 0, 0));
  assert.equal(before.localDateKey, '2026-12-31');
  assert.equal(after.localDateKey, '2027-01-01');
  assert.equal(after.startOfDayMs, before.nextStartOfDayMs);
});

// 8. DST spring-forward 23-hour day (synthetic bounds + real TZ check when run with TZ=America/New_York)
test('Handles 23-hour DST spring-forward day accurately', () => {
  const startMs = Date.UTC(2026, 2, 8, 5, 0, 0, 0); // 00:00 EST
  const nextStartMs = Date.UTC(2026, 2, 9, 4, 0, 0, 0); // 00:00 EDT (23 hours later)
  const midMs = startMs + 11.5 * 3600 * 1000;
  const snap = calculateDayProgress(new Date(midMs), {
    startOfDayMs: startMs,
    nextStartOfDayMs: nextStartMs,
  });

  assert.equal(snap.totalDayMs, 23 * 3600 * 1000);
  assert.equal(snap.progressLabel, '50.0%');
  assert.deepEqual(snap.elapsedParts, { hours: 11, minutes: 30, seconds: 0 });
  assert.deepEqual(snap.remainingParts, { hours: 11, minutes: 30, seconds: 0 });
  assert.equal(snap.elapsedMs + snap.remainingMs, snap.totalDayMs);
});

// 9. DST fall-back 25-hour day
test('Handles 25-hour DST fall-back day accurately', () => {
  const startMs = Date.UTC(2026, 10, 1, 4, 0, 0, 0); // 00:00 EDT
  const nextStartMs = Date.UTC(2026, 10, 2, 5, 0, 0, 0); // 00:00 EST (25 hours later)
  const halfwayMs = startMs + 12.5 * 3600 * 1000;
  const snap = calculateDayProgress(new Date(halfwayMs), {
    startOfDayMs: startMs,
    nextStartOfDayMs: nextStartMs,
  });

  assert.equal(snap.totalDayMs, 25 * 3600 * 1000);
  assert.equal(snap.progressLabel, '50.0%');
  assert.deepEqual(snap.elapsedParts, { hours: 12, minutes: 30, seconds: 0 });
  assert.deepEqual(snap.remainingParts, { hours: 12, minutes: 30, seconds: 0 });
  assert.equal(snap.elapsedMs + snap.remainingMs, snap.totalDayMs);
});

// 10. Real OS timezone check (detects 23h/25h if run under DST-observing TZ like America/New_York)
test('getLocalDayBounds reflects real host timezone DST rules', () => {
  const springBounds = getLocalDayBounds(new Date(2026, 2, 8, 12, 0, 0));
  const fallBounds = getLocalDayBounds(new Date(2026, 10, 1, 12, 0, 0));
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (tz === 'America/New_York') {
    assert.equal(springBounds.nextStartOfDayMs - springBounds.startOfDayMs, 23 * 3600 * 1000);
    assert.equal(fallBounds.nextStartOfDayMs - fallBounds.startOfDayMs, 25 * 3600 * 1000);
  } else {
    assert.ok(springBounds.nextStartOfDayMs > springBounds.startOfDayMs);
    assert.ok(fallBounds.nextStartOfDayMs > fallBounds.startOfDayMs);
  }
});

// 11. Clamping guard for device clock jumped outside bounds
test('Clamps negative and overflow times safely', () => {
  const bounds = { startOfDayMs: 1_000_000, nextStartOfDayMs: 1_000_000 + 86_400_000 };
  const before = calculateDayProgress(new Date(500_000), bounds);
  const after = calculateDayProgress(new Date(99_999_999), bounds);

  assert.equal(before.elapsedMs, 0);
  assert.equal(before.remainingMs, 86_400_000);
  assert.equal(before.progressPercent, 0);

  assert.equal(after.elapsedMs, 86_400_000);
  assert.equal(after.remainingMs, 0);
  assert.equal(after.progressPercent, 100);
});

// 12. 12h & 24h formatting and accessible string
test('Formatting supports 12h/24h locales and singular/plural accessible durations', () => {
  const sample = new Date(2026, 11, 30, 23, 5, 9, 0);
  const us = formatLocalTimeWithSeconds(sample, 'en-US');
  const gb = formatLocalTimeWithSeconds(sample, 'en-GB');
  assert.ok(us.includes('PM') || us.toLowerCase().includes('pm'));
  assert.ok(gb.includes('23:05:09'));

  assert.equal(
    formatDurationAccessible({ hours: 1, minutes: 1, seconds: 1 }),
    '1 hour, 1 minute, 1 second'
  );
  assert.equal(
    formatDurationAccessible({ hours: 11, minutes: 55, seconds: 42 }),
    '11 hours, 55 minutes, 42 seconds'
  );
});

// 13. Second-boundary timer alignment
test('msUntilNextSecond schedules cleanly on next wall-clock second', () => {
  assert.equal(msUntilNextSecond(1000), 1008);
  assert.equal(msUntilNextSecond(1250), 758);
  assert.equal(msUntilNextSecond(1999), 16);
});

console.log(`\nDay Clock Tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
