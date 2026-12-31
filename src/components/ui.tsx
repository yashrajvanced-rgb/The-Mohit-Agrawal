import type { ReactNode } from 'react';
import { ArrowLeft, Loader2, X, AlertCircle, type LucideIcon } from 'lucide-react';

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
    waveA: 'rgba(118, 85, 224, 0.09)',
    waveB: 'rgba(118, 85, 224, 0.05)',
    onMain: 'var(--on-primary)',
  },
  mint: {
    main: 'var(--habits)',
    tint: 'var(--habits-tint)',
    waveA: 'rgba(95, 191, 145, 0.09)',
    waveB: 'rgba(95, 191, 145, 0.05)',
    onMain: '#0B1913',
  },
  rose: {
    main: 'var(--notes)',
    tint: 'var(--notes-tint)',
    waveA: 'rgba(239, 163, 186, 0.09)',
    waveB: 'rgba(239, 163, 186, 0.05)',
    onMain: '#FFFFFF',
  },
  amber: {
    main: 'var(--money)',
    tint: 'var(--money-tint)',
    waveA: 'rgba(232, 180, 90, 0.09)',
    waveB: 'rgba(232, 180, 90, 0.05)',
    onMain: '#1D1508',
  },
  sky: {
    main: 'var(--planner)',
    tint: 'var(--planner-tint)',
    waveA: 'rgba(142, 192, 240, 0.09)',
    waveB: 'rgba(142, 192, 240, 0.05)',
    onMain: '#0D1C2B',
  },
  violet: {
    main: 'var(--violet)',
    tint: 'var(--violet-tint)',
    waveA: 'rgba(179, 160, 255, 0.09)',
    waveB: 'rgba(179, 160, 255, 0.05)',
    onMain: '#161130',
  },
  peach: {
    main: 'var(--peach)',
    tint: 'var(--peach-tint)',
    waveA: 'rgba(232, 168, 141, 0.09)',
    waveB: 'rgba(232, 168, 141, 0.05)',
    onMain: '#24140E',
  },
  teal: {
    main: 'var(--teal)',
    tint: 'var(--teal-tint)',
    waveA: 'rgba(108, 204, 184, 0.09)',
    waveB: 'rgba(108, 204, 184, 0.05)',
    onMain: '#0A1E1A',
  },
};

/* -------------------------------------------------------------------------- */
/* AppBar (56px + top inset, optional back arrow, max 2 actions)              */
/* -------------------------------------------------------------------------- */

interface AppBarProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  actions?: ReactNode;
  className?: string;
}

