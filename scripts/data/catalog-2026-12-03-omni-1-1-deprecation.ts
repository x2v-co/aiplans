import type { Sql } from 'postgres';
import { catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { verticalModelDescription } from './catalog-audit-vertical';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

export const OMNI_11_SLUG = 'gemini-omni-1-1-flash';
export const OMNI_11 = catalogForKind('video-model').find(item => item.slug === OMNI_11_SLUG)!;
export const VERIFIED_AT = new Date('2026-12-03T00:00:00Z');
export const CURRENT_BILLING_SOURCE = 'https://ai.google.dev/gemini-api/docs/pricing#gemini-omni-1.2-flash';
export const SEED_TABLES = ['models', 'usage_prices'] as const;

export const SEED_HELP = `Usage: seed-catalog-2026-12-03-omni-1-1-deprecation.ts [--dry-run | --apply] [--db]
Default: offline fixture rehearsal, no database. --db: serializable writes then ROLLBACK.
Only --apply commits; separate approval required: 批准 apply seed. No .env files are loaded.`;

export function omni11SeedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) throw new Error(SEED_HELP);
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

type Row = Record<string, unknown> & {
  id: number; is_available?: boolean | null; availability_locked?: boolean | null;
};
type Table = typeof SEED_TABLES[number];
export interface Step { table: Table; target: string; action: 'update'; changes: ReturnType<typeof seedChanges> }

/** Manual UPDATE-only repair of the existing hyphenated 1.1 identity.
 * Caller owns the serializable runRehearsable transaction. No inventory creation,
 * provider/plan/mapping/channel writes or deletes. Update both plan-less audit
 * rows and existing official-plan usage rows shown by video details. All identities
 * are validated and the complete diff built before the first write.
 * Status lives in models.description (there is no models.status column).
 */
export async function seedOmni11Deprecation(tx: Sql, apply = false): Promise<Step[]> {
  const one = (rows: Row[], target: string): Row => {
    if (rows.length !== 1) throw new Error(`Ambiguous or missing ${target}; nothing written.`);
    return rows[0];
  };
  const owner = one(await tx<Row[]>`SELECT * FROM providers WHERE slug = ${'google'}`, 'providers/google');
  if (!['official', 'producer'].includes(String(owner.type))) throw new Error('Unexpected providers/google type; nothing written.');
  const model = one(await tx<Row[]>`SELECT * FROM models WHERE slug = ${OMNI_11_SLUG}`, `models/${OMNI_11_SLUG}`);
  if (model.model_category !== 'video' || !Array.isArray(model.provider_ids) ||
      model.provider_ids.length !== 1 || model.provider_ids[0] !== owner.id) {
    throw new Error('Unexpected Omni 1.1 model ownership/category; nothing written.');
  }
  const rows = await tx<Row[]>`SELECT * FROM usage_prices WHERE model_id = ${model.id} AND provider_id = ${owner.id}`;
  const plans = rows.some(row => row.plan_id != null) ? await tx<Row[]>`SELECT * FROM ${tx('plans')}` : [];
  for (const row of rows) {
    if (!OMNI_11.usageRates!.some(rate => rate.priceKind === row.price_kind && rate.unit === row.unit) || row.currency !== 'USD') {
      throw new Error(`Unexpected usage_prices/${row.id} dimension/currency; nothing written.`);
    }
    if (row.plan_id != null) {
      const plan = one(plans.filter(plan => plan.id === row.plan_id), `plans/${row.plan_id}`);
      if (plan.provider_id !== owner.id || (plan.product_id != null && plan.product_id !== owner.id)) {
        throw new Error(`Unexpected plans/${row.plan_id} ownership; nothing written.`);
      }
    }
    if (row.constraints_json != null && (typeof row.constraints_json !== 'object' || Array.isArray(row.constraints_json))) {
      throw new Error(`Unexpected usage_prices/${row.id} constraints; nothing written.`);
    }
  }
  for (const rate of OMNI_11.usageRates!) {
    if (!rows.some(row => row.price_kind === rate.priceKind && row.unit === rate.unit)) {
      throw new Error(`Missing usage_prices/${rate.priceKind}; nothing written.`);
    }
  }
  const steps: Step[] = [];
  const pending: { table: Table; id: number; values: Record<string, unknown> }[] = [];
  const save = (table: Table, row: Row, values: Record<string, unknown>, target: string) => {
    const changes = seedChanges(row, values);
    if (!Object.keys(changes).length) return;
    steps.push({ table, target, action: 'update', changes });
    pending.push({ table, id: row.id, values: Object.fromEntries(Object.entries(changes).map(([key, change]) => [key, change.to])) });
  };
  save('models', model, {
    shutdown_date: OMNI_11.shutdownDate, replacement_model: OMNI_11.replacementModel,
    deprecation_source_url: OMNI_11.deprecationSourceUrl, description: verticalModelDescription(OMNI_11),
  }, OMNI_11_SLUG);
  for (const row of rows) {
    const rate = OMNI_11.usageRates!.find(rate => rate.priceKind === row.price_kind && rate.unit === row.unit)!;
    const constraints = (row.constraints_json as Record<string, unknown> | null) ?? {};
    save('usage_prices', row, retainLockedUnavailable({
      price: rate.price, source_url: CURRENT_BILLING_SOURCE, last_verified: VERIFIED_AT,
      // The retired 1.1 endpoint still routes requests; preserve any existing unavailability.
      is_available: row.is_available !== false,
      constraints_json: { ...constraints,
        publishedPricingText: OMNI_11.pricing, note: OMNI_11.notes,
        ...('notes' in constraints ? { notes: OMNI_11.notes } : {}) },
    }, row), `${OMNI_11_SLUG}/${row.plan_id ?? 'no-plan'}/${rate.priceKind}/id-${row.id}`);
  }
  if (apply) for (const operation of pending) {
    await tx`UPDATE ${tx(operation.table)} SET ${tx(operation.values, ...Object.keys(operation.values))} WHERE id = ${operation.id}`;
  }
  return steps;
}

