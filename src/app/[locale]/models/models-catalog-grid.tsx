'use client';

import { LimitedTimeOfferFlag } from '@/components/limited-time-offer';
import { ModelLifecycleBadge } from '@/components/model-lifecycle-badge';
import {
  MODEL_FLAG_CHINA,
  MODEL_FLAG_GLOBAL,
  MODEL_FLAG_PROMO,
  type ModelsCatalogPayload,
} from '@/lib/models-catalog-payload';

const GRID_CLASS = [
  'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3',
  '[&>a]:flex [&>a]:h-full [&>a]:min-w-0 [&>a]:flex-col [&>a]:rounded-xl [&>a]:border [&>a]:bg-card [&>a]:p-5 [&>a]:text-card-foreground [&>a]:shadow-sm [&>a]:transition-colors',
  '[&>a:hover]:border-blue-300 [&>a:hover]:bg-blue-50/40 dark:[&>a:hover]:border-blue-800 dark:[&>a:hover]:bg-blue-950/20',
  '[&_img]:h-9 [&_img]:w-9 [&_img]:shrink-0 [&_img]:rounded-lg [&_img]:object-contain',
  '[&_h3]:truncate [&_h3]:text-lg [&_h3]:font-semibold [&>a:hover_h3]:text-blue-600',
  '[&_dl]:mt-4 [&_dl]:grid [&_dl]:grid-cols-2 [&_dl]:gap-3 [&_dl]:text-sm',
  '[&_dt]:text-xs [&_dt]:text-zinc-500 [&_dd]:mt-0.5 [&_dd]:font-medium',
].join(' ');

export function ModelsCatalogGrid({
  payload,
  locale,
}: {
  payload: ModelsCatalogPayload;
  locale: string;
}) {
  const isZh = locale === 'zh';
  const { providers, items } = payload;

  if (items.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        {isZh ? '当前没有未过期的限时优惠。' : 'No limited-time offers are active.'}
      </p>
    );
  }

  const unknownProvider = isZh ? '未知供应商' : 'Unknown provider';
  const noPriceLabel = isZh ? '暂无 API 价格' : 'No API price yet';
  const lblContext = isZh ? '上下文' : 'Context';
  const lblChannels = isZh ? '渠道' : 'Channels';
  const lblLowest = isZh ? '最低价' : 'Lowest price';

  return (
    <div className={GRID_CLASS}>
      {items.map((item) => {
        const provider = item.p !== undefined ? providers[item.p] : undefined;
        const flags = item.f ?? 0;
        const hasBadges = Boolean(flags || item.sv || item.t?.length);

        return (
          <a key={item.s} href={`/${locale}/models/${item.s}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {provider?.l && (
                  <img src={provider.l} alt="" width={36} height={36} loading="lazy" />
                )}
                <div className="min-w-0">
                  <h3>{item.n}</h3>
                  {item.sd && (
                    <ModelLifecycleBadge shutdownDate={item.sd} replacement={item.rm} />
                  )}
                  <p className="truncate text-sm text-zinc-500">
                    {provider?.n ?? unknownProvider}
                  </p>
                </div>
              </div>
              <span aria-hidden="true" className="mt-0.5 shrink-0 text-sm text-zinc-400">
                →
              </span>
            </div>

            <dl>
              <div>
                <dt>{lblContext}</dt>
                <dd>{item.c ?? '—'}</dd>
              </div>
              <div>
                <dt>{lblChannels}</dt>
                <dd>{item.ch}</dd>
              </div>
              <div>
                <dt>Benchmark</dt>
                <dd>{item.e == null ? '—' : item.e.toLocaleString()}</dd>
              </div>
              <div>
                <dt>{lblLowest}</dt>
                <dd>{item.pr ?? noPriceLabel}</dd>
              </div>
            </dl>

            {hasBadges && (
              <div className="mt-4 flex flex-wrap gap-1.5 text-xs [&>span:not(.rounded-full)]:rounded-md [&>span]:px-2 [&>span]:py-0.5 [&>span]:font-medium">
                {Boolean(flags & MODEL_FLAG_GLOBAL) && (
                  <span className="bg-secondary text-secondary-foreground">Global</span>
                )}
                {Boolean(flags & MODEL_FLAG_CHINA) && (
                  <span className="bg-secondary text-secondary-foreground">China</span>
                )}
                {Boolean(flags & MODEL_FLAG_PROMO) && (
                  <LimitedTimeOfferFlag locale={locale} />
                )}
                {item.sv && <span className="border">{item.sv}</span>}
                {item.t?.map((tag) => (
                  <span key={tag} className="border">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </a>
        );
      })}
    </div>
  );
}
