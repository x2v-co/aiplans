import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

/** Manual catalog seed, open-only. Do not apply until the operator says 「批准 apply seed」.
 * Reuses existing providers; no aliases, provider inserts, deletes, or plan writes. */
export const SEED_ID = 'catalog-2026-12-02-glm-5-4';
export const VERIFIED_AT = new Date('2026-12-02T04:52:00Z');
export const MODEL_SLUG = 'glm-5.4';
// Collision guards following the GLM-5.3 lookup pattern; never create alias pages.
export const MODEL_LOOKUP_SLUGS = [MODEL_SLUG, 'glm-5-4', 'zai-glm-5-4', 'zai-glm-5.4', 'z-ai-glm-5.4', 'z-ai-glm-5-4'];
export const GLOBAL_SOURCE = 'https://docs.z.ai/guides/overview/pricing';
export const MODEL_SOURCE = 'https://docs.z.ai/guides/llm/glm-5.4';
export const CHINA_SOURCE = 'https://docs.bigmodel.cn/cn/guide/start/pricing';
export const GATEWAY_MODEL_ID = 'zai/glm-5.4';
export const GATEWAY_SOURCE = 'https://ai-gateway.vercel.sh/v1/models';
export const ENDPOINT_SOURCE = `${GATEWAY_SOURCE}/${GATEWAY_MODEL_ID}/endpoints`;
export const GATEWAY_CHANGELOG = 'https://vercel.com/changelog/glm-5-4-now-available-on-ai-gateway';
export const INPUT_MODALITIES = ['video', 'image', 'text', 'file'];
export const OUTPUT_MODALITIES = ['text'];
export const UPSTREAM_RATES = [
  { provider: 'zai', name: 'Z.AI', input: 1.4, output: 4.4, cache: 0.26, context: 1_000_000, maxOutput: 128_000 },
  { provider: 'baseten', name: 'Baseten', input: 1.4, output: 4.4, cache: 0.14, context: 1_048_576, maxOutput: 262_144 },
] as const;
const VERIFIED_NOTE = 'Verified 2026-12-02 (12:50–12:52 Asia/Singapore).';
export const MODEL_NOTE = `Official GLM-5.4: 1M context, maximum output 128K; video/image/text/file input and text output. Available to all GLM Coding Plan users; weekly-quota users receive 1.5× the GLM-5.3 quota. API list prices and Coding Plan subscriptions are separate products. ${VERIFIED_NOTE} Sources: ${MODEL_SOURCE} ; ${GLOBAL_SOURCE} ; ${CHINA_SOURCE}`;
export const GLOBAL_NOTE = `Z.AI international official list prices, USD per 1M tokens: input $1.4 / output $4.4 / cached input $0.26. Cached-input storage is limited-time free, recorded only as a note. ${MODEL_NOTE}`;
export const CHINA_NOTE = `智谱 BigModel 中国官方刊例，CNY 元/百万 Tokens：输入 8 / 输出 28 / 缓存命中 2，与 GLM-5.3 国内官方列同口径。缓存存储限时免费，仅作说明，不存储金额。${VERIFIED_NOTE} Sources: ${CHINA_SOURCE} ; ${MODEL_SOURCE}`;
export const GATEWAY_NOTE = `Vercel AI Gateway channel prices, not official list prices. Model id ${GATEWAY_MODEL_ID}; USD per 1M tokens: input $1.4 / output $4.4. Cache read varies_by_provider=true: Z.AI (zai) $0.26; Baseten (baseten) $0.14. Headline selects the Z.AI endpoint ($0.26 cache read), not a claim about default routing. The /v1/models $0.14 cache field is provider-dependent. Z.AI endpoint: context 1,000,000 / max output 128,000; Baseten endpoint: context 1,048,576 / max output 262,144 (channel only). ${VERIFIED_NOTE} Rate sources: ${GATEWAY_SOURCE} ; ${ENDPOINT_SOURCE} . Availability announcement (no prices): ${GATEWAY_CHANGELOG}`;