export function seedStepCounts(steps: Step[]) {
  return Object.fromEntries(SEED_TABLES.map(table => [table, { insert: 0, update: steps.filter(step => step.table === table).length }]));
}

/** Production-shaped example, not a dump or measured production dry-run.
 * Mirrors the observed plan and plan-less official dimensions. No DB constraints
 * or triggers are exercised by fakeSeedTx. Other-channel rows are sentinels only. */
export function omni11Fixture() {
  const rates = [1.5, 9, 17.5];
  return {
    providers: [{ id: 3, slug: 'google', type: 'official' }, { id: 4, slug: 'test-partner', type: 'aggregator' }],
    models: [{ id: 10, slug: OMNI_11_SLUG, model_category: 'video', provider_ids: [3],
      description: 'Status: available. Listed 1.1 prices are unchanged until that date.' },
    { id: 11, slug: 'gemini-omni-1-2-flash', description: 'Keep 1.2 unchanged.' }],
    plans: [{ id: 20, slug: 'omni-11-official', provider_id: 3, product_id: 3 }],
    usage_prices: [null, 20].flatMap((plan_id, group) => rates.map((price, i) => ({
      id: 100 + group * 3 + i, model_id: 10, provider_id: 3, plan_id,
      price_kind: ['input_tokens', 'text_output_tokens', 'video_output_tokens'][i],
      unit: 'per_1m_tokens', currency: 'USD', price, is_available: true,
      source_url: 'https://ai.google.dev/gemini-api/docs/pricing',
      last_verified: new Date('2026-11-06T00:00:00Z'),
      constraints_json: { note: 'Listed 1.1 prices are unchanged until that date.', notes: '在此之前仍按上面列出的 1.1 价格。', custom: 'preserve' },
    }))).concat([
      { id: 200, model_id: 11, provider_id: 3, plan_id: null, price_kind: 'video_output_tokens', unit: 'per_1m_tokens',
        currency: 'USD', price: 12, is_available: true, source_url: '', last_verified: VERIFIED_AT, constraints_json: { note: '', notes: '', custom: 'preserve' } },
      { id: 201, model_id: 10, provider_id: 4, plan_id: null, price_kind: 'video_output_tokens', unit: 'per_1m_tokens',
        currency: 'USD', price: 99, is_available: true, source_url: '', last_verified: VERIFIED_AT, constraints_json: { note: 'Unverified sentinel', notes: '', custom: 'preserve' } },
    ]),
  };
}
