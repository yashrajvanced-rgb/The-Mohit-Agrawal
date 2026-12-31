import type { Note, NoteColor, NoteVersion } from './types';
import { extractWikiLinks, getTodayStr } from './utils';

export type NoteFolderFilter = 'all' | 'favorites' | 'daily' | 'lectures' | 'archive' | 'trash';
export type NoteSmartFilter = 'all' | 'pinned' | 'favorites' | 'checklists';
export type NoteSortBy = 'updated' | 'created' | 'title';
export type BackupMergeMode = 'skip' | 'copy' | 'update';

export interface NoteTemplateDef {
  id: string;
  title: string;
  defaultTitle: string;
  description: string;
  tag: string;
  content: string;
}

export const NOTE_TEMPLATES: NoteTemplateDef[] = [
  {
    id: 'class',
    title: 'Class Notes',
    defaultTitle: 'Class notes',
    description: 'Date, key points, examples & doubts',
    tag: 'Lecture',
    content: `## Lecture overview\n- **Date:** ${getTodayStr()}\n- **Topic:** \n\n## Key concepts\n- \n\n## Examples\n\n## Doubts to ask\n- [ ] \n`,
  },
  {
    id: 'chapter',
    title: 'Chapter Summary',
    defaultTitle: 'Chapter summary',
    description: 'Big ideas, definitions & takeaways',
    tag: 'Study',
    content: `## Chapter objective\n\n## Core definitions\n- **Term:** Definition\n\n## Main ideas\n1. \n2. \n3. \n\n## Summary\n> Write the chapter in 3–4 clear lines.\n`,
  },
  {
    id: 'revision',
    title: 'Revision Notes',
    defaultTitle: 'Revision notes',
    description: 'High-yield cues & weak spots',
    tag: 'Revision',
    content: `## High-yield points\n- ==Highlight key facts here==\n\n## Common mistakes\n> \n\n## Quick recall checklist\n- [ ] Explain main idea without looking\n- [ ] Solve 5 practice questions\n`,
  },
  {
    id: 'questions',
    title: 'Important Questions',
    defaultTitle: 'Important questions',
    description: 'Exam-style prompts & model answers',
    tag: 'Exam',
    content: `## Short-answer questions\n1. **Q:** \n   **A:** \n\n## Long-answer / analytical\n1. **Q:** \n   **Outline:** \n   - \n\n## To practice again\n- [ ] \n`,
  },
  {
    id: 'formula',
    title: 'Formula Notes',
    defaultTitle: 'Formula sheet',
    description: 'Equations, units & when to apply',
    tag: 'Formulas',
    content: `## Core formulas\n\`\`\`\nFormula = ...\n\`\`\`\n- **Variables:** \n- **Units:** \n- **When to use:** \n\n## Edge cases & traps\n> \n`,
  },
  {
    id: 'exam',
    title: 'Exam Preparation',
    defaultTitle: 'Exam prep sheet',
    description: 'Weightage, syllabus tracker & strategy',
    tag: 'Exam',
    content: `## Exam target & syllabus\n- [ ] Unit 1 — \n- [ ] Unit 2 — \n- [ ] Past paper timed drill\n\n## Weak areas\n- \n\n## Last-day revision plan\n> \n`,
  },
  {
    id: 'daily',
    title: 'Daily Study Notes',
    defaultTitle: `Daily Note — ${getTodayStr()}`,
    description: 'Intentions, log & next steps',
    tag: 'Daily',
    content: `## Focus intentions\n- [ ] Review key topics\n- [ ] Complete main study block\n\n## Key takeaways\n\n## Next steps\n`,
  },
  {
    id: 'blank',
    title: 'Blank Note',
    defaultTitle: 'Untitled note',
    description: 'Clean sheet for free writing',
    tag: 'Study',
    content: '',
  },
];

const VALID_COLORS = new Set<NoteColor>(['paper', 'lavender', 'mint', 'rose', 'amber', 'sky']);

export function getChecklistStats(content: string): { done: number; total: number } {
  const lines = content.split('\n');
  let total = 0;
  let done = 0;
  for (const line of lines) {
    if (/^\s*-\s\[[ xX]\]\s/.test(line)) {
      total += 1;
      if (/^\s*-\s\[[xX]\]\s/.test(line)) done += 1;
    }
  }
  return { done, total };
}

