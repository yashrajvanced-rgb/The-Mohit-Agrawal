import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Download,
  RefreshCw,
  Share2,
  Sun,
  Moon,
  X,
  CheckCircle2,
  LayoutGrid,
  List,
  Image as ImageIcon,
} from 'lucide-react';
import type {
  Routine,
  RoutineImageDesign,
  RoutineImageLayout,
  RoutineImageTheme,
  Subject,
} from '../types';
import { DAY_FULL_LABELS, type RoutineScheduleResult } from '../routine/engine';
import {
  compressDesignForStorage,
  downloadRoutineImage,
  renderRoutineImage,
  shareRoutineImage,
  type RenderedRoutineImage,
} from '../routine/imageExport';
import { generateId } from '../utils';
import { PillButton, SegmentedPill } from './ui';

interface RoutineImageModalProps {
  open: boolean;
  routine: Routine;
  schedule: RoutineScheduleResult;
  dateStr: string;
  subjects: Subject[];
  existingDesigns: RoutineImageDesign[];
  defaultTheme: RoutineImageTheme;
  onClose: () => void;
  onSaveDesign: (design: RoutineImageDesign) => void;
  onNotify: (message: string) => void;
}

export function RoutineImageModal({
  open,
  routine,
  schedule,
  dateStr,
  subjects,
  existingDesigns,
  defaultTheme,
  onClose,
  onSaveDesign,
  onNotify,
}: RoutineImageModalProps) {
  const [theme, setTheme] = useState<RoutineImageTheme>(defaultTheme);
  const [layout, setLayout] = useState<RoutineImageLayout>('poster');
  const [rendered, setRendered] = useState<RenderedRoutineImage | null>(null);
  const [regenTick, setRegenTick] = useState(0);
  const [savingDesign, setSavingDesign] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const dayLabel = DAY_FULL_LABELS[schedule.dayOfWeek] ?? 'Today';
  const filename = useMemo(() => {
    const slug = routine.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'routine';
    return `arthovate-${slug}-${dateStr}-${layout}-${theme}.png`;
  }, [routine.name, dateStr, layout, theme]);

  const regenerate = useCallback(() => {
    try {
      const img = renderRoutineImage({
        routine,
        schedule,
        dateStr,
        dayLabel,
        theme,
        layout,
        subjects,
      });
      setRendered(img);
      setSavedNotice(false);
    } catch {
      onNotify('Could not generate routine preview image.');
    }
  }, [routine, schedule, dateStr, dayLabel, theme, layout, subjects, onNotify]);

  useEffect(() => {
    if (!open) return;
    regenerate();
  }, [open, theme, layout, regenTick, regenerate]);

  if (!open) return null;

  const isDuplicate = existingDesigns.some(
    (d) =>
      d.routineId === routine.id &&
      d.date === dateStr &&
      d.theme === theme &&
      d.layout === layout &&
      d.activityCount === schedule.activities.length
  );

  const handleDownload = () => {
    if (!rendered || downloading) return;
    setDownloading(true);
    try {
      downloadRoutineImage(rendered.dataUrl, filename);
      onNotify('Routine PNG downloaded — check your Downloads / Photos.');
    } catch {
      onNotify('Download failed. Please try Share Image instead.');
    } finally {
      window.setTimeout(() => setDownloading(false), 600);
    }
  };

  const handleShare = async () => {
    if (!rendered) return;
    const status = await shareRoutineImage(rendered.dataUrl, filename, `${routine.name} · ${dayLabel}`);
    if (status === 'shared') {
      onNotify('Image shared successfully.');
    } else if (status === 'unsupported') {
      onNotify('Direct image sharing is not supported in this browser — use Save PNG instead.');
    }
  };

  const handleSaveToDesigns = async () => {
    if (!rendered || savingDesign) return;
    if (isDuplicate) {
      onNotify('This exact design is already in My Routine Designs.');
      return;
    }
    setSavingDesign(true);
    try {
      const storedDataUrl = await compressDesignForStorage(rendered.dataUrl);
      const design: RoutineImageDesign = {
        id: generateId(),
        routineId: routine.id,
        routineTitle: routine.name,
        date: dateStr,
        dayLabel,
        theme,
        layout,
        dataUrl: storedDataUrl,
        width: rendered.width,
        height: rendered.height,
        activityCount: rendered.activityCount,
        createdAt: Date.now(),
      };
      onSaveDesign(design);
      setSavedNotice(true);
      onNotify('Saved to My Routine Designs.');
    } catch {
      onNotify('Could not save design inside app storage.');
    } finally {
      setSavingDesign(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4 motion-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Routine image preview and export"
    >
      <div
        className="w-full sm:max-w-3xl max-h-[94vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] border border-[var(--border)] overflow-hidden motion-modal-panel"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[18px] font-bold">Save Routine as Image</h2>
            <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              High-res PNG · {schedule.activities.length} activities · Dynamic height (zero cutoff)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="focus-ring w-10 h-10 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Controls */}
        <div className="px-5 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <SegmentedPill
            tone="purple"
            value={theme}
            onChange={setTheme}
            options={[
              { id: 'dark', label: 'Dark Purple', icon: Moon },
              { id: 'light', label: 'Clean Light', icon: Sun },
            ]}
          />
          <SegmentedPill
            tone="violet"
            value={layout}
            onChange={setLayout}
            options={[
              { id: 'poster', label: 'Poster', icon: ImageIcon },
              { id: 'compact', label: 'Compact', icon: LayoutGrid },
              { id: 'agenda', label: 'Agenda', icon: List },
            ]}
          />
          <button
            type="button"
            onClick={() => setRegenTick((t) => t + 1)}
            className="focus-ring min-h-[38px] px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 border border-[var(--border)] cursor-pointer hover:bg-[var(--surface-raised)]"
          >
            <RefreshCw size={14} />
            Regenerate
          </button>
        </div>

        {/* Scrollable exact image preview */}
        <div
          className="flex-1 overflow-y-auto p-4 sm:p-6 flex justify-center"
          style={{ backgroundColor: 'var(--bg)' }}
        >
          {rendered ? (
            <img
              src={rendered.dataUrl}
              alt={`${routine.name} timetable preview`}
              className="w-full max-w-[460px] h-auto rounded-[18px] shadow-2xl border border-[var(--border)]"
            />
          ) : (
            <div className="py-16 text-sm" style={{ color: 'var(--text-secondary)' }}>
              Generating preview…
            </div>
          )}
        </div>

        {/* Actions footer */}
        <div className="px-5 py-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <PillButton tone="purple" onClick={handleDownload} disabled={!rendered || downloading}>
              <Download size={16} />
              {downloading ? 'Saved…' : 'Save PNG'}
            </PillButton>
            <PillButton variant="soft" tone="purple" onClick={handleShare} disabled={!rendered}>
              <Share2 size={15} />
              Share
            </PillButton>
            <PillButton
              variant="outline"
              onClick={handleSaveToDesigns}
              disabled={!rendered || savingDesign || isDuplicate}
            >
              {savedNotice || isDuplicate ? <CheckCircle2 size={15} style={{ color: 'var(--habits)' }} /> : <BookmarkPlus size={15} />}
              {savedNotice || isDuplicate ? 'In My Designs' : 'Save to My Designs'}
            </PillButton>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring px-4 min-h-[40px] rounded-full text-[13px] font-semibold cursor-pointer hover:bg-[var(--surface-raised)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Cancel
          </button>
        </div>

        <div className="px-5 pb-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          Web app note: “Save PNG” downloads a real high-resolution PNG file directly to your device; on mobile browsers, use “Share” to save directly into Photos / Gallery.
        </div>
      </div>
    </div>
  );
}
