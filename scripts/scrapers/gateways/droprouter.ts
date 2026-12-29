import { z } from 'zod';
import { catalog, reviewedSlug, variant } from './common';

const feed = z.object({
  object: z.literal('list'),
  data: z.array(z.object({
    id: z.string(), kind: z.string(), status: z.string().min(1), pricing: z.unknown(),
  })),
});

// https://droprouter.com/openapi.json specifies USD per million text tokens.
const rates = z.object({
  input_per_million: z.number().positive(),
  output_per_million: z.number().positive(),
  cached_input_per_million: z.number().nonnegative().nullish(),
  currency: z.literal('USD').optional(),
});

export function parseDropRouter(payload: unknown) {
  const variants = [];
  const unavailableModelSlugs: string[] = [];
  const seen = new Set<string>();
  for (const row of feed.parse(payload).data) {
    const slug = reviewedSlug(row.id);
    if (row.kind !== 'text' || !slug) continue;
    if (seen.has(row.id)) throw new Error('Duplicate DropRouter ID ' + row.id);
    seen.add(row.id);
    if (row.status !== 'live') {
      unavailableModelSlugs.push(slug);
      continue;
    }
    const price = rates.parse(row.pricing);
    if (price.output_per_million < price.input_per_million) throw new Error('Inverted DropRouter rates');
    variants.push(variant('droprouter', row.id, {
      group: 'Default', headline: true, input: price.input_per_million,
      output: price.output_per_million, read: price.cached_input_per_million,
      constraints: { model_id: row.id },
    }));
  }
  // 33 reviewed IDs observed on 2026-12-29. Reject truncated catalogs.
  if (seen.size < 25) throw new Error('Incomplete DropRouter catalog');
  return { ...catalog('droprouter', variants, 0), unavailableModelSlugs };
}
