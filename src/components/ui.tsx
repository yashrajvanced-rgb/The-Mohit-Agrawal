import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ModuleTone =
  | 'purple'
  | 'mint'
  | 'rose'
  | 'amber'
  | 'sky'
  | 'violet'
  | 'peach'
  | 'teal';

export const TONE_STYLES: Record<
  ModuleTone,
  { main: string; tint: string; waveA: string; waveB: string; onMain: string }
> = {
  purple: {
    main: 'var(--primary)',
    tint: 'var(--primary-tint)',
    waveA: 'rgba(80, 65, 154, 0.10)',
    waveB: 'rgba(80, 65, 154, 0.06)',
    onMain: 'var(--on-primary)',
  },
  mint: {
    main: 'var(--habits)',
    tint: 'var(--habits-tint)',
    waveA: 'rgba(18, 107, 78, 0.10)',
    waveB: 'rgba(18, 107, 78, 0.06)',
    onMain: '#FFFFFF',
  },
  rose: {
    main: 'var(--notes)',
    tint: 'var(--notes-tint)',
    waveA: 'rgba(162, 59, 85, 0.10)',
    waveB: 'rgba(162, 59, 85, 0.06)',
    onMain: '#FFFFFF',
  },
  amber: {
    main: 'var(--money)',
    tint: 'var(--money-tint)',
    waveA: 'rgba(148, 83, 28, 0.10)',
    waveB: 'rgba(148, 83, 28, 0.06)',
    onMain: '#FFFFFF',
  },
  sky: {
    main: 'var(--planner)',
    tint: 'var(--planner-tint)',
    waveA: 'rgba(28, 91, 147, 0.10)',
    waveB: 'rgba(28, 91, 147, 0.06)',
    onMain: '#FFFFFF',
  },
  violet: {
    main: 'var(--violet)',
    tint: 'var(--violet-tint)',
    waveA: 'rgba(94, 70, 176, 0.10)',
    waveB: 'rgba(94, 70, 176, 0.06)',
    onMain: '#FFFFFF',
  },
  peach: {
    main: 'var(--peach)',
    tint: 'var(--peach-tint)',
    waveA: 'rgba(180, 76, 42, 0.10)',
    waveB: 'rgba(180, 76, 42, 0.06)',
    onMain: '#FFFFFF',
  },
  teal: {
    main: 'var(--teal)',
    tint: 'var(--teal-tint)',
    waveA: 'rgba(15, 92, 82, 0.10)',
    waveB: 'rgba(15, 92, 82, 0.06)',
    onMain: '#FFFFFF',
  },
};

interface CurvedHeaderProps {
  tone?: ModuleTone;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  heroHeight?: number;
}

/**
 * Full-bleed pastel header wrapper with two large soft curved waves
 * dissolving cleanly into the page canvas. Shared across all screens.
 */
export function CurvedHeader({
  tone = 'purple',
  title,
  subtitle,
  actions,
  children,
  heroHeight = 290,
}: CurvedHeaderProps) {
  const palette = TONE_STYLES[tone];
  const gradId = `taara-curve-fade-${tone}`;

  return (
    <div className="relative -mx-5 sm:-mx-7 lg:-mx-10 -mt-6 px-5 sm:px-7 lg:px-10 pt-6 pb-8 animate-screen-in">
      <div
        className="pointer-events-none absolute top-0 left-0 right-0 overflow-hidden"
        style={{ height: `${heroHeight}px` }}
        aria-hidden="true"
      >
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, ${palette.tint} 0%, ${palette.tint} 48%, var(--bg) 100%)`,
          }}
        />
        <svg viewBox="0 0 1200 310" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--bg)" stopOpacity="0" />
              <stop offset="100%" stopColor="var(--bg)" stopOpacity="1" />
            </linearGradient>
          </defs>
          <path d="M0 198 C290 112, 690 282, 1200 108 L1200 310 L0 310 Z" fill={palette.waveA} />
          <path d="M0 248 C360 296, 740 162, 1200 220 L1200 310 L0 310 Z" fill={palette.waveB} />
          <rect x="0" y="250" width="1200" height="60" fill={`url(#${gradId})`} />
        </svg>
      </div>

      <div className="relative z-10 max-w-5xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="min-w-0">
            <h1
              className="font-display font-bold tracking-[-0.025em] leading-[40px]"
              style={{ fontSize: '34px', color: 'var(--text-main)' }}
            >
              {title}
            </h1>
            {subtitle && (
              <p
                className="text-[15px] font-medium mt-0.5 leading-snug"
                style={{ color: 'var(--text-secondary)' }}
              >
                {subtitle}
              </p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2.5 flex-wrap shrink-0">{actions}</div>}
        </header>

        {children}
      </div>
    </div>
  );
}

interface SoftCardProps {
  children: ReactNode;
  className?: string;
  tinted?: ModuleTone;
  onClick?: () => void;
}

export function SoftCard({ children, className = '', tinted, onClick }: SoftCardProps) {
  const style = {
    backgroundColor: tinted ? TONE_STYLES[tinted].tint : 'var(--surface)',
    boxShadow: 'var(--shadow-card)',
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`focus-ring w-full text-left rounded-[24px] p-5 transition-transform duration-150 hover:scale-[1.008] active:scale-[0.99] ${className}`}
        style={style}
      >
        {children}
      </button>
    );
  }

  return (
    <div className={`rounded-[24px] p-5 ${className}`} style={style}>
      {children}
    </div>
  );
}

