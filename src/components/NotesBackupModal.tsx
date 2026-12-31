import React, { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Upload, X } from 'lucide-react';
import type { Note } from '../types';
import { downloadTextFile, generateId } from '../utils';
import {
  exportNotesBackupJson,
  mergeNotesBackup,
  parseAndValidateNotesBackup,
  type BackupMergeMode,
  type BackupValidationResult,
} from '../notesEngine';

interface NotesBackupModalProps {
  open: boolean;
  onClose: () => void;
  notes: Note[];
  onApplyMergedNotes: (merged: Note[], summary: string) => void;
}

export const NotesBackupModal: React.FC<NotesBackupModalProps> = ({
  open,
  onClose,
  notes,
  onApplyMergedNotes,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [mergeMode, setMergeMode] = useState<BackupMergeMode>('skip');
  const [fileName, setFileName] = useState('');

  if (!open) return null;

  const handleExportJson = () => {
    const json = exportNotesBackupJson(notes);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`arthovate-notes-backup-${stamp}.json`, json, 'application/json;charset=utf-8');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const result = parseAndValidateNotesBackup(raw, notes);
      setValidation(result);
    };
    reader.onerror = () => {
      setValidation({
        valid: false,
        error: 'Could not read the selected file.',
        incomingNotes: [],
        newCount: 0,
        conflictCount: 0,
        skippedCount: 0,
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = () => {
    if (!validation || !validation.valid) return;
    const { merged, added, updated } = mergeNotesBackup(
      notes,
      validation.incomingNotes,
      mergeMode,
      generateId
    );
    const parts: string[] = [];
    if (added > 0) parts.push(`${added} added`);
    if (updated > 0) parts.push(`${updated} updated`);
    const summary = parts.length > 0 ? `Backup restored (${parts.join(', ')})` : 'No changes applied';
    onApplyMergedNotes(merged, summary);
    setValidation(null);
    setFileName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm motion-modal-backdrop"
      style={{ backgroundColor: 'var(--scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Notes backup and restore"
      onClick={onClose}
    >
      <div
        className="sheet-surface w-full max-w-md p-5 space-y-4 border border-[var(--border-strong)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-main)]">
              Backup &amp; restore notes
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Offline JSON backup preserves IDs, tags, chapters, topics, colors, versions, and links.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup modal"
            className="focus-ring w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Export section */}
        <div className="rounded-xl p-3.5 border border-[var(--border)] bg-[var(--bg)] flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--text-main)]">Export backup</div>
            <div className="text-xs text-[var(--text-secondary)]">
              {notes.length} {notes.length === 1 ? 'note' : 'notes'} saved locally
            </div>
          </div>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={notes.length === 0}
            className="btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Download size={13} />
            Export JSON
          </button>
        </div>

        {/* Restore section */}
        <div className="rounded-xl p-3.5 border border-[var(--border)] bg-[var(--bg)] space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[var(--text-main)]">Restore from JSON</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Validates first — never overwrites silently
              </div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-main)] hover:bg-[var(--surface-raised)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Upload size={13} />
              Choose file
            </button>
          </div>

          {validation && !validation.valid && (
            <div
              className="rounded-lg p-3 text-xs flex items-start gap-2"
              style={{ backgroundColor: 'var(--error-soft)', color: 'var(--error)' }}
              role="alert"
            >
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>{validation.error}</span>
            </div>
          )}

          {validation && validation.valid && (
            <div className="space-y-3 pt-1 border-t border-[var(--border)]">
              <div className="flex items-start gap-2 text-xs" style={{ color: 'var(--success)' }}>
                <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[var(--text-main)]">{fileName}</span> validated:{' '}
                  <strong>{validation.newCount} new</strong>
                  {validation.conflictCount > 0 && (
                    <>, <strong>{validation.conflictCount} matching existing IDs</strong></>
                  )}
                  {validation.skippedCount > 0 && <>, {validation.skippedCount} invalid skipped</>}.
                </div>
              </div>

              {validation.conflictCount > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    For matching note IDs:
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        { id: 'skip', label: 'Skip existing (safest)', desc: 'Keep your current versions untouched' },
                        { id: 'copy', label: 'Import as copies', desc: 'Keep both versions with new IDs' },
                        { id: 'update', label: 'Replace matching IDs', desc: 'Update local notes with backup version' },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.id}
                        className="flex items-start gap-2 p-2 rounded-lg border cursor-pointer text-xs"
                        style={{
                          borderColor: mergeMode === opt.id ? 'var(--primary)' : 'var(--border)',
                          backgroundColor: mergeMode === opt.id ? 'var(--primary-soft)' : 'var(--surface)',
                        }}
                      >
                        <input
                          type="radio"
                          name="backupMergeMode"
                          checked={mergeMode === opt.id}
                          onChange={() => setMergeMode(opt.id)}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="font-semibold text-[var(--text-main)]">{opt.label}</div>
                          <div className="text-[11px] text-[var(--text-secondary)]">{opt.desc}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setValidation(null);
                    setFileName('');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestore}
                  className="btn-primary px-3.5 py-1.5 text-xs cursor-pointer"
                >
                  Apply restore
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
