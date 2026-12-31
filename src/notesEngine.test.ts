import assert from 'node:assert/strict';
import type { Note } from './types';
import {
  NOTE_TEMPLATES,
  buildKnowledgeGraph,
  computeLinkedNoteIds,
  exportNoteAsMarkdown,
  exportNoteAsText,
  exportNotesBackupJson,
  extractOutgoingLinks,
  filterAndSortNotes,
  getIncomingBacklinks,
  getRenameBacklinkPatches,
  getUniqueChaptersAndTopics,
  mergeNotesBackup,
  parseAndValidateNotesBackup,
  sanitizeNotes,
} from './notesEngine';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

const makeNote = (overrides: Partial<Note> = {}): Note => ({
  id: 'n1',
  title: 'Thermodynamics',
  content: 'Laws of energy and [[Entropy]].',
  tags: ['Physics'],
  subjectId: 'subj-phys',
  pinned: false,
  createdAt: 1000,
  updatedAt: 2000,
  ...overrides,
});

// 1. All 8 templates exist with unique IDs
test('NOTE_TEMPLATES contains all 8 required templates with unique IDs', () => {
  assert.equal(NOTE_TEMPLATES.length, 8);
  const titles = NOTE_TEMPLATES.map((t) => t.title);
  assert.deepEqual(titles, [
    'Class Notes',
    'Chapter Summary',
    'Revision Notes',
    'Important Questions',
    'Formula Notes',
    'Exam Preparation',
    'Daily Study Notes',
    'Blank Note',
  ]);
  assert.equal(new Set(NOTE_TEMPLATES.map((t) => t.id)).size, 8);
});

// 2. sanitizeNotes preserves existing IDs/content and drops corrupt/duplicates
test('sanitizeNotes preserves IDs/content, normalizes tags, and drops corrupt or duplicate entries', () => {
  const raw = [
    { id: 'n1', title: 'Legacy Note', content: 'Keep me', tags: [' Study ', 'Study', ''], pinned: true, createdAt: 10, updatedAt: 20 },
    { id: 'n1', title: 'Duplicate ID', content: 'Drop me', tags: [], pinned: false, createdAt: 10, updatedAt: 20 },
    { id: '', title: 'Bad ID', content: 'Drop me', tags: [], pinned: false },
    null,
    { id: 'n2', title: 'Chapter Note', content: 'Body', chapter: ' Ch 1 ', topic: ' Optics ', tags: ['Sci'], linkedNoteIds: ['n1', 'n1', ''] },
  ];
  const clean = sanitizeNotes(raw);
  assert.equal(clean.length, 2);
  assert.equal(clean[0].id, 'n1');
  assert.equal(clean[0].content, 'Keep me');
  assert.deepEqual(clean[0].tags, ['Study']);
  assert.equal(clean[0].color, 'paper');
  assert.equal(clean[1].chapter, 'Ch 1');
  assert.equal(clean[1].topic, 'Optics');
  assert.deepEqual(clean[1].linkedNoteIds, ['n1']);
});

