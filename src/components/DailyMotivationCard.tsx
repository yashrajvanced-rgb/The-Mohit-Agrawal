import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Share2, History, X, ChevronLeft, Check, Bookmark } from 'lucide-react';
import { getMotivationCodeById, type MotivationCode } from '../motivationCodes';
import {
  formatDisplayDate,
  formatMotivationShareText,
  getLocalDateKey,
  getMsUntilNextLocalMidnight,
  loadMotivationState,
  resolveActiveCode,
  saveMotivationState,
  setMotivationLanguage,
  syncDailyMotivation,
  toggleFavoriteCode,
  type MotivationLanguage,
  type MotivationState,
} from '../motivationEngine';

type DrawerTab = 'history' | 'favorites';

/**
 * Isolated, self-persisting Daily Motivation Code 2.0 card for the Home Screen.
 *
 * - Owns its own state & dedicated localStorage key (arthovate_motivation_state_v1).
 * - Never re-renders TodayScreen, LiveDayClock, or DynamicHeroEnvironment.
 * - Updates strictly on local midnight rollover or foreground resume (zero polling).
 */
export const DailyMotivationCard = memo(function DailyMotivationCard() {
  const [state, setState] = useState<MotivationState>(() => loadMotivationState());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('history');
  const [selectedDetail, setSelectedDetail] = useState<{ code: MotivationCode; date?: string } | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [favPop, setFavPop] = useState(false);
  const feedbackTimerRef = useRef<number | null>(null);
  const popTimerRef = useRef<number | null>(null);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedbackMsg(null);
      feedbackTimerRef.current = null;
    }, 2200);
  }, []);

  // Sync on midnight boundary, tab visibility return, focus, and pageshow
  useEffect(() => {
    let timeoutId: number | null = null;
    let disposed = false;

    const clearTimer = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const syncAndSchedule = () => {
      if (disposed) return;
      clearTimer();
      if (document.visibilityState === 'hidden') return;

      const todayStr = getLocalDateKey(new Date());
      setState((prev) => {
        const next = syncDailyMotivation(prev, todayStr);
        if (next !== prev) saveMotivationState(next);
        return next;
      });

      const delayMs = Math.min(getMsUntilNextLocalMidnight(new Date()), 60 * 60 * 1000);
      timeoutId = window.setTimeout(syncAndSchedule, delayMs);
    };

    syncAndSchedule();
    document.addEventListener('visibilitychange', syncAndSchedule);
    window.addEventListener('focus', syncAndSchedule);
    window.addEventListener('pageshow', syncAndSchedule);

    return () => {
      disposed = true;
      clearTimer();
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
      document.removeEventListener('visibilitychange', syncAndSchedule);
      window.removeEventListener('focus', syncAndSchedule);
      window.removeEventListener('pageshow', syncAndSchedule);
    };
  }, []);

  // Close drawer with Escape
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedDetail) setSelectedDetail(null);
        else setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, selectedDetail]);

  const activeCode = useMemo(() => resolveActiveCode(state), [state]);
  const isTodayFavorite = state.favoriteIds.includes(activeCode.id);
  const accentTextColor = 'color-mix(in srgb, var(--primary) 72%, var(--text-main))';

  const handleToggleLanguage = (lang: MotivationLanguage) => {
    setState((prev) => {
      const next = setMotivationLanguage(prev, lang);
      if (next !== prev) saveMotivationState(next);
      return next;
    });
  };

  const handleToggleFavorite = (codeId: string, triggerPop = false) => {
    setState((prev) => {
      const wasFav = prev.favoriteIds.includes(codeId);
      const next = toggleFavoriteCode(prev, codeId);
      saveMotivationState(next);
      showFeedback(wasFav ? 'Removed from favourites' : 'Saved to favourites');
      return next;
    });
    if (triggerPop) {
      setFavPop(true);
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
      popTimerRef.current = window.setTimeout(() => setFavPop(false), 260);
    }
  };

  const handleShare = async (code: MotivationCode, dateStr?: string) => {
    const text = formatMotivationShareText(code, state.language, dateStr);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Arthovate · ${code.titleHi}`,
          text,
        });
        return;
      }
    } catch (err) {
      // User dismissed native share sheet cleanly — do not show an error
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showFeedback('Copied to clipboard');
        return;
      }
    } catch {
      // fallback below
    }

    showFeedback('Ready to share');
  };

  const openDrawer = (tab: DrawerTab) => {
    setDrawerTab(tab);
    setSelectedDetail(null);
    setDrawerOpen(true);
  };

  const favoriteCodes = useMemo(
    () =>
      state.favoriteIds
        .map((id) => getMotivationCodeById(id))
        .filter((c): c is MotivationCode => Boolean(c)),
    [state.favoriteIds]
  );

  const historyItems = useMemo(
    () =>
      state.history
        .map((entry) => {
          const code = getMotivationCodeById(entry.codeId);
          return code ? { ...entry, code } : null;
        })
        .filter((x): x is { date: string; codeId: string; code: MotivationCode } => Boolean(x)),
    [state.history]
  );

  const quoteBody = state.language === 'hi' ? activeCode.hindi : activeCode.english;
  const formattedToday = formatDisplayDate(state.currentDate);

  return (
    <>
      <section
        aria-label="Daily Motivation Code"
        className="rounded-[24px] p-4 sm:p-5 border border-[var(--border)] space-y-3 animate-screen-in min-w-0"
        style={{
          background: 'linear-gradient(155deg, color-mix(in srgb, var(--primary-tint) 55%, var(--surface)) 0%, var(--surface) 65%)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        {/* Top Row: Eyebrow + Date + Language Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] shrink-0"
              style={{ color: accentTextColor }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--primary)' }}
                aria-hidden="true"
              />
              Today&apos;s Code
            </span>
            <span
              className="text-[11px] font-semibold tabular-nums"
              style={{ color: 'var(--text-secondary)' }}
            >
              · {formattedToday}
            </span>
            <span
              className="text-[10px] font-bold tracking-[0.05em] px-1.5 py-0.5 rounded-md tabular-nums"
              style={{
                backgroundColor: 'var(--surface-raised)',
                color: 'var(--text-secondary)',
              }}
            >
              {activeCode.id}
            </span>
          </div>

          <div
            role="group"
            aria-label="Motivation code language"
            className="inline-flex p-0.5 rounded-full border border-[var(--border)] shrink-0"
            style={{ backgroundColor: 'var(--surface-raised)' }}
          >
            {(['en', 'hi'] as const).map((lang) => {
              const active = state.language === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleToggleLanguage(lang)}
                  aria-pressed={active}
                  className="focus-ring motion-press min-h-[28px] px-2.5 rounded-full text-[11px] font-bold uppercase tracking-[0.04em] cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--surface)' : 'transparent',
                    color: active ? accentTextColor : 'var(--text-secondary)',
                    boxShadow: active ? 'var(--shadow-card)' : 'none',
                  }}
                >
                  {lang === 'en' ? 'EN' : 'हिं'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Title & Message */}
        <div className="space-y-1.5 min-w-0">
          <h3
            className="font-display text-[17px] sm:text-[18px] font-bold leading-snug tracking-[-0.01em]"
            style={{ color: 'var(--text-main)' }}
          >
            {activeCode.titleHi}
          </h3>
          <p
            className="text-[14px] sm:text-[15px] leading-relaxed font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            &ldquo;{quoteBody}&rdquo;
          </p>
        </div>

        {/* Subtle divider + compact action row */}
        <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => handleToggleFavorite(activeCode.id, true)}
              aria-pressed={isTodayFavorite}
              aria-label={isTodayFavorite ? 'Remove today code from favourites' : 'Save today code to favourites'}
              className="focus-ring motion-press min-h-[36px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border border-[var(--border)] cursor-pointer"
              style={{
                backgroundColor: isTodayFavorite ? 'var(--notes-tint)' : 'var(--surface)',
                color: isTodayFavorite ? 'var(--notes)' : 'var(--text-main)',
              }}
            >
              <Heart
                size={14}
                strokeWidth={2.2}
                fill={isTodayFavorite ? 'currentColor' : 'none'}
                className={favPop ? 'motion-check-pop' : ''}
              />
              <span>{isTodayFavorite ? 'Saved' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleShare(activeCode, state.currentDate)}
              aria-label="Share today's motivation code"
              className="focus-ring motion-press min-h-[36px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border border-[var(--border)] cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                color: 'var(--text-main)',
              }}
            >
              <Share2 size={14} strokeWidth={2.1} />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() => openDrawer('history')}
              aria-label="Explore previous motivation codes and favourites"
              className="focus-ring motion-press min-h-[36px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--primary-tint)',
                color: accentTextColor,
              }}
            >
              <History size={14} strokeWidth={2.1} />
              <span>Previous</span>
            </button>
          </div>

          {feedbackMsg ? (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-semibold"
              style={{ color: 'var(--habits)' }}
              role="status"
            >
              <Check size={13} strokeWidth={2.5} />
              {feedbackMsg}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => openDrawer('favorites')}
              className="focus-ring motion-press text-[11px] font-semibold inline-flex items-center gap-1 tabular-nums cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Bookmark size={12} strokeWidth={2.2} />
              {favoriteCodes.length} saved
            </button>
          )}
        </div>
      </section>

      {/* Previous Codes & Favourites Drawer Modal */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4 motion-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Motivation codes archive and favourites"
          onClick={() => {
            setSelectedDetail(null);
            setDrawerOpen(false);
          }}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-[28px] sm:rounded-[28px] max-h-[85vh] flex flex-col border border-[var(--border)] overflow-hidden motion-modal-panel"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-3 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {selectedDetail && (
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(null)}
                    aria-label="Back to list"
                    className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer shrink-0"
                    style={{ color: 'var(--text-main)' }}
                  >
                    <ChevronLeft size={19} />
                  </button>
                )}
                <div className="min-w-0">
                  <h3 className="font-display text-[18px] font-bold truncate" style={{ color: 'var(--text-main)' }}>
                    {selectedDetail ? selectedDetail.code.titleHi : 'Motivation Codes'}
                  </h3>
                  <p className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {selectedDetail
                      ? `${selectedDetail.code.id}${selectedDetail.date ? ` · ${formatDisplayDate(selectedDetail.date)}` : ''}`
                      : `Cycle ${state.cycleNumber} · ${state.rotationIndex}/100 revealed`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedDetail(null);
                  setDrawerOpen(false);
                }}
                aria-label="Close motivation codes"
                className="focus-ring w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer shrink-0"
                style={{ color: 'var(--text-secondary)' }}
              >
                <X size={18} />
              </button>
            </div>

            {selectedDetail ? (
              <div className="p-5 space-y-5 overflow-y-auto animate-screen-in">
                <div className="space-y-3">
                  <div className="rounded-[18px] p-4 border border-[var(--border)] space-y-1.5" style={{ backgroundColor: 'var(--surface-raised)' }}>
                    <span className="text-[10px] font-bold uppercase tracking-[0.06em]" style={{ color: accentTextColor }}>
                      English
                    </span>
                    <p className="text-[15px] leading-relaxed font-medium" style={{ color: 'var(--text-main)' }}>
                      &ldquo;{selectedDetail.code.english}&rdquo;
                    </p>
                  </div>

                  <div className="rounded-[18px] p-4 border border-[var(--border)] space-y-1.5" style={{ backgroundColor: 'var(--surface-raised)' }}>
                    <span className="text-[10px] font-bold uppercase tracking-[0.06em]" style={{ color: accentTextColor }}>
                      हिन्दी
                    </span>
                    <p className="text-[15px] leading-relaxed font-medium" style={{ color: 'var(--text-main)' }}>
                      &ldquo;{selectedDetail.code.hindi}&rdquo;
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(selectedDetail.code.id)}
                    className="focus-ring motion-press min-h-[40px] px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 border border-[var(--border)] cursor-pointer"
                    style={{
                      backgroundColor: state.favoriteIds.includes(selectedDetail.code.id)
                        ? 'var(--notes-tint)'
                        : 'var(--surface)',
                      color: state.favoriteIds.includes(selectedDetail.code.id)
                        ? 'var(--notes)'
                        : 'var(--text-main)',
                    }}
                  >
                    <Heart
                      size={15}
                      fill={state.favoriteIds.includes(selectedDetail.code.id) ? 'currentColor' : 'none'}
                    />
                    {state.favoriteIds.includes(selectedDetail.code.id) ? 'Remove favourite' : 'Save favourite'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleShare(selectedDetail.code, selectedDetail.date)}
                    className="focus-ring motion-press min-h-[40px] px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--primary)',
                      color: 'var(--on-primary)',
                    }}
                  >
                    <Share2 size={15} />
                    Share
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Tab Switcher */}
                <div className="px-5 pt-3 pb-2 shrink-0">
                  <div
                    role="tablist"
                    className="grid grid-cols-2 p-1 rounded-[14px] border border-[var(--border)] gap-1"
                    style={{ backgroundColor: 'var(--surface-raised)' }}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={drawerTab === 'history'}
                      onClick={() => setDrawerTab('history')}
                      className="focus-ring min-h-[36px] rounded-[10px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      style={{
                        backgroundColor: drawerTab === 'history' ? 'var(--surface)' : 'transparent',
                        color: drawerTab === 'history' ? accentTextColor : 'var(--text-secondary)',
                        boxShadow: drawerTab === 'history' ? 'var(--shadow-card)' : 'none',
                      }}
                    >
                      <History size={14} />
                      Previous ({historyItems.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={drawerTab === 'favorites'}
                      onClick={() => setDrawerTab('favorites')}
                      className="focus-ring min-h-[36px] rounded-[10px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      style={{
                        backgroundColor: drawerTab === 'favorites' ? 'var(--surface)' : 'transparent',
                        color: drawerTab === 'favorites' ? accentTextColor : 'var(--text-secondary)',
                        boxShadow: drawerTab === 'favorites' ? 'var(--shadow-card)' : 'none',
                      }}
                    >
                      <Heart size={14} />
                      Favourites ({favoriteCodes.length})
                    </button>
                  </div>
                </div>

                {/* List Body */}
                <div className="px-5 pb-5 pt-1 overflow-y-auto space-y-2.5">
                  {drawerTab === 'history' ? (
                    historyItems.length === 0 ? (
                      <div className="py-10 text-center space-y-1.5">
                        <History size={28} className="mx-auto opacity-45" style={{ color: 'var(--text-secondary)' }} />
                        <p className="text-[14px] font-semibold" style={{ color: 'var(--text-main)' }}>
                          No previous codes yet
                        </p>
                        <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          Each day&apos;s selected code will appear here automatically.
                        </p>
                      </div>
                    ) : (
                      historyItems.map((entry) => {
                        const isToday = entry.date === state.currentDate;
                        const isFav = state.favoriteIds.includes(entry.codeId);
                        return (
                          <button
                            key={`${entry.date}-${entry.codeId}`}
                            type="button"
                            onClick={() => setSelectedDetail({ code: entry.code, date: entry.date })}
                            className="focus-ring motion-press w-full text-left rounded-[18px] p-3.5 border border-[var(--border)] hover:border-[var(--border-strong)] cursor-pointer space-y-1"
                            style={{ backgroundColor: 'var(--surface-raised)' }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold tabular-nums" style={{ color: isToday ? accentTextColor : 'var(--text-secondary)' }}>
                                {formatDisplayDate(entry.date)}
                                {isToday ? ' · Today' : ''}
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                                {isFav && <Heart size={12} fill="currentColor" style={{ color: 'var(--notes)' }} />}
                                {entry.code.id}
                              </span>
                            </div>
                            <p className="text-[14px] font-bold truncate" style={{ color: 'var(--text-main)' }}>
                              {entry.code.titleHi}
                            </p>
                            <p className="text-[12px] line-clamp-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                              {state.language === 'hi' ? entry.code.hindi : entry.code.english}
                            </p>
                          </button>
                        );
                      })
                    )
                  ) : favoriteCodes.length === 0 ? (
                    <div className="py-10 text-center space-y-1.5">
                      <Heart size={28} className="mx-auto opacity-45" style={{ color: 'var(--text-secondary)' }} />
                      <p className="text-[14px] font-semibold" style={{ color: 'var(--text-main)' }}>
                        No saved favourites yet
                      </p>
                      <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                        Tap Save on any daily code to keep it in your collection.
                      </p>
                    </div>
                  ) : (
                    favoriteCodes.map((code) => (
                      <div
                        key={code.id}
                        className="rounded-[18px] p-3.5 border border-[var(--border)] flex items-start justify-between gap-3"
                        style={{ backgroundColor: 'var(--surface-raised)' }}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedDetail({ code })}
                          className="focus-ring flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                        >
                          <div className="text-[10px] font-bold tabular-nums" style={{ color: accentTextColor }}>
                            {code.id}
                          </div>
                          <p className="text-[14px] font-bold truncate" style={{ color: 'var(--text-main)' }}>
                            {code.titleHi}
                          </p>
                          <p className="text-[12px] line-clamp-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                            {state.language === 'hi' ? code.hindi : code.english}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFavorite(code.id)}
                          aria-label={`Remove ${code.id} from favourites`}
                          className="focus-ring w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:bg-[var(--notes-tint)] cursor-pointer"
                          style={{ color: 'var(--notes)' }}
                        >
                          <Heart size={16} fill="currentColor" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
});
