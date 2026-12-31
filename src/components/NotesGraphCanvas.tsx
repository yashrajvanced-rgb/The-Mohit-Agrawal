import React, { useMemo, useRef, useState } from 'react';
import { Minus, Network, Plus, RotateCcw, Search } from 'lucide-react';
import type { Note, NoteColor, Subject } from '../types';
import { buildKnowledgeGraph } from '../notesEngine';
import { EmptyState, IconTile, SoftCard } from './ui';

interface NotesGraphCanvasProps {
  notes: Note[];
  subjects: Subject[];
  isDark: boolean;
  noteColorDot: (color?: NoteColor) => string;
  onSelectNote: (noteId: string) => void;
  onCreateFirstNote: () => void;
}

export const NotesGraphCanvas: React.FC<NotesGraphCanvasProps> = ({
  notes,
  subjects,
  isDark,
  noteColorDot,
  onSelectNote,
  onCreateFirstNote,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [graphQuery, setGraphQuery] = useState('');
  const [nodeLimit, setNodeLimit] = useState<number>(80);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const graphData = useMemo(
    () => buildKnowledgeGraph(notes, nodeLimit),
    [notes, nodeLimit]
  );

  const queryLower = graphQuery.trim().toLowerCase();

  const matchingIndices = useMemo(() => {
    if (!queryLower) return null;
    const set = new Set<number>();
    graphData.nodes.forEach((n, idx) => {
      if (
        n.note.title.toLowerCase().includes(queryLower) ||
        n.note.tags.some((t) => t.toLowerCase().includes(queryLower)) ||
        (n.note.chapter ?? '').toLowerCase().includes(queryLower)
      ) {
        set.add(idx);
      }
    });
    return set;
  }, [graphData.nodes, queryLower]);

  const clampZoom = (next: number) => Math.max(0.6, Math.min(2.8, Math.round(next * 100) / 100));

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('[data-graph-node="true"]')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragRef.current.moved = true;
    setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => clampZoom(z * factor));
  };

  const activeCount = graphData.totalAvailable;

  return (
    <SoftCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconTile icon={Network} tone="rose" size="sm" />
          <div>
            <h2 className="font-display text-lg font-bold">Knowledge graph</h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Drag to pan, scroll or tap +/- to zoom. Tap any node to open its note.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="text-xs font-semibold px-3 py-1.5 rounded-full tabular-nums"
            style={{ backgroundColor: 'var(--notes-tint)', color: 'var(--notes)' }}
          >
            {graphData.nodes.length}
            {activeCount > graphData.nodes.length ? ` / ${activeCount}` : ''} notes · {graphData.edges.length} links
          </span>
        </div>
      </div>

      {activeCount === 0 ? (
        <EmptyState
          tone="rose"
          icon={Network}
          title="Your knowledge graph is empty"
          description="Create two notes and link them with [[Title]] to see connections here."
          actionLabel="Create first note"
          onAction={onCreateFirstNote}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-secondary)' }}
              />
              <input
                type="search"
                value={graphQuery}
                onChange={(e) => setGraphQuery(e.target.value)}
                placeholder="Highlight note, tag, or chapter..."
                className="focus-ring w-full h-9 pl-8 pr-3 rounded-xl text-xs border border-[var(--border)] bg-[var(--bg)] text-[var(--text-main)]"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {activeCount > 40 && (
                <select
                  value={nodeLimit}
                  onChange={(e) => setNodeLimit(Number(e.target.value))}
                  aria-label="Graph node limit"
                  className="focus-ring h-9 px-2.5 rounded-xl text-xs font-medium border border-[var(--border)] bg-[var(--bg)] text-[var(--text-main)] cursor-pointer"
                >
                  <option value={40}>Show 40</option>
                  <option value={80}>Show 80</option>
                  <option value={0}>Show all ({activeCount})</option>
                </select>
              )}
              <button
                type="button"
                onClick={() => setZoom((z) => clampZoom(z - 0.2))}
                aria-label="Zoom out"
                className="focus-ring w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <Minus size={14} />
              </button>
              <span className="text-[11px] font-semibold tabular-nums min-w-[42px] text-center" style={{ color: 'var(--text-secondary)' }}>
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => clampZoom(z + 0.2))}
                aria-label="Zoom in"
                className="focus-ring w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                aria-label="Reset graph view"
                title="Reset view"
                className="focus-ring w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          <div
            className="rounded-[22px] overflow-hidden border border-[var(--border)] touch-none"
            style={{
              background: isDark
                ? 'radial-gradient(circle at 50% 40%, #24213A 0%, #10121C 100%)'
                : 'radial-gradient(circle at 50% 40%, #FDF2F5 0%, #F4F2FA 100%)',
            }}
          >
            <svg
              viewBox="0 0 640 420"
              className="w-full h-[360px] sm:h-[460px] cursor-grab active:cursor-grabbing select-none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
            >
              <g
                transform={`translate(${320 + pan.x}, ${210 + pan.y}) scale(${zoom}) translate(-320, -210)`}
              >
                {graphData.edges.map((e, i) => {
                  const a = graphData.nodes[e.from];
                  const b = graphData.nodes[e.to];
                  const connectedToHover =
                    hoveredIdx === null || hoveredIdx === e.from || hoveredIdx === e.to;
                  const connectedToSearch =
                    matchingIndices === null || matchingIndices.has(e.from) || matchingIndices.has(e.to);
                  const visible = connectedToHover && connectedToSearch;
                  return (
                    <line
                      key={i}
                      x1={a.x * 640}
                      y1={a.y * 420}
                      x2={b.x * 640}
                      y2={b.y * 420}
                      stroke={isDark ? 'rgba(182, 168, 255, 0.65)' : 'rgba(118, 100, 216, 0.5)'}
                      strokeWidth={hoveredIdx !== null && visible ? '2.6' : '1.6'}
                      strokeDasharray={hoveredIdx !== null && visible ? undefined : '4 3'}
                      opacity={visible ? 0.95 : 0.12}
                      style={{ transition: 'opacity 150ms ease' }}
                    />
                  );
                })}
                {graphData.nodes.map((node, idx) => {
                  const cx = node.x * 640;
                  const cy = node.y * 420;
                  const dotColor =
                    node.note.color && node.note.color !== 'paper'
                      ? noteColorDot(node.note.color)
                      : (node.note.subjectId
                          ? subjectMap.get(node.note.subjectId)?.accentColor
                          : undefined) ?? '#7664D8';
                  const isNeighbor =
                    hoveredIdx === null ||
                    hoveredIdx === idx ||
                    graphData.edges.some(
                      (e) =>
                        (e.from === hoveredIdx && e.to === idx) ||
                        (e.to === hoveredIdx && e.from === idx)
                    );
                  const isMatch = matchingIndices === null || matchingIndices.has(idx);
                  const lit = isNeighbor && isMatch;
                  const r = Math.min(13, 7 + Math.min(6, node.degree * 1.4));
                  const showLabel =
                    graphData.nodes.length <= 36 || hoveredIdx === idx || node.degree >= 2 || (matchingIndices?.has(idx) ?? false);
                  return (
                    <g
                      key={node.note.id}
                      data-graph-node="true"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onSelectNote(node.note.id);
                      }}
                      opacity={lit ? 1 : 0.18}
                      style={{ transition: 'opacity 150ms ease' }}
                      className="cursor-pointer"
                    >
                      <circle cx={cx} cy={cy} r={hoveredIdx === idx ? r + 14 : r + 8} fill={dotColor} opacity="0.2" />
                      <circle cx={cx} cy={cy} r={r} fill={dotColor} stroke="var(--surface)" strokeWidth="2.2" />
                      {showLabel && (
                        <text
                          x={cx}
                          y={cy + r + 14}
                          textAnchor="middle"
                          fill={isDark ? '#ECEDF5' : '#1E2030'}
                          fontSize="10.5"
                          fontWeight="600"
                          fontFamily="DM Sans, sans-serif"
                        >
                          {(node.note.title || 'Untitled').slice(0, 22)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
          {hoveredIdx !== null && graphData.nodes[hoveredIdx] && (
            <div className="flex items-center justify-between text-xs px-1" style={{ color: 'var(--text-secondary)' }}>
              <span className="font-semibold text-[var(--text-main)] truncate">
                {graphData.nodes[hoveredIdx].note.title || 'Untitled note'}
              </span>
              <span className="tabular-nums shrink-0 ml-2">
                {graphData.nodes[hoveredIdx].degree}{' '}
                {graphData.nodes[hoveredIdx].degree === 1 ? 'connection' : 'connections'}
              </span>
            </div>
          )}
        </>
      )}
    </SoftCard>
  );
};
