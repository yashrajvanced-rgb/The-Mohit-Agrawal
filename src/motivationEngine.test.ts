import assert from 'node:assert/strict';
import { MOTIVATION_CODES, getMotivationCodeById } from './motivationCodes';
import {
  MOTIVATION_STORAGE_KEY,
  createInitialMotivationState,
  formatMotivationShareText,
  getMsUntilNextLocalMidnight,
  loadMotivationState,
  resolveActiveCode,
  saveMotivationState,
  setMotivationLanguage,
  syncDailyMotivation,
  toggleFavoriteCode,
} from './motivationEngine';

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

function addDaysStr(dateStr: string, offset: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offset);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mock: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  (globalThis as unknown as { localStorage: Storage }).localStorage = mock;
  (globalThis as unknown as { window: { localStorage: Storage } }).window = { localStorage: mock };
  return store;
}

// 1. Exact library verification: AM-001 through AM-100, zero duplicates, Hindi + English non-empty
test('All 100 codes AM-001..AM-100 exist with unique IDs and non-empty HI & EN text', () => {
  assert.equal(MOTIVATION_CODES.length, 100);
  const seen = new Set<string>();
  for (let i = 1; i <= 100; i++) {
    const expectedId = `AM-${String(i).padStart(3, '0')}`;
    const code = getMotivationCodeById(expectedId);
    assert.ok(code, `Missing ${expectedId}`);
    assert.ok(!seen.has(code.id), `Duplicate ID ${code.id}`);
    seen.add(code.id);
    assert.ok(code.titleHi.trim().length > 0, `Empty titleHi for ${expectedId}`);
    assert.ok(code.hindi.trim().length > 0, `Empty hindi for ${expectedId}`);
    assert.ok(code.english.trim().length > 0, `Empty english for ${expectedId}`);
  }
  assert.equal(seen.size, 100);
});

// 2. Spot-check verbatim accuracy on start, middle, and end entries
test('Exact wording preserved for AM-001, AM-050, AM-100', () => {
  const first = getMotivationCodeById('AM-001')!;
  assert.equal(first.titleHi, 'शुरुआत');
  assert.equal(
    first.hindi,
    'शुरुआत छोटी हो सकती है, लेकिन तुम्हारा संकल्प छोटा नहीं होना चाहिए।'
  );
  assert.equal(
    first.english,
    'Your beginning may be small, but your determination should never be small.'
  );

  const mid = getMotivationCodeById('AM-050')!;
  assert.equal(mid.titleHi, 'अपना रास्ता');
  assert.equal(mid.english, 'Do not change your path just because someone else is moving faster.');

  const last = getMotivationCodeById('AM-100')!;
  assert.equal(last.titleHi, 'तुम्हारा सफर');
  assert.equal(
    last.english,
    "Your story is still being written; fill today's page with wisdom, courage and effort."
  );
});

// 3. Same-day idempotence (reopening returns the exact same code)
test('Same calendar day always returns the identical code without advancing rotation', () => {
  const initial = createInitialMotivationState('2026-12-31');
  const reopened1 = syncDailyMotivation(initial, '2026-12-31');
  const reopened2 = syncDailyMotivation(reopened1, '2026-12-31');
  assert.equal(reopened1.currentCodeId, initial.currentCodeId);
  assert.equal(reopened2.currentCodeId, initial.currentCodeId);
  assert.equal(reopened2.rotationIndex, 1);
  assert.equal(reopened2.history.length, 1);
});

// 4. Full 100-day non-repeating rotation + cycle 2 rollover
test('Shows all 100 unique codes before repeating in cycle 2', () => {
  let state = createInitialMotivationState('2026-01-01');
  const cycle1Ids = new Set<string>([state.currentCodeId]);
  let lastCycle1Id = state.currentCodeId;

  for (let day = 1; day < 100; day++) {
    const dateStr = addDaysStr('2026-01-01', day);
    state = syncDailyMotivation(state, dateStr);
    assert.ok(!cycle1Ids.has(state.currentCodeId), `Repeated ${state.currentCodeId} on day ${day + 1}`);
    cycle1Ids.add(state.currentCodeId);
    lastCycle1Id = state.currentCodeId;
  }

  assert.equal(cycle1Ids.size, 100);
  assert.equal(state.cycleNumber, 1);
  assert.equal(state.rotationIndex, 100);
  assert.equal(state.history.length, 100);

  // Day 101 starts Cycle 2 and must not immediately repeat Day 100's quote
  const cycle2Day1Date = addDaysStr('2026-01-01', 100);
  const cycle2State = syncDailyMotivation(state, cycle2Day1Date);
  assert.equal(cycle2State.cycleNumber, 2);
  assert.equal(cycle2State.rotationIndex, 1);
  assert.notEqual(cycle2State.currentCodeId, lastCycle1Id);
});

