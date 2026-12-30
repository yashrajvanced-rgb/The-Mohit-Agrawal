import { Home, CalendarDays, Timer, BookOpen, BarChart3 } from 'lucide-react';
import type { NavTab } from '../types';

interface BottomBarProps {
  activeTab: NavTab;
  timerRunning?: boolean;
  onSelect: (tab: Exclude<NavTab, 'settings'>) => void;
}

const ITEMS: {
  id: Exclude<NavTab, 'settings'>;
  label: string;
  icon: typeof Home;
  isCenter?: boolean;
}[] = [
  { id: 'today', label: 'Today', icon: Home },
  { id: 'plan', label: 'Plan', icon: CalendarDays },
  { id: 'focus', label: 'Focus', icon: Timer, isCenter: true },
  { id: 'notes', label: 'Notes', icon: BookOpen },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
];

/**
 * Custom sculpted bottom navigation bar where the raised center Focus button
 * sits strictly ABOVE its "Focus" label in normal flex flow so it never covers text.
 */
export function BottomBar({ activeTab, timerRunning = false, onSelect }: BottomBarProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40"
      style={{
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
    >
      <div
        className="relative bg-[var(--surface)]/95 backdrop-blur-md rounded-t-[28px] border-t border-[var(--border)] px-2 pt-2 pb-1.5 grid grid-cols-5 items-end"
        style={{ boxShadow: 'var(--shadow-bar)' }}
      >
        {ITEMS.map(({ id, label, icon: Icon, isCenter }) => {
          const active = activeTab === id;

          if (isCenter) {
            return (
              <div key={id} className="flex flex-col items-center justify-end">
                <button
                  type="button"
                  onClick={() => onSelect(id)}
                  aria-label={timerRunning ? `${label} (running)` : label}
                  aria-current={active ? 'page' : undefined}
                  className="focus-ring flex flex-col items-center justify-end gap-1.5 group cursor-pointer"
                >
                  <span
                    className="-mt-7 w-[60px] h-[60px] rounded-full flex items-center justify-center transition-transform duration-150 ease-out group-active:scale-95 relative"
                    style={{
                      backgroundColor: 'var(--bg)',
                    }}
                  >
                    <span
                      className={`w-[48px] h-[48px] rounded-full flex items-center justify-center transition-all duration-200 ${
                        timerRunning ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg)]' : ''
                      }`}
                      style={{
                        backgroundColor: 'var(--primary)',
                        color: 'var(--on-primary)',
                        boxShadow: 'var(--primary-glow)',
                      }}
                    >
                      <Icon size={23} strokeWidth={2.2} />
                    </span>
                  </span>
                  <span
                    className="text-[11px] leading-none tracking-tight relative z-10 pb-0.5 transition-colors duration-150"
                    style={{
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      fontWeight: active ? 700 : 600,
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
              className="focus-ring motion-press min-h-[52px] rounded-2xl flex flex-col items-center justify-end gap-1.5 pb-0.5 transition-colors cursor-pointer"
              style={{ color: active ? 'var(--accent)' : 'var(--text-secondary)' }}
            >
              <span
                className="relative h-7 rounded-full flex items-center justify-center transition-all duration-200 ease-out"
                style={{
                  width: active ? '44px' : '32px',
                  backgroundColor: active ? 'var(--primary-tint)' : 'transparent',
                }}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
              </span>
              <span
                className="text-[11px] leading-none tracking-tight transition-colors duration-150"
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
