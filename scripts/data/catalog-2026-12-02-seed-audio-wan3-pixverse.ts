import type { Sql } from 'postgres';
import { AI_VERTICAL_CATALOG } from '../../src/lib/ai-vertical-catalog';
import { auditVerticalModelFields } from './catalog-audit-vertical';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

/** Manual, open-only catalog seed. Official CNY list prices only.
 * Do not apply until the operator says 「批准 apply seed」. No deletes.
 * Caller owns runRehearsable's serializable transaction; all identities are
 * validated and the complete diff is built before the first write.
 */
export const SEED_ID = 'catalog-2026-12-02-seed-audio-wan3-pixverse';
export const VERIFIED = '2026-12-02';
export const VERIFIED_AT = new Date(`${VERIFIED}T00:00:00Z`);
export const MODEL_SLUGS = ['seed-audio', 'wan-video', 'pixverse-v6-max'] as const;
export const CATALOG_ITEMS = MODEL_SLUGS.map(slug => {
  const matches = AI_VERTICAL_CATALOG.filter(item => item.slug === slug);
  if (matches.length !== 1) throw new Error(`Ambiguous static catalog/${slug}`);
  return matches[0];
});
export const SEED_TABLES = ['models', 'model_offical', 'plans', 'model_plan_mapping', 'usage_prices'] as const;
type Table = typeof SEED_TABLES[number];
type Row = Record<string, unknown> & { id: number; is_available?: boolean | null; availability_locked?: boolean | null; notes?: string | null };
export interface Step { table: Table; target: string; action: 'insert' | 'update'; changes: ReturnType<typeof seedChanges> }

