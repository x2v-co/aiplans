import type { Sql } from 'postgres';
import { MAGI_2_CATALOG_1208, MAGI_2_SOURCES_1208, VERIFIED_1208 } from '../../src/lib/catalog-2026-12-08-magi-2';
import { verticalModelDescription } from './catalog-audit-vertical';
import { modelCapabilities } from './catalog-2026-11-04';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

/** Manual only. Caller owns the serializable transaction via runRehearsable.
 * Resolve one official/producer Sand.ai identity, creating sand-ai only if absent.
 * Validate all identities and build the complete diff before the first write. No deletes.
 */
export const VERIFIED_AT = new Date(`${VERIFIED_1208}T00:00:00Z`);
export const SEED_TABLES = ['providers', 'models', 'usage_prices'] as const;
export const SAND_PROVIDER_SLUGS = ['sand-ai', 'sandai', 'sand', 'sand-ai-official', 'sandai-official'] as const;
/** Fixture expectation only: provider, model and both Standard rates are absent. */
export const PRODUCTION_SHAPED_DRY_RUN = {
  providers: { insert: 1, update: 0 }, models: { insert: 1, update: 0 }, usage_prices: { insert: 2, update: 0 },
} as const;

export function magi2SeedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error('Usage: seed-catalog-2026-12-08-magi-2.ts [--dry-run | --apply] [--db]');
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

type Row = Record<string, unknown> & {
  id: number; is_available?: boolean | null; availability_locked?: boolean | null; notes?: string | null;
};
type Table = typeof SEED_TABLES[number];
export interface Step { table: Table; target: string; action: 'insert' | 'update'; changes: ReturnType<typeof seedChanges> }
const nonEmpty = (value: unknown) => typeof value === 'string' && value.trim() !== '';

