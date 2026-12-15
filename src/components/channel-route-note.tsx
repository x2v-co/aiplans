import { routeInfo } from '@/lib/channel-routes';

/** Source citations stay on the pricing page, even when Visit uses a referral. */
export function ChannelRouteNote({ providerSlug, modelSlug, locale }: {
  providerSlug?: string | null; modelSlug: string; locale: string;
}) {
  const route = routeInfo(providerSlug, modelSlug);
  if (!route) return null;
  const zh = locale === 'zh';
  return (
    <div className="mt-1 flex max-w-64 flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal">
      {route.offer && (
        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {zh ? route.offer.zh : route.offer.en}
        </span>
      )}
      <a href={route.source} target="_blank" rel="noopener noreferrer"
        className="break-all font-mono text-zinc-600 underline decoration-dotted underline-offset-2 hover:text-blue-600 dark:text-zinc-400"
        aria-label={zh ? `核对 ${route.id} 的报价` : `Verify pricing for ${route.id}`}>
        {route.id}
      </a>
    </div>
  );
}
