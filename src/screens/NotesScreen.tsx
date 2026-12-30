import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Pin,
  Download,
  Trash2,
  LayoutGrid,
  List,
  Network,
  ArrowLeft,
  Calendar,
  History,
  Bold,
  Italic,
  Heading2,
  CheckSquare,
  Link2,
  Quote,
  NotebookPen,
  Check,
  Tag,
  Copy,
  List as ListIcon,
  Code2,
  Star,
  Archive,
  RotateCcw,
  Undo2,
  Redo2,
  Upload,
} from 'lucide-react';
import type { Note, NoteColor, Subject } from '../types';
import {
  downloadTextFile,
  extractWikiLinks,
  formatShortDate,
  getBacklinksForNote,
  getTodayStr,
} from '../utils';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import {
  CurvedHeader,
  EmptyState,
  IconTile,
  PillButton,
  SegmentedPill,
  SoftCard,
} from '../components/ui';

interface NotesScreenProps {
  notes: Note[];
  subjects: Subject[];
  availableTags: string[];
  initialSelectedNoteId?: string | null;
  onClearInitialSelected?: () => void;
  onCreateNote: (title: string, content: string, tag?: string, subjectId?: string) => string;
  onUpdateNote: (id: string, patch: Partial<Note>) => void;
  onDuplicateNote: (note: Note) => string;
  onDeleteNote: (id: string) => void;
}

const NOTE_COLORS: {
  id: NoteColor;
  label: string;
  lightBg: string;
  lightBorder: string;
  darkBg: string;
  darkBorder: string;
  dot: string;
}[] = [
  {
    id: 'paper',
    label: 'Paper',
    lightBg: 'var(--surface)',
    lightBorder: 'var(--border)',
    darkBg: 'var(--surface)',
    darkBorder: 'var(--border)',
    dot: '#D8D6CF',
  },
  {
    id: 'lavender',
    label: 'Lavender',
    lightBg: '#F1EEFC',
    lightBorder: '#DDD6F7',
    darkBg: '#24213A',
    darkBorder: '#3C3661',
    dot: '#8E7CE6',
  },
  {
    id: 'mint',
    label: 'Mint',
    lightBg: '#E7F5EF',
    lightBorder: '#C7E7D9',
    darkBg: '#162B25',
    darkBorder: '#284C42',
    dot: '#2D9B74',
  },
  {
    id: 'rose',
    label: 'Rose',
    lightBg: '#FCEBF0',
    lightBorder: '#F3CCD8',
    darkBg: '#321E28',
    darkBorder: '#573345',
    dot: '#CC5B7B',
  },
  {
    id: 'amber',
    label: 'Amber',
    lightBg: '#FDF3E3',
    lightBorder: '#F3DDB7',
    darkBg: '#302618',
    darkBorder: '#544329',
    dot: '#D48A2D',
  },
  {
    id: 'sky',
    label: 'Sky',
    lightBg: '#EAF3FB',
    lightBorder: '#C6DEF2',
    darkBg: '#182738',
    darkBorder: '#2D4663',
    dot: '#3B82C4',
  },
];

function getNoteColorMeta(color?: NoteColor) {
  return NOTE_COLORS.find((c) => c.id === color) ?? NOTE_COLORS[0];
}

