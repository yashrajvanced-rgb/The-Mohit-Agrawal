import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Heading3,
  CheckSquare,
  Link2,
  Quote,
  NotebookPen,
  Check,
  Tag,
  Copy,
  List as ListIcon,
  ListOrdered,
  Code2,
  Star,
  Archive,
  RotateCcw,
  Undo2,
  Redo2,
  Upload,
  Highlighter,
  ExternalLink,
  LayoutTemplate,
  HardDriveDownload,
  AlertTriangle,
  X,
  FileText,
  FolderOpen,
  MoreHorizontal,
  SlidersHorizontal,
} from 'lucide-react';
import type { Note, NoteColor, Subject } from '../types';
import {
  downloadTextFile,
  extractWikiLinks,
  formatShortDate,
  getTodayStr,
} from '../utils';
import {
  NOTE_TEMPLATES,
  computeLinkedNoteIds,
  exportNoteAsMarkdown,
  exportNoteAsText,
  extractOutgoingLinks,
  filterAndSortNotes,
  getChecklistStats,
  getIncomingBacklinks,
  getRenameBacklinkPatches,
  getUniqueChaptersAndTopics,
  type NoteFolderFilter,
  type NoteSmartFilter,
  type NoteSortBy,
  type NoteTemplateDef,
} from '../notesEngine';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { NotesGraphCanvas } from '../components/NotesGraphCanvas';
import { NotesBackupModal } from '../components/NotesBackupModal';
import {
  CurvedHeader,
  EmptyState,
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
  onEditorOpenChange?: (open: boolean) => void;
  closeEditorSignal?: number;
  onCreateNote: (
    title: string,
    content: string,
    tag?: string,
    subjectId?: string,
    extra?: Partial<Note>
  ) => string;
  onUpdateNote: (id: string, patch: Partial<Note>) => void;
  onBatchUpdateNotes?: (patches: { id: string; patch: Partial<Note> }[]) => void;
  onReplaceNotes?: (nextNotes: Note[]) => void;
  onDuplicateNote: (note: Note) => string;
  onDeleteNote: (id: string) => void;
  onNotify?: (message: string) => void;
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
  onEditorOpenChange,
  closeEditorSignal,
  onCreateNote,
  onUpdateNote,
  onBatchUpdateNotes,
  onReplaceNotes,
  onDuplicateNote,
  onDeleteNote,
  onNotify,
}: NotesScreenProps) {
  const isDark = useIsDark();
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('All');
  const [folderFilter, setFolderFilter] = useState<NoteFolderFilter>('all');
  const [smartFilter, setSmartFilter] = useState<NoteSmartFilter>('all');
  const [sortBy, setSortBy] = useState<NoteSortBy>('updated');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'graph'>('grid');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit');
  const [showHistory, setShowHistory] = useState(false);
  const [showFindInNote, setShowFindInNote] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ mode: 'single'; id: string; title: string } | { mode: 'empty-trash'; count: number } | null>(null);
  const [renameHint, setRenameHint] = useState<{ noteId: string; oldTitle: string; newTitle: string; count: number } | null>(null);

  // Quick capture state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSubjectId, setQuickSubjectId] = useState<string>('');

  const [findQuery, setFindQuery] = useState('');
  const [undoStack, setUndoStack] = useState<Record<string, string[]>>({});
  const [redoStack, setRedoStack] = useState<Record<string, string[]>>({});
  const [newTagInput, setNewTagInput] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [wikiQuery, setWikiQuery] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const titleBeforeFocusRef = useRef<{ id: string; title: string } | null>(null);

  useEffect(() => {
    if (!headerMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setHeaderMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [headerMenuOpen]);

  useEffect(() => {
    if (initialSelectedNoteId) {
      setSelectedId(initialSelectedNoteId);
      setViewMode((m) => (m === 'graph' ? 'grid' : m));
      const target = notes.find((n) => n.id === initialSelectedNoteId);
      if (target?.trashedAt) setFolderFilter('trash');
      else if (target?.archived) setFolderFilter('archive');
      else setFolderFilter('all');
      onClearInitialSelected?.();
    }
  }, [initialSelectedNoteId, onClearInitialSelected, notes]);

  useEffect(() => {
    onEditorOpenChange?.(Boolean(selectedId));
    return () => {
      onEditorOpenChange?.(false);
    };
  }, [selectedId, onEditorOpenChange]);

  useEffect(() => {
    if (closeEditorSignal && closeEditorSignal > 0) {
      setSelectedId(null);
    }
  }, [closeEditorSignal]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? null,
    [notes, selectedId]
  );

  const incomingBacklinks = useMemo(
    () => (selectedNote ? getIncomingBacklinks(selectedNote, notes) : []),
    [selectedNote, notes]
  );

  const outgoingLinks = useMemo(
    () => (selectedNote ? extractOutgoingLinks(selectedNote, notes) : []),
    [selectedNote, notes]
  );

  const { resolvedTitles, trashedTitles } = useMemo(() => {
    const resolved = new Set<string>();
    const trashed = new Set<string>();
    for (const n of notes) {
      const key = n.title.trim().toLowerCase();
      if (!key) continue;
      if (n.trashedAt) trashed.add(key);
      else resolved.add(key);
    }
    return { resolvedTitles: resolved, trashedTitles: trashed };
  }, [notes]);

  const { chapters: filterChapters, topics: filterTopics } = useMemo(
    () => getUniqueChaptersAndTopics(notes, subjectFilter),
    [notes, subjectFilter]
  );

  const { chapters: allChapters, topics: allTopics } = useMemo(
    () => getUniqueChaptersAndTopics(notes, selectedNote?.subjectId ?? 'all'),
    [notes, selectedNote?.subjectId]
  );

  useEffect(() => {
    if (chapterFilter !== 'all' && !filterChapters.includes(chapterFilter)) {
      setChapterFilter('all');
    }
  }, [chapterFilter, filterChapters]);

  useEffect(() => {
    if (topicFilter !== 'all' && !filterTopics.includes(topicFilter)) {
      setTopicFilter('all');
    }
  }, [topicFilter, filterTopics]);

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
        (n) =>
          n.title.toLowerCase().includes('lecture') ||
          n.title.toLowerCase().includes('class note') ||
          n.tags.some((t) => t.toLowerCase() === 'lecture')
      ).length,
      archive: notes.filter((n) => !n.trashedAt && Boolean(n.archived)).length,
      trash: notes.filter((n) => Boolean(n.trashedAt)).length,
    };
  }, [notes]);

  const filteredNotes = useMemo(
    () =>
      filterAndSortNotes(notes, {
        search,
        subjectFilter,
        chapterFilter,
        topicFilter,
        tagFilter,
        folderFilter,
        smartFilter,
        sortBy,
      }),
    [notes, search, subjectFilter, chapterFilter, topicFilter, tagFilter, folderFilter, smartFilter, sortBy]
  );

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
      .slice(0, 6);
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
        if (selectedNote.chapter && n.chapter === selectedNote.chapter) score += 2;
        if (selectedNote.topic && n.topic === selectedNote.topic) score += 2;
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

  const handleFieldUpdate = (id: string, patch: Partial<Note>, skipHistory = false) => {
    const existing = notes.find((n) => n.id === id);
    let versions = existing?.versions;
    let linkedNoteIds = patch.linkedNoteIds;

    if (existing && typeof patch.content === 'string') {
      linkedNoteIds = computeLinkedNoteIds(patch.content, id, notes);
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
        versions = [{ timestamp: Date.now(), content: existing.content }, ...(versions ?? [])].slice(0, 8);
      }
    }

    onUpdateNote(id, {
      ...patch,
      ...(linkedNoteIds !== undefined ? { linkedNoteIds } : {}),
      updatedAt: Date.now(),
      versions,
    });
    setSavedNotice('Saving...');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setSavedNotice(`Saved ${now}`);
    }, 280);
  };

  const handleTitleBlur = (note: Note) => {
    const start = titleBeforeFocusRef.current;
    titleBeforeFocusRef.current = null;
    if (!start || start.id !== note.id) return;
    const oldTitle = start.title.trim();
    const newTitle = note.title.trim();
    if (!oldTitle || !newTitle || oldTitle.toLowerCase() === newTitle.toLowerCase()) return;
    const patches = getRenameBacklinkPatches(notes, note.id, oldTitle, newTitle);
    if (patches.length > 0) {
      setRenameHint({ noteId: note.id, oldTitle, newTitle, count: patches.length });
    }
  };

  const handleApplyRenameBacklinks = () => {
    if (!renameHint || !onBatchUpdateNotes) return;
    const patches = getRenameBacklinkPatches(
      notes,
      renameHint.noteId,
      renameHint.oldTitle,
      renameHint.newTitle
    );
    if (patches.length > 0) {
      onBatchUpdateNotes(
        patches.map((p) => ({
          id: p.id,
          patch: { content: p.content, linkedNoteIds: p.linkedNoteIds, updatedAt: Date.now() },
        }))
      );
      onNotify?.(`Updated ${patches.length} linked ${patches.length === 1 ? 'note' : 'notes'}`);
    }
    setRenameHint(null);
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
      const baseTitle =
        file.name.replace(/\.(md|markdown|txt)$/i, '').replace(/[-_]+/g, ' ').trim() || 'Imported note';
      const cleaned = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n+/, '');
      const id = onCreateNote(baseTitle, cleaned, availableTags[0], subjects[0]?.id);
      setFolderFilter('all');
      setSelectedId(id);
      setEditorMode('edit');
      onNotify?.(`Imported "${baseTitle}"`);
    };
    reader.readAsText(file);
    e.target.value = '';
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
      subjectFilter !== 'all' ? subjectFilter : subjects[0]?.id,
      {
        chapter: chapterFilter !== 'all' ? chapterFilter : undefined,
        topic: topicFilter !== 'all' ? topicFilter : undefined,
      }
    );
    setFolderFilter('all');
    setSelectedId(id);
    setEditorMode('edit');
    setSavedNotice('');
    if (viewMode === 'graph') setViewMode('grid');
  };

  const handleQuickCapture = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    const chosenSubject = quickSubjectId || (subjectFilter !== 'all' ? subjectFilter : subjects[0]?.id);
    const id = onCreateNote(trimmed, '', tagFilter !== 'All' ? tagFilter : undefined, chosenSubject || undefined);
    setQuickTitle('');
    setFolderFilter('all');
    setSelectedId(id);
    setEditorMode('edit');
    setSavedNotice(`Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
    if (viewMode === 'graph') setViewMode('grid');
    onNotify?.('Quick note created');
  };

  const handleOpenDailyNote = () => {
    const title = `Daily Note — ${getTodayStr()}`;
    const existing = notes.find((n) => !n.trashedAt && n.title === title);
    if (existing) {
      setSelectedId(existing.id);
    } else {
      const tpl = NOTE_TEMPLATES.find((t) => t.id === 'daily')!;
      const id = onCreateNote(title, tpl.content, tpl.tag, subjects[0]?.id, { templateId: tpl.id });
      setSelectedId(id);
    }
    setFolderFilter('all');
    setEditorMode('edit');
    if (viewMode === 'graph') setViewMode('grid');
  };

  const handleCreateFromTemplate = (tpl: NoteTemplateDef) => {
    const id = onCreateNote(
      tpl.defaultTitle,
      tpl.content,
      tpl.tag,
      subjectFilter !== 'all' ? subjectFilter : subjects[0]?.id,
      { templateId: tpl.id }
    );
    setTemplatesOpen(false);
    setFolderFilter('all');
    setSelectedId(id);
    setEditorMode('edit');
    setSavedNotice('');
    if (viewMode === 'graph') setViewMode('grid');
    onNotify?.(`Created from ${tpl.title}`);
  };

  const handleWikiLinkClick = (targetTitle: string) => {
    const match = notes.find((n) => !n.trashedAt && n.title.trim().toLowerCase() === targetTitle.toLowerCase());
    if (match) {
      setSelectedId(match.id);
      setFolderFilter(match.archived ? 'archive' : 'all');
      return;
    }
    const trashedMatch = notes.find((n) => n.trashedAt && n.title.trim().toLowerCase() === targetTitle.toLowerCase());
    if (trashedMatch) {
      setSelectedId(trashedMatch.id);
      setFolderFilter('trash');
      onNotify?.('Linked note is in Trash');
      return;
    }
    const id = onCreateNote(targetTitle, '', availableTags[0], subjects[0]?.id);
    setSelectedId(id);
    setFolderFilter('all');
    setEditorMode('edit');
    onNotify?.(`Created linked note "${targetTitle}"`);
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

  const getSafeFileBase = (note: Note) =>
    note.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'arthovate-note';

  const handleExportMd = (note: Note) => {
    const subj = note.subjectId ? subjectMap.get(note.subjectId)?.name : undefined;
    downloadTextFile(`${getSafeFileBase(note)}.md`, exportNoteAsMarkdown(note, subj), 'text/markdown;charset=utf-8');
    setShowExportMenu(false);
    onNotify?.('Exported Markdown');
  };

  const handleExportTxt = (note: Note) => {
    const subj = note.subjectId ? subjectMap.get(note.subjectId)?.name : undefined;
    downloadTextFile(`${getSafeFileBase(note)}.txt`, exportNoteAsText(note, subj), 'text/plain;charset=utf-8');
    setShowExportMenu(false);
    onNotify?.('Exported plain text');
  };

  const handleCopyMarkdown = async (note: Note) => {
    try {
      await navigator.clipboard.writeText(`# ${note.title || 'Untitled note'}\n\n${note.content}`);
      onNotify?.('Copied to clipboard');
    } catch {
      onNotify?.('Clipboard unavailable');
    }
    setShowExportMenu(false);
  };

  const handleConfirmDeleteAction = () => {
    if (!confirmDelete) return;
    if (confirmDelete.mode === 'single') {
      onDeleteNote(confirmDelete.id);
      setSelectedId(null);
    } else {
      notes.filter((n) => Boolean(n.trashedAt)).forEach((n) => onDeleteNote(n.id));
      setSelectedId(null);
    }
    setConfirmDelete(null);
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

  const activeFilterCount =
    (subjectFilter !== 'all' ? 1 : 0) +
    (chapterFilter !== 'all' ? 1 : 0) +
    (topicFilter !== 'all' ? 1 : 0) +
    (tagFilter !== 'All' ? 1 : 0) +
    (smartFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'updated' ? 1 : 0);

  const hasSearchOrFilters = search.trim().length > 0 || activeFilterCount > 0;

  const handleClearFilters = () => {
    setSearch('');
    setSubjectFilter('all');
    setChapterFilter('all');
    setTopicFilter('all');
    setTagFilter('All');
    setSmartFilter('all');
    setSortBy('updated');
  };

  return (
    <CurvedHeader
      tone="rose"
      title="Notes"
      subtitle={`${folderCounts.all} active${pinnedCount > 0 ? ` · ${pinnedCount} pinned` : ''} · offline study notes`}
      actions={
        <>
          <input
            ref={importInputRef}
            type="file"
            accept=".md,.markdown,.txt"
            className="hidden"
            onChange={handleImportMarkdown}
          />
          <PillButton tone="rose" variant="soft" onClick={() => setTemplatesOpen(true)}>
            <LayoutTemplate size={15} />
            Templates
          </PillButton>
          <PillButton tone="rose" onClick={handleCreate}>
            <Plus size={17} strokeWidth={2.5} />
            New note
          </PillButton>
          <div className="relative" ref={headerMenuRef}>
            <button
              type="button"
              onClick={() => setHeaderMenuOpen((v) => !v)}
              aria-label="More note actions"
              aria-expanded={headerMenuOpen}
              className="focus-ring motion-press w-11 h-11 rounded-[14px] flex items-center justify-center border border-[var(--border)] cursor-pointer"
              style={{ backgroundColor: 'var(--surface)', color: 'var(--text-main)' }}
            >
              <MoreHorizontal size={19} />
            </button>
            {headerMenuOpen && (
              <div
                className="absolute right-0 top-[50px] w-48 rounded-[18px] p-1.5 border border-[var(--border-strong)] z-40 animate-screen-in"
                style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    handleOpenDailyNote();
                  }}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                >
                  <Calendar size={15} style={{ color: 'var(--notes)' }} />
                  Daily note
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    importInputRef.current?.click();
                  }}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                >
                  <Upload size={15} style={{ color: 'var(--text-secondary)' }} />
                  Import .md
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    setBackupOpen(true);
                  }}
                  className="focus-ring w-full min-h-[44px] px-3 rounded-[12px] flex items-center gap-2.5 text-sm font-medium hover:bg-[var(--surface-raised)] cursor-pointer"
                >
                  <HardDriveDownload size={15} style={{ color: 'var(--text-secondary)' }} />
                  Backup &amp; restore
                </button>
              </div>
            )}
          </div>
        </>
      }
    >
      {/* Compact Search + Filters Toggle + View Switcher */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-secondary)' }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              aria-label="Search notes"
              className="focus-ring w-full min-h-[44px] pl-10 pr-3 rounded-[14px] text-sm border border-[var(--border)]"
              style={{ backgroundColor: 'var(--surface)' }}
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-label="Toggle filters and quick capture"
            className="focus-ring motion-press min-h-[44px] px-3.5 rounded-[14px] border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            style={{
              backgroundColor: filtersOpen || activeFilterCount > 0 ? 'var(--notes-tint)' : 'var(--surface)',
              borderColor: filtersOpen || activeFilterCount > 0 ? 'var(--notes)' : 'var(--border)',
              color: filtersOpen || activeFilterCount > 0 ? 'var(--notes)' : 'var(--text-main)',
            }}
          >
            <SlidersHorizontal size={15} />
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span
                className="min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center tabular-nums"
                style={{ backgroundColor: 'var(--notes)', color: isDark ? '#0B0912' : '#FFFFFF' }}
              >
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Slim Folders strip + View mode switcher */}
        <div className="flex items-center justify-between gap-2.5 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 min-w-0 flex-1">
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
                  className="focus-ring motion-press min-h-[36px] px-3 rounded-[12px] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 border"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                    color: active ? 'var(--on-primary)' : 'var(--text-secondary)',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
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
                onClick={() => setConfirmDelete({ mode: 'empty-trash', count: folderCounts.trash })}
                className="focus-ring ml-auto min-h-[36px] px-3 rounded-[12px] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: 'var(--error-soft)', color: 'var(--error)' }}
              >
                Empty trash
              </button>
            )}
          </div>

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

        {/* Collapsible Filters, Tags & Quick Capture Panel */}
        {filtersOpen && (
          <div
            className="rounded-[20px] p-4 border border-[var(--border)] space-y-3.5 animate-screen-in"
            style={{ backgroundColor: 'var(--surface)' }}
          >
            {/* Quick Capture */}
            <form onSubmit={handleQuickCapture} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Quick capture — title & press Enter..."
                aria-label="Quick capture note title"
                className="focus-ring flex-1 min-h-[42px] px-3.5 rounded-[12px] bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)]"
              />
              <div className="flex items-center gap-2">
                <select
                  value={quickSubjectId}
                  onChange={(e) => setQuickSubjectId(e.target.value)}
                  aria-label="Quick capture subject"
                  className="focus-ring flex-1 sm:flex-none min-h-[42px] px-3 rounded-[12px] text-xs font-medium border border-[var(--border)] bg-[var(--bg)] text-[var(--text-main)] cursor-pointer"
                >
                  <option value="">Subject (auto)</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!quickTitle.trim()}
                  className="btn-primary min-h-[42px] px-4 text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Plus size={14} />
                  Capture
                </button>
              </div>
            </form>

            <div className="border-t border-[var(--border)] pt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter by subject"
                className="focus-ring min-h-[40px] px-3 rounded-[12px] text-xs font-medium border border-[var(--border)] bg-[var(--bg)] cursor-pointer"
              >
                <option value="all">All subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              {filterChapters.length > 0 && (
                <select
                  value={chapterFilter}
                  onChange={(e) => setChapterFilter(e.target.value)}
                  aria-label="Filter by chapter"
                  className="focus-ring min-h-[40px] px-3 rounded-[12px] text-xs font-medium border border-[var(--border)] bg-[var(--bg)] cursor-pointer"
                >
                  <option value="all">All chapters</option>
                  {filterChapters.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              )}

              {filterTopics.length > 0 && (
                <select
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  aria-label="Filter by topic"
                  className="focus-ring min-h-[40px] px-3 rounded-[12px] text-xs font-medium border border-[var(--border)] bg-[var(--bg)] cursor-pointer"
                >
                  <option value="all">All topics</option>
                  {filterTopics.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as NoteSortBy)}
                aria-label="Sort notes"
                className="focus-ring min-h-[40px] px-3 rounded-[12px] text-xs font-medium border border-[var(--border)] bg-[var(--bg)] cursor-pointer"
              >
                <option value="updated">Recently updated</option>
                <option value="created">Newest created</option>
                <option value="title">Title A–Z</option>
              </select>
            </div>

            {viewMode !== 'graph' && (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 items-center">
                {(
                  [
                    { id: 'all', label: 'All types' },
                    { id: 'pinned', label: 'Pinned' },
                    { id: 'favorites', label: 'Favorites' },
                    { id: 'checklists', label: 'Checklists' },
                  ] as const
                ).map((item) => {
                  const active = smartFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSmartFilter(item.id)}
                      className="focus-ring min-h-[34px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--notes-tint)' : 'var(--bg)',
                        borderColor: active ? 'var(--notes)' : 'var(--border)',
                        color: active ? 'var(--notes)' : 'var(--text-secondary)',
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
                <span className="h-4 w-px bg-[var(--border)] shrink-0 mx-0.5" aria-hidden="true" />
                {filterTags.map((tg) => {
                  const active = tagFilter === tg;
                  return (
                    <button
                      key={tg}
                      type="button"
                      onClick={() => setTagFilter(tg)}
                      className="focus-ring min-h-[34px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--notes)' : 'var(--bg)',
                        borderColor: active ? 'var(--notes)' : 'var(--border)',
                        color: active ? (isDark ? '#0B0912' : '#FFFFFF') : 'var(--text-secondary)',
                      }}
                    >
                      {tg}
                    </button>
                  );
                })}
              </div>
            )}

            {hasSearchOrFilters && (
              <div className="flex justify-end pt-1 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="focus-ring text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-[var(--surface-raised)] cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Clear all filters
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {viewMode === 'graph' ? (
        <NotesGraphCanvas
          notes={notes}
          subjects={subjects}
          isDark={isDark}
          noteColorDot={(c) => getNoteColorMeta(c).dot}
          onSelectNote={(noteId) => {
            setSelectedId(noteId);
            const target = notes.find((n) => n.id === noteId);
            setFolderFilter(target?.archived ? 'archive' : 'all');
            setViewMode('grid');
          }}
          onCreateFirstNote={handleCreate}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Note cards list / grid */}
          <div className={`lg:col-span-5 ${selectedNote ? 'hidden lg:block' : 'block'}`}>
            {filteredNotes.length === 0 ? (
              hasSearchOrFilters ? (
                <EmptyState
                  tone="rose"
                  icon={Search}
                  title="No notes match your search"
                  description="Try a different keyword or clear your active filters to see all saved notes."
                  actionLabel="Clear filters"
                  onAction={handleClearFilters}
                />
              ) : (
                <EmptyState
                  tone="rose"
                  icon={NotebookPen}
                  title={
                    folderFilter === 'trash'
                      ? 'Trash is empty'
                      : folderFilter === 'archive'
                        ? 'No archived notes'
                        : folderFilter === 'favorites'
                          ? 'No favorites yet'
                          : 'No notes yet'
                  }
                  description={
                    folderFilter === 'trash'
                      ? 'Notes you delete stay here until you remove them permanently.'
                      : folderFilter === 'archive'
                        ? 'Archive older notes to keep your main workspace clean.'
                        : 'Capture lecture ideas, formula sheets, checklists, or daily notes — everything stays offline.'
                  }
                  actionLabel={folderFilter === 'all' ? 'Create first note' : 'New note'}
                  onAction={handleCreate}
                />
              )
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
                    .replace(/==([^=]+)==/g, '$1')
                    .replace(/[#>*`\[\]]/g, '')
                    .trim()
                    .slice(0, 100);

                  return (
                    <div
                      key={note.id}
                      onClick={() => {
                        setSelectedId(note.id);
                        setShowHistory(false);
                        setShowExportMenu(false);
                        setRenameHint(null);
                        setSavedNotice('');
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(note.id);
                          setShowHistory(false);
                          setShowExportMenu(false);
                          setRenameHint(null);
                          setSavedNotice('');
                        }
                      }}
                      className="focus-ring motion-press w-full text-left p-4 rounded-[20px] border transition-colors cursor-pointer flex flex-col justify-between gap-3"
                      style={{
                        backgroundColor: isDark ? colorMeta.darkBg : colorMeta.lightBg,
                        borderColor: active ? 'var(--notes)' : isDark ? colorMeta.darkBorder : colorMeta.lightBorder,
                        boxShadow: active ? '0 0 0 1px var(--notes)' : 'none',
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
                          <div className="flex items-center shrink-0 -mr-1 -mt-1">
                            {note.favorite && (
                              <span className="p-1" style={{ color: 'var(--accent)' }} aria-label="Favorite">
                                <Star size={13} fill="currentColor" />
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleFieldUpdate(note.id, { pinned: !note.pinned });
                              }}
                              aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                              className="focus-ring motion-press w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                              style={{ color: note.pinned ? 'var(--notes)' : 'var(--text-secondary)' }}
                            >
                              <Pin size={15} fill={note.pinned ? 'currentColor' : 'none'} />
                            </button>
                          </div>
                        </div>

                        <p
                          className="text-[13px] line-clamp-3 leading-relaxed"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {snippet || 'Empty note — tap to write'}
                        </p>
                      </div>

                      <div className="space-y-2">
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
                            {[subj?.name, note.chapter, note.topic, ...note.tags.slice(0, 1)]
                              .filter(Boolean)
                              .join(' · ') || 'Note'}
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
                className="rounded-[20px] p-4 sm:p-6 space-y-4 border transition-colors"
                style={{
                  backgroundColor: isDark ? selectedColorMeta.darkBg : selectedColorMeta.lightBg,
                  borderColor: isDark ? selectedColorMeta.darkBorder : selectedColorMeta.lightBorder,
                }}
              >
                {/* Toolbar top */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)] flex-wrap">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      aria-label="Back to notes"
                      className="focus-ring motion-press lg:hidden w-11 h-11 -ml-2 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <ArrowLeft size={19} />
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
                      <span
                        className="text-[11px] font-medium tabular-nums"
                        style={{ color: 'var(--text-secondary)' }}
                        aria-live="polite"
                      >
                        {savedNotice}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 overflow-x-auto flex-nowrap max-w-full relative pb-0.5">
                    {editorMode === 'edit' && (
                      <>
                        <button
                          type="button"
                          onClick={handleEditorUndo}
                          disabled={(undoStack[selectedNote.id]?.length ?? 0) === 0}
                          aria-label="Undo edit"
                          title="Undo"
                          className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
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
                          className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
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
                      className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: showFindInNote ? 'var(--primary)' : 'var(--text-secondary)' }}
                    >
                      <Search size={15} />
                    </button>
                    {selectedNote.versions && selectedNote.versions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowHistory((s) => !s)}
                        aria-label="Version history"
                        title="Version history"
                        className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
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
                      className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: selectedNote.favorite ? 'var(--accent)' : 'var(--text-secondary)' }}
                    >
                      <Star size={15} fill={selectedNote.favorite ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFieldUpdate(selectedNote.id, { pinned: !selectedNote.pinned })}
                      aria-label={selectedNote.pinned ? 'Unpin' : 'Pin'}
                      className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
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
                      className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Copy size={15} />
                    </button>

                    {/* Export dropdown trigger */}
                    <button
                      type="button"
                      onClick={() => setShowExportMenu((v) => !v)}
                      aria-label="Export note"
                      aria-expanded={showExportMenu}
                      title="Export note"
                      className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: showExportMenu ? 'var(--primary)' : 'var(--text-secondary)' }}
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
                            onNotify?.('Note restored');
                          }}
                          aria-label="Restore note"
                          title="Restore from trash"
                          className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-[var(--primary-tint)] cursor-pointer"
                          style={{ color: 'var(--primary)' }}
                        >
                          <RotateCcw size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              mode: 'single',
                              id: selectedNote.id,
                              title: selectedNote.title || 'Untitled note',
                            })
                          }
                          aria-label="Delete permanently"
                          title="Delete permanently"
                          className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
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
                            onNotify?.(selectedNote.archived ? 'Note unarchived' : 'Note archived');
                            setSelectedId(null);
                          }}
                          aria-label={selectedNote.archived ? 'Unarchive note' : 'Archive note'}
                          title={selectedNote.archived ? 'Unarchive' : 'Archive'}
                          className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Archive size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateNote(selectedNote.id, { trashedAt: Date.now(), pinned: false });
                            onNotify?.('Moved to trash — restore anytime');
                            setSelectedId(null);
                          }}
                          aria-label="Move note to trash"
                          title="Move to trash"
                          className="focus-ring w-9 h-9 shrink-0 rounded-full flex items-center justify-center hover:bg-[var(--error-soft)] cursor-pointer"
                          style={{ color: 'var(--error)' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Unclipped inline export menu bar */}
                {showExportMenu && (
                  <div
                    className="flex flex-wrap items-center gap-2 p-2.5 rounded-[14px] border border-[var(--border-strong)] animate-screen-in"
                    style={{ backgroundColor: 'var(--surface)' }}
                  >
                    <button
                      type="button"
                      onClick={() => handleExportMd(selectedNote)}
                      className="focus-ring min-h-[38px] px-3 rounded-[10px] text-xs font-semibold hover:bg-[var(--surface-raised)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download size={13} />
                      Markdown (.md)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportTxt(selectedNote)}
                      className="focus-ring min-h-[38px] px-3 rounded-[10px] text-xs font-semibold hover:bg-[var(--surface-raised)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText size={13} />
                      Plain text (.txt)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyMarkdown(selectedNote)}
                      className="focus-ring min-h-[38px] px-3 rounded-[10px] text-xs font-semibold hover:bg-[var(--surface-raised)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy size={13} />
                      Copy Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowExportMenu(false)}
                      aria-label="Close export options"
                      className="focus-ring ml-auto w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-raised)] cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* Rename backlink update banner */}
                {renameHint && renameHint.noteId === selectedNote.id && (
                  <div
                    className="rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs border"
                    style={{ backgroundColor: 'var(--primary-soft)', borderColor: 'var(--primary)' }}
                  >
                    <span className="text-[var(--text-main)]">
                      Update <strong>{renameHint.count}</strong> backlink{' '}
                      {renameHint.count === 1 ? 'reference' : 'references'} from{' '}
                      <code>[[{renameHint.oldTitle}]]</code> to <code>[[{renameHint.newTitle}]]</code>?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleApplyRenameBacklinks}
                        className="btn-primary px-3 py-1 text-xs cursor-pointer"
                      >
                        Update links
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenameHint(null)}
                        className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-main)] cursor-pointer"
                      >
                        Keep as-is
                      </button>
                    </div>
                  </div>
                )}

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
                      <span
                        className="text-[11px] font-semibold tabular-nums"
                        style={{ color: findMatchCount > 0 ? 'var(--primary)' : 'var(--text-secondary)' }}
                      >
                        {findMatchCount} {findMatchCount === 1 ? 'match' : 'matches'}
                      </span>
                    )}
                  </div>
                )}

                {/* Color swatches + Subject + Chapter + Topic */}
                <div className="space-y-2.5">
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
                            className="focus-ring w-7 h-7 rounded-full flex items-center justify-center transition-transform active:scale-90 border-2 cursor-pointer"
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
                      className="focus-ring min-h-[34px] px-3 rounded-full text-xs font-semibold border border-[var(--border)] cursor-pointer"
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="relative">
                      <FolderOpen
                        size={13}
                        className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--text-secondary)' }}
                      />
                      <input
                        type="text"
                        list="notes-chapters-list"
                        value={selectedNote.chapter ?? ''}
                        onChange={(e) =>
                          handleFieldUpdate(selectedNote.id, {
                            chapter: e.target.value || undefined,
                          })
                        }
                        placeholder="Chapter (optional)"
                        aria-label="Chapter"
                        className="focus-ring w-full h-8 pl-8 pr-3 rounded-full text-xs border border-[var(--border)]"
                        style={{ backgroundColor: 'var(--surface)' }}
                      />
                      <datalist id="notes-chapters-list">
                        {allChapters.map((ch) => (
                          <option key={ch} value={ch} />
                        ))}
                      </datalist>
                    </div>
                    <input
                      type="text"
                      list="notes-topics-list"
                      value={selectedNote.topic ?? ''}
                      onChange={(e) =>
                        handleFieldUpdate(selectedNote.id, {
                          topic: e.target.value || undefined,
                        })
                      }
                      placeholder="Topic (optional)"
                      aria-label="Topic"
                      className="focus-ring w-full h-8 px-3 rounded-full text-xs border border-[var(--border)]"
                      style={{ backgroundColor: 'var(--surface)' }}
                    />
                    <datalist id="notes-topics-list">
                      {allTopics.map((tp) => (
                        <option key={tp} value={tp} />
                      ))}
                    </datalist>
                  </div>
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
                          className="focus-ring px-3 py-1.5 rounded-full text-xs font-medium tabular-nums border border-[var(--border)] hover:bg-[var(--surface-raised)] cursor-pointer"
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
                  onFocus={() => {
                    titleBeforeFocusRef.current = { id: selectedNote.id, title: selectedNote.title };
                  }}
                  onChange={(e) => handleFieldUpdate(selectedNote.id, { title: e.target.value })}
                  onBlur={() => handleTitleBlur(selectedNote)}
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
                      className="focus-ring px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[var(--border)] cursor-pointer"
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
                      className="focus-ring w-24 px-2.5 py-1 rounded-full text-[11px] bg-transparent border border-dashed border-[var(--border-strong)]"
                    />
                  </form>
                </div>

                {/* Inline checklist summary bar */}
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
                    <div className="flex items-center gap-0.5 py-1.5 border-y border-[var(--border)] flex-nowrap overflow-x-auto">
                      <button
                        type="button"
                        onClick={() => insertSnippet('## ')}
                        aria-label="Heading"
                        title="Heading (##)"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Heading2 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('### ')}
                        aria-label="Subheading"
                        title="Subheading (###)"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Heading3 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('**', '**')}
                        aria-label="Bold"
                        title="Bold"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Bold size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('*', '*')}
                        aria-label="Italic"
                        title="Italic"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Italic size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('==', '==')}
                        aria-label="Highlight"
                        title="Highlight (==text==)"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: '#D4A017' }}
                      >
                        <Highlighter size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('\n- ')}
                        aria-label="Bullet list"
                        title="Bullet list"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ListIcon size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('\n1. ')}
                        aria-label="Numbered list"
                        title="Numbered list"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ListOrdered size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('\n- [ ] ')}
                        aria-label="Checklist"
                        title="Checklist"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--habits)' }}
                      >
                        <CheckSquare size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('\n```\n', '\n```')}
                        aria-label="Code block"
                        title="Code block"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Code2 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('[', '](https://)')}
                        aria-label="External link"
                        title="Insert link"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--primary)' }}
                      >
                        <ExternalLink size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('[[', ']]')}
                        aria-label="Internal wiki link"
                        title="Link another note ([[Title]])"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--notes)' }}
                      >
                        <Link2 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet('\n> ')}
                        aria-label="Quote"
                        title="Quote"
                        className="focus-ring w-9 h-9 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Quote size={15} />
                      </button>
                    </div>
                    <div className="relative">
                      <textarea
                        ref={textareaRef}
                        rows={13}
                        value={selectedNote.content}
                        onChange={(e) => handleContentChange(e.target.value, e.target.selectionStart)}
                        placeholder="Write study notes, ==highlights==, checklists (- [ ] item), code blocks, or type [[ to link another note..."
                        className="focus-ring w-full p-2 bg-transparent text-[15px] leading-relaxed resize-y min-h-[280px]"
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
                  <div className="pt-2 min-h-[280px]">
                    <MarkdownRenderer
                      content={selectedNote.content}
                      onToggleChecklistLine={handleToggleChecklistLine}
                      onWikiLinkClick={handleWikiLinkClick}
                      resolvedTitles={resolvedTitles}
                      trashedTitles={trashedTitles}
                    />
                  </div>
                )}

                {/* Quiet word count & timestamps footer */}
                <div
                  className="pt-2 flex items-center justify-between text-[11px] tabular-nums flex-wrap gap-2"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>
                    {selectedWordCount} {selectedWordCount === 1 ? 'word' : 'words'} · {selectedReadMin} min read
                  </span>
                  <span>
                    Created {formatShortDate(new Date(selectedNote.createdAt).toISOString().slice(0, 10))} · Updated{' '}
                    {new Date(selectedNote.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  </span>
                </div>

                {/* Outgoing links section (resolved / missing / trashed) */}
                {outgoingLinks.length > 0 && (
                  <div className="pt-4 border-t border-[var(--border)] space-y-2">
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Outgoing links ({outgoingLinks.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {outgoingLinks.map((lnk) => (
                        <button
                          key={lnk.label}
                          type="button"
                          onClick={() => handleWikiLinkClick(lnk.label)}
                          title={
                            lnk.status === 'trashed'
                              ? 'Note is in Trash — click to view'
                              : lnk.status === 'missing'
                                ? 'Missing note — click to create'
                                : `Open "${lnk.label}"`
                          }
                          className="focus-ring px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer inline-flex items-center gap-1"
                          style={{
                            backgroundColor:
                              lnk.status === 'trashed' ? 'var(--error-soft)' : 'var(--surface)',
                            borderColor:
                              lnk.status === 'trashed'
                                ? 'var(--error)'
                                : lnk.status === 'missing'
                                  ? 'var(--border-strong)'
                                  : 'var(--border)',
                            color:
                              lnk.status === 'trashed'
                                ? 'var(--error)'
                                : lnk.status === 'missing'
                                  ? 'var(--text-secondary)'
                                  : 'var(--primary)',
                          }}
                        >
                          <span>
                            {lnk.status === 'missing' ? '+ ' : '→ '}
                            {lnk.label}
                          </span>
                          {lnk.status === 'trashed' && <span className="text-[10px]">(Trash)</span>}
                          {lnk.status === 'missing' && <span className="text-[10px]">(Create)</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Incoming backlinks section */}
                {incomingBacklinks.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border)]/70 space-y-2">
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Linked from ({incomingBacklinks.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {incomingBacklinks.map((bl) => (
                        <button
                          key={bl.id}
                          type="button"
                          onClick={() => setSelectedId(bl.id)}
                          className="focus-ring px-3.5 py-1.5 rounded-full text-xs font-semibold border border-[var(--border)] cursor-pointer"
                          style={{ backgroundColor: 'var(--surface)', color: 'var(--notes)' }}
                        >
                          ↗ {bl.title || 'Untitled note'}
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
                  description="Autosaves offline as you type. Organize by subject, chapter, and topic, link notes with [[Title]], or start from a template."
                  actionLabel="New note"
                  onAction={handleCreate}
                />
                <SoftCard className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Note templates ({NOTE_TEMPLATES.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setTemplatesOpen(true)}
                      className="text-xs font-semibold cursor-pointer hover:underline"
                      style={{ color: 'var(--primary)' }}
                    >
                      View all
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                    {NOTE_TEMPLATES.slice(0, 4).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleCreateFromTemplate(tpl)}
                        className="focus-ring text-left p-3.5 rounded-[18px] border border-[var(--border)] hover:bg-[var(--notes-tint)]/40 transition-colors cursor-pointer"
                        style={{ backgroundColor: 'var(--bg)' }}
                      >
                        <div className="text-sm font-bold">{tpl.title}</div>
                        <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {tpl.description}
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

      {/* Templates Modal (all 8 templates) */}
      {templatesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm motion-modal-backdrop"
          style={{ backgroundColor: 'var(--scrim)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Note templates"
          onClick={() => setTemplatesOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto p-5 space-y-4 rounded-t-[24px] sm:rounded-[20px] border border-[var(--border-strong)] motion-sheet-panel sm:motion-modal-panel"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-main)]">
                  Create from template
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Always creates a brand-new note — existing notes are never overwritten.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTemplatesOpen(false)}
                aria-label="Close templates"
                className="focus-ring motion-press w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {NOTE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleCreateFromTemplate(tpl)}
                  className="focus-ring text-left p-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--primary)] transition-colors cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-[var(--text-main)]">
                      {tpl.title}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                      {tpl.tag}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{tpl.description}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* JSON Backup & Restore Modal */}
      <NotesBackupModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        notes={notes}
        onApplyMergedNotes={(merged, summary) => {
          if (onReplaceNotes) onReplaceNotes(merged);
          onNotify?.(summary);
        }}
      />

      {/* Permanent Delete / Empty Trash Confirmation Dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm motion-modal-backdrop"
          style={{ backgroundColor: 'var(--scrim)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm permanent deletion"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="w-full max-w-sm p-5 space-y-4 rounded-[20px] border border-[var(--border-strong)] motion-modal-panel"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-elevated)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--error-soft)', color: 'var(--error)' }}
              >
                <AlertTriangle size={18} />
              </div>
              <div>
                <h3 className="font-display font-bold text-base text-[var(--text-main)]">
                  {confirmDelete.mode === 'empty-trash'
                    ? `Empty trash (${confirmDelete.count})?`
                    : 'Delete permanently?'}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  {confirmDelete.mode === 'empty-trash'
                    ? `This will permanently remove ${confirmDelete.count} trashed notes from this device.`
                    : `"${confirmDelete.title}" will be permanently removed from this device.`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAction}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--error)', color: '#FFFFFF' }}
              >
                Delete forever
              </button>
            </div>
          </div>
        </div>
      )}
    </CurvedHeader>
  );
}