export function sanitizeNote(raw: unknown): Note | null {
  if (!raw || typeof raw !== 'object') return null;
  const n = raw as Partial<Note>;
  if (typeof n.id !== 'string' || !n.id.trim()) return null;

  const now = Date.now();
  const title = typeof n.title === 'string' ? n.title : 'Untitled note';
  const content = typeof n.content === 'string' ? n.content : '';
  const tags = Array.isArray(n.tags)
    ? Array.from(
        new Set(
          n.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim())
            .filter(Boolean)
        )
      )
    : [];

  const versions: NoteVersion[] | undefined = Array.isArray(n.versions)
    ? n.versions
        .filter(
          (v): v is NoteVersion =>
            Boolean(v) &&
            typeof v.timestamp === 'number' &&
            Number.isFinite(v.timestamp) &&
            typeof v.content === 'string'
        )
        .slice(0, 10)
    : undefined;

  const linkedNoteIds = Array.isArray(n.linkedNoteIds)
    ? Array.from(new Set(n.linkedNoteIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)))
    : undefined;

  const color: NoteColor = n.color && VALID_COLORS.has(n.color) ? n.color : 'paper';

  const createdAt =
    typeof n.createdAt === 'number' && Number.isFinite(n.createdAt) && n.createdAt > 0
      ? n.createdAt
      : now;
  const updatedAt =
    typeof n.updatedAt === 'number' && Number.isFinite(n.updatedAt) && n.updatedAt > 0
      ? n.updatedAt
      : createdAt;

  return {
    id: n.id,
    title,
    content,
    tags,
    subjectId: typeof n.subjectId === 'string' && n.subjectId.trim() ? n.subjectId.trim() : undefined,
    chapter: typeof n.chapter === 'string' && n.chapter.trim() ? n.chapter.trim() : undefined,
    topic: typeof n.topic === 'string' && n.topic.trim() ? n.topic.trim() : undefined,
    templateId: typeof n.templateId === 'string' && n.templateId.trim() ? n.templateId.trim() : undefined,
    linkedNoteIds: linkedNoteIds && linkedNoteIds.length > 0 ? linkedNoteIds : undefined,
    folder: typeof n.folder === 'string' && n.folder.trim() ? n.folder.trim() : undefined,
    color,
    pinned: Boolean(n.pinned),
    favorite: Boolean(n.favorite),
    archived: Boolean(n.archived),
    trashedAt: typeof n.trashedAt === 'number' && Number.isFinite(n.trashedAt) ? n.trashedAt : null,
    createdAt,
    updatedAt,
    versions: versions && versions.length > 0 ? versions : undefined,
  };
}

/**
 * Sanitizes and deduplicates notes while preserving every valid existing note ID and content.
 */
export function sanitizeNotes(raw: unknown): Note[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Note[] = [];
  for (const item of raw) {
    const clean = sanitizeNote(item);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    out.push(clean);
  }
  return out;
}

export interface OutgoingLinkInfo {
  label: string;
  targetNote: Note | null;
  status: 'resolved' | 'trashed' | 'missing';
}

/**
 * Resolves all outgoing [[Wiki Links]] and fallback linkedNoteIds, clearly flagging
 * missing or trashed targets so broken links are never hidden silently.
 */
