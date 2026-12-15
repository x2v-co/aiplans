import {
  VOLCENGINE_AGENT_PLAN_DISCOUNT_SOURCE,
  VOLCENGINE_AGENT_PLAN_OVERVIEW_SOURCE,
  VOLCENGINE_AGENT_PLAN_VERIFIED,
  volcengineAgentPlanCopy,
} from '@/lib/volcengine-agent-plan-note';

export function VolcengineAgentPlanNote({ locale }: { locale: string }) {
  const c = volcengineAgentPlanCopy(locale);
  return (
    <section className="mb-8 max-w-4xl space-y-2 rounded-lg border p-4" aria-label={c.heading} data-provider-notice="volcengine-agent-plan">
      <h2 className="text-lg font-semibold">{c.heading}</h2>
      <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{c.body}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm leading-6">
        {c.tiers.map(tier => <li key={tier.name}><strong>{tier.name}</strong>: {tier.text}</li>)}
      </ul>
      <h3 className="font-semibold">{c.discountHeading}</h3>
      <p className="text-sm leading-6">{c.discount}</p>
      <p className="text-sm leading-6">{c.longTerm}</p>
      <p className="text-xs">{c.verifiedAt}: <time dateTime={VOLCENGINE_AGENT_PLAN_VERIFIED}>{VOLCENGINE_AGENT_PLAN_VERIFIED}</time></p>
      <div className="flex flex-wrap gap-3 text-xs">
        <a href={VOLCENGINE_AGENT_PLAN_OVERVIEW_SOURCE} rel="noopener" target="_blank" className="underline">{c.overviewSource}</a>
        <a href={VOLCENGINE_AGENT_PLAN_DISCOUNT_SOURCE} rel="noopener" target="_blank" className="underline">{c.discountSource}</a>
      </div>
    </section>
  );
}
