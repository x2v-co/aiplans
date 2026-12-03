import { chatGptDotsNote } from '@/lib/chatgpt-dots-notes';

export function ChatGptDotsNote({ slug, locale }: { slug?: string | null; locale: string }) {
  const note = chatGptDotsNote(slug, locale);
  if (!note) return null;
  return (
    <p className="my-3 text-xs text-amber-700 dark:text-amber-400" data-plan-notice="chatgpt-dots">
      {note.text}{' '}
      {note.sources.map((source, index) => (
        <span key={source.url}>
          {index > 0 && ' · '}
          <a className="underline" href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a>
        </span>
      ))}
    </p>
  );
}
