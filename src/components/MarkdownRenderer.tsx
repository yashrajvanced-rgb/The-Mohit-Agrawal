import type { ReactNode } from 'react';
import { Check, ExternalLink } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
  onToggleChecklistLine?: (lineIndex: number) => void;
  onWikiLinkClick?: (targetTitle: string) => void;
  resolvedTitles?: Set<string>;
  trashedTitles?: Set<string>;
}

function isSafeExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function renderInline(
  text: string,
  onWikiLinkClick?: (target: string) => void,
  resolvedTitles?: Set<string>,
  trashedTitles?: Set<string>
): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(\[\[[^\[\]]+\]\]|\[[^\]]+\]\([^)\s]+\)|==[^=]+==|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('[[') && token.endsWith(']]')) {
      const target = token.slice(2, -2).trim();
      const lower = target.toLowerCase();
      const isTrashed = trashedTitles?.has(lower) ?? false;
      const isMissing = resolvedTitles ? !resolvedTitles.has(lower) && !isTrashed : false;

      parts.push(
        <button
          key={key++}
          type="button"
          onClick={() => onWikiLinkClick?.(target)}
          title={
            isTrashed
              ? 'Linked note is in Trash'
              : isMissing
                ? 'Note does not exist yet — click to create'
                : `Open "${target}"`
          }
          className="focus-ring inline font-medium underline underline-offset-4 transition-opacity hover:opacity-80 cursor-pointer"
          style={{
            color: isTrashed ? 'var(--error)' : isMissing ? 'var(--text-secondary)' : 'var(--aurora)',
            textDecorationStyle: isMissing || isTrashed ? 'dashed' : 'solid',
          }}
        >
          {target}
          {isMissing && <span className="text-[0.8em] ml-0.5 no-underline">?</span>}
        </button>
      );
    } else if (token.startsWith('[') && token.includes('](') && token.endsWith(')')) {
      const splitIdx = token.indexOf('](');
      const label = token.slice(1, splitIdx);
      const url = token.slice(splitIdx + 2, -1);
      if (isSafeExternalUrl(url)) {
        parts.push(
          <a
            key={key++}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring inline-flex items-center gap-0.5 underline underline-offset-4 font-medium hover:opacity-80"
            style={{ color: 'var(--primary)' }}
          >
            <span>{label}</span>
            <ExternalLink size={11} className="inline shrink-0" aria-hidden="true" />
          </a>
        );
      } else {
        parts.push(label);
      }
    } else if (token.startsWith('==') && token.endsWith('==')) {
      parts.push(
        <mark
          key={key++}
          className="px-1 py-0.5 rounded"
          style={{ backgroundColor: 'rgba(240, 190, 82, 0.28)', color: 'inherit' }}
        >
          {token.slice(2, -2)}
        </mark>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-[var(--text-main)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-[var(--surface-raised)] text-[0.9em] font-mono"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

export function MarkdownRenderer({
  content,
  onToggleChecklistLine,
  onWikiLinkClick,
  resolvedTitles,
  trashedTitles,
}: MarkdownRendererProps) {
  const lines = content.split('\n');

  if (!content.trim()) {
    return (
      <p className="text-sm text-[var(--text-secondary)] italic">
        Start writing to preview formatted Markdown, checklists, highlights, code blocks, and [[wiki links]].
      </p>
    );
  }

  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      const startKey = i;
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        <div
          key={`code-${startKey}`}
          className="rounded-xl overflow-hidden border border-[var(--border)] my-3"
          style={{ backgroundColor: 'var(--bg)' }}
        >
          {lang && (
            <div
              className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider border-b border-[var(--border)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {lang}
            </div>
          )}
          <pre className="p-3.5 text-[13px] leading-relaxed font-mono overflow-x-auto text-[var(--text-main)]">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    if (!trimmed) {
      blocks.push(<div key={i} className="h-2" />);
      i += 1;
      continue;
    }
    if (trimmed === '---' || trimmed === '***') {
      blocks.push(<hr key={i} className="border-[var(--border)] my-4" />);
      i += 1;
      continue;
    }
    if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={i} className="font-display text-base font-semibold pt-2">
          {renderInline(line.slice(4), onWikiLinkClick, resolvedTitles, trashedTitles)}
        </h4>
      );
      i += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push(
        <h3 key={i} className="font-display text-lg font-semibold pt-2">
          {renderInline(line.slice(3), onWikiLinkClick, resolvedTitles, trashedTitles)}
        </h3>
      );
      i += 1;
      continue;
    }
    if (line.startsWith('# ')) {
      blocks.push(
        <h2 key={i} className="font-display text-xl font-semibold pt-2">
          {renderInline(line.slice(2), onWikiLinkClick, resolvedTitles, trashedTitles)}
        </h2>
      );
      i += 1;
      continue;
    }

    const checklistMatch = line.match(/^(\s*)- \[([ xX])\] (.*)$/);
    if (checklistMatch) {
      const checked = checklistMatch[2].toLowerCase() === 'x';
      const lineIdx = i;
      blocks.push(
        <button
          key={i}
          type="button"
          onClick={() => onToggleChecklistLine?.(lineIdx)}
          className="focus-ring w-full flex items-start gap-3 text-left py-1 rounded-lg hover:bg-[var(--surface-raised)] px-1 -mx-1 min-h-[36px] transition-colors cursor-pointer"
        >
          <span
            className="mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors"
            style={{
              borderColor: checked ? 'var(--success)' : 'var(--border-strong)',
              backgroundColor: checked ? 'var(--success)' : 'transparent',
              color: '#FFFFFF',
            }}
            aria-hidden="true"
          >
            {checked && <Check size={13} strokeWidth={3} />}
          </span>
          <span className={checked ? 'line-through text-[var(--text-secondary)]' : ''}>
            {renderInline(checklistMatch[3], onWikiLinkClick, resolvedTitles, trashedTitles)}
          </span>
        </button>
      );
      i += 1;
      continue;
    }

    const orderedMatch = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (orderedMatch) {
      blocks.push(
        <div key={i} className="flex items-start gap-2.5 pl-1">
          <span
            className="font-semibold tabular-nums shrink-0 min-w-[1.25rem]"
            style={{ color: 'var(--text-secondary)' }}
          >
            {orderedMatch[1]}.
          </span>
          <span>{renderInline(orderedMatch[2], onWikiLinkClick, resolvedTitles, trashedTitles)}</span>
        </div>
      );
      i += 1;
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      blocks.push(
        <div key={i} className="flex items-start gap-2.5 pl-1">
          <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[var(--text-secondary)] shrink-0" aria-hidden="true" />
          <span>{renderInline(line.slice(2), onWikiLinkClick, resolvedTitles, trashedTitles)}</span>
        </div>
      );
      i += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      blocks.push(
        <blockquote
          key={i}
          className="px-4 py-2.5 rounded-xl border-l-2 bg-[var(--surface-raised)] text-[var(--text-secondary)] italic"
          style={{ borderColor: 'var(--primary)' }}
        >
          {renderInline(line.slice(2), onWikiLinkClick, resolvedTitles, trashedTitles)}
        </blockquote>
      );
      i += 1;
      continue;
    }

    blocks.push(
      <p key={i}>{renderInline(line, onWikiLinkClick, resolvedTitles, trashedTitles)}</p>
    );
    i += 1;
  }

  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed text-[var(--text-main)] max-w-[68ch]">
      {blocks}
    </div>
  );
}
