import { OPENAI_PRIVATE_INFERENCE_NOTE, OPENAI_PRIVATE_INFERENCE_SOURCES } from '@/lib/openai-private-inference';

export function OpenAIPrivateInferenceNote({ locale }: { locale: string }) {
  const language = locale === 'zh' ? 'zh' : 'en';
  return (
    <aside className="my-3 text-sm text-zinc-600 dark:text-zinc-400" data-api-notice="openai-private-inference">
      <p className="font-medium">{OPENAI_PRIVATE_INFERENCE_NOTE.heading[language]}</p>
      <p className="mt-1">{OPENAI_PRIVATE_INFERENCE_NOTE.body[language]}</p>
      <p className="mt-1 flex flex-wrap gap-x-3">
        {OPENAI_PRIVATE_INFERENCE_SOURCES.map(source => (
          <a key={source.url} className="underline" href={source.url} target="_blank" rel="noopener noreferrer">
            {source.label[language]}
          </a>
        ))}
      </p>
    </aside>
  );
}
