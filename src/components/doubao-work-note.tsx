import {
  DOUBAO_WORK_NOTE,
  DOUBAO_WORK_SOURCES,
  DOUBAO_WORK_VERIFIED,
} from '@/lib/doubao-work-note';

export function DoubaoWorkNote({ locale }: { locale: string }) {
  const language = locale === 'zh' ? 'zh' : 'en';
  return (
    <aside
      className="mb-8 max-w-4xl break-words rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400"
      aria-label={DOUBAO_WORK_NOTE.heading[language]}
      data-plan-notice="doubao-work"
    >
      <p className="font-medium text-zinc-900 dark:text-zinc-100">
        {DOUBAO_WORK_NOTE.heading[language]}
      </p>
      <p className="mt-1 leading-6">{DOUBAO_WORK_NOTE.body[language]}</p>
      <p className="mt-2 leading-6">{DOUBAO_WORK_NOTE.model[language]}</p>
      <p className="mt-3 font-medium text-zinc-900 dark:text-zinc-100">
        {DOUBAO_WORK_NOTE.pricingHeading[language]}
      </p>
      <p className="mt-1 leading-6">{DOUBAO_WORK_NOTE.pricingBody[language]}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 leading-6">
        {DOUBAO_WORK_NOTE.plans[language].map(plan => (
          <li key={plan}>{plan}</li>
        ))}
      </ul>
      <p className="mt-2 leading-6">{DOUBAO_WORK_NOTE.bonus[language]}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span>
          {DOUBAO_WORK_NOTE.verifiedAtLabel[language]}:{' '}
          <time dateTime={DOUBAO_WORK_VERIFIED}>{DOUBAO_WORK_VERIFIED}</time>
        </span>
        {DOUBAO_WORK_SOURCES.map(source => (
          <a key={source.url} className="underline" href={source.url} target="_blank" rel="noopener noreferrer">
            {source.label[language]}
          </a>
        ))}
      </div>
    </aside>
  );
}