export async function seedMagi21208(tx: Sql, apply = false): Promise<Step[]> {
  const one = (rows: Row[], target: string, required = false): Row | null => {
    if (rows.length > 1 || (required && rows.length !== 1)) throw new Error(`Ambiguous or missing ${target}; nothing written.`);
    return rows[0] ?? null;
  };
  const provider = one(await tx<Row[]>`SELECT * FROM providers WHERE slug IN ${tx([...SAND_PROVIDER_SLUGS])}`, 'providers/Sand.ai');
  if (provider && (!['official', 'producer'].includes(String(provider.type)) ||
      String(provider.name).toLowerCase().replace(/[^a-z]/g, '') !== 'sandai')) {
    throw new Error('Unexpected Sand.ai provider identity or type; nothing written.');
  }
  const slugs = MAGI_2_CATALOG_1208.map(item => item.slug!);
  const models = await tx<Row[]>`SELECT * FROM models WHERE slug IN ${tx(slugs)}`;
  const byModel = new Map(slugs.map(slug => [slug, one(models.filter(row => row.slug === slug), `models/${slug}`)]));
  for (const [slug, old] of byModel) {
    if (old && (old.model_category !== 'video' || !Array.isArray(old.provider_ids) ||
        old.provider_ids.length !== 1 || old.provider_ids[0] !== provider?.id)) {
      throw new Error(`Wrong models/${slug} ownership or category; nothing written.`);
    }
  }

  const steps: Step[] = [];
  const pending: { table: Table; existing: Row | null; values: Record<string, unknown>; id: number }[] = [];
  let previewId = -1;
  const save = (table: Table, existing: Row | null, desired: Record<string, unknown>, target: string): Row => {
    const changes = seedChanges(existing, desired);
    if (!Object.keys(changes).length) return existing!;
    const id = existing?.id ?? previewId--;
    steps.push({ table, target, action: existing ? 'update' : 'insert', changes });
    pending.push({ table, existing, values: desired, id });
    return { ...existing, ...desired, id };
  };

  const owner = provider ?? save('providers', null, {
    slug: 'sand-ai', name: 'Sand.ai', type: 'official', region: null, currency: null,
    website: MAGI_2_SOURCES_1208.international, pricing_url: MAGI_2_SOURCES_1208.international,
    api_docs_url: 'https://platform.sand.ai/docs/', access_from_china: null,
    supported_regions: null, regions_source_url: null, regions_verified_at: null,
    notes: 'Official producer of MAGI-2. Domestic CNY and international USD Standard rates are recorded separately without FX conversion. Supported-country coverage is unverified.',
  }, 'sand-ai');

  for (const item of MAGI_2_CATALOG_1208) {
    const old = byModel.get(item.slug!) ?? null;
    const description = verticalModelDescription(item);
    const previous = String(old?.description ?? '');
    const model = save('models', old, {
      slug: item.slug, name: item.name, ...(old?.type ? {} : { type: 'multimodal' }), model_category: 'video',
      provider_ids: [owner.id], input_type: item.inputModalities, input_modalities: item.inputModalities,
      output_type: item.outputModalities, output_modalities: item.outputModalities,
      ...modelCapabilities(old, item.capabilities), pricing_unit: item.pricingUnit,
      ...(nonEmpty(old?.offical_link) ? {} : { offical_link: item.url }),
      description: previous.includes(description) ? previous : [previous, description].filter(Boolean).join('\n'),
    }, item.slug!);
    const usage = old ? await tx<Row[]>`SELECT * FROM usage_prices WHERE model_id = ${old.id} AND provider_id = ${owner.id}` : [];
    for (const rate of item.usageRates!) {
      const existing = one(usage.filter(row => row.price_kind === rate.priceKind), `usage_prices/${item.slug}/${rate.priceKind}`);
      if (existing && (existing.unit !== rate.unit || existing.currency !== rate.currency)) {
        throw new Error(`Wrong usage_prices/${item.slug}/${rate.priceKind} unit or currency; nothing written.`);
      }
      // Preserve an existing official plan identity only after checking its owner.
      if (existing?.plan_id != null) {
        const plans = await tx<Row[]>`SELECT * FROM ${tx('plans')}`;
        const plan = one(plans.filter(row => row.id === existing.plan_id), `plans/${existing.plan_id}`, true)!;
        if (plan.provider_id !== owner.id || (plan.product_id != null && plan.product_id !== owner.id)) {
          throw new Error(`Wrong plans/${existing.plan_id} ownership; nothing written.`);
        }
      }
      save('usage_prices', existing, retainLockedUnavailable({
        model_id: model.id, provider_id: owner.id, plan_id: existing?.plan_id ?? null,
        price_kind: rate.priceKind, unit: rate.unit, price: rate.price, currency: rate.currency,
        source_url: rate.currency === 'CNY' ? MAGI_2_SOURCES_1208.domestic : MAGI_2_SOURCES_1208.international, last_verified: VERIFIED_AT, is_available: true,
        constraints_json: { publishedPricingText: item.pricing, note: item.notes,
          tier: 'Standard', resolution: '1080p', originalCurrency: rate.currency, fxConverted: false,
          topUp: 'Unsupported per official pricing banners; verified 2026-12-08',
          batch: "Official offline batch docs do not publish a unit price (billed at the organization's batch rate)." },
      }, existing), `${item.slug}/${rate.priceKind}/${rate.unit}`);
    }
  }

  if (apply) {
    const ids = new Map<number, number>();
    for (const operation of pending) {
      const payload: Record<string, unknown> = { ...operation.values, updated_at: new Date() };
      for (const key of ['model_id', 'provider_id']) {
        if (typeof payload[key] === 'number' && payload[key] < 0) payload[key] = ids.get(payload[key] as number)!;
      }
      if (Array.isArray(payload.provider_ids)) payload.provider_ids = payload.provider_ids.map(id => id < 0 ? ids.get(id)! : id);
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
  const counts = Object.fromEntries(SEED_TABLES.map(table => [table, { insert: 0, update: 0 }])) as Record<Table, { insert: number; update: number }>;
  for (const step of steps) counts[step.table][step.action]++;
  return counts;
}
