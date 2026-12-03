import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';

/** Manual, exact-identity seed. Caller owns a serializable transaction.
 * Build and validate every operation before writing. No deletes or production registration.
 * Official facts supplied in OFFICIAL-FACTS-qoder.md, verified after the event started.
 * HungerG / Step 5 supplement: OFFICIAL-FACTS-qoder-hungerg-step5.md.
 */
export const VERIFIED = '2026-12-01';
export const VERIFIED_AT = new Date(`${VERIFIED}T00:00:00Z`);
export const FIRST_PURCHASE_SOURCE = 'https://docs.qoder.com/events/december-first-purchase';
export const RENEWAL_SOURCE = 'https://docs.qoder.com/events/december-renewal';
export const PREVIOUS_EVENT_SOURCE = 'https://docs.qoder.com/events/newbogo';
export const STEP5_SOURCE = 'https://docs.qoder.com/events/step-5-discount';
export const HUNGERG_SOURCE = 'https://docs.qoder.com/events/hungerg-free';
export const EVENT_START = '2026-12-01 10:00 UTC+8';
export const PREVIOUS_EVENT_END = '2026-12-01 09:59 UTC+8';
export const QODER_PLANS = [
  { slug: 'qoder-lite', name: 'Qoder Lite', price: 10, credits: 1000, tier: 'basic', renewal: 500,
    firstPurchase: 'Lite: first month USD 4.9, 1,000 included Credits, no bonus Credits; regular list price USD 10/month.' },
  { slug: 'qoder-pro', name: 'Qoder Pro', price: 20, credits: 2000, tier: 'pro', renewal: 1000,
    firstPurchase: 'Pro: first month USD 9.9, 2,000 included Credits, no bonus Credits; regular list price USD 20/month.' },
  { slug: 'qoder-pro-plus', name: 'Qoder Pro+', price: 60, credits: 6000, tier: 'pro', renewal: 2000,
    firstPurchase: 'Pro+: first month USD 60, 6,000 included + 6,000 bonus = 12,000 Credits; regular list price USD 60/month. The bonus applies only to the first month of the first monthly subscription and usually arrives automatically within minutes of successful payment.' },
  { slug: 'qoder-ultra', name: 'Qoder Ultra', price: 200, credits: 20000, tier: 'pro', renewal: 3000,
    firstPurchase: 'Ultra: regular list price USD 200/month with 20,000 included Credits; ineligible for the first-purchase discount or bonus.' },
] as const;
export const SEED_TABLES = ['providers', 'plans'] as const;
/** Production-shaped expectation, NOT a measured production dry-run.
 * Assumes qoder and older Lite/Pro rows exist; Pro+/Ultra are absent.
 * Fresher existing rows are skipped; an absent provider adds one insert.
 */
export const PRODUCTION_SHAPED_DRY_RUN = {
  providers: { insert: 0, update: 0 },
  plans: { insert: 2, update: 2 },
} as const;

export function qoderSeedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error('Usage: seed-catalog-2026-12-01-qoder-december-offers.ts [--dry-run | --apply] [--db]');
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

type Row = Record<string, unknown> & { id: number };
type Table = typeof SEED_TABLES[number];
export interface Step { table: Table; target: string; action: 'insert' | 'update'; changes: ReturnType<typeof seedChanges> }

/** A later verification owns the entire row, including prices, quotas and evidence. */
export function keepFresher(existing: Row | null, values: Record<string, unknown>) {
  const verified = existing?.last_verified;
  const timestamp = verified instanceof Date ? verified.getTime() : Date.parse(String(verified ?? ''));
  return timestamp > VERIFIED_AT.getTime() ? {} : values;
}

