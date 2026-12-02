import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

/** Manual-only, open-only catalog seed. Apply only after approval; never part of rollout.
 * Evidence was independently fetched 2026-12-02 08:23 Asia/Singapore; no recrawl.
 * Only existing amazon-ergo-1-0 inventory is eligible. No deletes or OpenRouter writes.
 */
export const SEED_ID = 'catalog-2026-12-02-amazon-ergo-bedrock';
export const MODEL_SLUG = 'amazon-ergo-1-0';
export const SOURCE_URL = 'https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-ergo-1-0.html';
export const VERIFIED_AT = new Date('2026-12-02T00:23:35Z');
export const SAME_RATE_NOTE = 'Amazon Ergo-1.0 supports Standard (on-demand), Flex, and Batch service tiers at the same rate. They are available through the same US Geo and Global cross-Region inference profiles and source Regions as Standard tier.';
export const REGION_NOTE = 'The official regional availability table does not list China regions (cn-north-1 / cn-northwest-1).';
export const OFFICIAL_QUOTES = [
  { key: 'official-global-cris-standard', name: 'Official Global CRIS (Standard tier)', profile: 'global.amazon.ergo-1.0', input: 1, output: 3, read: 0.03, write: 1.25 },
  { key: 'official-us-cris-standard', name: 'Official US CRIS (Standard tier)', profile: 'us.amazon.ergo-1.0', input: 1.1, output: 3.3, read: 0.033, write: 1.375 },
] as const;
export const OFFICIAL_NOTES = [
  'Official Amazon Bedrock on-demand prices, USD per 1M tokens: Global CRIS Standard input $1.00 / output $3.00 / cache read $0.03 / cache write $1.25; US CRIS Standard input $1.10 / output $3.30 / cache read $0.033 / cache write $1.375. Cache write TTL 30 mins.',
  SAME_RATE_NOTE, REGION_NOTE, `Source: ${SOURCE_URL}. Verified 2026-12-02 (08:23:35 Asia/Singapore).`,
].join('\n');

export function amazonErgoSeedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error(`Usage: seed-${SEED_ID}.ts [--dry-run | --apply] [--db]`);
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

type Row = Record<string, unknown> & { id: number; notes?: string | null; is_available?: boolean | null; availability_locked?: boolean | null };
export const SEED_TABLES = ['providers', 'model_offical', 'api_channel_prices', 'api_channel_price_variants'] as const;
type Table = typeof SEED_TABLES[number];
export interface Step { table: Table; target: string; action: 'insert' | 'update'; changes: ReturnType<typeof seedChanges> }
export interface SeedResult { status: 'ready' | 'skipped-model-missing'; providerSlug: string | null; steps: Step[] }

/** NOT a measured production dry-run: assumes an existing official Amazon producer,
 * no producer link, no official channel and no official variants. Existing links/quotes
 * reduce inserts; an absent official producer adds one providers insert. */
export const PRODUCTION_SHAPED_DRY_RUN = {
  providers: { insert: 0, update: 0 },
  model_offical: { insert: 1, update: 0 },
  api_channel_prices: { insert: 1, update: 0 },
  api_channel_price_variants: { insert: 2, update: 0 },
} as const;

const appendNotes = (old: unknown) => String(old ?? '').includes(OFFICIAL_NOTES)
  ? String(old) : [old, OFFICIAL_NOTES].filter(Boolean).join('\n');

/** Caller owns a serializable transaction. Validate all identities before any writes.
 * Reuse an existing Amazon official/producer, including Bedrock if typed official.
 * aws-bedrock is normally cloud: keep that shared provider unchanged. The model page
 * requires official/producer for its Official card, so create amazon only if none exists.
 */
