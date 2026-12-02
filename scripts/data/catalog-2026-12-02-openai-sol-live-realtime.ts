import type { Sql } from 'postgres';
import {
  GPT_LIVE_1_1202, GPT_LIVE_11_1202, GPT_REALTIME_2_1202,
  OPENAI_PRICING_1202, SOL_TIERS_1202, VERIFIED_1202,
} from '../../src/lib/catalog-2026-12-02-openai-sol-live-realtime';
import { verticalModelDescription } from './catalog-audit-vertical';
import { modelCapabilities } from './catalog-2026-11-04';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';
import { assertCacheWriteHeadlines } from '../utils/variant-headlines';

/** Manual-only, OpenAI official channel only. No deletes or provider creation.
 * Caller owns a serializable transaction; validate the complete diff before writes.
 * Do not apply until the operator says 「批准 apply seed」. */
export const SEED_ID = 'catalog-2026-12-02-openai-sol-live-realtime';
export const VERIFIED_AT = new Date(`${VERIFIED_1202}T00:00:00Z`);
export const MODEL_SLUGS = ['gpt-5.6-sol', 'gpt-live-1', 'gpt-live-1.1', 'gpt-realtime-2'];
export const SEED_TABLES = ['models', 'api_channel_prices', 'api_channel_price_variants', 'usage_prices'] as const;
type Table = typeof SEED_TABLES[number];
type Row = Record<string, unknown> & { id: number; is_available?: boolean; availability_locked?: boolean; notes?: string | null };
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

const evidence = (note: string) => `${note} Verified ${VERIFIED_1202}. Source: ${OPENAI_PRICING_1202}`;
const append = (old: unknown, note: string) => String(old ?? '').includes(note) ? String(old) : [old, note].filter(Boolean).join('\n');

/** Replace stale generated voice copy in either locale, retaining unrelated lines.
 * The supplied ZH production snapshot also carries the same stale English lead. */
export function correctedVoiceDescription(old: unknown, description: string) {
  if (String(old ?? '').includes(description)) return String(old);
  const kept = String(old ?? '').split('\n').filter(line => line.trim() && !(
    /ChatGPT-only|ChatGPT Voice|No API|subscription_only|subscription_included|not-commercial|仅限.*ChatGPT|ChatGPT.*专属|无 API|没有 API/i.test(line) ||
    /^Status: .*Pricing confidence: .*Unit: .*Last verified:/.test(line) || /^Sources:/.test(line)
  ));
  return [...kept, description].join('\n');
}

export function solVariants(providerId: number, modelId: number) {
  return SOL_TIERS_1202.flatMap(tier => ([
    { ttl: '30m', seconds: 1800, write: tier.write30m },
    { ttl: '12h', seconds: 43200, write: tier.write12h },
  ] as const).map(cache => ({
    model_id: modelId, provider_id: providerId,
    variant_key: tier.key + (cache.ttl === '30m' ? '' : '-cache-write-12h'),
    variant_name: `${tier.tier} ${tier.context} context / ${cache.ttl} cache write`, variant_kind: 'tier',
    input_price_per_1m: tier.input, output_price_per_1m: tier.output, cached_input_price_per_1m: tier.cache,
    cache_create_price_per_1m: cache.write, currency: 'USD', price_unit: 'per_1m_tokens',
    is_available: true, is_public: true, is_self_service: true, is_partner_only: false,
    is_headline: tier.key === 'standard' && cache.ttl === '30m',
    headline_rank: tier.key === 'standard' && cache.ttl === '30m' ? 0 : 1,
    headline_reason: tier.key === 'standard' && cache.ttl === '30m' ? 'Official Standard short-context list price.' : null,
    constraints_json: {
      service_tier: tier.tier, cache_ttl_seconds: cache.seconds,
      ...(tier.context === 'short' ? { max_input_tokens: 272000 } : { min_input_tokens_exclusive: 272000 }),
    },
    source_url: OPENAI_PRICING_1202, last_verified: VERIFIED_AT,
    notes: evidence(`${tier.tier} ${tier.context} context: input/output/cache-read and ${cache.ttl} cache-write, USD per 1M tokens. Short ≤272K input tokens; long >272K.`),
  })));
}

