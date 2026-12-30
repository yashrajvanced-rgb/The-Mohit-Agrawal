export type HeroSceneId = 'dawn' | 'morning' | 'afternoon' | 'evening' | 'night';

export interface HeroSceneDefinition {
  id: HeroSceneId;
  label: string;
  src: string;
  alt: string;
  /** Inclusive local start time in minutes since midnight (0–1439). */
  startMinute: number;
  /** Exclusive local end time in minutes since midnight (0–1439). May wrap past midnight. */
  endMinute: number;
  /** Subtle left-side scrim ensuring white overlay text remains legible in every lighting condition. */
  scrimGradient: string;
  /** Base fallback color matching the scene atmosphere before image decode. */
  fallbackBaseColor: string;
}

/**
 * Isolated, easily configurable time-of-day mapping for the five cohesive
 * forest-pathway hero scenes. All assets are local optimized JPEGs (no remote hosts).
 */
export const HERO_SCENE_SCHEDULE: readonly HeroSceneDefinition[] = [
  {
    id: 'dawn',
    label: 'Early Morning',
    src: '/src/assets/images/hero_scene_dawn_1798628159566.jpg',
    alt: 'Forest pathway at early dawn in soft lavender mist',
    startMinute: 5 * 60, // 05:00
    endMinute: 7 * 60, // 07:00
    scrimGradient:
      'linear-gradient(92deg, rgba(22, 16, 46, 0.72) 0%, rgba(28, 21, 56, 0.44) 46%, rgba(28, 21, 56, 0.08) 78%, rgba(28, 21, 56, 0) 100%)',
    fallbackBaseColor: '#2B2252',
  },
  {
    id: 'morning',
    label: 'Morning',
    src: '/src/assets/images/hero_scene_morning_1798628159158.jpg',
    alt: 'Forest pathway in fresh morning sunlight',
    startMinute: 7 * 60, // 07:00
    endMinute: 11 * 60, // 11:00
    scrimGradient:
      'linear-gradient(92deg, rgba(16, 28, 24, 0.78) 0%, rgba(18, 32, 27, 0.50) 48%, rgba(18, 32, 27, 0.12) 78%, rgba(18, 32, 27, 0) 100%)',
    fallbackBaseColor: '#20332B',
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    src: '/src/assets/images/hero_scene_afternoon_1798628158426.jpg',
    alt: 'Forest pathway in warm natural afternoon daylight',
    startMinute: 11 * 60, // 11:00
    endMinute: 16 * 60, // 16:00
    scrimGradient:
      'linear-gradient(92deg, rgba(20, 26, 22, 0.78) 0%, rgba(24, 30, 24, 0.48) 48%, rgba(24, 30, 24, 0.10) 78%, rgba(24, 30, 24, 0) 100%)',
    fallbackBaseColor: '#262E26',
  },
  {
    id: 'evening',
    label: 'Evening',
    src: '/src/assets/images/hero_scene_evening_1798628159182.jpg',
    alt: 'Forest pathway at golden-hour sunset',
    startMinute: 16 * 60, // 16:00
    endMinute: 19 * 60, // 19:00
    scrimGradient:
      'linear-gradient(92deg, rgba(28, 17, 36, 0.76) 0%, rgba(36, 21, 42, 0.44) 48%, rgba(36, 21, 42, 0.08) 78%, rgba(36, 21, 42, 0) 100%)',
    fallbackBaseColor: '#311D3B',
  },
  {
    id: 'night',
    label: 'Night',
    src: '/src/assets/images/hero_scene_night_1798628160867.jpg',
    alt: 'Forest pathway under quiet moonlight at night',
    startMinute: 19 * 60, // 19:00
    endMinute: 5 * 60, // 05:00 (wraps past midnight)
    scrimGradient:
      'linear-gradient(92deg, rgba(12, 11, 26, 0.74) 0%, rgba(16, 14, 36, 0.44) 48%, rgba(16, 14, 36, 0.08) 78%, rgba(16, 14, 36, 0) 100%)',
    fallbackBaseColor: '#16142E',
  },
];

function isMinuteInRange(minuteOfDay: number, startMinute: number, endMinute: number): boolean {
  if (startMinute < endMinute) {
    return minuteOfDay >= startMinute && minuteOfDay < endMinute;
  }
  // Range wraps across local midnight (e.g., 19:00 -> 05:00)
  return minuteOfDay >= startMinute || minuteOfDay < endMinute;
}

/**
 * Selects the hero forest-pathway scene for the given local Date.
 * Uses local hours/minutes and handles midnight wrap-around cleanly.
 */
export function selectHeroScene(
  date: Date,
  schedule: readonly HeroSceneDefinition[] = HERO_SCENE_SCHEDULE
): HeroSceneDefinition {
  const minuteOfDay = date.getHours() * 60 + date.getMinutes();
  const matched = schedule.find((s) => isMinuteInRange(minuteOfDay, s.startMinute, s.endMinute));
  return matched ?? schedule[schedule.length - 1];
}

/**
 * Returns the upcoming scene in chronological order for lightweight single-scene preloading.
 */
export function getNextHeroScene(
  currentId: HeroSceneId,
  schedule: readonly HeroSceneDefinition[] = HERO_SCENE_SCHEDULE
): HeroSceneDefinition {
  const idx = schedule.findIndex((s) => s.id === currentId);
  if (idx < 0) return schedule[0];
  return schedule[(idx + 1) % schedule.length];
}

/**
 * Computes milliseconds until the next local scene boundary (calendar-aware,
 * safe across midnight and DST shifts). Adds a tiny 250ms buffer so the clock
 * is strictly inside the new scene when the callback runs.
 */
export function getMsUntilNextSceneBoundary(
  now: Date,
  schedule: readonly HeroSceneDefinition[] = HERO_SCENE_SCHEDULE
): number {
  const currentScene = selectHeroScene(now, schedule);
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  const endHour = Math.floor(currentScene.endMinute / 60);
  const endMin = currentScene.endMinute % 60;

  let boundary = new Date(y, m, d, endHour, endMin, 0, 0);
  if (boundary.getTime() <= now.getTime()) {
    boundary = new Date(y, m, d + 1, endHour, endMin, 0, 0);
  }

  return Math.max(1000, boundary.getTime() - now.getTime() + 250);
}