export const SEED_TABLES = ['models', 'api_channel_prices', 'api_channel_price_variants'] as const;
type Table = typeof SEED_TABLES[number];
type Row = Record<string, unknown> & { id: number; is_available?: boolean | null; availability_locked?: boolean | null };
export interface Step { table: Table; target: string; action: 'insert' | 'update'; changes: ReturnType<typeof seedChanges> }
// Simulated existing identities for the OFFLINE CLI, never measured production IDs.
export const OFFLINE_FIXTURE = { providers: [
  { id: 1, slug: 'zhipu-global', type: 'official' },
  { id: 2, slug: 'zhipu-china', type: 'official' },
  { id: 3, slug: 'vercel-ai-gateway', type: 'aggregator' },
] };
export const EXPECTED_NEW_MODEL_COUNTS = {
  models: { insert: 1, update: 0 },
  api_channel_prices: { insert: 3, update: 0 },
  api_channel_price_variants: { insert: 2, update: 0 },
};

export function glm54SeedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error(`Usage: seed-${SEED_ID}.ts [--dry-run | --apply] [--db]`);
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

function appendNote(previous: unknown, note: string) {
  const text = String(previous ?? '');
  return text.includes(note) ? text : [text, note].filter(Boolean).join('\n');
}

/** Caller owns a serializable transaction. Preflight every identity before writes.
 * Default is a SELECT-only plan. The CLI exercises writes through runRehearsable. */