export function AppBar({ title, subtitle, onBack, actions, className = '' }: AppBarProps) {
  return (
    <header
      className={`min-h-[56px] flex items-center justify-between gap-3 ${className}`}
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="flex items-center gap-2 min-w-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="focus-ring motion-press w-12 h-12 -ml-2 rounded-[14px] flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--surface-raised)]"
            style={{ color: 'var(--text-main)' }}
          >
            <ArrowLeft size={22} strokeWidth={2.1} />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="hp-title truncate" style={{ color: 'var(--text-main)' }}>
            {title}
          </h1>
          {subtitle && (
            <p className="hp-caption truncate" style={{ color: 'var(--text-secondary)' }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* CurvedHeader (preserved screen header shell with refined subtle backdrop)  */
/* -------------------------------------------------------------------------- */

interface CurvedHeaderProps {
  tone?: ModuleTone;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  heroHeight?: number;
}

export function CurvedHeader({
  tone = 'purple',
  title,
  subtitle,
  actions,
  children,
  heroHeight = 250,
}: CurvedHeaderProps) {
  const palette = TONE_STYLES[tone];
  const gradId = `arth-curve-fade-${tone}`;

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
            background: `linear-gradient(180deg, ${palette.tint} 0%, ${palette.tint} 36%, var(--bg) 100%)`,
            opacity: 0.65,
          }}
        />
        <svg viewBox="0 0 1200 310" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--bg)" stopOpacity="0" />
              <stop offset="100%" stopColor="var(--bg)" stopOpacity="1" />
            </linearGradient>
          </defs>
          <path d="M0 198 C290 118, 690 278, 1200 118 L1200 310 L0 310 Z" fill={palette.waveA} />
          <path d="M0 248 C360 292, 740 168, 1200 222 L1200 310 L0 310 Z" fill={palette.waveB} />
          <rect x="0" y="246" width="1200" height="64" fill={`url(#${gradId})`} />
        </svg>
      </div>

      <div className="relative z-10 max-w-5xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="min-w-0">
            <h1
              className="font-display hp-display"
              style={{ color: 'var(--text-main)' }}
            >
              {title}
            </h1>
            {subtitle && (
              <p
                className="text-[14px] font-medium mt-0.5 leading-snug"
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

/* -------------------------------------------------------------------------- */
/* SoftCard (flat 1px bordered 20px surface; zero drop shadow in dark mode)   */
/* -------------------------------------------------------------------------- */

interface SoftCardProps {
  children: ReactNode;
  className?: string;
  tinted?: ModuleTone;
  onClick?: () => void;
}

export function SoftCard({ children, className = '', tinted, onClick }: SoftCardProps) {
  const style = {
    backgroundColor: tinted ? TONE_STYLES[tinted].tint : 'var(--surface)',
    border: '1px solid var(--border)',
    boxShadow: 'var(--shadow-card)',
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`focus-ring motion-press w-full text-left rounded-[20px] p-5 cursor-pointer hover:border-[var(--border-strong)] ${className}`}
        style={style}
      >
        {children}
      </button>
    );
  }

  return (
    <div className={`rounded-[20px] p-5 ${className}`} style={style}>
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ListRow (min 56px touch target)                                            */
/* -------------------------------------------------------------------------- */

interface ListRowProps {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  className?: string;
}

export function ListRow({ leading, title, subtitle, trailing, onClick, className = '' }: ListRowProps) {
  const inner = (
    <>
      {leading && <div className="shrink-0">{leading}</div>}
      <div className="flex-1 min-w-0">
        <div className="text-[15px] font-semibold truncate" style={{ color: 'var(--text-main)' }}>
          {title}
        </div>
        {subtitle && (
          <div className="text-[13px] truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {subtitle}
          </div>
        )}
      </div>
      {trailing && <div className="shrink-0 flex items-center gap-1.5">{trailing}</div>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`focus-ring motion-row w-full min-h-[56px] px-4 py-3 rounded-[16px] flex items-center gap-3 text-left hover:bg-[var(--surface-raised)] cursor-pointer ${className}`}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className={`min-h-[56px] px-4 py-3 flex items-center gap-3 ${className}`}>
      {inner}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* IconTile                                                                   */
/* -------------------------------------------------------------------------- */

interface IconTileProps {
  icon: LucideIcon;
  tone?: ModuleTone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function IconTile({ icon: Icon, tone = 'purple', size = 'md', className = '' }: IconTileProps) {
  const dims =
    size === 'sm'
      ? 'w-10 h-10 rounded-[12px]'
      : size === 'lg'
        ? 'w-14 h-14 rounded-[16px]'
        : 'w-12 h-12 rounded-[14px]';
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

/* -------------------------------------------------------------------------- */
/* Button (primary / secondary / text / destructive, 52px lg / 44px md)       */
/* -------------------------------------------------------------------------- */

interface ButtonProps {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  variant?: 'primary' | 'secondary' | 'text' | 'destructive';
  size?: 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function Button({
  children,
  onClick,
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  className = '',
  ariaLabel,
}: ButtonProps) {
  const heightCls = size === 'lg' ? 'min-h-[52px] px-6 text-[15px]' : 'min-h-[44px] px-4 text-[14px]';
  const style =
    variant === 'primary'
      ? { backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }
      : variant === 'secondary'
        ? {
            backgroundColor: 'var(--surface-raised)',
            color: 'var(--text-main)',
            border: '1px solid var(--border)',
          }
        : variant === 'destructive'
          ? { backgroundColor: 'var(--error)', color: '#FFFFFF' }
          : { backgroundColor: 'transparent', color: 'var(--accent)' };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      className={`focus-ring motion-press relative ${heightCls} ${fullWidth ? 'w-full' : ''} rounded-[14px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${className}`}
      style={style}
    >
      <span className={loading ? 'opacity-0 inline-flex items-center gap-2' : 'inline-flex items-center gap-2'}>
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <Loader2 size={18} className="animate-spin" />
        </span>
      )}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* PillButton (backward-compatible shared button)                             */
/* -------------------------------------------------------------------------- */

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
        }
      : variant === 'soft'
        ? {
            backgroundColor: palette.tint,
            color: palette.main,
          }
        : variant === 'white'
          ? {
              backgroundColor: '#F4F1FA',
              color: '#1B1726',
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
      className={`focus-ring motion-press min-h-[44px] px-5 rounded-[14px] text-[14px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 cursor-pointer ${className}`}
      style={style}
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* FAB (56px above bottom nav)                                                */
/* -------------------------------------------------------------------------- */

interface FABProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  className?: string;
}

export function FAB({ icon: Icon, label, onClick, className = '' }: FABProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`focus-ring motion-press fixed right-5 bottom-[calc(80px+env(safe-area-inset-bottom))] md:bottom-6 md:right-6 z-30 w-14 h-14 rounded-[18px] flex items-center justify-center cursor-pointer ${className}`}
      style={{
        backgroundColor: 'var(--primary)',
        color: 'var(--on-primary)',
        boxShadow: 'var(--shadow-elevated)',
      }}
    >
      <Icon size={24} strokeWidth={2.2} />
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* SegmentedPill                                                              */
/* -------------------------------------------------------------------------- */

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
      className={`inline-flex p-1 rounded-[14px] border border-[var(--border)] gap-1 ${className}`}
      style={{ backgroundColor: 'var(--surface)' }}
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
            className="focus-ring motion-press flex-1 min-h-[40px] px-3.5 rounded-[10px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: active ? palette.tint : 'transparent',
              color: active ? palette.main : 'var(--text-secondary)',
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

/* -------------------------------------------------------------------------- */
/* BottomSheet (drag handle, close button, max 90vh, sticky footer)           */
/* -------------------------------------------------------------------------- */

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function BottomSheet({ open, onClose, title, children, footer }: BottomSheetProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 motion-modal-backdrop"
      style={{ backgroundColor: 'var(--scrim)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col overflow-hidden sheet-surface sm:rounded-[24px] motion-sheet-panel sm:motion-modal-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1" aria-hidden="true">
          <div className="w-10 h-1 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
        </div>
        <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-3 border-b border-[var(--border)]">
          <h2 className="hp-heading truncate" style={{ color: 'var(--text-main)' }}>
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="focus-ring motion-press w-11 h-11 -mr-2 rounded-[12px] flex items-center justify-center cursor-pointer hover:bg-[var(--surface-raised)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div
            className="px-5 py-3.5 border-t border-[var(--border)]"
            style={{
              backgroundColor: 'var(--surface)',
              paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))',
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ConfirmDialog                                                              */
/* -------------------------------------------------------------------------- */

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 motion-modal-backdrop"
      style={{ backgroundColor: 'var(--scrim)' }}
      onClick={onCancel}
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-sm rounded-[24px] p-5 border border-[var(--border-strong)] space-y-4 motion-modal-panel"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-1.5">
          <h2 className="hp-heading" style={{ color: 'var(--text-main)' }}>
            {title}
          </h2>
          <p className="text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {description}
          </p>
        </div>
        <div className="flex items-center gap-2.5 pt-1">
          <Button variant="secondary" fullWidth onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? 'destructive' : 'primary'} fullWidth onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* EmptyState, ErrorState & Skeleton                                          */
/* -------------------------------------------------------------------------- */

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
      className="rounded-[20px] p-8 sm:p-10 border border-[var(--border)] flex flex-col items-center text-center gap-3"
      style={{ backgroundColor: 'var(--surface)' }}
    >
      <div
        className="w-12 h-12 rounded-[14px] flex items-center justify-center mb-1"
        style={{ backgroundColor: palette.tint, color: palette.main }}
        aria-hidden="true"
      >
        <Icon size={24} strokeWidth={2} />
      </div>

      <h3 className="hp-heading" style={{ color: 'var(--text-main)' }}>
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

interface ErrorStateProps {
  title?: string;
  message: string;
  actionLabel?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  actionLabel = 'Try again',
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      className="rounded-[20px] p-6 border flex flex-col items-center text-center gap-3"
      style={{ backgroundColor: 'var(--error-soft)', borderColor: 'var(--error)' }}
      role="alert"
    >
      <AlertCircle size={24} style={{ color: 'var(--error)' }} aria-hidden="true" />
      <h3 className="hp-heading" style={{ color: 'var(--text-main)' }}>
        {title}
      </h3>
      <p className="text-[14px] max-w-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {message}
      </p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full rounded-[8px]' }: { className?: string }) {
  return <div className={`hp-skeleton ${className}`} aria-hidden="true" />;
}
