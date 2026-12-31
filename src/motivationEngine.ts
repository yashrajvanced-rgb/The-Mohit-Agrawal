import {
  MOTIVATION_CODES,
  MOTIVATION_CODES_BY_ID,
  getMotivationCodeById,
  type MotivationCode,
} from './motivationCodes';

export type MotivationLanguage = 'hi' | 'en';

export interface MotivationHistoryEntry {
  date: string; // YYYY-MM-DD (local calendar date)
  codeId: string; // e.g. 'AM-001'
}

export interface MotivationState {
  version: 1;
  language: MotivationLanguage;
  favoriteIds: string[];
  rotationOrder: string[];
  rotationIndex: number;
  currentDate: string;
  currentCodeId: string;
  history: MotivationHistoryEntry[];
  cycleNumber: number;
}

export const MOTIVATION_STORAGE_KEY = 'arthovate_motivation_state_v1';
const MAX_HISTORY_ENTRIES = 365;

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(dateStr: string, locale?: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a deterministic permutation of all 100 AM-xxx IDs for a rotation cycle.
 * If `avoidFirstId` is supplied, ensures the first entry of a new cycle differs from
 * the last entry of the previous cycle.
 */
export function buildRotationOrder(seedKey: string, avoidFirstId?: string): string[] {
  const ids = MOTIVATION_CODES.map((c) => c.id);
  const rand = createMulberry32(hashSeed(seedKey));
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  if (avoidFirstId && ids.length > 1 && ids[0] === avoidFirstId) {
    const swapIdx = 1 + Math.floor(rand() * (ids.length - 1));
    [ids[0], ids[swapIdx]] = [ids[swapIdx], ids[0]];
  }
  return ids;
}

function isValidRotationOrder(order: unknown): order is string[] {
  if (!Array.isArray(order) || order.length !== MOTIVATION_CODES.length) return false;
  const seen = new Set<string>();
  for (const id of order) {
    if (typeof id !== 'string' || !MOTIVATION_CODES_BY_ID.has(id) || seen.has(id)) {
      return false;
    }
    seen.add(id);
  }
  return true;
}

export function createInitialMotivationState(
  todayStr: string = getLocalDateKey(),
  language: MotivationLanguage = 'en'
): MotivationState {
  const rotationOrder = buildRotationOrder(`arthovate-cycle-1-${todayStr}`);
  const firstId = rotationOrder[0];
  return {
    version: 1,
    language,
    favoriteIds: [],
    rotationOrder,
    rotationIndex: 1,
    currentDate: todayStr,
    currentCodeId: firstId,
    history: [{ date: todayStr, codeId: firstId }],
    cycleNumber: 1,
  };
}

/**
 * Advances or resolves today's Daily Motivation Code deterministically:
 * - Same local date always returns the exact same code without mutating rotation.
 * - Previously recorded date (e.g., clock rolled back) restores that date's code safely.
 * - New local date pulls the next unused code from the current 100-code rotation.
 * - Never repeats any code until all 100 have been shown in the current cycle.
 */
export function syncDailyMotivation(
  state: MotivationState,
  todayStr: string = getLocalDateKey()
): MotivationState {
  const validOrder = isValidRotationOrder(state.rotationOrder)
    ? state.rotationOrder
    : buildRotationOrder(`arthovate-repair-${todayStr}`, state.currentCodeId);

  const safeIndex =
    typeof state.rotationIndex === 'number' &&
    state.rotationIndex >= 0 &&
    state.rotationIndex <= validOrder.length
      ? state.rotationIndex
      : 0;

  const safeFavorites = Array.isArray(state.favoriteIds)
    ? Array.from(new Set(state.favoriteIds.filter((id) => MOTIVATION_CODES_BY_ID.has(id))))
    : [];

  const safeHistory = Array.isArray(state.history)
    ? state.history.filter(
        (h): h is MotivationHistoryEntry =>
          Boolean(h) &&
          typeof h.date === 'string' &&
          typeof h.codeId === 'string' &&
          MOTIVATION_CODES_BY_ID.has(h.codeId)
      )
    : [];

  // 1. Same local calendar day — keep the exact same code
  if (state.currentDate === todayStr && MOTIVATION_CODES_BY_ID.has(state.currentCodeId)) {
    const hasTodayInHistory = safeHistory.some((h) => h.date === todayStr);
    if (
      hasTodayInHistory &&
      validOrder === state.rotationOrder &&
      safeIndex === state.rotationIndex &&
      safeFavorites.length === state.favoriteIds.length &&
      safeHistory.length === state.history.length
    ) {
      return state;
    }
    const nextHistory = hasTodayInHistory
      ? safeHistory
      : [{ date: todayStr, codeId: state.currentCodeId }, ...safeHistory]
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, MAX_HISTORY_ENTRIES);

    return {
      ...state,
      rotationOrder: validOrder,
      rotationIndex: safeIndex,
      favoriteIds: safeFavorites,
      history: nextHistory,
    };
  }

  // 2. Date already exists in history — restore it without consuming another rotation slot
  const existingForDate = safeHistory.find((h) => h.date === todayStr);
  if (existingForDate) {
    return {
      ...state,
      rotationOrder: validOrder,
      rotationIndex: safeIndex,
      favoriteIds: safeFavorites,
      history: safeHistory,
      currentDate: todayStr,
      currentCodeId: existingForDate.codeId,
    };
  }

  // 3. New unseen local calendar date — pull next unused code in current 100-code cycle
  let nextOrder = validOrder;
  let nextIndex = safeIndex;
  let nextCycle = typeof state.cycleNumber === 'number' && state.cycleNumber >= 1 ? state.cycleNumber : 1;

  if (nextIndex >= nextOrder.length) {
    nextCycle += 1;
    nextOrder = buildRotationOrder(`arthovate-cycle-${nextCycle}-${todayStr}`, state.currentCodeId);
    nextIndex = 0;
  }

  const nextCodeId = nextOrder[nextIndex];
  const updatedHistory = [
    { date: todayStr, codeId: nextCodeId },
    ...safeHistory.filter((h) => h.date !== todayStr),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_HISTORY_ENTRIES);

  return {
    ...state,
    rotationOrder: nextOrder,
    rotationIndex: nextIndex + 1,
    cycleNumber: nextCycle,
    favoriteIds: safeFavorites,
    currentDate: todayStr,
    currentCodeId: nextCodeId,
    history: updatedHistory,
  };
}

