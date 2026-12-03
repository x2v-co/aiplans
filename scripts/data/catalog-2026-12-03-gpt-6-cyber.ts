import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';
import { assertCacheWriteHeadlines } from '../utils/variant-headlines';

/** Manual only. Caller owns a serializable transaction. No deletes, provider/model
 * creation, other channels or usage_prices. Requires 「批准 apply seed」 to apply.
 * Official snapshots supplied for 2026-12-03; existing /models/gpt-6-cyber page. */
export const SEED_ID = 'catalog-2026-12-03-gpt-6-cyber';
export const MODEL_SLUG = 'gpt-6-cyber';
export const VERIFIED_DATE = '2026-12-03';
export const VERIFIED_AT = new Date(`${VERIFIED_DATE}T00:00:00Z`);
export const OPENAI_PRICING = 'https://developers.openai.com/api/docs/pricing';
export const MODEL_DOCS = 'https://developers.openai.com/api/docs/models/gpt-6-cyber';
export const CONTEXT_THRESHOLD = 272000;
export const STANDARD_TIERS = [
  { key: 'standard', tier: 'Standard', context: 'short', input: 20, output: 100, cache: 2, write30m: 25, write12h: 50 },
  { key: 'long-context', tier: 'Standard', context: 'long', input: 40, output: 150, cache: 4, write30m: 50, write12h: 100 },
] as const;
export const SEED_TABLES = ['api_channel_prices', 'api_channel_price_variants'] as const;
type Table = typeof SEED_TABLES[number];
type Row = Record<string, unknown> & { id: number | string; is_available?: boolean; availability_locked?: boolean; notes?: string | null };
export interface Step {
  table: Table; target: string; action: 'insert' | 'update' | 'skip';
  changes: ReturnType<typeof seedChanges>; reason?: string;
}

export function seedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error(`Usage: seed-${SEED_ID}.ts [--dry-run | --apply] [--db]`);
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

const officialNote = [
  'Official OpenAI Standard, USD per 1M tokens. Short context ≤272K input tokens: Input $20; Output $100; Cached input (cache read) $2; 30m write $25; 12h write $50.',
  'Long context >272K input tokens: Input $40; Output $150; Cached input (cache read) $4; 30m write $50; 12h write $100.',
  'OpenAI 官方 Standard，每百万 token 美元价格。短上下文（输入 ≤272K token）：Input $20；Output $100；Cached input (cache read) $2；30m write $25；12h write $50。',
  '长上下文（输入 >272K token）：Input $40；Output $150；Cached input (cache read) $4；30m write $50；12h write $100。',
  'Batch (v1/batch): Not supported. Access requires Daybreak Red approval.',
  `Verified ${VERIFIED_DATE}. Sources: ${OPENAI_PRICING} (#cyber-models); ${MODEL_DOCS}`,
].join('\n');
const append = (old: unknown, note: string) => String(old ?? '').includes(note) ? String(old) : [old, note].filter(Boolean).join('\n');

export function cyberVariants(providerId: number, modelId: number) {
  return STANDARD_TIERS.flatMap(tier => ([
    { ttl: '30m', seconds: 1800, write: tier.write30m },
    { ttl: '12h', seconds: 43200, write: tier.write12h },
  ] as const).map(cache => ({
    model_id: modelId, provider_id: providerId,
    variant_key: tier.key + (cache.ttl === '30m' ? '' : '-cache-write-12h'),
    variant_name: `${tier.tier} ${tier.context} context / ${cache.ttl} write`, variant_kind: 'tier',
    input_price_per_1m: tier.input, output_price_per_1m: tier.output, cached_input_price_per_1m: tier.cache,
    cache_create_price_per_1m: cache.write, currency: 'USD', price_unit: 'per_1m_tokens',
    is_available: true, is_public: true, is_self_service: false, is_partner_only: false,
    is_headline: tier.key === 'standard' && cache.ttl === '30m',
    headline_rank: tier.key === 'standard' && cache.ttl === '30m' ? 0 : 1,
    headline_reason: tier.key === 'standard' && cache.ttl === '30m' ? 'Official Standard short-context list price.' : null,
    constraints_json: {
      service_tier: tier.tier, cache_ttl_seconds: cache.seconds,
      ...(tier.context === 'short' ? { max_input_tokens: CONTEXT_THRESHOLD } : { min_input_tokens_exclusive: CONTEXT_THRESHOLD }),
    },
    source_url: OPENAI_PRICING, last_verified: VERIFIED_AT, notes: officialNote,
  })));
}