interface IconTileProps {
  icon: LucideIcon;
  tone?: ModuleTone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function IconTile({ icon: Icon, tone = 'purple', size = 'md', className = '' }: IconTileProps) {
  const dims =
    size === 'sm'
      ? 'w-10 h-10 rounded-[13px]'
      : size === 'lg'
        ? 'w-14 h-14 rounded-[18px]'
        : 'w-12 h-12 rounded-[16px]';
  const iconSize = size === 'sm' ? 19 : size === 'lg' ? 26 : 22;
  const palette = TONE_STYLES[tone];

  return (
    <span
      className={`${dims} inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ backgroundColor: palette.tint, color: palette.main }}
      aria-hidden="true"
    >
      <Icon size={iconSize} strokeWidth={2} />
    </span>
  );
}

interface PillButtonProps {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  tone?: ModuleTone;
  variant?: 'solid' | 'soft' | 'white' | 'outline';
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function PillButton({
  children,
  onClick,
  type = 'button',
  tone = 'purple',
  variant = 'solid',
  disabled = false,
  className = '',
  ariaLabel,
}: PillButtonProps) {
  const palette = TONE_STYLES[tone];
  const style =
    variant === 'solid'
      ? {
          backgroundColor: palette.main,
          color: palette.onMain,
          boxShadow: 'var(--primary-glow)',
        }
      : variant === 'soft'
        ? {
            backgroundColor: palette.tint,
            color: palette.main,
          }
        : variant === 'white'
          ? {
              backgroundColor: '#FFFFFF',
              color: '#50419A',
              boxShadow: '0 6px 16px -4px rgba(25,26,54,0.22)',
            }
          : {
              backgroundColor: 'var(--surface)',
              color: 'var(--text-main)',
              border: '1px solid var(--border-strong)',
            };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`focus-ring motion-press min-h-[44px] px-5 rounded-full text-[14px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 cursor-pointer ${className}`}
      style={style}
    >
      {children}
    </button>
  );
}

interface SegmentedPillProps<T extends string> {
  options: { id: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
  tone?: ModuleTone;
  className?: string;
}

export function SegmentedPill<T extends string>({
  options,
  value,
  onChange,
  tone = 'purple',
  className = '',
}: SegmentedPillProps<T>) {
  const palette = TONE_STYLES[tone];
  return (
    <div
      className={`inline-flex p-1 rounded-[16px] border border-[var(--border)] gap-1 ${className}`}
      style={{ backgroundColor: 'var(--surface-raised)' }}
      role="tablist"
    >
      {options.map((opt) => {
        const active = value === opt.id;
        const Icon = opt.icon;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className="focus-ring flex-1 min-h-[38px] px-3.5 rounded-[12px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-150"
            style={{
              backgroundColor: active ? 'var(--surface)' : 'transparent',
              color: active ? palette.main : 'var(--text-secondary)',
              boxShadow: active ? 'var(--shadow-card)' : 'none',
            }}
          >
            {Icon && <Icon size={15} strokeWidth={2.2} />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface EmptyStateProps {
  tone?: ModuleTone;
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  tone = 'purple',
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const palette = TONE_STYLES[tone];
  return (
    <div
      className="rounded-[24px] p-8 sm:p-10 flex flex-col items-center text-center gap-3"
      style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
    >
      {/* Bespoke soft concentric spot illustration */}
      <div className="relative w-20 h-20 flex items-center justify-center mb-1" aria-hidden="true">
        <div
          className="absolute inset-0 rounded-full opacity-55"
          style={{ backgroundColor: palette.tint }}
        />
        <div
          className="absolute inset-2.5 rounded-full opacity-80"
          style={{ backgroundColor: 'var(--surface)' }}
        />
        <div
          className="relative w-12 h-12 rounded-[16px] flex items-center justify-center"
          style={{ backgroundColor: palette.tint, color: palette.main }}
        >
          <Icon size={24} strokeWidth={2} />
        </div>
      </div>

      <h3 className="font-display text-[17px] font-bold" style={{ color: 'var(--text-main)' }}>
        {title}
      </h3>
      <p
        className="text-[14px] max-w-sm leading-relaxed"
        style={{ color: 'var(--text-secondary)' }}
      >
        {description}
      </p>
      {actionLabel && onAction && (
        <div className="pt-2">
          <PillButton tone={tone} onClick={onAction}>
            {actionLabel}
          </PillButton>
        </div>
      )}
    </div>
  );
}
