import type { Sql } from 'postgres';
import {
  QWEN_TOKEN_PLAN_CN_SOURCE, QWEN_TOKEN_PLAN_INTL_SOURCE,
  QWEN_TOKEN_PLAN_NEW_USER_UNTIL, QWEN_TOKEN_PLAN_TIERS, QWEN_TOKEN_PLAN_VERIFIED,
} from '../../src/lib/qwen-token-plan-note';
import { QWEN_TOKEN_PLAN_CLASSIFICATIONS } from '../config/plan-classifications';
import { seedChanges } from './gemini-4-argon';

/** Manual, plans-only seed. Caller owns a serializable transaction.
 * Validate every identity and build the complete diff before writing. No deletes.
 * No model, usage price or entitlement mapping writes: the preview retired and
 * the full model allowlist is deliberately not materialized.
 */
export const SEED_ID = 'catalog-2026-12-08-qwen-token-plan';
export const VERIFIED = QWEN_TOKEN_PLAN_VERIFIED;
export const VERIFIED_AT = new Date(`${VERIFIED}T00:00:00Z`);
export const TOKEN_PLAN_EFFECTIVE_AT = '2026-11-09T20:00:00+08:00';
type Row = Record<string, unknown> & { id: number };
export interface Step { table: 'plans'; target: string; action: 'insert' | 'update'; changes: ReturnType<typeof seedChanges> }

export function catalogSeedOptions(args: string[]) {
  if (args.some(arg => !['--db', '--apply', '--dry-run'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error(`Usage: seed-${SEED_ID}.ts [--dry-run | --apply] [--db]`);
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

export function seedStepCounts(steps: Step[]) {
  return { plans: {
    insert: steps.filter(step => step.action === 'insert').length,
    update: steps.filter(step => step.action === 'update').length,
  } };
}

/** Synthetic counts, not measured production changes:
 * absent plans -> 8 inserts; identical plans -> 0; old Nov-30 notes -> 8 updates.
 * These expectations assume no fresher last_verified on the target rows.
 */
export const PRODUCTION_SHAPED_DRY_RUN = { plans: { insert: 8, update: 0 } };
export const OFFLINE_EXPECTED_COUNTS = PRODUCTION_SHAPED_DRY_RUN;
export const IDENTICAL_EXPECTED_COUNTS = { plans: { insert: 0, update: 0 } };
export const OLD_NOTES_EXPECTED_COUNTS = { plans: { insert: 0, update: 8 } };
export function offlineFixture() {
  return { providers: [{ id: 1, slug: 'qwen', name: 'Qwen', type: 'official' }] };
}

export async function seedCatalog(tx: Sql, write = false): Promise<Step[]> {
  const fail = (why: string): never => { throw new Error(`${why}; nothing written.`); };
  const one = (rows: Row[], label: string, required = false): Row | null => {
    if (rows.length > 1 || (required && rows.length !== 1)) fail(`Ambiguous or missing ${label}`);
    return rows[0] ?? null;
  };
  const owner = one(await tx<Row[]>`SELECT * FROM providers WHERE slug = ${'qwen'}`, 'providers/qwen', true)!;
  if (!['official', 'producer'].includes(String(owner.type))) fail('Wrong provider type for qwen');
  const plans = await tx<Row[]>`SELECT * FROM plans WHERE slug IN ${tx(QWEN_TOKEN_PLAN_CLASSIFICATIONS.map(c => c.planSlug))}`;
  const steps: Step[] = [];
  const pending: { existing: Row | null; values: Record<string, unknown> }[] = [];
  for (const c of QWEN_TOKEN_PLAN_CLASSIFICATIONS) {
    const existing = one(plans.filter(plan => plan.slug === c.planSlug), `plans/${c.planSlug}`);
    if (existing && (existing.provider_id !== owner.id ||
        (existing.product_id != null && existing.product_id !== owner.id))) fail(`Wrong plan owner for ${c.planSlug}`);
    // A later verification owns the whole row, including notes and selector.
    if (existing?.last_verified != null && new Date(String(existing.last_verified)).getTime() > VERIFIED_AT.getTime()) continue;
    const tier = QWEN_TOKEN_PLAN_TIERS[c.rank - 1];
    const intl = c.planSlug.endsWith('-intl');
    const promo = intl ? tier.newUsd : tier.newCny;
    const currency = intl ? 'USD' : 'CNY';
    const notes = [
      `Token Plan Personal ${tier.name}; ${intl ? 'Singapore' : 'Beijing'} region only. Credits billed; ${tier.credits} Credits per subscription month; concurrent agents ${tier.concurrent}. Unused monthly Credits do not roll over. Interactive use in coding/agent tools only, not batch/backends.`,
      c.rank >= 3 ? 'Includes Harness benefits.' : 'No Harness benefits.',
      promo == null ? 'No new-user half-price discount for Standard or Pro.' : `New-user half price ${currency} ${promo} until ${QWEN_TOKEN_PLAN_NEW_USER_UNTIL}, only when all accounts under the same user have never bought Token Plan Personal.`,
      'Stored price is the published standard monthly price.',
      `Quota uplift effective ${TOKEN_PLAN_EFFECTIVE_AT}.`,
      tier.tier === 'pro' ? 'Existing Pro subscribers keep their old price for the current cycle.' : '',
      `Optional Extra Bundle: ${intl ? 'USD 15' : 'CNY 100'} per pack / 20,000 Credits, max 5; active subscription required; not a standalone token_pack.`,
      `Verified ${VERIFIED}. Sources: ${QWEN_TOKEN_PLAN_CN_SOURCE} ; ${QWEN_TOKEN_PLAN_INTL_SOURCE}`,
    ].filter(Boolean).join(' ');
    const values = {
      slug: c.planSlug, name: `Qwen Token Plan ${tier.name} (${intl ? 'Singapore' : 'Beijing'})`,
      provider_id: owner.id, product_id: owner.id, pricing_model: 'subscription',
      price: intl ? tier.usd : tier.cny, currency, price_unit: 'per_month',
      tier: 'individual', plan_kind: c.kind, plan_category: 'agent', plan_line: c.line, tier_rank: c.rank,
      model_selector: { only_extra: true, extra: [] }, billing_granularity: 'flat_monthly',
      quota_unit: 'credits', included_credits: tier.credits, included_usage_unit: 'credit', included_usage_amount: tier.credits,
      quotas: [{ amount: tier.credits, unit: 'credit', period: 'month' }],
      region: intl ? 'Singapore' : 'Beijing', is_official: true, source: 'manual', notes, last_verified: VERIFIED_AT,
    };
    const changes = seedChanges(existing, values);
    if (!Object.keys(changes).length) continue;
    steps.push({ table: 'plans', target: c.planSlug, action: existing ? 'update' : 'insert', changes });
    pending.push({ existing, values });
  }
  if (write) for (const { existing, values } of pending) {
    const payload = { ...values, updated_at: new Date() };
    if (existing) await tx`UPDATE ${tx('plans')} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${existing.id}`;
    else await tx`INSERT INTO ${tx('plans')} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
  }
  return steps;
}