export function catalogSeedOptions(args: string[]) {
  if (args.some(arg => !['--db', '--apply', '--dry-run'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error(`Usage: seed-${SEED_ID}.ts [--dry-run | --apply] [--db]`);
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

export function seedStepCounts(steps: Step[]) {
  return Object.fromEntries(SEED_TABLES.map(table => [table, {
    insert: steps.filter(step => step.table === table && step.action === 'insert').length,
    update: steps.filter(step => step.table === table && step.action === 'update').length,
  }]));
}

/** Small synthetic fixture; counts are expectations, never a production dry-run. */
export function offlineFixture() {
  return {
    providers: [
      { id: 1, slug: 'volcengine', name: 'Volcengine', type: 'official' },
      { id: 2, slug: 'qwen', name: 'Alibaba', type: 'official' },
      { id: 3, slug: 'pixverse', name: 'PixVerse', type: 'official' },
    ],
    models: [
      { id: 10, slug: 'seed-audio', name: 'Seed Audio', type: 'llm', model_category: 'music', provider_ids: [1] },
      { id: 11, slug: 'wan-video', name: 'Wan / Tongyi Wanxiang Video', type: 'llm', model_category: 'video', provider_ids: [2] },
    ],
    model_offical: [],
  };
}
export const OFFLINE_EXPECTED_COUNTS = {
  models: { insert: 1, update: 2 }, model_offical: { insert: 3, update: 0 },
  plans: { insert: 3, update: 0 }, model_plan_mapping: { insert: 3, update: 0 },
  usage_prices: { insert: 49, update: 0 },
};

export async function seedCatalog(tx: Sql, write = false): Promise<Step[]> {
  const fail = (why: string): never => { throw new Error(`${why}; nothing written.`); };
  const one = (rows: Row[], label: string, required = false): Row | null => {
    if (rows.length > 1 || (required && rows.length !== 1)) fail(`Ambiguous or missing ${label}`);
    return rows[0] ?? null;
  };
  const providerSlugs = ['volcengine', 'qwen', 'pixverse'];
  const providers = await tx<Row[]>`SELECT * FROM providers WHERE slug IN ${tx(providerSlugs)}`;
  const owners = new Map(providerSlugs.map(slug => {
    const row = one(providers.filter(row => row.slug === slug), `providers/${slug}`, true)!;
    if (!['official', 'producer', 'cloud'].includes(String(row.type))) fail(`Unexpected providers/${slug} type`);
    return [slug, row];
  }));
  const models = await tx<Row[]>`SELECT * FROM models WHERE slug IN ${tx([...MODEL_SLUGS])}`;
  const planSlugs = MODEL_SLUGS.map(slug => `${slug}-official-pricing`);
  const plans = await tx<Row[]>`SELECT * FROM plans WHERE slug IN ${tx(planSlugs)}`;
  const mappings = await tx<Row[]>`SELECT * FROM ${tx('model_plan_mapping')}`;
  const official = await tx<Row[]>`SELECT * FROM ${tx('model_offical')}`;
  const steps: Step[] = [];
  const pending: { table: Table; existing: Row | null; values: Record<string, unknown>; id: number }[] = [];
  let previewId = -1;
  const save = (table: Table, existing: Row | null, values: Record<string, unknown>, target: string): Row => {
    if (existing?.last_verified && new Date(String(existing.last_verified)).getTime() > VERIFIED_AT.getTime()) {
      fail(`Newer evidence on ${table}/${target}; review before replacing`);
    }
    const changes = seedChanges(existing, values);
    if (!Object.keys(changes).length) return existing!;
    const id = existing?.id ?? previewId--;
    steps.push({ table, target, action: existing ? 'update' : 'insert', changes });
    pending.push({ table, existing, values, id });
    return { ...existing, ...values, id };
  };
  for (const item of CATALOG_ITEMS) {
    if (item.currency !== 'CNY' || item.lastVerified !== VERIFIED || !item.usageRates?.length) fail(`Invalid audited fields/${item.slug}`);
    const producer = owners.get(item.providerSlug!)!;
    const channel = owners.get(item.pricingProviderSlug!)!;
    const old = one(models.filter(row => row.slug === item.slug), `models/${item.slug}`);
    if (old && ((old.model_category != null && old.model_category !== item.modelCategory) ||
        (Array.isArray(old.provider_ids) && old.provider_ids.length && !old.provider_ids.includes(producer.id)))) {
      fail(`Wrong model ownership/category/${item.slug}`);
    }
    const model = save('models', old, {
      slug: item.slug, name: item.name, type: old?.type ?? 'llm',
      provider_ids: [...new Set([...((old?.provider_ids as number[] | undefined) ?? []), producer.id])],
      input_type: item.inputModalities, output_type: item.outputModalities,
      input_modalities: item.inputModalities, output_modalities: item.outputModalities,
      capabilities: [...new Set([...((old?.capabilities as string[] | undefined) ?? []), ...item.capabilities])],
      offical_link: item.url ?? item.sourceUrls![0].url,
      ...auditVerticalModelFields(item),
    }, item.slug!);
    const producerLink = one(official.filter(row => row.model_id === model.id), `model_offical/${item.slug}`);
    if (producerLink && producerLink.producer_id !== producer.id) fail(`Wrong producer link/${item.slug}`);
    save('model_offical', producerLink, { model_id: model.id, producer_id: producer.id }, item.slug!);
    const slug = `${item.slug}-official-pricing`;
    const oldPlan = one(plans.filter(row => row.slug === slug), `plans/${slug}`);
    if (oldPlan && [oldPlan.provider_id, oldPlan.product_id].some(id => id != null && id !== channel.id)) fail(`Wrong plan ownership/${slug}`);
    const source = item.sourceUrls![0].url;
    const plan = save('plans', oldPlan, {
      slug, name: `${item.name} official pricing`, provider_id: channel.id, product_id: channel.id,
      pricing_model: 'official_reference', price: null, annual_price: null, currency: 'CNY',
      price_unit: item.pricingUnit, tier: 'official', is_official: true, source: 'manual',
      plan_kind: 'creative', plan_category: 'creative', region: 'china',
      included_usage_amount: null, included_usage_unit: item.billingUnit === 'per_minute' ? 'minute' : 'second',
      notes: `${item.pricing}\n${item.notes}\nSource: ${source}`, last_verified: VERIFIED_AT,
    }, slug);
    const mapping = one(mappings.filter(row => row.model_id === model.id && row.plan_id === plan.id), `mapping/${slug}`);
    save('model_plan_mapping', mapping, { model_id: model.id, plan_id: plan.id, source: 'manual', priority: 50 }, slug);
    const usage = old ? await tx<Row[]>`SELECT * FROM usage_prices WHERE model_id = ${old.id} AND provider_id = ${channel.id}` : [];
    const seen = new Set<string>();
    for (const rate of item.usageRates!) {
      if (seen.has(rate.priceKind) || !Number.isFinite(rate.price) || rate.price < 0) fail(`Invalid/duplicate static rate/${item.slug}`);
      seen.add(rate.priceKind);
      const matches = usage.filter(row => row.price_kind === rate.priceKind);
      const existing = one(matches, `usage_prices/${item.slug}/${rate.priceKind}`);
      if (existing && (existing.unit !== rate.unit || (existing.plan_id != null && existing.plan_id !== plan.id))) fail(`Wrong rate identity/${item.slug}/${rate.priceKind}`);
      save('usage_prices', existing, retainLockedUnavailable({
        model_id: model.id, provider_id: channel.id, plan_id: existing ? existing.plan_id ?? null : plan.id,
        price_kind: rate.priceKind, unit: rate.unit, price: rate.price, currency: 'CNY',
        source_url: source, last_verified: VERIFIED_AT, is_available: true,
        constraints_json: { seed_id: SEED_ID, pricingChannel: item.pricingChannel,
          publishedPricingText: item.pricing, note: item.notes, sources: item.sourceUrls },
      }, existing), `${item.slug}/${rate.priceKind}`);
    }
    // Retire only this channel's superseded generic audit/reference rows, keeping
    // their IDs and history. Foreign plans and other channels remain untouched.
    const legacyKeys = item.slug === 'seed-audio'
      ? [['availability', 'unknown'], ['availability', 'availability'], ['minute', 'minute']]
      : item.slug === 'wan-video' ? [['generation', 'generation'], ['video_second', 'second'], ['video_second', 'per_second']] : [];
    for (const row of usage.filter(row => (row.plan_id == null || row.plan_id === plan.id) &&
        legacyKeys.some(([kind, unit]) => row.price_kind === kind && row.unit === unit))) {
      save('usage_prices', row, { is_available: false, last_verified: VERIFIED_AT }, `${item.slug}/superseded/${row.id}`);
    }
  }
  if (write) {
    const ids = new Map<number, number>();
    const resolve = (id: unknown) => {
      if (typeof id !== 'number' || id >= 0) return id;
      const actual = ids.get(id);
      if (actual == null) throw new Error(`Unresolved planned identity ${id}`);
      return actual;
    };
    for (const op of pending) {
      const payload = { ...op.values };
      for (const key of ['model_id', 'provider_id', 'producer_id', 'product_id', 'plan_id']) if (key in payload) payload[key] = resolve(payload[key]);
      if (op.table !== 'model_offical' && op.table !== 'model_plan_mapping') payload.updated_at = new Date();
      if (op.existing) await tx`UPDATE ${tx(op.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${op.existing.id}`;
      else {
        const [inserted] = await tx<Row[]>`INSERT INTO ${tx(op.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
        ids.set(op.id, inserted.id);
      }
    }
  }
  return steps;
}