// 3. filterAndSortNotes handles search, subject/chapter/topic/tag, pin/fav, archive/trash, sort
test('filterAndSortNotes filters by subject, chapter, topic, tags, favorites, checklists, and sorts accurately', () => {
  const list: Note[] = [
    makeNote({ id: 'a', title: 'Zebra notes', chapter: 'Ch 1', topic: 'Heat', favorite: true, updatedAt: 100, createdAt: 300 }),
    makeNote({ id: 'b', title: 'Alpha notes', chapter: 'Ch 1', topic: 'Work', pinned: true, content: '- [ ] Read', updatedAt: 200, createdAt: 100 }),
    makeNote({ id: 'c', title: 'Archived', archived: true, updatedAt: 500 }),
    makeNote({ id: 'd', title: 'Trashed', trashedAt: 999, updatedAt: 600 }),
  ];

  const active = filterAndSortNotes(list, {
    search: '',
    subjectFilter: 'all',
    chapterFilter: 'all',
    topicFilter: 'all',
    tagFilter: 'All',
    folderFilter: 'all',
    smartFilter: 'all',
    sortBy: 'updated',
  });
  assert.deepEqual(active.map((n) => n.id), ['b', 'a']); // pinned first

  const byChapter = filterAndSortNotes(list, {
    search: 'heat',
    subjectFilter: 'subj-phys',
    chapterFilter: 'Ch 1',
    topicFilter: 'Heat',
    tagFilter: 'Physics',
    folderFilter: 'all',
    smartFilter: 'favorites',
    sortBy: 'title',
  });
  assert.deepEqual(byChapter.map((n) => n.id), ['a']);

  const checklists = filterAndSortNotes(list, {
    search: '',
    subjectFilter: 'all',
    chapterFilter: 'all',
    topicFilter: 'all',
    tagFilter: 'All',
    folderFilter: 'all',
    smartFilter: 'checklists',
    sortBy: 'updated',
  });
  assert.deepEqual(checklists.map((n) => n.id), ['b']);

  const trashed = filterAndSortNotes(list, {
    search: '',
    subjectFilter: 'all',
    chapterFilter: 'all',
    topicFilter: 'all',
    tagFilter: 'All',
    folderFilter: 'trash',
    smartFilter: 'all',
    sortBy: 'updated',
  });
  assert.deepEqual(trashed.map((n) => n.id), ['d']);
});

// 4. getUniqueChaptersAndTopics deduplicates cleanly
test('getUniqueChaptersAndTopics extracts unique chapters and topics scoped by subject', () => {
  const list: Note[] = [
    makeNote({ id: '1', subjectId: 's1', chapter: 'Ch 1', topic: 'Vectors' }),
    makeNote({ id: '2', subjectId: 's1', chapter: 'Ch 1', topic: 'Scalars' }),
    makeNote({ id: '3', subjectId: 's2', chapter: 'Ch 9', topic: 'Cells' }),
    makeNote({ id: '4', subjectId: 's1', chapter: 'Ch 2', trashedAt: 100 }),
  ];
  const s1 = getUniqueChaptersAndTopics(list, 's1');
  assert.deepEqual(s1.chapters, ['Ch 1']);
  assert.deepEqual(s1.topics, ['Scalars', 'Vectors']);
});

// 5. Outgoing links, backlinks, and rename reference syncing
test('extractOutgoingLinks, getIncomingBacklinks, and getRenameBacklinkPatches handle resolved, missing, trashed, and renamed notes', () => {
  const n1 = makeNote({
    id: 'n1',
    title: 'Thermodynamics',
    content: 'See [[Entropy]], [[Old Note]], and [[Missing Concept]].',
    linkedNoteIds: ['n2'],
  });
  const n2 = makeNote({ id: 'n2', title: 'Entropy', content: 'Links back to [[Thermodynamics]].' });
  const n3 = makeNote({ id: 'n3', title: 'Old Note', content: 'Trash me', trashedAt: 555 });
  const all = [n1, n2, n3];

  const out = extractOutgoingLinks(n1, all);
  assert.deepEqual(
    out.map((o) => `${o.label}:${o.status}`),
    ['Entropy:resolved', 'Old Note:trashed', 'Missing Concept:missing']
  );

  const back = getIncomingBacklinks(n2, all);
  assert.deepEqual(back.map((b) => b.id), ['n1']);

  assert.deepEqual(computeLinkedNoteIds(n1.content, n1.id, all), ['n2']);

  const patches = getRenameBacklinkPatches(all, 'n2', 'Entropy', 'Statistical Entropy');
  assert.equal(patches.length, 1);
  assert.equal(patches[0].id, 'n1');
  assert.ok(patches[0].content.includes('[[Statistical Entropy]]'));
  assert.ok(patches[0].linkedNoteIds.includes('n2'));
});

