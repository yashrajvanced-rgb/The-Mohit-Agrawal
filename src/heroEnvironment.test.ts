import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  HERO_SCENE_SCHEDULE,
  getMsUntilNextSceneBoundary,
  getNextHeroScene,
  selectHeroScene,
} from './heroEnvironment';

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

const at = (y: number, m: number, d: number, hh: number, mm: number, ss = 0) =>
  new Date(y, m - 1, d, hh, mm, ss, 0);

// 1. All five distinct scenes configured with unique local assets that exist on disk
test('All five distinct scene assets exist locally and are unique', () => {
  assert.equal(HERO_SCENE_SCHEDULE.length, 5);
  const ids = new Set(HERO_SCENE_SCHEDULE.map((s) => s.id));
  const srcs = new Set(HERO_SCENE_SCHEDULE.map((s) => s.src));
  assert.equal(ids.size, 5);
  assert.equal(srcs.size, 5);

  for (const scene of HERO_SCENE_SCHEDULE) {
    assert.ok(scene.src.startsWith('/src/assets/images/'), `Expected local path: ${scene.src}`);
    const diskPath = path.resolve(process.cwd(), scene.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing asset on disk: ${diskPath}`);
    const stat = fs.statSync(diskPath);
    assert.ok(stat.size > 10_000 && stat.size < 300_000, `Unexpected asset size: ${stat.size}B`);
  }
});

// 2. Every minute of a full 24-hour day maps to exactly one valid scene
test('Full 24-hour minute sweep maps cleanly with zero gaps', () => {
  const counts: Record<string, number> = {};
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m++) {
      const s = selectHeroScene(at(2026, 12, 30, h, m));
      counts[s.id] = (counts[s.id] ?? 0) + 1;
    }
  }
  assert.equal(counts.dawn, 120); // 05:00 - 07:00
  assert.equal(counts.morning, 240); // 07:00 - 11:00
  assert.equal(counts.afternoon, 300); // 11:00 - 16:00
  assert.equal(counts.evening, 180); // 16:00 - 19:00
  assert.equal(counts.night, 600); // 19:00 - 05:00
});

// 3. Exact scene boundaries
test('All five scene boundaries switch precisely at the configured minute', () => {
  assert.equal(selectHeroScene(at(2026, 12, 30, 4, 59, 59)).id, 'night');
  assert.equal(selectHeroScene(at(2026, 12, 30, 5, 0, 0)).id, 'dawn');
  assert.equal(selectHeroScene(at(2026, 12, 30, 6, 59, 59)).id, 'dawn');
  assert.equal(selectHeroScene(at(2026, 12, 30, 7, 0, 0)).id, 'morning');
  assert.equal(selectHeroScene(at(2026, 12, 30, 10, 59, 59)).id, 'morning');
  assert.equal(selectHeroScene(at(2026, 12, 30, 11, 0, 0)).id, 'afternoon');
  assert.equal(selectHeroScene(at(2026, 12, 30, 15, 59, 59)).id, 'afternoon');
  assert.equal(selectHeroScene(at(2026, 12, 30, 16, 0, 0)).id, 'evening');
  assert.equal(selectHeroScene(at(2026, 12, 30, 18, 59, 59)).id, 'evening');
  assert.equal(selectHeroScene(at(2026, 12, 30, 19, 0, 0)).id, 'night');
});

// 4. Midnight transition remains stably in Night scene
test('Midnight transition (23:59:59 -> 00:00:00) stays cleanly in night scene', () => {
  assert.equal(selectHeroScene(at(2026, 12, 31, 23, 59, 59)).id, 'night');
  assert.equal(selectHeroScene(at(2027, 1, 1, 0, 0, 0)).id, 'night');
  assert.equal(selectHeroScene(at(2027, 1, 1, 3, 15, 0)).id, 'night');
});

// 5. Boundary delay calculation (including overnight night -> dawn wrap)
test('getMsUntilNextSceneBoundary computes exact next transition delay', () => {
  const beforeMorning = at(2026, 12, 30, 6, 59, 0);
  const d1 = getMsUntilNextSceneBoundary(beforeMorning);
  assert.ok(d1 >= 60_000 && d1 <= 61_000, `Expected ~60s, got ${d1}`);

  const lateNight = at(2026, 12, 30, 23, 0, 0); // 6h until 05:00 next day
  const d2 = getMsUntilNextSceneBoundary(lateNight);
  assert.ok(d2 >= 6 * 3600_000 && d2 <= 6 * 3600_000 + 1000, `Expected ~6h, got ${d2}`);

  const afterMidnight = at(2026, 12, 31, 4, 30, 0); // 30m until 05:00 same day
  const d3 = getMsUntilNextSceneBoundary(afterMidnight);
  assert.ok(d3 >= 30 * 60_000 && d3 <= 30 * 60_000 + 1000, `Expected ~30m, got ${d3}`);
});

// 6. Next-scene cycle wraps correctly for single-scene preloading
test('getNextHeroScene cycles through all five scenes cleanly', () => {
  assert.equal(getNextHeroScene('dawn').id, 'morning');
  assert.equal(getNextHeroScene('morning').id, 'afternoon');
  assert.equal(getNextHeroScene('afternoon').id, 'evening');
  assert.equal(getNextHeroScene('evening').id, 'night');
  assert.equal(getNextHeroScene('night').id, 'dawn');
});

// 7. Timezone check: verify local hour boundary stays exact across TZ environments
test('Boundary scheduling handles local day duration across DST environments', () => {
  // Check 04:00 -> 05:00 on DST spring-forward date (2026-03-08) and fall-back date (2026-11-01)
  const springDelay = getMsUntilNextSceneBoundary(at(2026, 3, 8, 4, 0, 0));
  const fallDelay = getMsUntilNextSceneBoundary(at(2026, 11, 1, 4, 0, 0));
  assert.ok(springDelay >= 3600_000 && springDelay <= 3600_000 + 1000);
  assert.ok(fallDelay >= 3600_000 && fallDelay <= 3600_000 + 1000);
});

console.log(`\nHero Environment Tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
