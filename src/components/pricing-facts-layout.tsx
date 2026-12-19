import type { AiCatalogItem } from '@/lib/ai-vertical-catalog';
import { formatCurrencyAmount } from '@/lib/currency';
import { labelNonLlmPriceKey } from '@/lib/non-llm-price-labels';

export type UsageRateEntry = NonNullable<AiCatalogItem['usageRates']>[number];

export interface GroupedUsageRateItem {
  key: string;
  spec: string;
  fullLabel: string;
  rate: UsageRateEntry;
}

export interface UsageRateGroup {
  title: string;
  items: GroupedUsageRateItem[];
}

const SPEC_BOUNDARY_RE =
  /^(.*?)\s+((?:\d{3,4}[pP]|\d+[kK]|2K|4K|8K|V\d+(?:\.\d+)*|O\d+|audio=|input image|\(|有声|无声|输入图片).*)$/i;

const REGION_PREFIX_RE =
  /^((?:华北|华东|华南|西南|中国香港|日本|德国|美国|新加坡)[^\s]*(?:\s+全球)?|Beijing\s*\([^)]+\)|Tokyo\s+global|Frankfurt\s+global|Virginia\s+global|Hong\s+Kong\s+global|Singapore\s+international)\s+(.+)$/;

const CATEGORY_PREFIX_RE =
  /^(Lyrics-to-song|Prompt-to-song|BGM|(?:text|image|audio|video)\s+(?:input|output))\s+(.+)$/i;

function splitRateLabel(label: string): { group: string; spec: string } | null {
  const regionMatch = label.match(REGION_PREFIX_RE);
  if (regionMatch) {
    return { group: regionMatch[1].trim(), spec: regionMatch[2].trim() };
  }
  const categoryMatch = label.match(CATEGORY_PREFIX_RE);
  if (categoryMatch) {
    return { group: categoryMatch[1].trim(), spec: categoryMatch[2].trim() };
  }
  const specMatch = label.match(SPEC_BOUNDARY_RE);
  if (specMatch && specMatch[1].trim().length >= 2) {
    return { group: specMatch[1].trim(), spec: specMatch[2].trim() };
  }
  return null;
}

/**
 * Group dense usageRates (>= 6 items) by model variant, region, or modality prefix
 * so large pricing tables scan cleanly instead of turning into a flat wall of cells.
 */
export function groupUsageRates(
  rates: UsageRateEntry[],
  locale: string,
): UsageRateGroup[] | null {
  if (rates.length < 6) return null;

  const groupMap = new Map<string, GroupedUsageRateItem[]>();
  let matchedCount = 0;

  for (const rate of rates) {
    const fullLabel = labelNonLlmPriceKey(rate.priceKind, locale);
    const split = splitRateLabel(fullLabel);
    const groupTitle = split ? split.group : (locale === 'zh' ? '其他' : 'Other');
    const spec = split ? split.spec : fullLabel;
    if (split) matchedCount += 1;

    const existing = groupMap.get(groupTitle);
    const entry: GroupedUsageRateItem = {
      key: `${rate.priceKind}/${rate.unit}`,
      spec,
      fullLabel,
      rate,
    };
    if (existing) {
      existing.push(entry);
    } else {
      groupMap.set(groupTitle, [entry]);
    }
  }

  const groups = [...groupMap.entries()].map(([title, items]) => ({ title, items }));
  const hasMultiItemGroup = groups.some((g) => g.items.length >= 2);
  const singleItemGroups = groups.filter((g) => g.items.length === 1).length;
  if (
    groups.length < 2
    || !hasMultiItemGroup
    || matchedCount < Math.ceil(rates.length * 0.6)
    || singleItemGroups * 2 > groups.length
  ) {
    return null;
  }

  return groups;
}

export function formatUsageRateValue(
  rate: UsageRateEntry,
  currency: string | undefined,
  priced: boolean,
  locale: string,
): string {
  if (!priced || !Number.isFinite(rate.price)) {
    return locale === 'zh' ? '待核验' : 'Needs verification';
  }
  const amount = `${rate.approximate ? '≈' : ''}${formatCurrencyAmount(rate.price, currency)}`;
  const unit = labelNonLlmPriceKey(rate.unit, locale);
  return `${amount} / ${unit}`;
}

