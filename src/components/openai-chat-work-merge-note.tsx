import {
  OPENAI_CHAT_WORK_MERGE_NOTE,
  OPENAI_CHAT_WORK_MERGE_SOURCES,
  OPENAI_CHAT_WORK_MERGE_VERIFIED,
} from '@/lib/openai-chat-work-merge-note';

export function OpenAIChatWorkMergeNote({ locale }: { locale: string }) {
  const language = locale === 'zh' ? 'zh' : 'en';
  return (
    <aside
      className="my-3 mb-5 max-w-4xl rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400"
      data-plan-notice="openai-chat-work-merge"
    >
      <p className="font-medium text-zinc-900 dark:text-zinc-100">
        {OPENAI_CHAT_WORK_MERGE_NOTE.heading[language]}
      </p>
      <p className="mt-1 leading-6">{OPENAI_CHAT_WORK_MERGE_NOTE.body[language]}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 leading-6">
        {OPENAI_CHAT_WORK_MERGE_NOTE.points[language].map(point => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span>
          {OPENAI_CHAT_WORK_MERGE_NOTE.verifiedAtLabel[language]}:{' '}
          <time dateTime={OPENAI_CHAT_WORK_MERGE_VERIFIED}>{OPENAI_CHAT_WORK_MERGE_VERIFIED}</time>
        </span>
        {OPENAI_CHAT_WORK_MERGE_SOURCES.map(source => (
          <a key={source.url} className="underline" href={source.url} target="_blank" rel="noopener noreferrer">
            {source.label[language]}
          </a>
        ))}
      </div>
    </aside>
  );
}