function getChecklistStats(content: string): { done: number; total: number } {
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

function useIsDark(): boolean {
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );
  useEffect(() => {
    const obs = new MutationObserver(() => {
      setDark(document.documentElement.classList.contains('dark'));
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

export function NotesScreen({
  notes,
  subjects,
  availableTags,
  initialSelectedNoteId,
  onClearInitialSelected,
  onCreateNote,
  onUpdateNote,
  onDuplicateNote,
  onDeleteNote,
}: NotesScreenProps) {
  const isDark = useIsDark();
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('All');
  const [folderFilter, setFolderFilter] = useState<'all' | 'favorites' | 'daily' | 'lectures' | 'archive' | 'trash'>('all');
  const [smartFilter, setSmartFilter] = useState<'all' | 'pinned' | 'checklists'>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'title'>('updated');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'graph'>('grid');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit');
  const [showHistory, setShowHistory] = useState(false);
  const [showFindInNote, setShowFindInNote] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [undoStack, setUndoStack] = useState<Record<string, string[]>>({});
  const [redoStack, setRedoStack] = useState<Record<string, string[]>>({});
  const [newTagInput, setNewTagInput] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [hoveredGraphIdx, setHoveredGraphIdx] = useState<number | null>(null);
  const [wikiQuery, setWikiQuery] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialSelectedNoteId) {
      setSelectedId(initialSelectedNoteId);
      setViewMode((m) => (m === 'graph' ? 'grid' : m));
      onClearInitialSelected?.();
    }
  }, [initialSelectedNoteId, onClearInitialSelected]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? null,
    [notes, selectedId]
  );

  const backlinks = useMemo(
    () => (selectedNote ? getBacklinksForNote(selectedNote, notes) : []),
    [selectedNote, notes]
  );

  const filterTags = useMemo(() => {
    const set = new Set<string>(availableTags);
    notes.forEach((n) => n.tags.forEach((t) => set.add(t)));
    return ['All', ...Array.from(set)];
  }, [notes, availableTags]);

  const folderCounts = useMemo(() => {
    const active = notes.filter((n) => !n.trashedAt && !n.archived);
    return {
      all: active.length,
      favorites: active.filter((n) => Boolean(n.favorite)).length,
      daily: active.filter((n) => n.title.toLowerCase().startsWith('daily note')).length,
      lectures: active.filter(
        (n) => n.title.toLowerCase().includes('lecture') || n.tags.some((t) => t.toLowerCase() === 'lecture')
      ).length,
      archive: notes.filter((n) => !n.trashedAt && Boolean(n.archived)).length,
      trash: notes.filter((n) => Boolean(n.trashedAt)).length,
    };
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (folderFilter === 'trash') {
          if (!n.trashedAt) return false;
        } else if (folderFilter === 'archive') {
          if (n.trashedAt || !n.archived) return false;
        } else {
          if (n.trashedAt || n.archived) return false;
          if (folderFilter === 'favorites' && !n.favorite) return false;
          if (folderFilter === 'daily' && !n.title.toLowerCase().startsWith('daily note')) return false;
          if (
            folderFilter === 'lectures' &&
            !n.title.toLowerCase().includes('lecture') &&
            !n.tags.some((t) => t.toLowerCase() === 'lecture')
          ) {
            return false;
          }
        }
        if (smartFilter === 'pinned' && !n.pinned) return false;
        if (smartFilter === 'checklists' && getChecklistStats(n.content).total === 0) return false;
        if (subjectFilter !== 'all' && n.subjectId !== subjectFilter) return false;
        if (tagFilter !== 'All' && !n.tags.includes(tagFilter)) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '');
        if (sortBy === 'created') return b.createdAt - a.createdAt;
        return b.updatedAt - a.updatedAt;
      });
  }, [notes, search, subjectFilter, tagFilter, folderFilter, smartFilter, sortBy]);

  const wikiSuggestions = useMemo(() => {
    if (wikiQuery === null || !selectedNote) return [];
    const needle = wikiQuery.toLowerCase();
    return notes
      .filter(
        (n) =>
          !n.trashedAt &&
          n.id !== selectedNote.id &&
          n.title.trim().toLowerCase().includes(needle)
      )
      .slice(0, 5);
  }, [wikiQuery, notes, selectedNote]);

  const relatedNotes = useMemo(() => {
    if (!selectedNote) return [];
    const myTags = new Set(selectedNote.tags.map((t) => t.toLowerCase()));
    const myLinks = new Set(extractWikiLinks(selectedNote.content).map((l) => l.toLowerCase()));
    return notes
      .filter((n) => !n.trashedAt && n.id !== selectedNote.id)
      .map((n) => {
        let score = 0;
        if (selectedNote.subjectId && n.subjectId === selectedNote.subjectId) score += 2;
        for (const t of n.tags) if (myTags.has(t.toLowerCase())) score += 2;
        if (myLinks.has(n.title.trim().toLowerCase())) score += 4;
        return { note: n, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((x) => x.note);
  }, [selectedNote, notes]);

  const findMatchCount = useMemo(() => {
    if (!selectedNote || !findQuery.trim()) return 0;
    const escaped = findQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = selectedNote.content.match(new RegExp(escaped, 'gi'));
    return matches ? matches.length : 0;
  }, [selectedNote, findQuery]);

  const pinnedCount = useMemo(() => notes.filter((n) => !n.trashedAt && n.pinned).length, [notes]);

  const graphData = useMemo(() => {
    const list = notes.slice(0, 28);
    const titleIndex = new Map<string, number>();
    list.forEach((n, idx) => titleIndex.set(n.title.trim().toLowerCase(), idx));

    const nodes = list.map((n, idx) => {
      const angle = (idx / Math.max(1, list.length)) * Math.PI * 2 - Math.PI / 2;
      const ring = list.length > 8 && idx % 2 === 1 ? 0.22 : 0.36;
      return {
        note: n,
        x: 0.5 + Math.cos(angle) * ring,
        y: 0.5 + Math.sin(angle) * ring,
      };
    });

    const edges: { from: number; to: number }[] = [];
    list.forEach((n, fromIdx) => {
      const links = extractWikiLinks(n.content);
      for (const lnk of links) {
        const toIdx = titleIndex.get(lnk.toLowerCase());
        if (typeof toIdx === 'number' && toIdx !== fromIdx) {
          edges.push({ from: fromIdx, to: toIdx });
        }
      }
    });
    return { nodes, edges };
  }, [notes]);

  const handleFieldUpdate = (id: string, patch: Partial<Note>, skipHistory = false) => {
    const existing = notes.find((n) => n.id === id);
    let versions = existing?.versions;
    if (existing && typeof patch.content === 'string') {
      if (!skipHistory && patch.content !== existing.content) {
        setUndoStack((prev) => ({
          ...prev,
          [id]: [...(prev[id] ?? []).slice(-29), existing.content],
        }));
        setRedoStack((prev) => ({ ...prev, [id]: [] }));
      }
      const lastSnap = versions?.[0];
      if (
        !lastSnap ||
        (Date.now() - lastSnap.timestamp > 60000 &&
          Math.abs(patch.content.length - lastSnap.content.length) > 20)
      ) {
        versions = [{ timestamp: Date.now(), content: existing.content }, ...(versions ?? [])].slice(0, 6);
      }
    }
    onUpdateNote(id, { ...patch, updatedAt: Date.now(), versions });
    setSavedNotice('Saving...');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setSavedNotice(`Saved ${now}`);
    }, 300);
  };

  const handleEditorUndo = () => {
    if (!selectedNote) return;
    const stack = undoStack[selectedNote.id] ?? [];
    if (stack.length === 0) return;
    const prevContent = stack[stack.length - 1];
    setUndoStack((prev) => ({ ...prev, [selectedNote.id]: stack.slice(0, -1) }));
    setRedoStack((prev) => ({
      ...prev,
      [selectedNote.id]: [...(prev[selectedNote.id] ?? []), selectedNote.content],
    }));
    handleFieldUpdate(selectedNote.id, { content: prevContent }, true);
  };

  const handleEditorRedo = () => {
    if (!selectedNote) return;
    const stack = redoStack[selectedNote.id] ?? [];
    if (stack.length === 0) return;
    const nextContent = stack[stack.length - 1];
    setRedoStack((prev) => ({ ...prev, [selectedNote.id]: stack.slice(0, -1) }));
    setUndoStack((prev) => ({
      ...prev,
      [selectedNote.id]: [...(prev[selectedNote.id] ?? []), selectedNote.content],
    }));
    handleFieldUpdate(selectedNote.id, { content: nextContent }, true);
  };

  const handleImportMarkdown = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const baseTitle = file.name.replace(/\.(md|markdown|txt)$/i, '').replace(/[-_]+/g, ' ').trim() || 'Imported note';
      const cleaned = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n+/, '');
      const id = onCreateNote(baseTitle, cleaned, availableTags[0], subjects[0]?.id);
      setFolderFilter('all');
      setSelectedId(id);
      setEditorMode('edit');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleEmptyTrash = () => {
    notes.filter((n) => Boolean(n.trashedAt)).forEach((n) => onDeleteNote(n.id));
    setSelectedId(null);
  };

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleCreate = () => {
    const id = onCreateNote(
      'Untitled note',
      '',
      tagFilter !== 'All' ? tagFilter : availableTags[0],
      subjectFilter !== 'all' ? subjectFilter : subjects[0]?.id
    );
    setSelectedId(id);
    setEditorMode('edit');
    setSavedNotice('');
    if (viewMode === 'graph') setViewMode('grid');
  };

  const handleOpenDailyNote = () => {
    const title = `Daily Note — ${getTodayStr()}`;
    const existing = notes.find((n) => n.title === title);
    if (existing) {
      setSelectedId(existing.id);
    } else {
      const template = `## Focus intentions\n- [ ] Review key topics\n- [ ] Complete main study block\n\n## Key takeaways\n\n## Next steps\n`;
      const id = onCreateNote(title, template, 'Study', subjects[0]?.id);
      setSelectedId(id);
    }
    setEditorMode('edit');
    if (viewMode === 'graph') setViewMode('grid');
  };

  const handleWikiLinkClick = (targetTitle: string) => {
    const match = notes.find((n) => n.title.trim().toLowerCase() === targetTitle.toLowerCase());
    if (match) {
      setSelectedId(match.id);
    } else {
      const id = onCreateNote(targetTitle, '', availableTags[0], subjects[0]?.id);
      setSelectedId(id);
      setEditorMode('edit');
    }
  };

  const insertSnippet = (before: string, after = '') => {
    if (!selectedNote || !textareaRef.current) return;
    const el = textareaRef.current;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const current = selectedNote.content;
    const selected = current.slice(start, end);
    const updated = current.slice(0, start) + before + selected + after + current.slice(end);
    handleFieldUpdate(selectedNote.id, { content: updated });
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleToggleChecklistLine = (lineIndex: number) => {
    if (!selectedNote) return;
    const lines = selectedNote.content.split('\n');
    const line = lines[lineIndex];
    if (!line) return;
    if (line.includes('- [ ] ')) lines[lineIndex] = line.replace('- [ ] ', '- [x] ');
    else if (line.includes('- [x] ') || line.includes('- [X] ')) {
      lines[lineIndex] = line.replace(/- \[[xX]\] /, '- [ ] ');
    }
    handleFieldUpdate(selectedNote.id, { content: lines.join('\n') });
  };

  const handleAddTagToNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNote) return;
    const cleaned = newTagInput.trim();
    if (!cleaned || selectedNote.tags.includes(cleaned)) {
      setNewTagInput('');
      return;
    }
    handleFieldUpdate(selectedNote.id, { tags: [...selectedNote.tags, cleaned] });
    setNewTagInput('');
  };

  const handleExport = (note: Note) => {
    const safeName =
      note.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'taara-note';
    const frontmatter = `---\ntitle: "${note.title.replace(/"/g, "'")}"\ntags: [${note.tags.join(', ')}]\ncolor: ${note.color ?? 'paper'}\n---\n\n`;
    downloadTextFile(`${safeName}.md`, frontmatter + note.content, 'text/markdown;charset=utf-8');
  };

  const handleCreateTemplate = (kind: 'lecture' | 'checklist' | 'review') => {
    const templates = {
      lecture: {
        title: 'Lecture notes',
        content: '## Key concepts\n- \n\n## Examples\n\n## Questions to review\n- [ ] ',
        tag: 'Study',
      },
      checklist: {
        title: 'Study checklist',
        content: '## Must finish\n- [ ] Read summary\n- [ ] Solve practice questions\n- [ ] Recap key formulas\n',
        tag: 'Study',
      },
      review: {
        title: 'Exam review sheet',
        content: '## High-yield topics\n- \n\n## Mistakes to avoid\n> \n\n## Linked notes\n',
        tag: 'Revision',
      },
    };
    const t = templates[kind];
    const id = onCreateNote(t.title, t.content, t.tag, subjectFilter !== 'all' ? subjectFilter : subjects[0]?.id);
    setSelectedId(id);
    setEditorMode('edit');
    setSavedNotice('');
    if (viewMode === 'graph') setViewMode('grid');
  };

  const handleClearChecked = () => {
    if (!selectedNote) return;
    const next = selectedNote.content
      .split('\n')
      .filter((line) => !/^\s*-\s\[[xX]\]\s/.test(line))
      .join('\n');
    handleFieldUpdate(selectedNote.id, { content: next });
  };

  const handleContentChange = (val: string, cursorPos: number) => {
    if (!selectedNote) return;
    handleFieldUpdate(selectedNote.id, { content: val });
    const beforeCursor = val.slice(0, cursorPos);
    const match = /\[\[([^\[\]\n]{0,40})$/.exec(beforeCursor);
    setWikiQuery(match ? match[1] : null);
  };

  const applyWikiSuggestion = (targetTitle: string) => {
    if (!selectedNote || !textareaRef.current) return;
    const el = textareaRef.current;
    const cursor = el.selectionStart;
    const before = selectedNote.content.slice(0, cursor);
    const after = selectedNote.content.slice(cursor);
    const replacedBefore = before.replace(/\[\[([^\[\]\n]{0,40})$/, `[[${targetTitle}]]`);
    const nextContent = replacedBefore + after;
    handleFieldUpdate(selectedNote.id, { content: nextContent });
    setWikiQuery(null);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(replacedBefore.length, replacedBefore.length);
    });
  };

  const selectedColorMeta = getNoteColorMeta(selectedNote?.color);
  const selectedChecklist = selectedNote ? getChecklistStats(selectedNote.content) : { done: 0, total: 0 };
  const selectedWordCount = selectedNote
    ? selectedNote.content.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const selectedReadMin = Math.max(1, Math.ceil(selectedWordCount / 200));

  return (
    <CurvedHeader
      tone="rose"
      title="Notes"
      subtitle={`${notes.length} ${notes.length === 1 ? 'note' : 'notes'}${pinnedCount > 0 ? ` · ${pinnedCount} pinned` : ''} · saved offline on this device`}
      actions={
        <>
          <input
            ref={importInputRef}
            type="file"
            accept=".md,.markdown,.txt"
            className="hidden"
            onChange={handleImportMarkdown}
          />
          <PillButton tone="rose" variant="soft" onClick={() => importInputRef.current?.click()}>
            <Upload size={15} />
            Import .md
          </PillButton>
          <PillButton tone="rose" variant="soft" onClick={handleOpenDailyNote}>
            <Calendar size={16} />
            Daily note
          </PillButton>
          <PillButton tone="rose" onClick={handleCreate}>
            <Plus size={17} strokeWidth={2.5} />
            New note
          </PillButton>
        </>
      }
    >
      {/* Folders strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'all', label: 'All', count: folderCounts.all },
            { id: 'favorites', label: 'Favorites', count: folderCounts.favorites },
            { id: 'daily', label: 'Daily', count: folderCounts.daily },
            { id: 'lectures', label: 'Lectures', count: folderCounts.lectures },
            { id: 'archive', label: 'Archive', count: folderCounts.archive },
            { id: 'trash', label: 'Trash', count: folderCounts.trash },
          ] as const
        ).map((f) => {
          const active = folderFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFolderFilter(f.id);
                setSelectedId(null);
              }}
              className="focus-ring min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer inline-flex items-center gap-1.5"
              style={{
                backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                color: active ? 'var(--on-primary)' : 'var(--text-secondary)',
                border: active ? '1px solid transparent' : '1px solid var(--border)',
              }}
            >
              <span>{f.label}</span>
              <span className="tabular-nums opacity-75">{f.count}</span>
            </button>
          );
        })}
        {folderFilter === 'trash' && folderCounts.trash > 0 && (
          <button
            type="button"
            onClick={handleEmptyTrash}
            className="focus-ring ml-auto min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            style={{ backgroundColor: 'var(--error-soft)', color: 'var(--error)' }}
          >
            Empty trash
          </button>
        )}
      </div>
      {/* Search, Subject filter & View switcher */}
      <div className="flex flex-col md:flex-row gap-3 md:items-center">
        <div className="relative flex-1">
          <Search
            size={17}
            className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-secondary)' }}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles, content, or tags..."
            className="focus-ring w-full min-h-[46px] pl-11 pr-4 rounded-[16px] text-sm border border-[var(--border)]"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
          />
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="Filter by subject"
          className="focus-ring min-h-[46px] px-4 rounded-[16px] text-sm font-medium border border-[var(--border)] cursor-pointer"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          <option value="all">All subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'updated' | 'created' | 'title')}
          aria-label="Sort notes"
          className="focus-ring min-h-[46px] px-4 rounded-[16px] text-sm font-medium border border-[var(--border)] cursor-pointer"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          <option value="updated">Recently updated</option>
          <option value="created">Newest created</option>
          <option value="title">Title A–Z</option>
        </select>

        <SegmentedPill
          tone="rose"
          value={viewMode}
          onChange={setViewMode}
          options={[
            { id: 'grid', label: 'Grid', icon: LayoutGrid },
            { id: 'list', label: 'List', icon: List },
            { id: 'graph', label: 'Graph', icon: Network },
          ]}
        />
      </div>

      {/* Smart & Tag filters */}
      {viewMode !== 'graph' && (
        <div className="flex gap-2 overflow-x-auto pb-1 items-center">
          {(
            [
              { id: 'all', label: 'All notes' },
              { id: 'pinned', label: 'Pinned' },
              { id: 'checklists', label: 'Checklists' },
            ] as const
          ).map((item) => {
            const active = smartFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSmartFilter(item.id)}
                className="focus-ring min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--notes-tint)' : 'var(--surface)',
                  color: active ? 'var(--notes)' : 'var(--text-secondary)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                {item.label}
              </button>
            );
          })}
          <span className="h-5 w-px bg-[var(--border)] shrink-0 mx-1" aria-hidden="true" />
          {filterTags.map((tg) => {
            const active = tagFilter === tg;
            return (
              <button
                key={tg}
                type="button"
                onClick={() => setTagFilter(tg)}
                className="focus-ring min-h-[36px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--notes)' : 'var(--surface)',
                  color: active ? '#FFFFFF' : 'var(--text-secondary)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                {tg}
              </button>
            );
          })}
        </div>
      )}

      {viewMode === 'graph' ? (
        <SoftCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <IconTile icon={Network} tone="rose" size="sm" />
              <div>
                <h2 className="font-display text-lg font-bold">Knowledge graph</h2>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Connect notes with <code className="font-mono">[[Note Title]]</code> inside any note. Tap a node to open it.
                </p>
              </div>
            </div>
            <span
              className="text-xs font-semibold px-3 py-1.5 rounded-full tabular-nums"
              style={{ backgroundColor: 'var(--notes-tint)', color: 'var(--notes)' }}
            >
              {graphData.nodes.length} notes · {graphData.edges.length} links
            </span>
          </div>

          {notes.length === 0 ? (
            <EmptyState
              tone="rose"
              icon={Network}
              title="Your knowledge graph is empty"
              description="Create two notes and link them with [[Title]] to see connections bloom here."
              actionLabel="Create first note"
              onAction={handleCreate}
            />
          ) : (
            <div
              className="rounded-[22px] overflow-hidden border border-[var(--border)]"
              style={{
                background: isDark
                  ? 'radial-gradient(circle at 50% 40%, #24213A 0%, #10121C 100%)'
                  : 'radial-gradient(circle at 50% 40%, #FDF2F5 0%, #F4F2FA 100%)',
              }}
            >
              <svg viewBox="0 0 640 420" className="w-full h-[360px] sm:h-[460px]">
                {graphData.edges.map((e, i) => {
                  const a = graphData.nodes[e.from];
                  const b = graphData.nodes[e.to];
                  const connected =
                    hoveredGraphIdx === null || hoveredGraphIdx === e.from || hoveredGraphIdx === e.to;
                  return (
                    <line
                      key={i}
                      x1={a.x * 640}
                      y1={a.y * 420}
                      x2={b.x * 640}
                      y2={b.y * 420}
                      stroke={isDark ? 'rgba(244, 155, 180, 0.7)' : 'rgba(162, 59, 85, 0.58)'}
                      strokeWidth={hoveredGraphIdx !== null && connected ? '3' : '2'}
                      strokeDasharray="4 3"
                      opacity={connected ? 1 : 0.14}
                      style={{ transition: 'opacity 160ms ease' }}
                    />
                  );
                })}
                {graphData.nodes.map((node, idx) => {
                  const cx = node.x * 640;
                  const cy = node.y * 420;
                  const cMeta = getNoteColorMeta(node.note.color);
                  const dotColor = node.note.color && node.note.color !== 'paper'
                    ? cMeta.dot
                    : (node.note.subjectId ? subjectMap.get(node.note.subjectId)?.accentColor : undefined) ?? '#A23B55';
                  const isNeighbor =
                    hoveredGraphIdx === null ||
                    hoveredGraphIdx === idx ||
                    graphData.edges.some(
                      (e) =>
                        (e.from === hoveredGraphIdx && e.to === idx) ||
                        (e.to === hoveredGraphIdx && e.from === idx)
                    );
                  return (
                    <g
                      key={node.note.id}
                      onMouseEnter={() => setHoveredGraphIdx(idx)}
                      onMouseLeave={() => setHoveredGraphIdx(null)}
                      onClick={() => {
                        setSelectedId(node.note.id);
                        setViewMode('grid');
                      }}
                      opacity={isNeighbor ? 1 : 0.22}
                      style={{ transition: 'opacity 160ms ease' }}
                      className="cursor-pointer"
                    >
                      <circle cx={cx} cy={cy} r={hoveredGraphIdx === idx ? 26 : 20} fill={dotColor} opacity="0.18" />
                      <circle cx={cx} cy={cy} r="8.5" fill={dotColor} stroke="var(--surface)" strokeWidth="2.5" />
                      <text
                        x={cx}
                        y={cy + 25}
                        textAnchor="middle"
                        fill={isDark ? '#ECEDF5' : '#1E2030'}
                        fontSize="11.5"
                        fontWeight="600"
                        fontFamily="DM Sans, sans-serif"
                      >
                        {(node.note.title || 'Untitled').slice(0, 20)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </SoftCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Note cards list / sticky grid */}
          <div className={`lg:col-span-5 ${selectedNote ? 'hidden lg:block' : 'block'}`}>
            {filteredNotes.length === 0 ? (
              <EmptyState
                tone="rose"
                icon={NotebookPen}
                title="No notes match yet"
                description="Capture lecture ideas, checklists, or a calm daily reflection — everything stays offline."
                actionLabel="Create note"
                onAction={handleCreate}
              />
            ) : (
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3.5'
                    : 'space-y-3'
                }
              >
                {filteredNotes.map((note) => {
                  const active = selectedId === note.id;
                  const subj = note.subjectId ? subjectMap.get(note.subjectId) : undefined;
                  const colorMeta = getNoteColorMeta(note.color);
                  const checklist = getChecklistStats(note.content);
                  const checklistPct = checklist.total > 0 ? Math.round((checklist.done / checklist.total) * 100) : 0;
                  const snippet = note.content
                    .replace(/^\s*-\s\[[ xX]\]\s*/gm, '• ')
                    .replace(/[#>*`\[\]]/g, '')
                    .trim()
                    .slice(0, 100);

                  return (
                    <div
                      key={note.id}
                      onClick={() => {
                        setSelectedId(note.id);
                        setShowHistory(false);
                        setSavedNotice('');
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(note.id);
                          setShowHistory(false);
                          setSavedNotice('');
                        }
                      }}
                      className="focus-ring w-full text-left p-4 rounded-[22px] border transition-all duration-150 hover:scale-[1.01] cursor-pointer flex flex-col justify-between gap-3"
                      style={{
                        backgroundColor: isDark ? colorMeta.darkBg : colorMeta.lightBg,
                        borderColor: active ? 'var(--notes)' : isDark ? colorMeta.darkBorder : colorMeta.lightBorder,
                        boxShadow: active
                          ? '0 0 0 2px var(--notes), var(--shadow-card)'
                          : 'var(--shadow-card)',
                      }}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3
                            className="font-display font-bold text-[15px] leading-snug line-clamp-2"
                            style={{ color: 'var(--text-main)' }}
                          >
                            {note.title || 'Untitled note'}
                          </h3>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleFieldUpdate(note.id, { pinned: !note.pinned });
                            }}
                            aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                            className="focus-ring w-8 h-8 -mr-1 -mt-1 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
                            style={{ color: note.pinned ? 'var(--notes)' : 'var(--text-secondary)' }}
                          >
                            <Pin size={15} fill={note.pinned ? 'currentColor' : 'none'} />
                          </button>
                        </div>

                        <p
                          className="text-[13px] line-clamp-3 leading-relaxed"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {snippet || 'Empty note — tap to write'}
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        {checklist.total > 0 && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                              <span className="inline-flex items-center gap-1" style={{ color: 'var(--habits)' }}>
                                <Check size={12} strokeWidth={3} />
                                {checklist.done}/{checklist.total} done
                              </span>
                              <span style={{ color: 'var(--text-secondary)' }}>{checklistPct}%</span>
                            </div>
                            <div
                              className="h-1.5 rounded-full overflow-hidden"
                              style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' }}
                            >
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{ width: `${checklistPct}%`, backgroundColor: 'var(--habits)' }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 text-[11px] font-medium flex-wrap">
                          <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                            {[...note.tags.slice(0, 2), subj?.name].filter(Boolean).join(' · ') || 'Note'}
                          </span>
                          <span className="tabular-nums shrink-0" style={{ color: 'var(--text-secondary)' }}>
                            {formatShortDate(new Date(note.updatedAt).toISOString().slice(0, 10))}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Editor pane */}
          <div className={`lg:col-span-7 ${selectedNote ? 'block' : 'hidden lg:block'}`}>
            {selectedNote ? (
              <section
                className="rounded-[24px] p-5 sm:p-6 space-y-4 border transition-colors"
                style={{
                  backgroundColor: isDark ? selectedColorMeta.darkBg : selectedColorMeta.lightBg,
                  borderColor: isDark ? selectedColorMeta.darkBorder : selectedColorMeta.lightBorder,
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                {/* Toolbar top */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)] flex-wrap">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      aria-label="Back to notes"
                      className="focus-ring lg:hidden w-9 h-9 -ml-1.5 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <ArrowLeft size={18} />
                    </button>

                    <SegmentedPill
                      tone="rose"
                      value={editorMode}
                      onChange={setEditorMode}
                      options={[
                        { id: 'edit', label: 'Edit' },
                        { id: 'preview', label: 'Preview' },
                      ]}
                    />

                    {savedNotice && (
                      <span className="text-xs font-medium hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>
                        {savedNotice}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {editorMode === 'edit' && (
                      <>
                        <button
                          type="button"
                          onClick={handleEditorUndo}
                          disabled={(undoStack[selectedNote.id]?.length ?? 0) === 0}
                          aria-label="Undo edit"
                          title="Undo"
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Undo2 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={handleEditorRedo}
                          disabled={(redoStack[selectedNote.id]?.length ?? 0) === 0}
                          aria-label="Redo edit"
                          title="Redo"
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Redo2 size={15} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowFindInNote((v) => !v)}
                      aria-label="Find in note"
                      title="Find in note"
                      className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: showFindInNote ? 'var(--primary)' : 'var(--text-secondary)' }}
                    >
                      <Search size={15} />
                    </button>
                    {selectedNote.versions && selectedNote.versions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowHistory((s) => !s)}
                        aria-label="Version history"
                        className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: showHistory ? 'var(--notes)' : 'var(--text-secondary)' }}
                      >
                        <History size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleFieldUpdate(selectedNote.id, { favorite: !selectedNote.favorite })}
                      aria-label={selectedNote.favorite ? 'Remove favorite' : 'Favorite note'}
                      title={selectedNote.favorite ? 'Favorited' : 'Add to Favorites'}
                      className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: selectedNote.favorite ? 'var(--accent)' : 'var(--text-secondary)' }}
                    >
                      <Star size={15} fill={selectedNote.favorite ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFieldUpdate(selectedNote.id, { pinned: !selectedNote.pinned })}
                      aria-label={selectedNote.pinned ? 'Unpin' : 'Pin'}
                      className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{
                        color: selectedNote.pinned ? 'var(--notes)' : 'var(--text-secondary)',
                        backgroundColor: selectedNote.pinned ? 'var(--notes-tint)' : 'transparent',
                      }}
                    >
                      <Pin size={15} fill={selectedNote.pinned ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const newId = onDuplicateNote(selectedNote);
                        setSelectedId(newId);
                      }}
                      aria-label="Duplicate note"
                      title="Duplicate note"
                      className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Copy size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport(selectedNote)}
                      aria-label="Export Markdown"
                      title="Export Markdown (.md)"
                      className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Download size={15} />
                    </button>
                    {selectedNote.trashedAt ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateNote(selectedNote.id, { trashedAt: null });
                            setFolderFilter('all');
                          }}
                          aria-label="Restore note"
                          title="Restore from trash"
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--primary-tint)] cursor-pointer"
                          style={{ color: 'var(--primary)' }}
                        >
                          <RotateCcw size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteNote(selectedNote.id);
                            setSelectedId(null);
                          }}
                          aria-label="Delete permanently"
                          title="Delete permanently"
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                          style={{ color: 'var(--error)' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateNote(selectedNote.id, { archived: !selectedNote.archived });
                            setSelectedId(null);
                          }}
                          aria-label={selectedNote.archived ? 'Unarchive note' : 'Archive note'}
                          title={selectedNote.archived ? 'Unarchive' : 'Archive'}
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Archive size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateNote(selectedNote.id, { trashedAt: Date.now(), pinned: false });
                            setSelectedId(null);
                          }}
                          aria-label="Move note to trash"
                          title="Move to trash"
                          className="focus-ring w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                          style={{ color: 'var(--error)' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {showFindInNote && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                    <Search size={14} style={{ color: 'var(--text-secondary)' }} />
                    <input
                      type="text"
                      value={findQuery}
                      onChange={(e) => setFindQuery(e.target.value)}
                      placeholder="Find in this note…"
                      aria-label="Find text in note"
                      className="flex-1 bg-transparent text-xs text-[var(--text-main)] focus:outline-none"
                    />
                    {findQuery.trim() && (
                      <span className="text-[11px] font-semibold tabular-nums" style={{ color: findMatchCount > 0 ? 'var(--primary)' : 'var(--text-secondary)' }}>
                        {findMatchCount} {findMatchCount === 1 ? 'match' : 'matches'}
                      </span>
                    )}
                  </div>
                )}

                {/* Color swatches + subject */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5" role="group" aria-label="Note color">
                    {NOTE_COLORS.map((c) => {
                      const active = (selectedNote.color ?? 'paper') === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleFieldUpdate(selectedNote.id, { color: c.id })}
                          aria-label={`${c.label} color`}
                          title={c.label}
                          className="focus-ring w-7 h-7 rounded-full flex items-center justify-center transition-transform active:scale-90 border-2"
                          style={{
                            backgroundColor: isDark ? c.darkBg : c.lightBg,
                            borderColor: active ? c.dot : isDark ? c.darkBorder : c.lightBorder,
                          }}
                        >
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.dot }} />
                        </button>
                      );
                    })}
                  </div>

                  <select
                    value={selectedNote.subjectId ?? ''}
                    onChange={(e) =>
                      handleFieldUpdate(selectedNote.id, { subjectId: e.target.value || undefined })
                    }
                    aria-label="Note subject"
                    className="focus-ring min-h-[34px] px-3 rounded-full text-xs font-semibold border border-[var(--border)]"
                    style={{ backgroundColor: 'var(--surface)' }}
                  >
                    <option value="">No subject</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {showHistory && selectedNote.versions && (
                  <div
                    className="p-3.5 rounded-[16px] space-y-2 border border-[var(--border)]"
                    style={{ backgroundColor: 'var(--surface)' }}
                  >
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Saved snapshots
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedNote.versions.map((v, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            handleFieldUpdate(selectedNote.id, { content: v.content });
                            setShowHistory(false);
                          }}
                          className="focus-ring px-3 py-1.5 rounded-full text-xs font-medium tabular-nums border border-[var(--border)] hover:bg-[var(--surface-raised)]"
                        >
                          Restore{' '}
                          {new Date(v.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={selectedNote.title}
                  onChange={(e) => handleFieldUpdate(selectedNote.id, { title: e.target.value })}
                  placeholder="Note title"
                  className="focus-ring w-full font-display text-2xl font-bold bg-transparent px-1 py-1 rounded-lg"
                />

                {/* Tags editor */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Tag size={14} style={{ color: 'var(--text-secondary)' }} />
                  {selectedNote.tags.map((tg) => (
                    <button
                      key={tg}
                      type="button"
                      onClick={() =>
                        handleFieldUpdate(selectedNote.id, {
                          tags: selectedNote.tags.filter((x) => x !== tg),
                        })
                      }
                      title="Click to remove tag"
                      className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[var(--border)]"
                      style={{ backgroundColor: 'var(--surface)' }}
                    >
                      {tg} ×
                    </button>
                  ))}
                  <form onSubmit={handleAddTagToNote} className="inline-flex">
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      placeholder="+ tag"
                      aria-label="Add tag"
                      className="focus-ring w-20 px-2.5 py-1 rounded-full text-[11px] bg-transparent border border-dashed border-[var(--border-strong)]"
                    />
                  </form>
                </div>

                {/* Inline checklist summary bar inside editor */}
                {selectedChecklist.total > 0 && (
                  <div
                    className="p-3 rounded-[16px] space-y-1.5"
                    style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.65)' }}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold tabular-nums gap-2">
                      <span style={{ color: 'var(--habits)' }}>
                        Checklist progress · {selectedChecklist.done} of {selectedChecklist.total}
                      </span>
                      <div className="flex items-center gap-3">
                        {selectedChecklist.done > 0 && (
                          <button
                            type="button"
                            onClick={handleClearChecked}
                            className="focus-ring text-[11px] font-semibold hover:underline cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            Clear checked
                          </button>
                        )}
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {Math.round((selectedChecklist.done / selectedChecklist.total) * 100)}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.round((selectedChecklist.done / selectedChecklist.total) * 100)}%`,
                          backgroundColor: 'var(--habits)',
                        }}
                      />
                    </div>
                  </div>
                )}

                {editorMode === 'edit' ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1 py-1.5 border-y border-[var(--border)] flex-wrap">
                      <button
                        type="button"
                        onClick={() => insertSnippet('## ')}
                        aria-label="Heading"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Heading2 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('**', '**')}
                        aria-label="Bold"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Bold size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('*', '*')}
                        aria-label="Italic"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Italic size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('\n- [ ] ')}
                        aria-label="Checklist"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: 'var(--habits)' }}
                      >
                        <CheckSquare size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('[[', ']]')}
                        aria-label="Wiki link"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: 'var(--notes)' }}
                      >
                        <Link2 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('\n- ')}
                        aria-label="Bullet list"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ListIcon size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('\n```\n', '\n```')}
                        aria-label="Code block"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Code2 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('\n> ')}
                        aria-label="Quote"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Quote size={16} />
                      </button>
                    </div>
                    <div className="relative">
                      <textarea
                        ref={textareaRef}
                        rows={12}
                        value={selectedNote.content}
                        onChange={(e) => handleContentChange(e.target.value, e.target.selectionStart)}
                        placeholder="Write Markdown, checklists (- [ ] item), or type [[ to link another note..."
                        className="focus-ring w-full p-2 bg-transparent text-[15px] leading-relaxed resize-y min-h-[260px]"
                      />
                      {wikiSuggestions.length > 0 && (
                        <div
                          className="absolute left-2 top-8 w-64 rounded-[16px] p-1.5 border border-[var(--border)] z-30 animate-screen-in"
                          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-soft)' }}
                        >
                          <div className="px-2.5 py-1 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                            Link note
                          </div>
                          {wikiSuggestions.map((sn) => (
                            <button
                              key={sn.id}
                              type="button"
                              onClick={() => applyWikiSuggestion(sn.title)}
                              className="focus-ring w-full text-left px-2.5 py-2 rounded-[10px] text-xs font-semibold truncate hover:bg-[var(--surface-raised)] cursor-pointer"
                            >
                              [[{sn.title}]]
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="pt-2 min-h-[260px]">
                    <MarkdownRenderer
                      content={selectedNote.content}
                      onToggleChecklistLine={handleToggleChecklistLine}
                      onWikiLinkClick={handleWikiLinkClick}
                    />
                  </div>
                )}

                {/* Quiet unboxed word count & read time footer */}
                <div
                  className="pt-2 flex items-center justify-between text-[11px] tabular-nums"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>
                    {selectedWordCount} {selectedWordCount === 1 ? 'word' : 'words'} · {selectedReadMin} min read
                  </span>
                  <span>
                    Updated {new Date(selectedNote.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  </span>
                </div>

                {/* Backlinks section */}
                {backlinks.length > 0 && (
                  <div className="pt-4 border-t border-[var(--border)] space-y-2">
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Linked from ({backlinks.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {backlinks.map((bl) => (
                        <button
                          key={bl.id}
                          type="button"
                          onClick={() => setSelectedId(bl.id)}
                          className="focus-ring px-3.5 py-1.5 rounded-full text-xs font-semibold border border-[var(--border)] cursor-pointer"
                          style={{ backgroundColor: 'var(--surface)', color: 'var(--notes)' }}
                        >
                          ↗ {bl.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Related notes suggestions */}
                {relatedNotes.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border)]/70 space-y-2">
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Related notes
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {relatedNotes.map((rn) => (
                        <button
                          key={rn.id}
                          type="button"
                          onClick={() => setSelectedId(rn.id)}
                          className="focus-ring px-3 py-1.5 rounded-full text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-raised)] cursor-pointer"
                          style={{ backgroundColor: 'var(--surface)', color: 'var(--text-main)' }}
                        >
                          {rn.title || 'Untitled note'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            ) : (
              <div className="space-y-4">
                <EmptyState
                  tone="rose"
                  icon={NotebookPen}
                  title="Select a note to edit"
                  description="Autosaves offline as you type. Color-code sticky notes, track checklists, link with [[Title]], or export clean Markdown."
                  actionLabel="New note"
                  onAction={handleCreate}
                />
                <SoftCard className="space-y-3">
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Quick templates
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: 'lecture', title: 'Lecture notes', desc: 'Key concepts & examples' },
                        { id: 'checklist', title: 'Study checklist', desc: 'Track tasks with progress' },
                        { id: 'review', title: 'Exam review', desc: 'High-yield & linked notes' },
                      ] as const
                    ).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleCreateTemplate(tpl.id)}
                        className="focus-ring text-left p-3.5 rounded-[18px] border border-[var(--border)] hover:bg-[var(--notes-tint)]/60 transition-colors cursor-pointer"
                        style={{ backgroundColor: 'var(--bg)' }}
                      >
                        <div className="text-sm font-bold">{tpl.title}</div>
                        <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {tpl.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </SoftCard>
              </div>
            )}
          </div>
        </div>
      )}
    </CurvedHeader>
  );
}