export function UsageRatesSection({
  rates,
  currency,
  priced,
  locale,
}: {
  rates: UsageRateEntry[];
  currency: string | undefined;
  priced: boolean;
  locale: string;
}) {
  if (rates.length === 0) return null;

  const groups = groupUsageRates(rates, locale);
  if (groups) {
    const gridCols = groups.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2';
    return (
      <div className={`mt-5 grid gap-4 ${gridCols}`}>
        {groups.map((group) => (
          <div
            key={group.title}
            className="overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-50/40 dark:border-zinc-800 dark:bg-zinc-900/30"
          >
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 bg-zinc-100/70 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/80">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {group.title}
              </h3>
              <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {group.items.length}
              </span>
            </div>
            <dl className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
              {group.items.map(({ key, spec, rate }) => (
                <div
                  key={key}
                  className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm transition-colors hover:bg-white/80 dark:hover:bg-zinc-900/60"
                >
                  <dt className="min-w-0 text-zinc-600 dark:text-zinc-300">{spec}</dt>
                  <dd className="shrink-0 text-right font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                    {formatUsageRateValue(rate, currency, priced, locale)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    );
  }

  return (
    <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rates.map((rate) => (
        <div
          key={`${rate.priceKind}/${rate.unit}`}
          className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/40"
        >
          <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {labelNonLlmPriceKey(rate.priceKind, locale)}
          </dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
            {formatUsageRateValue(rate, currency, priced, locale)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface ParsedNoteLine {
  kind: 'paragraph' | 'bullet';
  heading?: string;
  body: string;
}

export function parseCatalogNoteLines(note: string): ParsedNoteLine[] {
  const rawLines = note
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return rawLines.map((line) => {
    const isBullet = /^[•\-*]\s+/.test(line);
    const cleaned = isBullet ? line.replace(/^[•\-*]\s+/, '').trim() : line;
    if (!isBullet) {
      return { kind: 'paragraph', body: cleaned };
    }
    const openParenIdx = cleaned.search(/[（(]/);
    const colonIdx = cleaned.search(/[：:]/);
    if (openParenIdx >= 2 && openParenIdx <= 48 && (colonIdx === -1 || openParenIdx < colonIdx)) {
      let depth = 0;
      let closeIdx = -1;
      for (let i = openParenIdx; i < cleaned.length; i += 1) {
        const ch = cleaned[i];
        if (ch === '（' || ch === '(') depth += 1;
        else if (ch === '）' || ch === ')') {
          depth -= 1;
          if (depth === 0) {
            closeIdx = i;
            break;
          }
        }
      }
      if (closeIdx > openParenIdx && /^[：:]/.test(cleaned.slice(closeIdx + 1).trimStart())) {
        const afterParen = cleaned.slice(closeIdx + 1).trimStart().replace(/^[：:]\s*/, '');
        return {
          kind: 'bullet',
          heading: cleaned.slice(0, openParenIdx).trim(),
          body: `${cleaned.slice(openParenIdx, closeIdx + 1).trim()}：${afterParen}`,
        };
      }
    }
    if (colonIdx > 1 && colonIdx <= 48) {
      return {
        kind: 'bullet',
        heading: cleaned.slice(0, colonIdx).trim(),
        body: cleaned.slice(colonIdx + 1).trim(),
      };
    }
    return { kind: 'bullet', body: cleaned };
  });
}

export function FormattedCatalogNotes({
  note,
  locale,
}: {
  note: string;
  locale: string;
}) {
  const lines = parseCatalogNoteLines(note);
  if (lines.length === 0) return null;

  const paragraphs = lines.filter((line) => line.kind === 'paragraph');
  const bullets = lines.filter((line) => line.kind === 'bullet');

  return (
    <div className="mt-6 border-t border-zinc-200/80 pt-5 dark:border-zinc-800">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
        {locale === 'zh' ? '计费说明与细则' : 'Billing rules & notes'}
      </h3>
      {paragraphs.map((p, idx) => (
        <p
          key={`p-${idx}`}
          className="mt-2.5 text-sm leading-6 text-zinc-600 dark:text-zinc-300"
        >
          {p.body}
        </p>
      ))}
      {bullets.length > 0 && (
        <ul className="mt-3 space-y-2.5">
          {bullets.map((item, idx) => (
            <li
              key={`b-${idx}`}
              className="rounded-lg border border-zinc-200/70 bg-zinc-50/60 px-3.5 py-2.5 text-sm leading-6 text-zinc-600 dark:border-zinc-800/80 dark:bg-zinc-900/40 dark:text-zinc-300"
            >
              {item.heading ? (
                <>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {item.heading}
                  </span>
                  <span className="mx-1 text-zinc-400">·</span>
                  <span>{item.body}</span>
                </>
              ) : (
                item.body
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PricingSummaryList({ pricing }: { pricing: string }) {
  const segments = pricing
    .split(/;\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (segments.length <= 1) {
    return (
      <p className="rounded-lg bg-zinc-50 px-3.5 py-2.5 text-sm font-medium leading-6 text-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-200">
        {pricing}
      </p>
    );
  }

  return (
    <ul className="space-y-1.5">
      {segments.map((segment) => (
        <li
          key={segment}
          className="rounded-lg bg-zinc-50 px-3.5 py-2 text-sm leading-6 text-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-200"
        >
          {segment}
        </li>
      ))}
    </ul>
  );
}