export async function seedCyber1203(tx: Sql, apply = false): Promise<Step[]> {
  const one = (rows: Row[], target: string, bigintId = false): Row | null => {
    if (rows.length > 1) throw new Error(`Ambiguous ${target}; nothing written.`);
    const row = rows[0] ?? null;
    // postgres.js decodes bigserial variant IDs as decimal strings. Retain those
    // exact IDs for UPDATE; provider/model/channel IDs are ordinary integers.
    if (row && !(typeof row.id === 'number' && Number.isSafeInteger(row.id) && row.id > 0) &&
        !(bigintId && typeof row.id === 'string' && /^[1-9]\d*$/.test(row.id))) {
      throw new Error(`Unexpected ${target} id; nothing written.`);
    }
    return row;
  };
  const skipped = (reason: string): Step[] => [{ table: 'api_channel_prices', target: `openai/${MODEL_SLUG}`, action: 'skip', changes: {}, reason }];
  const owner = one(await tx<Row[]>`SELECT * FROM providers WHERE slug = ${'openai'}`, 'providers/openai');
  if (!owner) return skipped('Missing official OpenAI provider; no inventory created.');
  if (!['official', 'producer'].includes(String(owner.type))) throw new Error('Unexpected providers/openai type; nothing written.');
  const model = one(await tx<Row[]>`SELECT * FROM models WHERE slug = ${MODEL_SLUG}`, `models/${MODEL_SLUG}`);
  if (!model) return skipped('Missing existing gpt-6-cyber model; not inserted.');
  const channel = one(await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${model.id} AND provider_id = ${owner.id}`, `OpenAI/${MODEL_SLUG}`);
  const variants = await tx<Row[]>`SELECT * FROM api_channel_price_variants WHERE model_id = ${model.id} AND provider_id = ${owner.id}`;
  for (const key of new Set(variants.map(row => row.variant_key))) one(variants.filter(row => row.variant_key === key), `OpenAI/${MODEL_SLUG}/${key}`, true);
  if (variants.some(row => row.is_headline === true && row.variant_key !== 'standard')) throw new Error('Unexpected OpenAI cyber headline variant; nothing written.');

  const steps: Step[] = [];
  const pending: { table: Table; existing: Row | null; values: Record<string, unknown> }[] = [];
  const save = (table: Table, existing: Row | null, values: Record<string, unknown>, target: string) => {
    const changes = seedChanges(existing, values);
    if (Object.keys(changes).length) {
      steps.push({ table, target, action: existing ? 'update' : 'insert', changes });
      pending.push({ table, existing, values });
    }
    return { ...existing, ...values };
  };
  const standard = save('api_channel_prices', channel, retainLockedUnavailable({
    model_id: model.id, provider_id: owner.id,
    input_price_per_1m: 20, output_price_per_1m: 100, cached_input_price_per_1m: 2,
    // Base table has no cache_create_price_per_1m column. The Standard headline
    // variant carries the 30m write price; both TTLs remain separate variants.
    currency: 'USD', price_unit: 'per_1m_tokens', is_available: true, last_verified: VERIFIED_AT,
    notes: append(channel?.notes, officialNote),
  }, channel), `openai/${MODEL_SLUG}`);
  const desired = cyberVariants(Number(owner.id), Number(model.id));
  const projected = desired.map(values => {
    const old = one(variants.filter(row => row.variant_key === values.variant_key), `OpenAI/${MODEL_SLUG}/${values.variant_key}`, true);
    return save('api_channel_price_variants', old, retainLockedUnavailable({
      ...values, is_available: standard.is_available !== false, notes: append(old?.notes, values.notes),
    }, old), `openai/${MODEL_SLUG}/${values.variant_key}`);
  });
  assertCacheWriteHeadlines([
    ...variants.filter(row => !desired.some(value => value.variant_key === row.variant_key)), ...projected,
  ], [standard]);

  // All identities, the complete diff and the projected headline are validated
  // before the first write. runRehearsable owns commit/rollback at the CLI layer.
  if (apply) for (const operation of pending) {
    const payload: Record<string, unknown> = { ...operation.values, updated_at: new Date() };
    if (operation.existing) await tx`UPDATE ${tx(operation.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${operation.existing.id}`;
    else await tx`INSERT INTO ${tx(operation.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
  }
  return steps;
}

export function seedStepCounts(steps: Step[]) {
  const counts = Object.fromEntries(SEED_TABLES.map(table => [table, { insert: 0, update: 0, skip: 0 }])) as Record<Table, Record<Step['action'], number>>;
  for (const step of steps) counts[step.table][step.action]++;
  return counts;
}

/** Supplied production shape, not a live database inspection. */
export function offlineFixture1203() {
  return {
    providers: [{ id: 1, slug: 'openai', type: 'official' }],
    models: [{ id: 10, slug: MODEL_SLUG, name: 'GPT-6 Cyber', type: 'llm', provider_ids: [1] }],
    api_channel_prices: [{
      id: 20, model_id: 10, provider_id: 1,
      input_price_per_1m: 20, output_price_per_1m: 100, cached_input_price_per_1m: 2,
      currency: 'USD', price_unit: 'per_1m_tokens', is_available: true,
      last_verified: new Date('2026-12-02T00:00:00Z'), notes: 'Existing official short-context prices.',
    }],
  };
}
