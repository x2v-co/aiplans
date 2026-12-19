import {
  QWEN_TOKEN_PLAN_CN_SOURCE,
  QWEN_TOKEN_PLAN_INTL_SOURCE,
  QWEN_TOKEN_PLAN_NIGHT_VERIFIED,
  QWEN_TOKEN_PLAN_VERIFIED,
  qwenTokenPlanCopy,
} from '@/lib/qwen-token-plan-note';

export function QwenTokenPlanNote({ locale }: { locale: string }) {
  const c = qwenTokenPlanCopy(locale);
  return (
    <section className="mb-8 max-w-4xl space-y-2 rounded-lg border p-4" aria-label={c.heading} data-provider-notice="qwen-token-plan">
      <h2 className="text-lg font-semibold">{c.heading}</h2>
      <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{c.body}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm leading-6">
        {c.tiers.map(tier => <li key={tier.name}><strong>{tier.name}</strong>: {tier.text}</li>)}
      </ul>
      <p className="text-xs">{c.verifiedAt}: <time dateTime={QWEN_TOKEN_PLAN_VERIFIED}>{QWEN_TOKEN_PLAN_VERIFIED}</time></p>
      <div className="flex flex-wrap gap-3 text-xs">
        <a href={QWEN_TOKEN_PLAN_CN_SOURCE} rel="noopener" target="_blank" className="underline">{c.cnSource}</a>
        <a href={QWEN_TOKEN_PLAN_INTL_SOURCE} rel="noopener" target="_blank" className="underline">{c.intlSource}</a>
      </div>
      <div className="space-y-2 border-t pt-3" data-token-plan-offer="night-discount">
        <p className="text-sm leading-6">{c.offPeakDiscount}</p>
        <p className="text-sm leading-6">{c.nightDiscount}</p>
        <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{c.discountTerms}</p>
        <p className="text-xs">{c.verifiedAt}: <time dateTime={QWEN_TOKEN_PLAN_NIGHT_VERIFIED}>{QWEN_TOKEN_PLAN_NIGHT_VERIFIED}</time></p>
        <a href={QWEN_TOKEN_PLAN_CN_SOURCE} rel="noopener" target="_blank" className="text-xs underline">{c.cnSource}</a>
      </div>
    </section>
  );
}
