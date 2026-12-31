import { Home, CalendarDays, Timer, BookOpen, BarChart3 } from 'lucide-react';
import type { NavTab } from '../types';

interface BottomBarProps {
  activeTab: NavTab;
  timerRunning?: boolean;
  hidden?: boolean;
  onSelect: (tab: Exclude<NavTab, 'settings'>) => void;
}

const ITEMS: {
  id: Exclude<NavTab, 'settings'>;
  label: string;
  icon: typeof Home;
  isCenter?: boolean;
}[] = [
  { id: 'today', label: 'Home', icon: Home },
  { id: 'plan', label: 'Plan', icon: CalendarDays },
  { id: 'focus', label: 'Focus', icon: Timer, isCenter: true },
  { id: 'notes', label: 'Notes', icon: BookOpen },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
];

/**
 * Hybrid Premium 5-tab bottom navigation bar:
 * 64px height + bottom safe-area inset, flat surface + hairline border,
 * pill indicator behind active icon, raised center Focus control,
 * and hidden smoothly on full-screen editors, child screens, or active focus mode.
 */
export function BottomBar({ activeTab, timerRunning = false, hidden = false, onSelect }: BottomBarProps) {
  if (hidden) return null;

  return (
    <nav
      aria-label="Primary navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border)]"
      style={{
        backgroundColor: 'var(--surface)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <div className="h-16 px-2 grid grid-cols-5 items-center max-w-[640px] mx-auto">
        {ITEMS.map(({ id, label, icon: Icon, isCenter }) => {
          const active = activeTab === id;

          if (isCenter) {
            return (
              <div key={id} className="flex flex-col items-center justify-center">
                <button
                  type="button"
                  onClick={() => onSelect(id)}
                  aria-label={timerRunning ? `${label} (running)` : label}
                  aria-current={active ? 'page' : undefined}
                  className="focus-ring motion-press min-w-[56px] min-h-[56px] flex flex-col items-center justify-center gap-1 cursor-pointer"
                >
                  <span
                    className={`-mt-6 w-14 h-14 rounded-full flex items-center justify-center border-4 cursor-pointer ${
                      timerRunning ? 'ring-2 ring-[var(--forest)]' : ''
                    }`}
                    style={{
                      backgroundColor: 'var(--primary)',
                      color: 'var(--on-primary)',
                      borderColor: 'var(--bg)',
                    }}
                  >
                    <Icon size={23} strokeWidth={2.2} />
                  </span>
                  <span
                    className="text-[11px] leading-none tracking-tight"
                    style={{
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      fontWeight: active ? 700 : 500,
                    }}
                  >
                    {label}
                  </span>
                </button>
              </div>
            );
          }

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active ? 'page' : undefined}
              className="focus-ring motion-press min-w-[48px] min-h-[52px] rounded-[14px] flex flex-col items-center justify-center gap-1 cursor-pointer"
              style={{ color: active ? 'var(--accent)' : 'var(--text-secondary)' }}
            >
              <span
                className="h-7 rounded-full flex items-center justify-center transition-colors duration-150"
                style={{
                  width: active ? '48px' : '32px',
                  backgroundColor: active ? 'var(--primary-soft)' : 'transparent',
                }}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
              </span>
              <span
                className="text-[11px] leading-none tracking-tight"
                style={{ fontWeight: active ? 700 : 500 }}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
