import { Cake, Plane, CalendarClock, X } from 'lucide-react';

export interface TicketPalette {
  stub: string;
  body: string;
  accent: string;
  boxBg: string;
  onStub: string;
}

export const TICKET_ROSE_PALETTE: TicketPalette = {
  stub: '#982B4C',
  body: '#FCEBEF',
  accent: '#982B4C',
  boxBg: '#FFFFFF',
  onStub: '#FFFFFF',
};

export const TICKET_TEAL_PALETTE: TicketPalette = {
  stub: '#0E5B50',
  body: '#E2F5F0',
  accent: '#0E5B50',
  boxBg: '#FFFFFF',
  onStub: '#FFFFFF',
};

interface TicketCountdownCardProps {
  title: string;
  targetDate: Date;
  now: Date;
  palette: TicketPalette;
  variant: 'rose' | 'teal' | 'exam';
  isPlaceholder?: boolean;
  onPress: () => void;
  onRemove?: () => void;
}

export function TicketCountdownCard({
  title,
  targetDate,
  now,
  palette,
  variant,
  isPlaceholder = false,
  onPress,
  onRemove,
}: TicketCountdownCardProps) {
  const diffMs = Math.max(0, targetDate.getTime() - now.getTime());
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  const month = targetDate.toLocaleDateString(undefined, { month: 'short' }).toUpperCase();
  const dayNum = String(targetDate.getDate()).padStart(2, '0');
  const weekday = targetDate.toLocaleDateString(undefined, { weekday: 'short' });

  const Icon = variant === 'rose' ? Cake : variant === 'teal' ? Plane : CalendarClock;

  const boxes = [
    { label: 'Days', value: String(days).padStart(2, '0') },
    { label: 'Hrs', value: String(hours).padStart(2, '0') },
    { label: 'Min', value: String(mins).padStart(2, '0') },
    { label: 'Sec', value: String(secs).padStart(2, '0') },
  ];

  return (
    <div
      className="relative flex w-full rounded-[24px] overflow-hidden shadow-[var(--shadow-card)] transition-transform duration-150 hover:scale-[1.006] active:scale-[0.995]"
      style={{ backgroundColor: palette.body }}
    >
      {/* Clickable surface covering the ticket */}
      <button
        type="button"
        onClick={onPress}
        className="focus-ring flex w-full text-left items-stretch"
        aria-label={isPlaceholder ? `Set countdown for ${title}` : `${title} countdown`}
      >
        {/* Left coloured date stub */}
        <div
          className="w-[82px] sm:w-[88px] shrink-0 flex flex-col items-center justify-center px-2 py-4 select-none"
          style={{ backgroundColor: palette.stub, color: palette.onStub }}
        >
          <span className="text-[11px] font-bold tracking-[0.08em] uppercase opacity-90">
            {month}
          </span>
          <span className="text-[32px] font-bold leading-none tabular-nums my-1">
            {dayNum}
          </span>
          <span className="text-[12px] font-medium opacity-90">{weekday}</span>
        </div>

        {/* Perforated dashed divider with top & bottom semicircular punch cutouts */}
        <div className="relative w-0 shrink-0" aria-hidden="true">
          <div
            className="absolute -top-2.5 -left-2.5 w-5 h-5 rounded-full"
            style={{ backgroundColor: 'var(--bg)' }}
          />
          <div
            className="absolute -bottom-2.5 -left-2.5 w-5 h-5 rounded-full"
            style={{ backgroundColor: 'var(--bg)' }}
          />
          <div
            className="absolute top-3 bottom-3 -left-[1px] border-l-2 border-dashed"
            style={{ borderColor: 'var(--bg)' }}
          />
        </div>

        {/* Right pastel body with title & Days/Hrs/Min/Sec boxes */}
        <div className="flex-1 min-w-0 px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[16px] sm:text-[17px] font-bold truncate"
              style={{ color: '#191A36' }}
            >
              {title}
            </span>
            <Icon
              size={22}
              strokeWidth={1.9}
              className="shrink-0"
              style={{ color: palette.accent }}
              aria-hidden="true"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {boxes.map((box) => (
              <div
                key={box.label}
                className="rounded-[12px] py-2 px-1 flex flex-col items-center justify-center shadow-[0_1px_2px_rgba(25,26,54,0.05)]"
                style={{ backgroundColor: palette.boxBg }}
              >
                <span
                  className="text-[19px] sm:text-[21px] font-bold leading-none tabular-nums"
                  style={{ color: palette.accent }}
                >
                  {box.value}
                </span>
                <span
                  className="text-[11px] font-medium mt-1 leading-none"
                  style={{ color: '#555B73' }}
                >
                  {box.label}
                </span>
              </div>
            ))}
          </div>

          {isPlaceholder && (
            <span
              className="text-[11px] font-medium leading-none -mt-1"
              style={{ color: palette.accent, opacity: 0.85 }}
            >
              Tap to set your own date
            </span>
          )}
        </div>
      </button>

      {onRemove && !isPlaceholder && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label={`Remove ${title}`}
          className="focus-ring absolute top-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center transition-colors hover:bg-black/10"
          style={{ color: palette.accent }}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
