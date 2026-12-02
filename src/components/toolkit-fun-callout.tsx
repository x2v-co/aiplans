import { ArrowUpRight, FileCode2 } from 'lucide-react';
import {
  buildToolkitFunUrl,
  getToolkitFunCopy,
  toolkitFunDataset,
  type ToolkitFunVariant,
} from '@/lib/toolkit-fun';

export interface ToolkitFunCalloutProps {
  variant: ToolkitFunVariant;
  locale: string;
  monthlyInputCostUsd?: number | null;
  modelSlug?: string | null;
  modelName?: string | null;
  className?: string;
}

/**
 * Native sister-product callout linking to toolkit.fun/document-to-markdown.
 * Uses rel="noopener noreferrer" (no `sponsored` — owned sister tool) and
 * emits data-channel-slug / data-model-slug so GoogleAnalytics's global
 * outbound listener tracks funnel_outbound_click cleanly without duplicates.
 */
export function ToolkitFunCallout({
  variant,
  locale,
  monthlyInputCostUsd,
  modelSlug,
  modelName,
  className = '',
}: ToolkitFunCalloutProps) {
  const href = buildToolkitFunUrl(variant, variant === 'model' ? modelSlug : undefined);
  const copy = getToolkitFunCopy(variant, locale, monthlyInputCostUsd, modelName);
  const dataset = toolkitFunDataset(variant, modelSlug);

  return (
    <aside
      aria-label={copy.badge}
      className={`rounded-lg border border-sky-200/90 bg-sky-50/70 p-4 sm:p-5 dark:border-sky-900/70 dark:bg-sky-950/25 ${className}`.trim()}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-300">
            <FileCode2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.badge}</span>
          </div>
          <h3 className="text-sm font-semibold text-zinc-900 sm:text-base dark:text-zinc-100">
            {copy.title}
          </h3>
          <p className="text-xs leading-relaxed text-zinc-600 sm:text-sm dark:text-zinc-400">
            {copy.description}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {copy.footnote}
          </p>
        </div>

        <div className="shrink-0">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            {...dataset}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-sky-300 bg-white px-3.5 py-2 text-xs font-semibold text-sky-800 shadow-xs transition-colors hover:bg-sky-100/70 sm:text-sm dark:border-sky-800 dark:bg-zinc-900 dark:text-sky-200 dark:hover:bg-sky-950"
          >
            <span>{copy.cta}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    </aside>
  );
}