export function extractOutgoingLinks(note: Note, allNotes: Note[]): OutgoingLinkInfo[] {
  const byTitle = new Map<string, Note>();
  const byId = new Map<string, Note>();
  for (const n of allNotes) {
    byId.set(n.id, n);
    const key = n.title.trim().toLowerCase();
    // Prefer non-trashed note if duplicate titles exist
    if (key && (!byTitle.has(key) || (byTitle.get(key)!.trashedAt && !n.trashedAt))) {
      byTitle.set(key, n);
    }
  }

  const seenKeys = new Set<string>();
  const results: OutgoingLinkInfo[] = [];

  for (const label of extractWikiLinks(note.content)) {
    const key = label.trim().toLowerCase();
    if (!key || seenKeys.has(`title:${key}`)) continue;
    seenKeys.add(`title:${key}`);

    const target = byTitle.get(key) ?? null;
    if (!target || target.id === note.id) {
      results.push({ label, targetNote: null, status: 'missing' });
    } else if (target.trashedAt) {
      results.push({ label, targetNote: target, status: 'trashed' });
    } else {
      results.push({ label, targetNote: target, status: 'resolved' });
    }
  }

  // Also include explicit linkedNoteIds whose titles may have been renamed
  if (note.linkedNoteIds) {
    for (const id of note.linkedNoteIds) {
      if (id === note.id) continue;
      const target = byId.get(id);
      if (!target) continue;
      const key = `title:${target.title.trim().toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      results.push({
        label: target.title || 'Untitled note',
        targetNote: target,
        status: target.trashedAt ? 'trashed' : 'resolved',
      });
    }
  }

  return results;
}

/**
 * Returns non-trashed notes that link to `note` via [[Title]] OR linkedNoteIds.
 */
export function getIncomingBacklinks(note: Note, allNotes: Note[]): Note[] {
  const targetTitle = note.title.trim().toLowerCase();
  return allNotes.filter((other) => {
    if (other.id === note.id || other.trashedAt) return false;
    if (other.linkedNoteIds?.includes(note.id)) return true;
    if (!targetTitle) return false;
    return extractWikiLinks(other.content).some((lnk) => lnk.trim().toLowerCase() === targetTitle);
  });
}

/**
 * Syncs linkedNoteIds on a note from its current [[Wiki Links]] so future renames stay traceable.
 */
export function computeLinkedNoteIds(content: string, selfId: string, allNotes: Note[]): string[] {
  const titleToId = new Map<string, string>();
  for (const n of allNotes) {
    if (n.trashedAt || n.id === selfId) continue;
    const key = n.title.trim().toLowerCase();
    if (key && !titleToId.has(key)) titleToId.set(key, n.id);
  }
  const ids = new Set<string>();
  for (const label of extractWikiLinks(content)) {
    const id = titleToId.get(label.trim().toLowerCase());
    if (id) ids.add(id);
  }
  return Array.from(ids);
}

/**
 * Safely rewrites [[oldTitle]] references across other notes when a note is renamed.
 * Returns only the patches needed so callers don't unnecessarily bump unchanged notes.
 */
export function getRenameBacklinkPatches(
  notes: Note[],
  renamedNoteId: string,
  oldTitle: string,
  newTitle: string
): { id: string; content: string; linkedNoteIds: string[] }[] {
  const cleanOld = oldTitle.trim();
  const cleanNew = newTitle.trim();
  if (!cleanOld || !cleanNew || cleanOld.toLowerCase() === cleanNew.toLowerCase()) return [];

  const escaped = cleanOld.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\[\\[${escaped}\\]\\]`, 'gi');
  const patches: { id: string; content: string; linkedNoteIds: string[] }[] = [];

  for (const n of notes) {
    if (n.id === renamedNoteId) continue;
    const updatedContent = n.content.replace(pattern, `[[${cleanNew}]]`);
    const hadLink = updatedContent !== n.content || Boolean(n.linkedNoteIds?.includes(renamedNoteId));
    if (!hadLink) continue;
    const ids = new Set(n.linkedNoteIds ?? []);
    ids.add(renamedNoteId);
    patches.push({ id: n.id, content: updatedContent, linkedNoteIds: Array.from(ids) });
  }
  return patches;
}

export function getUniqueChaptersAndTopics(
  notes: Note[],
  subjectId?: string
): { chapters: string[]; topics: string[] } {
  const chapterSet = new Set<string>();
  const topicSet = new Set<string>();
  for (const n of notes) {
    if (n.trashedAt) continue;
    if (subjectId && subjectId !== 'all' && n.subjectId !== subjectId) continue;
    if (n.chapter && n.chapter.trim()) chapterSet.add(n.chapter.trim());
    if (n.topic && n.topic.trim()) topicSet.add(n.topic.trim());
  }
  return {
    chapters: Array.from(chapterSet).sort((a, b) => a.localeCompare(b)),
    topics: Array.from(topicSet).sort((a, b) => a.localeCompare(b)),
  };
}

export interface FilterNotesOptions {
  search: string;
  subjectFilter: string;
  chapterFilter: string;
  topicFilter: string;
  tagFilter: string;
  folderFilter: NoteFolderFilter;
  smartFilter: NoteSmartFilter;
  sortBy: NoteSortBy;
}

export function filterAndSortNotes(notes: Note[], opts: FilterNotesOptions): Note[] {
  const q = opts.search.trim().toLowerCase();
  return notes
    .filter((n) => {
      if (opts.folderFilter === 'trash') {
        if (!n.trashedAt) return false;
      } else if (opts.folderFilter === 'archive') {
        if (n.trashedAt || !n.archived) return false;
      } else {
        if (n.trashedAt || n.archived) return false;
        if (opts.folderFilter === 'favorites' && !n.favorite) return false;
        if (opts.folderFilter === 'daily' && !n.title.toLowerCase().startsWith('daily note')) return false;
        if (
          opts.folderFilter === 'lectures' &&
          !n.title.toLowerCase().includes('lecture') &&
          !n.title.toLowerCase().includes('class note') &&
          !n.tags.some((t) => t.toLowerCase() === 'lecture')
        ) {
          return false;
        }
      }

      if (opts.smartFilter === 'pinned' && !n.pinned) return false;
      if (opts.smartFilter === 'favorites' && !n.favorite) return false;
      if (opts.smartFilter === 'checklists' && getChecklistStats(n.content).total === 0) return false;
      if (opts.subjectFilter !== 'all' && n.subjectId !== opts.subjectFilter) return false;
      if (opts.chapterFilter !== 'all' && (n.chapter ?? '') !== opts.chapterFilter) return false;
      if (opts.topicFilter !== 'all' && (n.topic ?? '') !== opts.topicFilter) return false;
      if (opts.tagFilter !== 'All' && !n.tags.includes(opts.tagFilter)) return false;

      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (n.chapter ?? '').toLowerCase().includes(q) ||
        (n.topic ?? '').toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (opts.sortBy === 'title') return (a.title || '').localeCompare(b.title || '');
      if (opts.sortBy === 'created') return b.createdAt - a.createdAt;
      return b.updatedAt - a.updatedAt;
    });
}

export interface KnowledgeGraphNode {
  note: Note;
  x: number;
  y: number;
  degree: number;
}

export interface KnowledgeGraphEdge {
  from: number;
  to: number;
}

/**
 * Deterministic, zero-dependency concentric graph layout that sorts connected notes toward
 * the inner ring and scales smoothly for large note collections.
 */
export function buildKnowledgeGraph(
  notes: Note[],
  maxNodes = 80
): { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[]; totalAvailable: number } {
  const active = notes.filter((n) => !n.trashedAt);
  const totalAvailable = active.length;
  const list = maxNodes > 0 ? active.slice(0, maxNodes) : active;

  const titleIndex = new Map<string, number>();
  const idIndex = new Map<string, number>();
  list.forEach((n, idx) => {
    idIndex.set(n.id, idx);
    const key = n.title.trim().toLowerCase();
    if (key && !titleIndex.has(key)) titleIndex.set(key, idx);
  });

  const edgeKeys = new Set<string>();
  const rawEdges: KnowledgeGraphEdge[] = [];
  const degree = new Array<number>(list.length).fill(0);

  list.forEach((n, fromIdx) => {
    const targets = new Set<number>();
    for (const lnk of extractWikiLinks(n.content)) {
      const toIdx = titleIndex.get(lnk.trim().toLowerCase());
      if (typeof toIdx === 'number' && toIdx !== fromIdx) targets.add(toIdx);
    }
    if (n.linkedNoteIds) {
      for (const lid of n.linkedNoteIds) {
        const toIdx = idIndex.get(lid);
        if (typeof toIdx === 'number' && toIdx !== fromIdx) targets.add(toIdx);
      }
    }
    for (const toIdx of targets) {
      const pairKey = fromIdx < toIdx ? `${fromIdx}:${toIdx}` : `${toIdx}:${fromIdx}`;
      if (edgeKeys.has(pairKey)) continue;
      edgeKeys.add(pairKey);
      rawEdges.push({ from: fromIdx, to: toIdx });
      degree[fromIdx] += 1;
      degree[toIdx] += 1;
    }
  });

  // Sort nodes into rings: hub notes near center, isolated notes on outer ring
  const orderedIndices = list
    .map((_, i) => i)
    .sort((a, b) => degree[b] - degree[a] || list[b].updatedAt - list[a].updatedAt);

  const positions = new Array<{ x: number; y: number }>(list.length);
  const total = orderedIndices.length;
  orderedIndices.forEach((origIdx, rank) => {
    const ringCount = total <= 10 ? 1 : total <= 28 ? 2 : 3;
    const ringIdx =
      ringCount === 1
        ? 0
        : rank < Math.ceil(total * 0.28)
          ? 0
          : ringCount === 2 || rank < Math.ceil(total * 0.64)
            ? 1
            : 2;
    const radius = ringCount === 1 ? 0.34 : ringIdx === 0 ? 0.17 : ringIdx === 1 ? 0.31 : 0.43;
    const angle = (rank / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2 + ringIdx * 0.35;
    positions[origIdx] = {
      x: 0.5 + Math.cos(angle) * radius,
      y: 0.5 + Math.sin(angle) * radius,
    };
  });

  const nodes: KnowledgeGraphNode[] = list.map((note, idx) => ({
    note,
    x: positions[idx].x,
    y: positions[idx].y,
    degree: degree[idx],
  }));

  return { nodes, edges: rawEdges, totalAvailable };
}

export function exportNoteAsMarkdown(note: Note, subjectName?: string): string {
  const lines = [
    '---',
    `id: "${note.id}"`,
    `title: "${note.title.replace(/"/g, "'")}"`,
    `tags: [${note.tags.join(', ')}]`,
  ];
  if (subjectName) lines.push(`subject: "${subjectName.replace(/"/g, "'")}"`);
  if (note.chapter) lines.push(`chapter: "${note.chapter.replace(/"/g, "'")}"`);
  if (note.topic) lines.push(`topic: "${note.topic.replace(/"/g, "'")}"`);
  lines.push(`color: ${note.color ?? 'paper'}`);
  lines.push(`updatedAt: ${new Date(note.updatedAt).toISOString()}`);
  lines.push('---', '', note.content);
  return lines.join('\n');
}

export function exportNoteAsText(note: Note, subjectName?: string): string {
  const meta: string[] = [];
  if (subjectName) meta.push(`Subject: ${subjectName}`);
  if (note.chapter) meta.push(`Chapter: ${note.chapter}`);
  if (note.topic) meta.push(`Topic: ${note.topic}`);
  if (note.tags.length > 0) meta.push(`Tags: ${note.tags.join(', ')}`);
  meta.push(`Updated: ${new Date(note.updatedAt).toLocaleString()}`);

  const plainBody = note.content
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/==([^=]+)==/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');

  return `${note.title || 'Untitled note'}\n${'='.repeat(Math.max(12, Math.min(48, (note.title || 'Untitled note').length)))}\n${meta.join('\n')}\n\n${plainBody}\n`;
}

export interface NotesBackupPayload {
  app: 'arthovate-study';
  schemaVersion: 2;
  exportedAt: string;
  notes: Note[];
}

export function exportNotesBackupJson(notes: Note[]): string {
  const payload: NotesBackupPayload = {
    app: 'arthovate-study',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    notes,
  };
  return JSON.stringify(payload, null, 2);
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  incomingNotes: Note[];
  newCount: number;
  conflictCount: number;
  skippedCount: number;
}

export function parseAndValidateNotesBackup(
  rawJson: string,
  existingNotes: Note[]
): BackupValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      valid: false,
      error: 'File is not valid JSON.',
      incomingNotes: [],
      newCount: 0,
      conflictCount: 0,
      skippedCount: 0,
    };
  }

  let rawList: unknown;
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { notes?: unknown }).notes)) {
    rawList = (parsed as { notes: unknown[] }).notes;
  } else {
    return {
      valid: false,
      error: 'JSON file does not contain a valid notes array.',
      incomingNotes: [],
      newCount: 0,
      conflictCount: 0,
      skippedCount: 0,
    };
  }

  const incomingNotes = sanitizeNotes(rawList);
  const skippedCount = Math.max(0, (rawList as unknown[]).length - incomingNotes.length);
  if (incomingNotes.length === 0) {
    return {
      valid: false,
      error: 'No valid notes were found in this backup file.',
      incomingNotes: [],
      newCount: 0,
      conflictCount: 0,
      skippedCount,
    };
  }

  const existingIds = new Set(existingNotes.map((n) => n.id));
  let conflictCount = 0;
  let newCount = 0;
  for (const n of incomingNotes) {
    if (existingIds.has(n.id)) conflictCount += 1;
    else newCount += 1;
  }

  return {
    valid: true,
    incomingNotes,
    newCount,
    conflictCount,
    skippedCount,
  };
}

/**
 * Merges validated backup notes into existing notes according to explicit user mode,
 * never silently overwriting records.
 */
export function mergeNotesBackup(
  existingNotes: Note[],
  incomingNotes: Note[],
  mode: BackupMergeMode,
  makeId: () => string
): { merged: Note[]; added: number; updated: number } {
  const byId = new Map<string, Note>(existingNotes.map((n) => [n.id, n]));
  const result = [...existingNotes];
  let added = 0;
  let updated = 0;

  for (const inc of incomingNotes) {
    if (!byId.has(inc.id)) {
      result.unshift(inc);
      byId.set(inc.id, inc);
      added += 1;
      continue;
    }

    if (mode === 'skip') continue;
    if (mode === 'update') {
      const idx = result.findIndex((n) => n.id === inc.id);
      if (idx >= 0) {
        result[idx] = inc;
        byId.set(inc.id, inc);
        updated += 1;
      }
      continue;
    }
    // mode === 'copy'
    const copyId = makeId();
    const copy: Note = {
      ...inc,
      id: copyId,
      title: `${inc.title || 'Untitled note'} (Imported)`,
      pinned: false,
    };
    result.unshift(copy);
    byId.set(copyId, copy);
    added += 1;
  }

  return { merged: result, added, updated };
}
