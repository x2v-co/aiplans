import { z } from 'zod';
import { catalog, reviewed, variant } from './common';

const price = z.number().positive();
const tier = z.object({
  conditions: z.tuple([z.object({
    metric: z.literal('input_context_tokens'), operator: z.literal('<='), value: z.number().int().positive(),
  })]).nullable(),
  unit_prices: z.object({ input: price, output: price, cache_read: z.number().nonnegative().optional(), cache_write: price.optional() }),
});
const listing = z.object({
  quota_type: z.literal(0), input_price: price, completion_ratio: price,
  cache_ratio: z.number().nonnegative().optional(), create_cache_ratio: price.optional(),
  billing_unit: z.literal('token').optional(),
  billing_mode: z.literal('tiered_expr').optional(),
  pricing_rules: z.object({
    version: z.literal(1), complete: z.literal(true), has_request_rules: z.literal(false),
    request_rules: z.array(z.unknown()).length(0), tiers: z.array(tier).min(1).max(2),
  }).optional(),
});

export function parseModelflare(payload: unknown) {
  const feed = z.object({
    success: z.literal(true),
    group_ratio: z.record(z.string(), z.number()),
    group_definitions: z.array(z.object({ id: z.string(), public: z.boolean(), kind: z.string(), ratio: z.number() })),
    data: z.array(z.object({ model_name: z.string(), enable_groups: z.array(z.string()) }).passthrough()),
  }).parse(payload);
  const variants = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  for (const row of feed.data) {
    const id = row.model_name;
    if (!reviewed(id) || id.startsWith('deepseek-')) continue;
    if (seen.has(id)) throw new Error('Duplicate Modelflare model ' + id);
    seen.add(id);
    const m = listing.parse(row);
    const tiers = m.pricing_rules?.tiers;
    const limit = tiers?.[0].conditions?.[0].value;
    if (!!m.billing_mode !== !!tiers || (tiers && (tiers.length !== (limit ? 2 : 1) || tiers.at(-1)?.conditions !== null))) {
      throw new Error('Unknown Modelflare tiers for ' + id);
    }
    const bands = tiers?.map(t => t.unit_prices) ?? [{
      input: m.input_price, output: m.input_price * m.completion_ratio,
      cache_read: m.cache_ratio == null ? undefined : m.input_price * m.cache_ratio,
      cache_write: m.create_cache_ratio == null ? undefined : m.input_price * m.create_cache_ratio,
    }];
    // Premium and enterprise offers cannot stand in for the missing standard rate.
    if (id === 'gpt-5.6-luna' && !row.enable_groups.includes('openai-stable') &&
        row.enable_groups.includes('openai-premium') && row.enable_groups.includes('openai-enterprise') &&
        row.enable_groups.every(group => ['openai-premium', 'openai-enterprise', 'openai-award', 'openai-first-topup'].includes(group))) {
      warnings.push('Skipping gpt-5.6-luna without openai-stable. Preserve previous quotes for review.');
      continue;
    }
    for (const group of row.enable_groups) {
      const definition = feed.group_definitions.find(d => d.id === group);
      if (!definition?.public || definition.kind !== 'stable') continue;
      const factor = feed.group_ratio[group];
      if (factor !== definition.ratio || factor <= 0) throw new Error('Invalid Modelflare group ' + group);
      for (const [i, band] of bands.entries()) {
        variants.push(variant('modelflare', id, {
          group, headline: group.endsWith('-stable') && i === 0, limit, long: i > 0,
          input: band.input * factor, output: band.output * factor,
          read: band.cache_read == null ? null : band.cache_read * factor,
          write: band.cache_write == null ? null : band.cache_write * factor,
          constraints: { group_ratio: factor },
        }));
      }
    }
  }
  return { ...catalog('modelflare', variants, 20), warnings };
}