// 6. Knowledge graph excludes trashed notes, deduplicates edges, and computes degree
test('buildKnowledgeGraph excludes trash, deduplicates edges, and respects maxNodes', () => {
  const list: Note[] = [
    makeNote({ id: 'n1', title: 'Hub', content: '[[A]] [[B]] [[A]]' }),
    makeNote({ id: 'n2', title: 'A', content: '[[Hub]]' }),
    makeNote({ id: 'n3', title: 'B', content: '' }),
    makeNote({ id: 'n4', title: 'Trash', content: '[[Hub]]', trashedAt: 100 }),
  ];
  const g = buildKnowledgeGraph(list, 80);
  assert.equal(g.nodes.length, 3);
  assert.equal(g.totalAvailable, 3);
  assert.equal(g.edges.length, 2); // Hub-A (deduped) and Hub-B
  const hub = g.nodes.find((n) => n.note.id === 'n1')!;
  assert.equal(hub.degree, 2);

  const capped = buildKnowledgeGraph(list, 2);
  assert.equal(capped.nodes.length, 2);
  assert.equal(capped.totalAvailable, 3);
});

// 7. Export, backup validation, and safe merge modes
test('export and JSON backup validation preserve IDs/tags/links and never silently overwrite existing notes', () => {
  const existing = [
    makeNote({ id: 'n1', title: 'Original', content: 'My local text', chapter: 'Ch 1', topic: 'Energy', tags: ['Physics'], linkedNoteIds: ['n2'] }),
  ];
  const md = exportNoteAsMarkdown(existing[0], 'Physics');
  assert.ok(md.includes('id: "n1"'));
  assert.ok(md.includes('chapter: "Ch 1"'));
  assert.ok(md.includes('subject: "Physics"'));

  const txt = exportNoteAsText(existing[0], 'Physics');
  assert.ok(txt.includes('Original'));
  assert.ok(txt.includes('Chapter: Ch 1'));

  // Reject corrupt JSON
  assert.equal(parseAndValidateNotesBackup('{bad json', existing).valid, false);
  assert.equal(parseAndValidateNotesBackup('{"foo": 123}', existing).valid, false);

  // Valid backup containing 1 conflict + 1 new + 1 corrupt
  const backupJson = exportNotesBackupJson([
    makeNote({ id: 'n1', title: 'Incoming Modified', content: 'From backup' }),
    makeNote({ id: 'n2', title: 'Brand New', content: 'Links to [[Original]]', tags: ['Revision'] }),
  ]);
  const validated = parseAndValidateNotesBackup(backupJson, existing);
  assert.equal(validated.valid, true);
  assert.equal(validated.newCount, 1);
  assert.equal(validated.conflictCount, 1);

  // Skip mode keeps local n1 untouched
  const skipped = mergeNotesBackup(existing, validated.incomingNotes, 'skip', () => 'gen-id');
  assert.equal(skipped.added, 1);
  assert.equal(skipped.updated, 0);
  assert.equal(skipped.merged.find((n) => n.id === 'n1')!.content, 'My local text');

  // Copy mode preserves both
  const copied = mergeNotesBackup(existing, validated.incomingNotes, 'copy', () => 'copy-1');
  assert.equal(copied.added, 2);
  assert.equal(copied.merged.length, 3);
  assert.equal(copied.merged.find((n) => n.id === 'n1')!.content, 'My local text');
  assert.equal(copied.merged.find((n) => n.id === 'copy-1')!.content, 'From backup');

  // Update mode replaces matching ID cleanly
  const updated = mergeNotesBackup(existing, validated.incomingNotes, 'update', () => 'gen-id');
  assert.equal(updated.updated, 1);
  assert.equal(updated.merged.find((n) => n.id === 'n1')!.content, 'From backup');
});

console.log(`\nNotes 2.0 tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
