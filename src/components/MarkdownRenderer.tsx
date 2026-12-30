import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
  onToggleChecklistLine?: (lineIndex: number) => void;
  onWikiLinkClick?: (targetTitle: string) => void;
}

function renderInline(text: string, onWikiLinkClick?: (target: string) => void): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(\[\[[^\[\]]+\]\]|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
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
      parts.push(
        <button
          key={key++}
          type="button"
          onClick={() => onWikiLinkClick?.(target)}
          className="focus-ring inline font-medium underline underline-offset-4 transition-opacity hover:opacity-80"
          style={{ color: 'var(--aurora)' }}
        >
          {target}
        </button>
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
}: MarkdownRendererProps) {
  const lines = content.split('\n');

  if (!content.trim()) {
    return (
      <p className="text-sm text-[var(--text-secondary)] italic">
        Start writing to preview formatted Markdown, checklists, and [[wiki links]].
      </p>
    );
  }

  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed text-[var(--text-main)]">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={index} className="h-2" />;
        if (trimmed === '---' || trimmed === '***') {
          return <hr key={index} className="border-[var(--border)] my-4" />;
        }
        if (line.startsWith('### ')) {
          return (
            <h4 key={index} className="font-display text-base font-semibold pt-2">
              {renderInline(line.slice(4), onWikiLinkClick)}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={index} className="font-display text-lg font-semibold pt-2">
              {renderInline(line.slice(3), onWikiLinkClick)}
            </h3>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h2 key={index} className="font-display text-xl font-semibold pt-2">
              {renderInline(line.slice(2), onWikiLinkClick)}
            </h2>
          );
        }
        const checklistMatch = line.match(/^(\s*)- \[([ xX])\] (.*)$/);
        if (checklistMatch) {
          const checked = checklistMatch[2].toLowerCase() === 'x';
          return (
            <button
              key={index}
              type="button"
              onClick={() => onToggleChecklistLine?.(index)}
              className="focus-ring w-full flex items-start gap-3 text-left py-1 rounded-lg hover:bg-[var(--surface-raised)] px-1 -mx-1 min-h-[36px] transition-colors"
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
                {renderInline(checklistMatch[3], onWikiLinkClick)}
              </span>
            </button>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={index} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[var(--text-secondary)] shrink-0" aria-hidden="true" />
              <span>{renderInline(line.slice(2), onWikiLinkClick)}</span>
            </div>
          );
        }
        if (line.startsWith('> ')) {
          return (
            <blockquote
              key={index}
              className="px-4 py-2.5 rounded-xl bg-[var(--surface-raised)] text-[var(--text-secondary)] italic"
            >
              {renderInline(line.slice(2), onWikiLinkClick)}
            </blockquote>
          );
        }
        return <p key={index}>{renderInline(line, onWikiLinkClick)}</p>;
      })}
    </div>
  );
}
