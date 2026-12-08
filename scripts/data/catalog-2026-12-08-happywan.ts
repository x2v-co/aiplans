import type { Sql } from 'postgres';
import { HAPPYWAN_CATALOG_1208, VERIFIED_1208 } from '../../src/lib/catalog-2026-12-08-happywan';
import { verticalModelDescription } from './catalog-audit-vertical';
import { modelCapabilities } from './catalog-2026-11-04';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

/** Manual only. Caller owns the serializable transaction via runRehearsable.
 * Reuse the existing Alibaba/Qwen producer/official identity for models and
 * official usage_prices; no provider/plan/channel creation and no deletes.
 * Validate exact identities and build the complete diff before the first write.
 */
export const VERIFIED_AT = new Date(`${VERIFIED_1208}T00:00:00Z`);
export const SEED_TABLES = ['models', 'usage_prices'] as const;
/** Fixture expectation only: Alibaba/Qwen exists, the model and its 24 rates are absent. */
export const PRODUCTION_SHAPED_DRY_RUN = {
  models: { insert: 1, update: 0 }, usage_prices: { insert: 24, update: 0 },
} as const;

export function happywanSeedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error('Usage: seed-catalog-2026-12-08-happywan.ts [--dry-run | --apply] [--db]');
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

type Row = Record<string, unknown> & {
  id: number; is_available?: boolean | null; availability_locked?: boolean | null; notes?: string | null;
};
type Table = typeof SEED_TABLES[number];
export interface Step { table: Table; target: string; action: 'insert' | 'update'; changes: ReturnType<typeof seedChanges> }
const nonEmpty = (value: unknown) => typeof value === 'string' && value.trim() !== '';

export async function seedHappywan1208(tx: Sql, apply = false): Promise<Step[]> {
  const one = (rows: Row[], target: string, required = false): Row | null => {
    if (rows.length > 1 || (required && rows.length !== 1)) throw new Error(`Ambiguous or missing ${target}; nothing written.`);
    return rows[0] ?? null;
  };
  const owner = one(await tx<Row[]>`SELECT * FROM providers WHERE slug = ${'qwen'}`, 'providers/qwen', true)!;
  if (!['official', 'producer'].includes(String(owner.type))) throw new Error('Unexpected providers/qwen type; nothing written.');
  const slugs = HAPPYWAN_CATALOG_1208.map(item => item.slug!);
  const models = await tx<Row[]>`SELECT * FROM models WHERE slug IN ${tx(slugs)}`;
  const byModel = new Map(slugs.map(slug => [slug, one(models.filter(row => row.slug === slug), `models/${slug}`)]));
  for (const [slug, old] of byModel) {
    if (old && (old.model_category !== 'video' || !Array.isArray(old.provider_ids) ||
        old.provider_ids.length !== 1 || old.provider_ids[0] !== owner.id)) {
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

  for (const item of HAPPYWAN_CATALOG_1208) {
    const old = byModel.get(item.slug!) ?? null;
    const description = verticalModelDescription(item);
    const previous = String(old?.description ?? '');
    const model = save('models', old, {
      slug: item.slug, name: item.name, ...(old?.type ? {} : { type: 'multimodal' }), model_category: 'video',
      provider_ids: [owner.id], input_type: item.inputModalities, input_modalities: item.inputModalities,
      output_type: item.outputModalities, output_modalities: item.outputModalities,
      ...modelCapabilities(old, item.capabilities), pricing_unit: item.pricingUnit,
      released_at: new Date(`${item.releasedAt}T00:00:00Z`),
      ...(nonEmpty(old?.offical_link) ? {} : { offical_link: item.url }),
      description: previous.includes(description) ? previous : [previous, description].filter(Boolean).join('\n'),
    }, item.slug!);
    const usage = old ? await tx<Row[]>`SELECT * FROM usage_prices WHERE model_id = ${old.id} AND provider_id = ${owner.id}` : [];
    for (const rate of item.usageRates!) {
      const existing = one(usage.filter(row => row.price_kind === rate.priceKind && row.unit === rate.unit), `usage_prices/${item.slug}/${rate.priceKind}`);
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
        price_kind: rate.priceKind, unit: rate.unit, price: rate.price, currency: 'CNY',
        source_url: item.sourceUrls![0].url, last_verified: VERIFIED_AT, is_available: true,
        constraints_json: { publishedPricingText: item.pricing, note: item.notes,
          billingFormula: 'input video duration × input unit price + output video duration × output unit price',
          priceBy: 'output resolution', freeQuota: 'none in all regions', pricePhase: 'official list price',
          noInputVideo: 'output duration only', failedRequests: 'no charge' },
      }, existing), `${item.slug}/${rate.priceKind}/${rate.unit}`);
    }
  }

  if (apply) {
    const ids = new Map<number, number>();
    for (const operation of pending) {
      const payload: Record<string, unknown> = { ...operation.values, updated_at: new Date() };
      if (typeof payload.model_id === 'number' && payload.model_id < 0) payload.model_id = ids.get(payload.model_id)!;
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
