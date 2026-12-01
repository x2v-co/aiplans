import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';

export const SEED_ID = 'catalog-2026-12-01-vertex-cache-or-batch';
export const VERIFIED_AT = new Date('2026-12-01T00:00:00Z');
export const VERTEX_SOURCE = 'https://cloud.google.com/model-garden/pricing';
export const OPENROUTER_SOURCE = 'https://openrouter.ai/google/gemini-4-carbon%3Abatch';
export const OPENROUTER_API = 'https://openrouter.ai/api/v1/models';
export const OPENROUTER_NOTE = `Verified 2026-12-01: OpenRouter google/gemini-4-carbon:batch currently lists input $1 / output $5 / cache-read $0.05 per 1M tokens in its FAQ, JSON-LD, rendered provider row and API. The API publishes no cutoff. This supersedes the prior inferred promo_ends_at and regular prices for this OpenRouter route; those fields are cleared. Sources: ${OPENROUTER_SOURCE} ${OPENROUTER_API}`;

export const TARGETS = [
  { provider: 'vertex-ai', model: 'gemini-4-argon' },
  { provider: 'vertex-ai', model: 'gemini-4-carbon' },
  { provider: 'openrouter', model: 'gemini-4-carbon-batch' },
] as const;

/** Shape expectation only, not a measured production dry-run: all three existing
 * channel rows need updates. Missing providers/models/channels are skipped. */
export const PRODUCTION_SHAPED_DRY_RUN = {
  api_channel_prices: { insert: 0, update: 3 },
} as const;

export function vertexCacheOrBatchSeedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error(`Usage: seed-${SEED_ID}.ts [--dry-run | --apply] [--db]`);
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

type Row = Record<string, unknown> & { id: number };
export interface Step {
  table: 'api_channel_prices';
  target: string;
  action: 'update';
  changes: ReturnType<typeof seedChanges>;
}

/** Manual UPDATE-only repair; no inventory creation or deletes.
 * Official evidence was independently fetched on 2026-12-01; no network lookup.
 * Model Garden Standard Model TABLE 0, Global, starting December 1, 2026:
 * Argon and Carbon cache-read $0.20. Input/output and other tiers stay untouched.
 * Prior art: gemini-4-argon.ts, gemini-4-carbon.ts and
 * catalog-2026-11-11-carbon-ernie.ts; their historical values remain unchanged.
 * Run inside runRehearsable's serializable transaction for DB rehearsal/apply.
 */
export async function seedVertexCacheOrBatch(tx: Sql, apply = false): Promise<Step[]> {
  const one = (rows: Row[], target: string): Row | undefined => {
    if (rows.length > 1) throw new Error(`Ambiguous ${target}; nothing written.`);
    return rows[0];
  };
  const providerSlugs = [...new Set(TARGETS.map(target => target.provider))];
  const modelSlugs = TARGETS.map(target => target.model);
  const providers = await tx<Row[]>`SELECT * FROM providers WHERE slug IN ${tx(providerSlugs)}`;
  const models = await tx<Row[]>`SELECT * FROM models WHERE slug IN ${tx(modelSlugs)}`;
  const owners = new Map(providerSlugs.map(slug => [slug, one(providers.filter(row => row.slug === slug), `providers/${slug}`)]));
  const byModel = new Map(modelSlugs.map(slug => [slug, one(models.filter(row => row.slug === slug), `models/${slug}`)]));
  for (const [slug, provider] of owners) {
    const expected = slug === 'vertex-ai' ? 'cloud' : 'aggregator';
    if (provider?.type != null && provider.type !== expected) throw new Error(`Unexpected providers/${slug} type; nothing written.`);
  }

  const steps: Step[] = [];
  const pending: { id: number; values: Record<string, unknown> }[] = [];
  for (const target of TARGETS) {
    const provider = owners.get(target.provider);
    const model = byModel.get(target.model);
    if (!provider || !model) continue;
    const label = `${target.provider}/${target.model}`;
    const row = one(await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${model.id} AND provider_id = ${provider.id}`, label);
    if (!row) continue;
    if (row.currency !== 'USD' || row.price_unit !== 'per_1m_tokens') {
      throw new Error(`Unexpected currency/unit for ${label}; nothing written.`);
    }
    const values = target.provider === 'vertex-ai' ? {
      cached_input_price_per_1m: 0.2,
      regular_cached_input_price_per_1m: 0.2,
      last_verified: VERIFIED_AT,
    } : {
      input_price_per_1m: 1, output_price_per_1m: 5, cached_input_price_per_1m: 0.05,
      promo_ends_at: null,
      regular_input_price_per_1m: null, regular_output_price_per_1m: null,
      regular_cached_input_price_per_1m: null,
      last_verified: VERIFIED_AT,
      notes: String(row.notes ?? '').includes(OPENROUTER_NOTE)
        ? row.notes : [row.notes, OPENROUTER_NOTE].filter(Boolean).join('\n'),
    };
    const changes = seedChanges(row, values);
    if (!Object.keys(changes).length) continue;
    steps.push({ table: 'api_channel_prices', target: label, action: 'update', changes });
    pending.push({ id: row.id, values: Object.fromEntries(Object.entries(changes).map(([key, change]) => [key, change.to])) });
  }
  // Validate every identity before the first write; the CLI transaction is atomic.
  if (apply) for (const operation of pending) {
    const payload: Record<string, unknown> = { ...operation.values, updated_at: new Date() };
    await tx`UPDATE ${tx('api_channel_prices')} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${operation.id}`;
  }
  return steps;
}

export function seedStepCounts(steps: Step[]) {
  return { api_channel_prices: { insert: 0, update: steps.length } };
}

/** Observed production shapes, not a database dump. Offline rehearsal only. */
export function productionShapedFixture() {
  const base = { currency: 'USD', price_unit: 'per_1m_tokens', is_available: true,
    last_verified: new Date('2026-11-30T00:00:00Z') };
  return {
    providers: [{ id: 1, slug: 'vertex-ai', type: 'cloud' }, { id: 2, slug: 'openrouter', type: 'aggregator' }],
    models: [{ id: 10, slug: 'gemini-4-argon' }, { id: 11, slug: 'gemini-4-carbon' }, { id: 12, slug: 'gemini-4-carbon-batch' }],
    api_channel_prices: [
      { ...base, id: 100, provider_id: 1, model_id: 10, input_price_per_1m: 4, output_price_per_1m: 20,
        cached_input_price_per_1m: null, regular_cached_input_price_per_1m: null },
      { ...base, id: 101, provider_id: 1, model_id: 11, input_price_per_1m: 4, output_price_per_1m: 20,
        cached_input_price_per_1m: 0.1, regular_cached_input_price_per_1m: null },
      { ...base, id: 102, provider_id: 2, model_id: 12, input_price_per_1m: 1, output_price_per_1m: 5,
        cached_input_price_per_1m: 0.05, promo_ends_at: '2026-12-01T08:00:00.000Z',
        regular_input_price_per_1m: 2, regular_output_price_per_1m: 10, regular_cached_input_price_per_1m: 0.1,
        notes: 'Prior inferred Google Batch cutoff; retained historical explanation.' },
    ],
  };
}