// 5. Clock rollback / revisiting previous date restores its recorded code without duplicating history
test('Revisiting a historical date does not consume a rotation slot or duplicate entries', () => {
  let state = createInitialMotivationState('2026-12-28');
  const d1Code = state.currentCodeId;
  state = syncDailyMotivation(state, '2026-12-29');
  const d2Code = state.currentCodeId;
  state = syncDailyMotivation(state, '2026-12-30');
  const indexBefore = state.rotationIndex;

  const rolledBack = syncDailyMotivation(state, '2026-12-28');
  assert.equal(rolledBack.currentCodeId, d1Code);
  assert.equal(rolledBack.rotationIndex, indexBefore);
  assert.equal(rolledBack.history.length, 3);

  const backTo29 = syncDailyMotivation(rolledBack, '2026-12-29');
  assert.equal(backTo29.currentCodeId, d2Code);
  assert.equal(backTo29.rotationIndex, indexBefore);
});

// 6. Language switching & favourite deduplication + persistence across restart
test('Language preference and favourites deduplicate and survive restart', () => {
  const store = installMockLocalStorage();
  let state = loadMotivationState('2026-12-31');
  const todayId = state.currentCodeId;

  state = setMotivationLanguage(state, 'hi');
  state = toggleFavoriteCode(state, todayId);
  state = toggleFavoriteCode(state, 'AM-007');
  assert.deepEqual(state.favoriteIds, ['AM-007', todayId]);

  // Simulate duplicate corrupted favoriteIds in persisted storage
  saveMotivationState({ ...state, favoriteIds: ['AM-007', 'AM-007', todayId, 'INVALID-999'] });
  assert.ok(store.has(MOTIVATION_STORAGE_KEY));

  // Simulated app restart
  const reloaded = loadMotivationState('2026-12-31');
  assert.equal(reloaded.language, 'hi');
  assert.equal(reloaded.currentCodeId, todayId);
  assert.deepEqual(reloaded.favoriteIds, ['AM-007', todayId]);

  // Toggle off removes cleanly
  const unfav = toggleFavoriteCode(reloaded, 'AM-007');
  assert.deepEqual(unfav.favoriteIds, [todayId]);
  saveMotivationState(unfav);
  const reloaded2 = loadMotivationState('2026-12-31');
  assert.deepEqual(reloaded2.favoriteIds, [todayId]);
});

// 7. Share text attribution for both English and Hindi
test('Share text formats cleanly with ARTHOVATE attribution in both languages', () => {
  const code = getMotivationCodeById('AM-002')!;
  const en = formatMotivationShareText(code, 'en', '2026-12-31');
  const hi = formatMotivationShareText(code, 'hi', '2026-12-31');
  assert.ok(en.includes(code.english));
  assert.ok(en.includes('Arthovate'));
  assert.ok(en.includes('AM-002'));
  assert.ok(hi.includes(code.hindi));
  assert.ok(hi.includes(code.titleHi));
  assert.ok(hi.includes('Arthovate'));
});

// 8. Active code fallback & midnight delay calculation
test('resolveActiveCode and getMsUntilNextLocalMidnight behave accurately', () => {
  const state = createInitialMotivationState('2026-12-31');
  assert.equal(resolveActiveCode(state).id, state.currentCodeId);
  const ms = getMsUntilNextLocalMidnight(new Date(2026, 11, 31, 23, 59, 0, 0));
  assert.ok(ms >= 60_000 && ms <= 61_000, `Expected ~60s until midnight, got ${ms}`);
});

console.log(`\nMotivation Code Tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
