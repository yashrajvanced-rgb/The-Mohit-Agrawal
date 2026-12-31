import { useState } from 'react';
import { Bell, ArrowRight, ArrowLeft, Check } from 'lucide-react';
import { TaaraMark } from './TaaraMark';

interface OnboardingProps {
  initialGoal: string;
  initialDailyTarget: number;
  onComplete: (config: {
    goal: string;
    dailyTargetMinutes: number;
    notificationsEnabled: boolean;
  }) => void;
}

const GOALS = [
  { id: 'Exam prep', desc: 'Structured study blocks and calm revision streaks' },
  { id: 'Deep coursework', desc: 'Longer uninterrupted sessions for reading and labs' },
  { id: 'Daily reading', desc: 'A gentle rhythm for chapters, notes, and summaries' },
  { id: 'Calm routine', desc: 'Balanced habits and lighter daily priorities' },
];

const TARGET_PRESETS = [25, 50, 75, 100, 150, 200];

export function Onboarding({ initialGoal, initialDailyTarget, onComplete }: OnboardingProps) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [goal, setGoal] = useState(initialGoal || 'Deep coursework');
  const [dailyTarget, setDailyTarget] = useState(initialDailyTarget || 100);
  const [notifChoice, setNotifChoice] = useState(false);
  const [notifNote, setNotifNote] = useState<string | null>(null);

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifNote('Browser notifications are unavailable here. You can still use the timer with calm sound chimes.');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        setNotifChoice(true);
        setNotifNote('Notifications enabled for session endings.');
      } else {
        setNotifChoice(false);
        setNotifNote('No problem — Arthovate Study works fully without notifications.');
      }
    } catch {
      setNotifNote('Could not request permission right now. You can enable it later in Settings.');
    }
  };

  const finish = () => {
    onComplete({
      goal,
      dailyTargetMinutes: dailyTarget,
      notificationsEnabled: notifChoice,
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-[var(--bg)] text-[var(--text-main)]">
      <div className="w-full max-w-xl card-surface p-6 sm:p-10 animate-screen-in">
        {/* Top indicator */}
        <div className="flex items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-2.5">
            <TaaraMark size={26} />
            <span className="font-display font-semibold text-lg tracking-tight">Arthovate Study</span>
          </div>
          <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
            Step {step + 1} of 3
          </span>
        </div>

        {/* Step progress bar */}
        <div className="grid grid-cols-3 gap-2 mb-8" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-1.5 rounded-full transition-colors"
              style={{
                backgroundColor: i <= step ? 'var(--primary)' : 'var(--surface-subtle)',
              }}
            />
          ))}
        </div>

        {step === 0 && (
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-semibold leading-tight mb-2" style={{ textWrap: 'balance' }}>
              A calm space for your study days
            </h1>
            <p className="text-[15px] text-[var(--text-secondary)] mb-6">
              Everything stays offline on this device. No account, ads, or tracking. What brings you to Arthovate Study?
            </p>
            <div className="space-y-3">
              {GOALS.map((item) => {
                const selected = goal === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGoal(item.id)}
                    className="focus-ring w-full text-left p-4 rounded-2xl border transition-colors flex items-start justify-between gap-4 min-h-[56px]"
                    style={{
                      backgroundColor: selected ? 'var(--primary-soft)' : 'var(--surface)',
                      borderColor: selected ? 'var(--primary)' : 'var(--border)',
                    }}
                  >
                    <div>
                      <div className="font-medium text-[15px] text-[var(--text-main)]">{item.id}</div>
                      <div className="text-[13px] text-[var(--text-secondary)] mt-0.5">{item.desc}</div>
                    </div>
                    <span
                      className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 border"
                      style={{
                        borderColor: selected ? 'var(--primary)' : 'var(--border)',
                        backgroundColor: selected ? 'var(--primary)' : 'transparent',
                        color: 'var(--on-primary)',
                      }}
                    >
                      {selected && <Check size={13} strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-semibold leading-tight mb-2" style={{ textWrap: 'balance' }}>
              Set a gentle daily target
            </h1>
            <p className="text-[15px] text-[var(--text-secondary)] mb-8">
              Choose a calm daily target for focused minutes. You can adjust this anytime from Focus or Settings.
            </p>

            <div className="rounded-2xl p-6 mb-6 text-center bg-[var(--surface-subtle)]">
              <div className="font-display text-5xl font-semibold tabular-nums text-[var(--text-main)]">
                {dailyTarget}
                <span className="text-xl font-normal text-[var(--text-secondary)] ml-1.5">min</span>
              </div>
              <p className="text-sm text-[var(--text-secondary)] mt-2 tabular-nums">
                {Math.round((dailyTarget / 60) * 10) / 10} hours each day
              </p>
            </div>

            <div className="mb-5">
              <label htmlFor="daily-target-slider" className="sr-only">
                Daily focus target in minutes
              </label>
              <input
                id="daily-target-slider"
                type="range"
                min={25}
                max={240}
                step={5}
                value={dailyTarget}
                onChange={(e) => setDailyTarget(Number(e.target.value))}
                className="w-full accent-[var(--primary)] cursor-pointer h-2"
              />
              <div className="flex justify-between text-xs text-[var(--text-secondary)] mt-2 tabular-nums">
                <span>25 min</span>
                <span>120 min</span>
                <span>240 min</span>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {TARGET_PRESETS.map((val) => {
                const active = dailyTarget === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDailyTarget(val)}
                    className="focus-ring min-h-[44px] rounded-xl text-sm font-medium tabular-nums border transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                      color: active ? 'var(--on-primary)' : 'var(--text-main)',
                      borderColor: active ? 'var(--primary)' : 'var(--border)',
                    }}
                  >
                    {val}m
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-semibold leading-tight mb-2" style={{ textWrap: 'balance' }}>
              Optional permissions
            </h1>
            <p className="text-[15px] text-[var(--text-secondary)] mb-6">
              You can skip any of these and still use Arthovate Study completely. We only ask when a feature needs it.
            </p>

            <div className="space-y-4">
              <div className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                    <Bell size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-[15px]">Session notifications</div>
                    <p className="text-[13px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                      Lets Arthovate Study gently alert you when a focus block or break finishes while you are in another tab.
                    </p>
                    <div className="mt-3 flex items-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={handleEnableNotifications}
                        className="focus-ring min-h-[44px] px-4 rounded-full text-sm font-medium border transition-colors whitespace-nowrap"
                        style={{
                          backgroundColor: notifChoice ? 'var(--success-soft)' : 'var(--surface-subtle)',
                          borderColor: notifChoice ? 'var(--success)' : 'var(--border)',
                          color: notifChoice ? 'var(--success)' : 'var(--text-main)',
                        }}
                      >
                        {notifChoice ? 'Enabled' : 'Allow notifications'}
                      </button>
                    </div>
                    {notifNote && (
                      <p className="text-xs text-[var(--text-secondary)] mt-2">{notifNote}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="mt-8 pt-6 border-t border-[var(--border)] flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as 0 | 1 | 2)}
              className="btn-secondary focus-ring min-h-[48px] px-5 inline-flex items-center gap-2 text-sm whitespace-nowrap shrink-0"
            >
              <ArrowLeft size={16} />
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              className="focus-ring min-h-[48px] px-3 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-main)] whitespace-nowrap shrink-0"
            >
              Skip setup
            </button>
          )}

          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s + 1) as 0 | 1 | 2)}
              className="btn-primary focus-ring min-h-[48px] px-6 inline-flex items-center gap-2 text-sm whitespace-nowrap shrink-0"
            >
              Continue
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              className="btn-primary focus-ring min-h-[48px] px-6 inline-flex items-center gap-2 text-sm whitespace-nowrap shrink-0"
            >
              Start using Arthovate Study
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
