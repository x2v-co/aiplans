import { ExternalLink, FileJson, FileText } from 'lucide-react';

export function splitNotePrefix(note: string): { label?: string; body: string } {
  const match = note.match(/^([^：:]{2,28})[：:]\s*(.+)$/);
  if (!match) return { body: note };
  return { label: match[1].trim(), body: match[2].trim() };
}

export function QuotaNotesGrid({
  notes,
  splitPrefix = true,
}: {
  notes: readonly string[];
  splitPrefix?: boolean;
}) {
  if (notes.length === 0) return null;
  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      {notes.map((note) => {
        const parsed = splitPrefix ? splitNotePrefix(note) : { body: note };
        return (
          <div
            key={note}
            className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3.5 text-sm leading-6 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-300"
          >
            {parsed.label && (
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
                {parsed.label}
              </div>
            )}
            <p>{parsed.body}</p>
          </div>
        );
      })}
    </div>
  );
}

export function QuotaEvidenceLinks({
  links,
}: {
  links: { href: string; label: string; external?: boolean; kind?: 'md' | 'json' | 'web' }[];
}) {
  return (
    <div className="mt-5 flex flex-wrap gap-2.5 border-t border-zinc-200/80 pt-4 dark:border-zinc-800">
      {links.map((item) => (
        <a
          key={item.href}
          href={item.href}
          rel={item.external ? 'noopener' : undefined}
          target={item.external ? '_blank' : undefined}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-white hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-zinc-50"
        >
          {item.kind === 'md' && <FileText className="h-3.5 w-3.5 text-zinc-400" />}
          {item.kind === 'json' && <FileJson className="h-3.5 w-3.5 text-zinc-400" />}
          {item.kind === 'web' && <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />}
          <span>{item.label}</span>
        </a>
      ))}
    </div>
  );
}

/**
 * Splits a dense single-string FAQ answer into readable paragraphs on labeled section cues
 * (e.g. Source:, Method:, Key finding:, Scope:) without losing any text.
 */
export function splitFaqParagraphs(answer: string): string[] {
  const parts = answer
    .split(/(?=(?:Source|Method|Key finding|Scope|来源|方法|关键规律|边界)[：:])/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [answer];
}