export async function seedGlm54(tx: Sql, apply = false): Promise<Step[]> {
  const one = (rows: Row[], target: string, required = false): Row | null => {
    if (rows.length > 1 || (required && rows.length !== 1)) throw new Error(`Ambiguous or missing ${target}; nothing written.`);
    return rows[0] ?? null;
  };
  const providerSlugs = ['zhipu-global', 'zhipu-china', 'vercel-ai-gateway', 'vercel'];
  const providers = await tx<Row[]>`SELECT * FROM providers WHERE slug IN ${tx(providerSlugs)}`;
  const global = one(providers.filter(row => row.slug === 'zhipu-global'), 'providers/zhipu-global', true)!;
  const china = one(providers.filter(row => row.slug === 'zhipu-china'), 'providers/zhipu-china', true)!;
  const gateway = one(providers.filter(row => ['vercel-ai-gateway', 'vercel'].includes(String(row.slug))), 'providers/vercel-ai-gateway|vercel', true)!;
  for (const provider of [global, china]) {
    if (!['official', 'producer'].includes(String(provider.type))) throw new Error(`Unexpected official provider type: ${provider.slug}; nothing written.`);
  }
  if (gateway.type !== 'aggregator') throw new Error('Unexpected Vercel provider type; nothing written.');
  const old = one(await tx<Row[]>`SELECT * FROM models WHERE slug IN ${tx(MODEL_LOOKUP_SLUGS)}`, `models/${MODEL_SLUG}`);
  if (old && old.slug !== MODEL_SLUG) throw new Error(`Unexpected model alias ${old.slug}; review canonical identity before writes.`);
  const channels = new Map<number, Row | null>();
  for (const provider of [global, china, gateway]) {
    channels.set(provider.id, one(old
      ? await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${old.id} AND provider_id = ${provider.id}`
      : [], `api_channel_prices/${provider.slug}/${MODEL_SLUG}`));
  }
  const variants = old
    ? await tx<Row[]>`SELECT * FROM api_channel_price_variants WHERE model_id = ${old.id} AND provider_id = ${gateway.id}` : [];
  for (const key of new Set(variants.map(row => row.variant_key))) {
    one(variants.filter(row => row.variant_key === key), `api_channel_price_variants/${key}`);
  }

  const steps: Step[] = [];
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
  const model = save('models', old, {
    slug: MODEL_SLUG, name: 'GLM-5.4', type: 'llm', model_category: 'text',
    context_window: 1_000_000, max_output_tokens: 128_000,
    input_type: INPUT_MODALITIES, input_modalities: INPUT_MODALITIES,
    output_type: OUTPUT_MODALITIES, output_modalities: OUTPUT_MODALITIES,
    pricing_unit: 'per_1m_tokens', offical_link: MODEL_SOURCE,
    provider_ids: [...new Set([...((old?.provider_ids as number[] | null) ?? []), china.id, global.id])],
    description: appendNote(old?.description, MODEL_NOTE),
  }, MODEL_SLUG);
  const common = { model_id: model.id, price_unit: 'per_1m_tokens', last_verified: VERIFIED_AT };
  const noPromo = { promo_ends_at: null, regular_input_price_per_1m: null, regular_output_price_per_1m: null, regular_cached_input_price_per_1m: null };
  for (const rate of [
    { provider: global, input: 1.4, output: 4.4, cache: 0.26, currency: 'USD', note: GLOBAL_NOTE },
    { provider: china, input: 8, output: 28, cache: 2, currency: 'CNY', note: CHINA_NOTE },
    { provider: gateway, input: 1.4, output: 4.4, cache: 0.26, currency: 'USD', note: GATEWAY_NOTE },
  ]) {
    const existing = channels.get(rate.provider.id)!;
    const channel = save('api_channel_prices', existing, retainLockedUnavailable({
      ...common, ...noPromo, provider_id: rate.provider.id, currency: rate.currency,
      input_price_per_1m: rate.input, output_price_per_1m: rate.output, cached_input_price_per_1m: rate.cache,
      is_available: true, notes: appendNote(existing?.notes, rate.note),
    }, existing), `${rate.provider.slug}/${MODEL_SLUG}`);
    channels.set(rate.provider.id, channel);
  }
  const ownedKeys = new Set(UPSTREAM_RATES.map(rate => `upstream-${rate.provider}`));
  for (const row of variants.filter(row => row.is_headline === true && !ownedKeys.has(String(row.variant_key)))) {
    save('api_channel_price_variants', row, { is_headline: false }, `${gateway.slug}/${MODEL_SLUG}/${row.variant_key}`);
  }
  for (const rate of UPSTREAM_RATES) {
    const key = `upstream-${rate.provider}`;
    const existing = variants.find(row => row.variant_key === key) ?? null;
    const headline = rate.provider === 'zai';
    save('api_channel_price_variants', existing, retainLockedUnavailable({
      ...common, provider_id: gateway.id, currency: 'USD',
      variant_key: key, variant_name: `${rate.name} | ${GATEWAY_MODEL_ID} (channel; cache read $${rate.cache}/1M)`,
      variant_kind: 'upstream_provider', source_group_key: rate.provider, source_group_name: rate.name,
      source_url: ENDPOINT_SOURCE, input_price_per_1m: rate.input, output_price_per_1m: rate.output,
      cached_input_price_per_1m: rate.cache, is_available: channels.get(gateway.id)!.is_available === true,
      is_public: true, is_self_service: true, is_partner_only: false,
      is_headline: headline, headline_rank: headline ? 0 : 10,
      headline_reason: headline ? 'Explicit Z.AI endpoint selection; cache read varies by provider (Baseten $0.14/1M).' : null,
      constraints_json: { gateway_model_id: GATEWAY_MODEL_ID, upstream_provider: rate.provider,
        varies_by_provider: true, context_window: rate.context, max_completion_tokens: rate.maxOutput },
      notes: appendNote(existing?.notes, GATEWAY_NOTE),
    }, existing), `${gateway.slug}/${MODEL_SLUG}/${key}`);
  }
  if (apply) {
    const ids = new Map<number, number>();
    for (const op of pending) {
      const payload: Record<string, unknown> = { ...op.values, updated_at: new Date() };
      if ('model_id' in payload && typeof payload.model_id === 'number' && payload.model_id < 0) payload.model_id = ids.get(payload.model_id)!;
      if (op.existing) await tx`UPDATE ${tx(op.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${op.existing.id}`;
      else {
        const [inserted] = await tx<Row[]>`INSERT INTO ${tx(op.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
        ids.set(op.id, inserted.id);
      }
    }
  }
  return steps;
}

export function seedStepCounts(steps: Step[]) {
  const counts = Object.fromEntries(SEED_TABLES.map(table => [table, { insert: 0, update: 0 }])) as Record<Table, { insert: number; update: number }>;
  for (const step of steps) counts[step.table][step.action]++;
  return counts;
}
