import {
  isQoderMiniMaxM4FreeNoteActive,
  QODER_MINIMAX_M4_FREE_SOURCE,
  QODER_MINIMAX_M4_FREE_VERIFIED,
  qoderMiniMaxM4FreeCopy,
} from '@/lib/qoder-minimax-m4-free';

export function QoderMiniMaxM4FreeNote({ locale, now = new Date() }: { locale: string; now?: Date }) {
  if (!isQoderMiniMaxM4FreeNoteActive(now)) return null;

  const c = qoderMiniMaxM4FreeCopy(locale);
  return (
    <section className="mb-8 max-w-4xl space-y-2 rounded-lg border p-4" aria-label={c.heading} data-provider-notice="qoder-minimax-m4-free">
      <h2 className="text-lg font-semibold">{c.heading}</h2>
      <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{c.body}</p>
      <p className="text-xs">{c.verifiedAt}: <time dateTime={QODER_MINIMAX_M4_FREE_VERIFIED}>{QODER_MINIMAX_M4_FREE_VERIFIED}</time></p>
      <a href={QODER_MINIMAX_M4_FREE_SOURCE} rel="noopener" target="_blank" className="text-xs underline">{c.source}</a>
    </section>
  );
}