export function toggleFavoriteCode(state: MotivationState, codeId: string): MotivationState {
  if (!MOTIVATION_CODES_BY_ID.has(codeId)) return state;
  const exists = state.favoriteIds.includes(codeId);
  const nextFavorites = exists
    ? state.favoriteIds.filter((id) => id !== codeId)
    : Array.from(new Set([codeId, ...state.favoriteIds]));
  return {
    ...state,
    favoriteIds: nextFavorites,
  };
}

export function setMotivationLanguage(
  state: MotivationState,
  language: MotivationLanguage
): MotivationState {
  if (state.language === language) return state;
  return {
    ...state,
    language,
  };
}

export function formatMotivationShareText(
  code: MotivationCode,
  language: MotivationLanguage,
  dateStr?: string
): string {
  const quoteBody = language === 'hi' ? `${code.titleHi}\n\n"${code.hindi}"` : `"${code.english}"`;
  const dateSuffix = dateStr ? ` · ${formatDisplayDate(dateStr)}` : '';
  return `${quoteBody}\n\n— Arthovate · Daily Motivation Code (${code.id}${dateSuffix})`;
}

export function resolveActiveCode(state: MotivationState): MotivationCode {
  return getMotivationCodeById(state.currentCodeId) ?? MOTIVATION_CODES[0];
}

export function getMsUntilNextLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(1000, nextMidnight.getTime() - now.getTime() + 300);
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // ignore blocked storage
  }
  return null;
}

export function loadMotivationState(todayStr: string = getLocalDateKey()): MotivationState {
  const storage = getStorage();
  if (!storage) return createInitialMotivationState(todayStr);

  try {
    const raw = storage.getItem(MOTIVATION_STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialMotivationState(todayStr);
      saveMotivationState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<MotivationState>;
    const language: MotivationLanguage = parsed.language === 'hi' ? 'hi' : 'en';
    const base: MotivationState = {
      version: 1,
      language,
      favoriteIds: Array.isArray(parsed.favoriteIds) ? parsed.favoriteIds : [],
      rotationOrder: Array.isArray(parsed.rotationOrder) ? parsed.rotationOrder : [],
      rotationIndex: typeof parsed.rotationIndex === 'number' ? parsed.rotationIndex : 0,
      currentDate: typeof parsed.currentDate === 'string' ? parsed.currentDate : '',
      currentCodeId: typeof parsed.currentCodeId === 'string' ? parsed.currentCodeId : '',
      history: Array.isArray(parsed.history) ? parsed.history : [],
      cycleNumber: typeof parsed.cycleNumber === 'number' && parsed.cycleNumber >= 1 ? parsed.cycleNumber : 1,
    };
    const synced = syncDailyMotivation(base, todayStr);
    if (synced !== base) {
      saveMotivationState(synced);
    }
    return synced;
  } catch {
    const fallback = createInitialMotivationState(todayStr);
    saveMotivationState(fallback);
    return fallback;
  }
}

export function saveMotivationState(state: MotivationState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(MOTIVATION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}
