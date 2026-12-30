import { memo, useEffect, useRef, useState } from 'react';
import {
  getMsUntilNextSceneBoundary,
  getNextHeroScene,
  selectHeroScene,
  type HeroSceneDefinition,
  type HeroSceneId,
} from '../heroEnvironment';
import { HeroScene } from './HeroScene';

const MAX_RECHECK_INTERVAL_MS = 15 * 60 * 1000; // Calm low-frequency safety re-check (15 min)
const CROSSFADE_MS = 700;

/**
 * Dynamic time-based forest-pathway hero backdrop.
 *
 * - Automatically tracks local time using a low-frequency boundary timer (no 1s polling).
 * - Refreshes immediately on foreground resume, window focus, pageshow, and timezone/clock shifts.
 * - Preloads only the single upcoming scene (avoids holding all 5 images in memory).
 * - Double-buffered CSS opacity crossfade (no flicker, no blank flash, respects reduced motion).
 * - Permanent inline SVG HeroScene fallback underneath if any asset fails to load.
 */
export const DynamicHeroEnvironment = memo(function DynamicHeroEnvironment() {
  const [targetScene, setTargetScene] = useState<HeroSceneDefinition>(() =>
    selectHeroScene(new Date())
  );
  const [displayedScene, setDisplayedScene] = useState<HeroSceneDefinition>(targetScene);
  const [incomingScene, setIncomingScene] = useState<HeroSceneDefinition | null>(null);
  const [incomingVisible, setIncomingVisible] = useState(false);
  const [displayedLoaded, setDisplayedLoaded] = useState(false);
  const [failedIds, setFailedIds] = useState<Partial<Record<HeroSceneId, true>>>({});

  const cleanupFadeRef = useRef<number | null>(null);
  const preloadedSrcRef = useRef<string | null>(null);

  // Lifecycle-aware, boundary-aligned scene scheduler (never uses a high-frequency interval)
  useEffect(() => {
    let timeoutId: number | null = null;
    let disposed = false;

    const clearTimer = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const evaluateAndSchedule = () => {
      if (disposed) return;
      clearTimer();
      if (document.visibilityState === 'hidden') return;

      const now = new Date();
      const next = selectHeroScene(now);
      setTargetScene((prev) => (prev.id === next.id ? prev : next));

      const waitMs = Math.min(getMsUntilNextSceneBoundary(now), MAX_RECHECK_INTERVAL_MS);
      timeoutId = window.setTimeout(evaluateAndSchedule, waitMs);
    };

    evaluateAndSchedule();

    document.addEventListener('visibilitychange', evaluateAndSchedule);
    window.addEventListener('focus', evaluateAndSchedule);
    window.addEventListener('pageshow', evaluateAndSchedule);

    return () => {
      disposed = true;
      clearTimer();
      document.removeEventListener('visibilitychange', evaluateAndSchedule);
      window.removeEventListener('focus', evaluateAndSchedule);
      window.removeEventListener('pageshow', evaluateAndSchedule);
    };
  }, []);

  // Coordinate smooth crossfade when targetScene changes
  useEffect(() => {
    if (targetScene.id === displayedScene.id) {
      if (incomingScene) {
        setIncomingScene(null);
        setIncomingVisible(false);
      }
      return;
    }

    if (failedIds[targetScene.id]) {
      setDisplayedScene(targetScene);
      setIncomingScene(null);
      setIncomingVisible(false);
      setDisplayedLoaded(false);
      return;
    }

    setIncomingVisible(false);
    setIncomingScene(targetScene);
  }, [targetScene, displayedScene.id, incomingScene, failedIds]);

  // Clean up transition timer on unmount
  useEffect(() => {
    return () => {
      if (cleanupFadeRef.current !== null) {
        window.clearTimeout(cleanupFadeRef.current);
      }
    };
  }, []);

  // Intelligently preload only the single next upcoming scene once current scene is ready
  useEffect(() => {
    if (!displayedLoaded) return;
    const upcoming = getNextHeroScene(displayedScene.id);
    if (failedIds[upcoming.id] || preloadedSrcRef.current === upcoming.src) return;

    preloadedSrcRef.current = upcoming.src;
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = upcoming.src;
  }, [displayedScene.id, displayedLoaded, failedIds]);

  const handleIncomingLoad = () => {
    if (!incomingScene) return;
    const sceneToPromote = incomingScene;

    // Trigger GPU-composited opacity crossfade on next frame
    requestAnimationFrame(() => {
      setIncomingVisible(true);
    });

    if (cleanupFadeRef.current !== null) {
      window.clearTimeout(cleanupFadeRef.current);
    }

    cleanupFadeRef.current = window.setTimeout(() => {
      setDisplayedScene(sceneToPromote);
      setDisplayedLoaded(true);
      setIncomingScene(null);
      setIncomingVisible(false);
      cleanupFadeRef.current = null;
    }, CROSSFADE_MS + 40);
  };

  const handleIncomingError = () => {
    if (!incomingScene) return;
    const badId = incomingScene.id;
    setFailedIds((prev) => ({ ...prev, [badId]: true }));
    setIncomingScene(null);
    setIncomingVisible(false);
  };

  const handleDisplayedError = () => {
    const badId = displayedScene.id;
    setFailedIds((prev) => ({ ...prev, [badId]: true }));
    setDisplayedLoaded(false);
  };

  const activeScrim = incomingVisible && incomingScene
    ? incomingScene.scrimGradient
    : displayedScene.scrimGradient;

  const baseColor = incomingVisible && incomingScene
    ? incomingScene.fallbackBaseColor
    : displayedScene.fallbackBaseColor;

  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none select-none"
      style={{ backgroundColor: baseColor }}
      aria-hidden="true"
    >
      {/* Permanent offline vector fallback — ensures hero is never blank */}
      <HeroScene />

      {/* Current active forest-pathway scene */}
      {!failedIds[displayedScene.id] && (
        <img
          key={`active-${displayedScene.id}`}
          src={displayedScene.src}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          draggable={false}
          onLoad={() => setDisplayedLoaded(true)}
          onError={handleDisplayedError}
          className={`absolute inset-0 w-full h-full object-cover object-[72%_52%] transition-opacity duration-500 ease-out ${
            displayedLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Incoming scene buffer for smooth zero-flicker crossfade */}
      {incomingScene && !failedIds[incomingScene.id] && (
        <img
          key={`incoming-${incomingScene.id}`}
          src={incomingScene.src}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          draggable={false}
          onLoad={handleIncomingLoad}
          onError={handleIncomingError}
          className={`absolute inset-0 w-full h-full object-cover object-[72%_52%] transition-opacity duration-700 ease-out ${
            incomingVisible ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Left-side readability scrim tuned per scene lighting */}
      <div
        className="absolute inset-0 transition-[background] duration-700 ease-out"
        style={{ background: activeScrim }}
      />
    </div>
  );
});