export async function seedOpenAI1202(tx: Sql, apply = false): Promise<Step[]> {
  const one = (rows: Row[], target: string): Row | null => {
    if (rows.length > 1) throw new Error(`Ambiguous ${target}; nothing written.`);
    return rows[0] ?? null;
  };
  const owner = one(await tx<Row[]>`SELECT * FROM providers WHERE slug = ${'openai'}`, 'providers/openai');
  const steps: Step[] = [];
  const skip = (target: string, reason: string) => steps.push({ table: 'models', target, action: 'skip', changes: {}, reason });
  if (!owner) {
    for (const slug of MODEL_SLUGS) skip(slug, 'Missing official OpenAI provider; no inventory created.');
    return steps;
  }
  if (!['official', 'producer'].includes(String(owner.type))) throw new Error('Unexpected providers/openai type; nothing written.');
  const rows = await tx<Row[]>`SELECT * FROM models WHERE slug IN ${tx(MODEL_SLUGS)}`;
  const models = new Map(MODEL_SLUGS.map(slug => [slug, one(rows.filter(row => row.slug === slug), `models/${slug}`)]));
  const pending: { table: Table; existing: Row | null; values: Record<string, unknown>; id: number }[] = [];
  let previewId = -1;
  const save = (table: Table, existing: Row | null, values: Record<string, unknown>, target: string): Row => {
    const changes = seedChanges(existing, values);
    if (!Object.keys(changes).length) return existing!;
    const id = existing?.id ?? previewId--;
    steps.push({ table, target, action: existing ? 'update' : 'insert', changes });
    pending.push({ table, existing, values, id });
    return { ...existing, ...values, id };
  };
  const channel = async (model: Row, input: number, output: number, cache: number, note: string) => {
    const existing = model.id > 0 ? one(await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${model.id} AND provider_id = ${owner.id}`, `OpenAI/${model.slug}`) : null;
    return save('api_channel_prices', existing, retainLockedUnavailable({
      model_id: model.id, provider_id: owner.id,
      input_price_per_1m: input, output_price_per_1m: output, cached_input_price_per_1m: cache,
      currency: 'USD', price_unit: 'per_1m_tokens', is_available: true, last_verified: VERIFIED_AT,
      notes: append(existing?.notes, evidence(note)),
    }, existing), `openai/${model.slug}`);
  };

  const sol = models.get('gpt-5.6-sol');
  if (!sol) skip('gpt-5.6-sol', 'Unexpected missing model; not inserted.');
  else {
    const standard = await channel(sol, 5, 30, 0.5, 'Official OpenAI Standard short-context quote; service/context tiers and both cache-write TTLs are separate official variants.');
    const variants = await tx<Row[]>`SELECT * FROM api_channel_price_variants WHERE model_id = ${sol.id} AND provider_id = ${owner.id}`;
    const desired = solVariants(owner.id, sol.id);
    if (variants.some(row => row.is_headline === true && row.variant_key !== 'standard')) throw new Error('Unexpected OpenAI Sol headline variant; nothing written.');
    const projected = desired.map(values => {
      const old = one(variants.filter(row => row.variant_key === values.variant_key), `OpenAI Sol/${values.variant_key}`);
      return save('api_channel_price_variants', old, retainLockedUnavailable({ ...values, is_available: standard.is_available !== false }, old), `openai/gpt-5.6-sol/${values.variant_key}`);
    });
    assertCacheWriteHeadlines([
      ...variants.filter(row => !desired.some(value => value.variant_key === row.variant_key)), ...projected,
    ], [standard]);
  }

  for (const item of [GPT_LIVE_1_1202, GPT_LIVE_11_1202, GPT_REALTIME_2_1202]) {
    const old = models.get(item.slug!) ?? null;
    if (!old && item.slug !== 'gpt-realtime-2') {
      skip(item.slug!, 'Unexpected missing existing model; not inserted.');
      continue;
    }
    const model = save('models', old, {
      ...(old ? {} : { slug: item.slug, name: item.name }),
      type: old?.type && old.type !== 'llm' ? old.type : 'multimodal', model_category: 'speech',
      provider_ids: [...new Set([...((old?.provider_ids as number[] | undefined) ?? []), owner.id])],
      input_type: item.inputModalities, input_modalities: item.inputModalities,
      output_type: item.outputModalities, output_modalities: item.outputModalities,
      ...modelCapabilities(old, item.capabilities), pricing_unit: item.pricingUnit,
      offical_link: item.url,
      description: correctedVoiceDescription(old?.description, verticalModelDescription(item)),
      ...(item.deprecatedAt ? {
        deprecated_at: item.deprecatedAt, shutdown_date: item.shutdownDate,
        replacement_model: item.replacementModel, deprecation_source_url: item.deprecationSourceUrl,
      } : {}),
      ...(item.slug === 'gpt-realtime-2' ? { context_window: 128000, max_output_tokens: 32000 } : {}),
    }, item.slug!);
    const usage = old ? await tx<Row[]>`SELECT * FROM usage_prices WHERE model_id = ${old.id} AND provider_id = ${owner.id}` : [];
    for (const rate of item.usageRates!) {
      // Exact price-kind identity also repairs a previously incorrect token unit.
      const existing = one(usage.filter(row => row.price_kind === rate.priceKind), `OpenAI/${item.slug}/${rate.priceKind}`);
      save('usage_prices', existing, retainLockedUnavailable({
        model_id: model.id, provider_id: owner.id, plan_id: existing?.plan_id ?? null,
        price_kind: rate.priceKind, unit: rate.unit, price: rate.price, currency: 'USD',
        source_url: OPENAI_PRICING_1202, last_verified: VERIFIED_AT, is_available: true,
        constraints_json: { publishedPricingText: item.pricing, note: item.notes ?? null, endpoint: item.slug === 'gpt-realtime-2' ? 'v1/realtime' : 'v1/live/sessions' },
      }, existing), `openai/${item.slug}/${rate.priceKind}`);
    }
    if (item.slug === 'gpt-realtime-2') await channel(model, 32, 64, 0.4, 'Official audio token quote. Text input/output/cache $4/$24/$0.40; image input/cache $5/$0.50; no published image output price. Modality rates are itemized in usage_prices.');
  }

  if (apply) {
    const ids = new Map<number, number>();
    const resolveId = (id: unknown) => typeof id === 'number' && id < 0 ? ids.get(id)! : id;
    for (const operation of pending) {
      const payload: Record<string, unknown> = { ...operation.values, updated_at: new Date() };
      for (const key of ['model_id', 'provider_id']) if (key in payload) payload[key] = resolveId(payload[key]);
      if (operation.existing) await tx`UPDATE ${tx(operation.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${operation.existing.id}`;
      else {
        const [inserted] = await tx<Row[]>`INSERT INTO ${tx(operation.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
        ids.set(operation.id, inserted.id);
      }
    }
  }
  return steps;
}

export function seedStepCounts(steps: Step[]) {
  const counts = Object.fromEntries(SEED_TABLES.map(table => [table, { insert: 0, update: 0, skip: 0 }])) as Record<Table, Record<Step['action'], number>>;
  for (const step of steps) counts[step.table][step.action]++;
  return counts;
}

/** Supplied production shape, not a database inspection. Includes deliberately stale copy. */
export function offlineFixture1202() {
  return {
    providers: [{ id: 1, slug: 'openai', type: 'official' }],
    models: [
      { id: 10, slug: 'gpt-5.6-sol', name: 'GPT-5.6 Sol', type: 'llm' },
      { id: 11, slug: 'gpt-live-1', name: 'gpt-live-1', type: 'multimodal', description: 'OpenAI API realtime voice model (distinct from the ChatGPT-only GPT-Live-1.1).' },
      { id: 12, slug: 'gpt-live-1.1', name: 'GPT-Live-1.1', type: 'multimodal', pricing_unit: 'per_1m_tokens', description: 'Real-time voice conversations in ChatGPT Voice.\nRolling out in ChatGPT Voice. No API.' },
    ],
    usage_prices: [{ id: 20, model_id: 11, provider_id: 1, price_kind: 'speech_to_speech', unit: 'minute', price: 0.05 }],
  };
}