export async function seedAmazonErgoBedrock(tx: Sql, apply = false): Promise<SeedResult> {
  const one = (rows: Row[], target: string): Row | null => {
    if (rows.length > 1) throw new Error(`Ambiguous ${target}; nothing written.`);
    return rows[0] ?? null;
  };
  const model = one(await tx<Row[]>`SELECT * FROM models WHERE slug = ${MODEL_SLUG}`, `models/${MODEL_SLUG}`);
  if (!model) return { status: 'skipped-model-missing', providerSlug: null, steps: [] };

  const providers = await tx<Row[]>`SELECT * FROM ${tx('providers')}`;
  const amazonProviders = providers.filter(row =>
    /^(?:amazon|aws|bedrock)(?:[-_]|$)/i.test(String(row.slug)) || /\b(?:amazon|aws|bedrock)\b/i.test(String(row.name)));
  const owner = one(amazonProviders.filter(row => ['official', 'producer'].includes(String(row.type))), 'Amazon official/producer providers');
  const amazonSlug = providers.filter(row => row.slug === 'amazon');
  if (!owner && amazonSlug.length) throw new Error('Unexpected providers/amazon type; nothing written.');
  if (owner && providers.filter(row => row.slug === owner.slug).length !== 1) throw new Error('Ambiguous Amazon provider slug; nothing written.');

  const link = one(await tx<Row[]>`SELECT * FROM model_offical WHERE model_id = ${model.id}`, `model_offical/${MODEL_SLUG}`);
  if (link?.producer_id != null && (!owner || Number(link.producer_id) !== owner.id)) {
    throw new Error('Unexpected existing Amazon Ergo producer link; nothing written.');
  }
  const channels = owner ? await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${model.id} AND provider_id = ${owner.id}` : [];
  const channel = one(channels, `official channel/${MODEL_SLUG}`);
  const variants = owner ? await tx<Row[]>`SELECT * FROM api_channel_price_variants WHERE model_id = ${model.id} AND provider_id = ${owner.id}` : [];
  const byKey = new Map(OFFICIAL_QUOTES.map(quote => [quote.key, one(variants.filter(row => row.variant_key === quote.key), `official variant/${quote.key}`)]));
  if (variants.some(row => row.is_headline === true && row.variant_key !== OFFICIAL_QUOTES[0].key)) {
    throw new Error('Unexpected existing official headline variant; review before seeding; nothing written.');
  }

  const steps: Step[] = [];
  const pending: { table: Table; old: Row | null; values: Record<string, unknown>; id: number }[] = [];
  let previewId = -1;
  const save = (table: Table, old: Row | null, values: Record<string, unknown>, target: string): Row => {
    const changes = seedChanges(old, values);
    if (!Object.keys(changes).length) return old!;
    const id = old?.id ?? previewId--;
    steps.push({ table, target, action: old ? 'update' : 'insert', changes });
    pending.push({ table, old, values, id });
    return { ...old, ...values, id };
  };
  const provider = owner ?? save('providers', null, {
    slug: 'amazon', name: 'Amazon', type: 'official', website: 'https://aws.amazon.com/bedrock/',
    pricing_url: SOURCE_URL, access_from_china: null,
    notes: `Amazon producer; official Ergo quotes are served by Amazon Bedrock. Source: ${SOURCE_URL}. Verified 2026-12-02.`,
  }, 'amazon');
  // model_offical has created_at, but no updated_at column.
  save('model_offical', link, { model_id: model.id, producer_id: provider.id }, MODEL_SLUG);
  const common = {
    model_id: model.id, provider_id: provider.id, currency: 'USD', price_unit: 'per_1m_tokens',
    is_available: true, last_verified: VERIFIED_AT,
  };
  save('api_channel_prices', channel, retainLockedUnavailable({
    ...common, input_price_per_1m: 1, output_price_per_1m: 3, cached_input_price_per_1m: 0.03,
    promo_ends_at: null, regular_input_price_per_1m: null, regular_output_price_per_1m: null, regular_cached_input_price_per_1m: null,
    notes: appendNotes(channel?.notes),
  }, channel), `${provider.slug}/${MODEL_SLUG}`);
  for (const [index, quote] of OFFICIAL_QUOTES.entries()) {
    const old = byKey.get(quote.key) ?? null;
    save('api_channel_price_variants', old, retainLockedUnavailable({
      ...common, variant_key: quote.key, variant_name: quote.name, variant_kind: 'region',
      input_price_per_1m: quote.input, output_price_per_1m: quote.output,
      cached_input_price_per_1m: quote.read, cache_create_price_per_1m: quote.write,
      is_public: true, is_self_service: true, is_partner_only: false,
      is_headline: index === 0, headline_rank: index,
      headline_reason: index === 0 ? 'Official Global CRIS Standard on-demand list price; matches official channel.' : 'Official US CRIS Standard on-demand list price.',
      source_url: SOURCE_URL,
      constraints_json: {
        ...((old?.constraints_json as Record<string, unknown> | null) ?? {}),
        inference_profile: quote.profile, service_tier: 'standard', cache_write_ttl_minutes: 30,
        flex_batch_same_rate: true,
      },
      notes: appendNotes(old?.notes),
    }, old), `${provider.slug}/${MODEL_SLUG}/${quote.key}`);
  }

  if (apply) {
    const ids = new Map<number, number>();
    for (const operation of pending) {
      const payload: Record<string, unknown> = {
        ...operation.values, ...(operation.table === 'model_offical' ? {} : { updated_at: new Date() }),
      };
      if (typeof payload.provider_id === 'number' && payload.provider_id < 0) payload.provider_id = ids.get(payload.provider_id)!;
      if (typeof payload.producer_id === 'number' && payload.producer_id < 0) payload.producer_id = ids.get(payload.producer_id)!;
      if (operation.old) await tx`UPDATE ${tx(operation.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${operation.old.id}`;
      else {
        const [inserted] = await tx<Row[]>`INSERT INTO ${tx(operation.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
        ids.set(operation.id, inserted.id);
      }
    }
  }
  return { status: 'ready', providerSlug: String(provider.slug), steps };
}

export function seedStepCounts(steps: Step[]) {
  const counts = Object.fromEntries(SEED_TABLES.map(table => [table, { insert: 0, update: 0 }])) as Record<Table, { insert: number; update: number }>;
  for (const step of steps) counts[step.table][step.action]++;
  return counts;
}

/** Production-shaped rehearsal only; existing OpenRouter rows are deliberately present. */
export function amazonErgoOfflineRows() {
  return {
    providers: [
      { id: 40, slug: 'amazon', name: 'Amazon', type: 'official' },
      { id: 41, slug: 'aws-bedrock', name: 'AWS Bedrock', type: 'cloud' },
      { id: 42, slug: 'openrouter', name: 'OpenRouter', type: 'aggregator' },
    ],
    models: [{ id: 100, slug: MODEL_SLUG, name: 'Ergo 1.0', type: 'llm', provider_ids: [40] }],
    api_channel_prices: [{ id: 200, model_id: 100, provider_id: 42, input_price_per_1m: 1, output_price_per_1m: 3, cached_input_price_per_1m: 0.03, last_verified: new Date('2026-12-01T00:00:00Z') }],
    api_channel_price_variants: [
      { id: 300, model_id: 100, provider_id: 42, variant_key: 'amazon-bedrock-global', variant_name: 'Amazon Bedrock', input_price_per_1m: 1, output_price_per_1m: 3, cached_input_price_per_1m: 0.03, is_headline: true },
      { id: 301, model_id: 100, provider_id: 42, variant_key: 'amazon-bedrock-other', variant_name: 'Amazon Bedrock', input_price_per_1m: 1.1, output_price_per_1m: 3.3, is_headline: false },
    ],
  };
}