export function qoderNotes(plan: typeof QODER_PLANS[number]) {
  return [
    `International qoder.com only; monthly Personal plan, ${plan.credits.toLocaleString('en-US')} included Credits/month. Stored price is the regular monthly list price.`,
    `Previous newbogo (double Credits on first subscription) ended ${PREVIOUS_EVENT_END}. Orders paid before ${EVENT_START} follow the previous event rules.`,
    `December first-purchase and renewal/upgrade offers have started at ${EVENT_START}. End time: TBA, to be announced on each official page in advance.`,
    plan.firstPurchase,
    'First-purchase eligibility: only accounts that have never made a successful payment and first pay for a monthly Personal Lite, Pro or Pro+ plan during the event, regardless of registration date; once per account. A refunded order counts as a previous payment and makes a subsequent purchase ineligible as a first payment.',
    'Discounted first monthly Lite and Pro subscriptions are limited, first-come first-served; eligibility depends on the price shown on the pricing page and actual payment. Discounted prices apply only to the first month; subsequent renewal prices follow the pricing page and renewal information.',
    'Ultra Personal, Teams, Enterprise Standard, Enterprise Dedicated and membership cards are ineligible for first-purchase offers.',
    `Renewal/resubscription bonus for this plan: ${plan.renewal.toLocaleString('en-US')} Credits. Renewal bonuses: Lite 500 / Pro 1,000 / Pro+ 2,000 / Ultra 3,000 Credits.`,
    'Upgrade bonus is based on the plan upgraded TO, regardless of previous plan: Pro 1,000 / Pro+ 2,000 / Ultra 3,000 Credits. Resubscribing after expiry is a renewal, not a first-purchase or first subscription. The renewal/upgrade event covers monthly Personal Lite, Pro, Pro+ and Ultra renewals, upgrades and resubscriptions after expiration; Teams and Enterprise are ineligible.',
    'Renewal/upgrade bonus Credits are issued automatically after successful payment. Bonus Credits (including the Pro+ first-purchase bonus) are valid for 30 calendar days from issuance (UTC+8); unused Credits expire and do not roll over.',
    'Provider-wide model billing offer; Personal plan list prices are unchanged. Step 5 limited-time discount starts at 00:00 on December 1, 2026, Singapore Time (UTC+8). The end date has yet to be determined (TBA); it will be announced in advance through official channels.',
    'The Step 5 billing multiplier drops from 0.3× to 0.18× during the promotion (40% off). The discount applies automatically. No registration or redemption is required.',
    'Step 5 discount eligibility: all Qoder International users, including individual users (Free, Pro Trial, Lite, Pro, Pro+, and Ultra), Teams users, and Enterprise users. Eligible model: Step 5, provided by StepFun and listed as Step 5 in the model picker.',
    `The discount applies only to calls handled by Step 5. Calls to other models follow those models’ billing rules and do not receive this discount. Step 5 calls are billed in Credits and require an available Credits balance. After the promotion, the standard 0.3× billing multiplier will apply. Source: ${STEP5_SOURCE}`,
    `HungerG was an early version of Step 5. It was taken offline at 24:00 on November 30, 2026, Singapore Time (UTC+8). Select Step 5 in the model picker. Source: ${STEP5_SOURCE}`,
    `The HungerG event page title is marked [Ended]: "[Ended] HungerG: Try the Stealth Model Free for a Limited Time". Its body still describes the free promotion from November 23, 2026 at 24:00 to November 30, 2026 at 24:00, Singapore Time (UTC+8), and still says HungerG is a stealth model whose identity has yet to be disclosed. Source: ${HUNGERG_SOURCE}`,
    `Verified ${VERIFIED}. Sources: ${FIRST_PURCHASE_SOURCE} ; ${RENEWAL_SOURCE} ; ${PREVIOUS_EVENT_SOURCE}`,
  ].join(' ');
}

export async function seedQoderDecemberOffers(tx: Sql, apply = false): Promise<Step[]> {
  const one = (rows: Row[], target: string): Row | null => {
    if (rows.length > 1) throw new Error(`Ambiguous ${target}; nothing written.`);
    return rows[0] ?? null;
  };
  const provider = one(await tx<Row[]>`SELECT * FROM providers WHERE slug = ${'qoder'}`, 'providers/qoder');
  if (provider && !['official', 'producer'].includes(String(provider.type))) throw new Error('Unexpected providers/qoder type; nothing written.');
  const rows = await tx<Row[]>`SELECT * FROM plans WHERE slug IN ${tx(QODER_PLANS.map(plan => plan.slug))}`;
  const byPlan = new Map(QODER_PLANS.map(plan => {
    const existing = one(rows.filter(row => row.slug === plan.slug), `plans/${plan.slug}`);
    if (existing && (!provider || [existing.provider_id, existing.product_id].some(id => id != null && id !== provider.id))) {
      throw new Error(`Wrong plans/${plan.slug} ownership; nothing written.`);
    }
    if (existing && ((existing.price_unit != null && existing.price_unit !== 'per_month') ||
        (existing.pricing_model != null && existing.pricing_model !== 'subscription') ||
        (existing.currency != null && existing.currency !== 'USD'))) {
      throw new Error(`Unexpected plans/${plan.slug} billing identity; nothing written.`);
    }
    return [plan.slug, existing] as const;
  }));

  const steps: Step[] = [];
  const pending: { table: Table; existing: Row | null; values: Record<string, unknown>; id: number }[] = [];
  let previewId = -1;
  const save = (table: Table, existing: Row | null, desired: Record<string, unknown>, target: string): Row => {
    const values = keepFresher(existing, desired);
    const changes = seedChanges(existing, values);
    if (!Object.keys(changes).length) return existing!;
    const id = existing?.id ?? previewId--;
    steps.push({ table, target, action: existing ? 'update' : 'insert', changes });
    pending.push({ table, existing, values, id });
    return { ...existing, ...values, id };
  };
  const owner = provider ?? save('providers', null, {
    slug: 'qoder', name: 'Qoder', type: 'official', website: 'https://qoder.com',
    pricing_url: FIRST_PURCHASE_SOURCE, access_from_china: null,
    notes: `International qoder.com provider. Verified ${VERIFIED}. Source: ${FIRST_PURCHASE_SOURCE}`,
  }, 'qoder');
  for (const plan of QODER_PLANS) {
    save('plans', byPlan.get(plan.slug)!, {
      slug: plan.slug, name: plan.name, provider_id: owner.id, product_id: owner.id,
      price: plan.price, currency: 'USD', price_unit: 'per_month', pricing_model: 'subscription',
      plan_kind: 'coding', plan_category: 'coding', plan_line: 'qoder', tier: plan.tier,
      source: 'manual', is_official: true, quota_unit: 'credits', included_credits: plan.credits,
      included_usage_unit: 'credit', included_usage_amount: plan.credits,
      last_verified: VERIFIED_AT, notes: qoderNotes(plan),
    }, plan.slug);
  }
  if (apply) {
    const ids = new Map<number, number>();
    for (const operation of pending) {
      const payload: Record<string, unknown> = { ...operation.values, updated_at: new Date() };
      for (const key of ['provider_id', 'product_id']) {
        const id = payload[key];
        if (typeof id === 'number' && id < 0) payload[key] = ids.get(id)!;
      }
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
