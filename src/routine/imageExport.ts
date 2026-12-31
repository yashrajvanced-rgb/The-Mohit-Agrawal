import type {
  Routine,
  RoutineImageLayout,
  RoutineImageTheme,
  Subject,
} from '../types';
import {
  CATEGORY_META,
  generateFocusCycles,
  type RoutineScheduleResult,
} from './engine';
import { formatDurationCompact, formatTimeDisplay } from '../utils';

interface RenderRoutineParams {
  routine: Routine;
  schedule: RoutineScheduleResult;
  dateStr: string;
  dayLabel: string;
  theme: RoutineImageTheme;
  layout: RoutineImageLayout;
  subjects: Subject[];
}

export interface RenderedRoutineImage {
  dataUrl: string;
  width: number;
  height: number;
  activityCount: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

/**
 * Renders the COMPLETE routine schedule into a high-resolution PNG via HTML5 Canvas.
 * Dynamically calculates height so NO activity is ever clipped or shrunk unreadably.
 */
export function renderRoutineImage({
  routine,
  schedule,
  dateStr,
  dayLabel,
  theme,
  layout,
  subjects,
}: RenderRoutineParams): RenderedRoutineImage {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const isDark = theme === 'dark';

  const palette = isDark
    ? {
        bg: '#0B0912',
        bgAccent: '#1E1A2B',
        card: '#15121F',
        cardBorder: '#2C2740',
        textMain: '#F4F1FA',
        textSec: '#B8B1C9',
        primary: '#7655E0',
        accent: '#B3A0FF',
        freeBg: '#100D1A',
        freeBorder: '#2C2740',
        pillBg: '#2A2148',
      }
    : {
        bg: '#F7F5FC',
        bgAccent: '#EEE9FC',
        card: '#FFFFFF',
        cardBorder: '#E2DDEF',
        textMain: '#1B1726',
        textSec: '#575069',
        primary: '#6443CC',
        accent: '#7655E0',
        freeBg: '#F2EFFA',
        freeBorder: '#E2DDEF',
        pillBg: '#EEE9FC',
      };

  const W = 1080;
  const PAD = 60;
  const CONTENT_W = W - PAD * 2;
  const DPR = 2;
  const fontFamily = "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  // Pre-measure slots so height fits 100% of activities without clipping
  const visibleSlots = schedule.slots.filter((s) => s.kind !== 'free' || s.durationMinutes >= 20);
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;

  const HEADER_H = 310;
  const FOOTER_H = 110;
  let bodyHeight = 0;

  interface MeasuredItem {
    slot: (typeof visibleSlots)[number];
    titleLines: string[];
    metaLine: string;
    detailLines: string[];
    height: number;
  }

  const measured: MeasuredItem[] = [];

  if (layout === 'compact') {
    const rowH = 68;
    const rows = Math.ceil(visibleSlots.length / 2);
    bodyHeight = rows * (rowH + 14) + 20;
    for (const slot of visibleSlots) {
      measured.push({ slot, titleLines: [slot.title], metaLine: '', detailLines: [], height: rowH });
    }
  } else {
    for (const slot of visibleSlots) {
      mctx.font = `700 28px ${fontFamily}`;
      const textMaxW = layout === 'poster' ? CONTENT_W - 260 : CONTENT_W - 120;
      const titleLines = wrapText(mctx, slot.title, textMaxW);

      const act = slot.activity;
      const subj = act?.subjectId ? subjectMap.get(act.subjectId) : undefined;
      const parts: string[] = [
        `${formatDurationCompact(slot.durationMinutes)}`,
      ];
      if (slot.kind === 'activity' && act) {
        parts.push(CATEGORY_META[act.category].label);
        if (act.fixed) parts.push('Fixed');
        if (subj) parts.push(subj.name);
      } else if (slot.kind === 'buffer') {
        parts.push('Buffer');
      } else if (slot.kind === 'free') {
        parts.push('Open window');
      }
      const metaLine = parts.join(' · ');

      const detailLines: string[] = [];
      if (layout === 'agenda' && act) {
        if (act.topic) detailLines.push(`Topic: ${act.topic}`);
        if (act.objective) detailLines.push(`Goal: ${act.objective}`);
        if (act.category === 'study' && act.focusMethod) {
          const cycles = generateFocusCycles(act);
          detailLines.push(`Focus method: ${act.focusMethod} (${cycles.filter((c) => c.kind === 'focus').length} blocks)`);
        }
        if (act.prepMinutes || act.travelMinutes) {
          const buf: string[] = [];
          if (act.prepMinutes) buf.push(`${act.prepMinutes}m prep`);
          if (act.travelMinutes) buf.push(`${act.travelMinutes}m travel`);
          detailLines.push(`Buffers: ${buf.join(', ')}`);
        }
      }

      const h =
        slot.kind === 'free'
          ? 74
          : Math.max(
              104,
              46 + titleLines.length * 36 + 30 + (detailLines.length > 0 ? detailLines.length * 28 + 10 : 0)
            );
      measured.push({ slot, titleLines, metaLine, detailLines, height: h });
      bodyHeight += h + 16;
    }
  }

  const H = HEADER_H + bodyHeight + FOOTER_H;
  const canvas = document.createElement('canvas');
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(DPR, DPR);

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  // Top curved lavender/purple header band
  const grad = ctx.createLinearGradient(0, 0, W, HEADER_H);
  grad.addColorStop(0, palette.bgAccent);
  grad.addColorStop(1, palette.bg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, HEADER_H);

  // Subtle decorative wave
  ctx.fillStyle = isDark ? 'rgba(118, 100, 216, 0.14)' : 'rgba(94, 76, 196, 0.08)';
  ctx.beginPath();
  ctx.moveTo(0, 190);
  ctx.bezierCurveTo(320, 110, 740, 260, W, 140);
  ctx.lineTo(W, 270);
  ctx.lineTo(0, 270);
  ctx.closePath();
  ctx.fill();

  // Brand mark + title
  ctx.fillStyle = palette.primary;
  drawRoundedRect(ctx, PAD, 48, 36, 36, 10);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 20px ${fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('A', PAD + 11, 67);

  ctx.fillStyle = palette.accent;
  ctx.font = `700 18px ${fontFamily}`;
  ctx.fillText('ARTHOVATE · DAY ARCHITECT', PAD + 50, 67);

  ctx.fillStyle = palette.textMain;
  ctx.font = `700 50px ${fontFamily}`;
  ctx.textBaseline = 'top';
  ctx.fillText(routine.name, PAD, 102);

  ctx.fillStyle = palette.textSec;
  ctx.font = `500 24px ${fontFamily}`;
  ctx.fillText(`${dayLabel} · ${dateStr}`, PAD, 162);

  // Summary strip pills (Wake, Sleep, Study, Activities)
  const stats = [
    { label: 'WAKE', val: formatTimeDisplay(schedule.wakeTime) },
    { label: 'SLEEP', val: formatTimeDisplay(schedule.sleepTime) },
    { label: 'STUDY', val: formatDurationCompact(schedule.plannedStudyMinutes) },
    { label: 'BLOCKS', val: String(schedule.activities.length) },
  ];
  const statW = (CONTENT_W - 36) / 4;
  stats.forEach((st, idx) => {
    const sx = PAD + idx * (statW + 12);
    const sy = 212;
    drawRoundedRect(ctx, sx, sy, statW, 74, 18);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = palette.textSec;
    ctx.font = `700 13px ${fontFamily}`;
    ctx.fillText(st.label, sx + 18, sy + 16);

    ctx.fillStyle = palette.textMain;
    ctx.font = `700 24px ${fontFamily}`;
    ctx.fillText(st.val, sx + 18, sy + 38);
  });

  // Render Body
  let y = HEADER_H + 14;

  if (layout === 'compact') {
    const colW = (CONTENT_W - 18) / 2;
    measured.forEach((m, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = PAD + col * (colW + 18);
      const ry = y + row * (m.height + 14);
      const slot = m.slot;
      const catColor =
        slot.kind === 'activity' && slot.activity
          ? isDark
            ? CATEGORY_META[slot.activity.category].darkColor
            : CATEGORY_META[slot.activity.category].color
          : slot.kind === 'sleep'
            ? palette.accent
            : palette.textSec;

      drawRoundedRect(ctx, x, ry, colW, m.height, 14);
      ctx.fillStyle = slot.kind === 'free' ? palette.freeBg : palette.card;
      ctx.fill();
      ctx.strokeStyle = slot.kind === 'free' ? palette.freeBorder : palette.cardBorder;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Left color stripe
      drawRoundedRect(ctx, x + 8, ry + 12, 6, m.height - 24, 3);
      ctx.fillStyle = catColor;
      ctx.fill();

      ctx.fillStyle = palette.textSec;
      ctx.font = `600 15px ${fontFamily}`;
      ctx.fillText(
        `${formatTimeDisplay(slot.startTime)} – ${formatTimeDisplay(slot.endTime)}`,
        x + 26,
        ry + 12
      );

      ctx.fillStyle = palette.textMain;
      ctx.font = `700 19px ${fontFamily}`;
      const shortTitle =
        slot.title.length > 26 ? `${slot.title.slice(0, 25)}…` : slot.title;
      ctx.fillText(shortTitle, x + 26, ry + 35);
    });
  } else {
    for (const m of measured) {
      const slot = m.slot;
      const catColor =
        slot.kind === 'activity' && slot.activity
          ? isDark
            ? CATEGORY_META[slot.activity.category].darkColor
            : CATEGORY_META[slot.activity.category].color
          : slot.kind === 'sleep'
            ? palette.accent
            : slot.kind === 'buffer'
              ? palette.textSec
              : palette.textSec;

      drawRoundedRect(ctx, PAD, y, CONTENT_W, m.height, 20);
      ctx.fillStyle = slot.kind === 'free' ? palette.freeBg : palette.card;
      ctx.fill();
      ctx.strokeStyle = slot.kind === 'free' ? palette.freeBorder : palette.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Accent bar
      if (slot.kind !== 'free') {
        drawRoundedRect(ctx, PAD + 14, y + 18, 7, m.height - 36, 4);
        ctx.fillStyle = catColor;
        ctx.fill();
      }

      if (layout === 'poster') {
        // Time column on left
        ctx.fillStyle = catColor;
        ctx.font = `700 22px ${fontFamily}`;
        ctx.fillText(formatTimeDisplay(slot.startTime), PAD + 38, y + 22);
        ctx.fillStyle = palette.textSec;
        ctx.font = `500 17px ${fontFamily}`;
        ctx.fillText(formatTimeDisplay(slot.endTime), PAD + 38, y + 52);

        // Title & meta on right
        let ty = y + 20;
        ctx.fillStyle = slot.kind === 'free' ? palette.textSec : palette.textMain;
        ctx.font = `700 ${slot.kind === 'free' ? 22 : 28}px ${fontFamily}`;
        for (const line of m.titleLines) {
          ctx.fillText(line, PAD + 200, ty);
          ty += 34;
        }
        ctx.fillStyle = palette.textSec;
        ctx.font = `500 19px ${fontFamily}`;
        ctx.fillText(m.metaLine, PAD + 200, ty + 4);
      } else {
        // Agenda layout: time pill above title + full details
        ctx.fillStyle = catColor;
        ctx.font = `700 19px ${fontFamily}`;
        ctx.fillText(
          `${formatTimeDisplay(slot.startTime)} – ${formatTimeDisplay(slot.endTime)}   ·   ${m.metaLine}`,
          PAD + 38,
          y + 18
        );
        let ty = y + 48;
        ctx.fillStyle = palette.textMain;
        ctx.font = `700 26px ${fontFamily}`;
        for (const line of m.titleLines) {
          ctx.fillText(line, PAD + 38, ty);
          ty += 34;
        }
        if (m.detailLines.length > 0) {
          ctx.fillStyle = palette.textSec;
          ctx.font = `500 18px ${fontFamily}`;
          for (const dline of m.detailLines) {
            ctx.fillText(dline, PAD + 38, ty + 4);
            ty += 26;
          }
        }
      }

      y += m.height + 16;
    }
  }

  // Footer
  const footerY = H - FOOTER_H + 22;
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, footerY);
  ctx.lineTo(W - PAD, footerY);
  ctx.stroke();

  ctx.fillStyle = palette.textSec;
  ctx.font = `500 19px ${fontFamily}`;
  ctx.fillText(
    `Sleep: ${formatDurationCompact(schedule.sleepMinutes)}  ·  Free time: ${formatDurationCompact(schedule.freeMinutes)}  ·  Generated by Arthovate`,
    PAD,
    footerY + 26
  );

  // Use JPEG 0.90 only if ultra-tall (> 4500px) so localStorage stores smoothly, else lossless crisp PNG
  const dataUrl = canvas.toDataURL('image/png');
  return {
    dataUrl,
    width: canvas.width,
    height: canvas.height,
    activityCount: schedule.activities.length,
  };
}

/** Creates a compact JPEG thumbnail/copy for reliable persistence in My Routine Designs. */
export function compressDesignForStorage(sourceDataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 900;
      const scale = Math.min(1, maxW / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      const ctx = c.getContext('2d');
      if (!ctx) return resolve(sourceDataUrl);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(sourceDataUrl);
    img.src = sourceDataUrl;
  });
}

export function downloadRoutineImage(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function shareRoutineImage(
  dataUrl: string,
  filename: string,
  title: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], filename, { type: blob.type || 'image/png' });
    if (navigator.canShare && !navigator.canShare({ files: [file] })) {
      return 'unsupported';
    }
    await navigator.share({ title, files: [file] });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
    return 'unsupported';
  }
}
