import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';

/**
 * Vercel Token Pass 2026-12-19 tier update seed (published 2026-12-18, verified 2026-12-19).
 * Manual only; never part of deploy or seed-catalog.sh.
 *
 * Updates the existing `vercel-token-pass` plan row in place ($5/mo, up to $100 monthly credit,
 * 20% 5-hour rolling window limit, available to both Hobby and Pro teams) and upserts the new
 * `vercel-token-pass-plus` tier ($20/mo, up to $200 monthly credit, no 5-hour window limit).
 * Never creates missing catalog models or providers. Protects rows with newer `last_verified`.
 */
export const SEED_ID = 'vercel-token-pass-2026-12-19';
export const VERIFIED = '2026-12-19';
export const VERIFIED_AT = new Date(`${VERIFIED}T00:00:00Z`);

export const TOKEN_PASS_CHANGELOG =
  'https://vercel.com/changelog/token-pass-now-starts-at-5-for-up-to-100-in-tokens';
export const TOKEN_PASS_DOCS = 'https://vercel.com/docs/ai-gateway/token-pass';
export const TOKEN_PASS_HOLIDAY_BUNDLE =
  'https://vercel.com/changelog/holiday-bundle-10-for-pro-and-token-pass';

export const TOKEN_PASS_SLUG = 'vercel-token-pass';
export const TOKEN_PASS_PLUS_SLUG = 'vercel-token-pass-plus';
export const TOKEN_PASS_PLAN_SLUGS = [TOKEN_PASS_SLUG, TOKEN_PASS_PLUS_SLUG] as const;

export const HOLIDAY_BUNDLE_ENDS_PST = '2027-01-03 23:59 PST';
export const HOLIDAY_BUNDLE_ENDS_UTC = '2027-01-04T07:59:00Z';
export const HOLIDAY_BUNDLE_ENDS_UTC8 = '2027-01-04 15:59 UTC+8';

const VERCEL_SLUGS = ['vercel-ai-gateway', 'vercel'] as const;
const JSON_PLAN_COLUMNS = ['features', 'quotas', 'model_selector'] as const;

export const SEED_TABLES = ['plans', 'model_plan_mapping'] as const;
export type Table = (typeof SEED_TABLES)[number];

/** Covered models as verified 2026-12-19; slugs are existing catalog candidates (never auto-created). */
export const TOKEN_PASS_MODELS = [
  { name: 'Kimi K3', gatewayId: 'moonshotai/kimi-k3', slugs: ['kimi-k3', 'moonshotai-kimi-k3'] },
  { name: 'Kimi K3.1 Pro', gatewayId: 'moonshotai/kimi-k3.1-pro', slugs: ['moonshotai-kimi-k3-1-pro', 'kimi-k3.1-pro', 'kimi-k3-1-pro'] },
  { name: 'GLM 5.3', gatewayId: 'zai/glm-5.3', slugs: ['glm-5.3', 'glm-5-3', 'zai-glm-5-3', 'z-ai-glm-5.3'] },
  { name: 'GLM 5.3 Flash', gatewayId: 'zai/glm-5.3-flash', slugs: ['glm-5.3-flash', 'glm-5-3-flash', 'zai-glm-5-3-flash'] },
  { name: 'DeepSeek V4.1 Flash', gatewayId: 'deepseek/deepseek-v4.1-flash', slugs: ['deepseek-v4.1-flash', 'deepseek-v4-1-flash'] },
  { name: 'Amazon Ergo 1.0', gatewayId: 'amazon/ergo-1.0', slugs: ['amazon-ergo-1.0', 'amazon-ergo-1-0', 'ergo-1.0', 'ergo-1-0'] },
] as const;

const COVERED_MODELS_NOTE =
  'Kimi K3, Kimi K3.1 Pro, GLM 5.3, GLM 5.3 Flash, DeepSeek V4.1 Flash (including 1017 / 1214), and Amazon Ergo 1.0 via Vercel AI Gateway Token Pass; Vercel may change the covered set. Other models are not covered.';

const COVERED_MODELS_DETAIL =
  'Covered models: Kimi K3 (moonshotai/kimi-k3), Kimi K3.1 Pro (moonshotai/kimi-k3.1-pro), GLM 5.3 (zai/glm-5.3), GLM 5.3 Flash (zai/glm-5.3-flash), DeepSeek V4.1 Flash (deepseek/deepseek-v4.1-flash, including 1017 / 1214), and Amazon Ergo 1.0 (amazon/ergo-1.0). Vercel may change the covered set.';

const AVAILABILITY_AND_LEGACY_NOTE =
  'Available for both Hobby and Pro teams (no longer Early Access for Pro teams only). Legacy $30/month ($80 credit) tier is no longer offered to new customers; existing subscribers keep it for now.';

const HOLIDAY_BUNDLE_NOTE =
  `Holiday bundle promo: first-time teams subscribing to Pro + Token Pass together pay $10 for the first month, then auto-renew at $25/month ($20 Pro + $5 Token Pass). Offer ends ${HOLIDAY_BUNDLE_ENDS_PST} (${HOLIDAY_BUNDLE_ENDS_UTC} / ${HOLIDAY_BUNDLE_ENDS_UTC8}). Stored plan price is the standalone $5/month Token Pass fee.`;

const COMMON_BILLING_NOTE =
  'Unused credit expires each billing period; no automatic Token Pass overage charges. Zero Data Retention enabled by default; prompts are not used for training.';

export const TOKEN_PASS_FEATURES = [
  '$5/month for up to $100 monthly usage credit',
  '20% usage limit per 5-hour rolling window',
  'Available for both Hobby and Pro teams',
  'Covers Kimi K3, Kimi K3.1 Pro, GLM 5.3, GLM 5.3 Flash, DeepSeek V4.1 Flash (1017 / 1214), and Amazon Ergo 1.0',
  'Unused credit does not roll over; no automatic Token Pass overage',
  'Zero Data Retention by default',
  `Holiday bundle promo: first-time Pro + Token Pass teams pay $10 first month, then $25/month ($20 Pro + $5 Token Pass); ends ${HOLIDAY_BUNDLE_ENDS_PST}`,
];

export const TOKEN_PASS_PLUS_FEATURES = [
  '$20/month for up to $200 monthly usage credit',
  'No 5-hour rolling window limit',
  'Available for both Hobby and Pro teams',
  'Covers Kimi K3, Kimi K3.1 Pro, GLM 5.3, GLM 5.3 Flash, DeepSeek V4.1 Flash (1017 / 1214), and Amazon Ergo 1.0',
  'Unused credit does not roll over; no automatic Token Pass overage',
  'Zero Data Retention by default',
];

export const TOKEN_PASS_NOTES = [
  'Gateway subscription: $5 per team per month for up to $100 of monthly usage credit on Vercel AI Gateway, subject to a 20% limit per 5-hour rolling window.',
  AVAILABILITY_AND_LEGACY_NOTE,
  COVERED_MODELS_DETAIL,
  HOLIDAY_BUNDLE_NOTE,
  COMMON_BILLING_NOTE,
  `Published 2026-12-18, verified ${VERIFIED}. Sources: ${TOKEN_PASS_CHANGELOG} ; ${TOKEN_PASS_DOCS} ; ${TOKEN_PASS_HOLIDAY_BUNDLE}`,
].join('\n');

export const TOKEN_PASS_PLUS_NOTES = [
  'Gateway subscription: $20 per team per month for up to $200 of monthly usage credit on Vercel AI Gateway, with no 5-hour rolling window limit.',
  AVAILABILITY_AND_LEGACY_NOTE,
  COVERED_MODELS_DETAIL,
  COMMON_BILLING_NOTE,
  `Published 2026-12-18, verified ${VERIFIED}. Sources: ${TOKEN_PASS_CHANGELOG} ; ${TOKEN_PASS_DOCS}`,
].join('\n');

export const TOKEN_PASS_TIERS = [
  {
    slug: TOKEN_PASS_SLUG,
    name: 'Token Pass',
    price: 5,
    monthlyApiCreditUsd: 100,
    tierRank: 1,
    features: TOKEN_PASS_FEATURES,
    notes: TOKEN_PASS_NOTES,
  },
  {
    slug: TOKEN_PASS_PLUS_SLUG,
    name: 'Token Pass Plus',
    price: 20,
    monthlyApiCreditUsd: 200,
    tierRank: 2,
    features: TOKEN_PASS_PLUS_FEATURES,
    notes: TOKEN_PASS_PLUS_NOTES,
  },
] as const;

export function tokenPass20261219SeedOptions(args: string[]) {
  if (
    args.some(arg => !['--dry-run', '--db', '--apply'].includes(arg)) ||
    (args.includes('--apply') && args.includes('--dry-run'))
  ) {
    throw new Error(`Usage: seed-${SEED_ID}.ts [--dry-run | --apply] [--db]`);
  }
  return {
    apply: args.includes('--apply'),
    db: args.includes('--db') || args.includes('--apply'),
  };
}

type Row = Record<string, unknown> & { id: number };

export interface TokenPass20261219Step {
  table: Table;
  target: string;
  action: 'insert' | 'update' | 'skip';
  changes: ReturnType<typeof seedChanges>;
  reason?: string;
}

export interface TokenPass20261219Result {
  steps: TokenPass20261219Step[];
  missingModels: string[];
  counts: Record<Table, { insert: number; update: number; skip: number }>;
}

export function seedStepCounts(steps: TokenPass20261219Step[]) {
  return Object.fromEntries(
    SEED_TABLES.map(table => {
      const own = steps.filter(step => step.table === table);
      return [
        table,
        {
          insert: own.filter(step => step.action === 'insert').length,
          update: own.filter(step => step.action === 'update').length,
          skip: own.filter(step => step.action === 'skip').length,
        },
      ];
    }),
  ) as Record<Table, { insert: number; update: number; skip: number }>;
}

/** Synthetic fixture mirroring pre-2026-12-19 state (existing Token Pass row, 5 catalog models, Amazon Ergo 1.0 not yet in catalog). */
export function offlineFixture() {
  return {
    providers: [{ id: 1, slug: 'vercel-ai-gateway', name: 'Vercel AI Gateway', type: 'aggregator' }],
    models: [
      { id: 101, slug: 'kimi-k3', name: 'Kimi K3' },
      { id: 102, slug: 'moonshotai-kimi-k3-1-pro', name: 'Kimi K3.1 Pro' },
      { id: 103, slug: 'glm-5.3', name: 'GLM 5.3' },
      { id: 104, slug: 'glm-5.3-flash', name: 'GLM 5.3 Flash' },
      { id: 105, slug: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash' },
    ],
    plans: [
      {
        id: 201,
        provider_id: 1,
        product_id: 1,
        name: 'Token Pass',
        slug: TOKEN_PASS_SLUG,
        price: 30,
        currency: 'USD',
        pricing_model: 'subscription',
        price_unit: 'per_month',
        plan_kind: 'gateway_subscription',
        plan_category: 'api',
        plan_line: 'vercel-token-pass',
        tier: 'team',
        tier_rank: 1,
        billing_granularity: 'flat_monthly',
        source: 'manual',
        is_official: true,
        is_contact_sales: false,
        quota_unit: 'usd',
        monthly_api_credit_usd: 150,
        monthly_api_credit_status: null,
        quotas: [],
        has_overage_pricing: false,
        last_verified: '2026-11-14T00:00:00Z',
      },
    ],
    model_plan_mapping: [101, 102, 103, 104, 105].map((modelId, i) => ({
      id: 301 + i,
      model_id: modelId,
      plan_id: 201,
      source: 'manual',
    })),
  };
}

/**
 * Caller owns a serializable transaction. Validates all identities and computes the complete
 * diff before executing any write. When `apply = false`, issues SELECTs only.
 */
export async function seedVercelTokenPass20261219(
  tx: Sql,
  apply = false,
): Promise<TokenPass20261219Result> {
  const fail = (why: string): never => {
    throw new Error(`${why}; nothing written.`);
  };
  const one = (rows: Row[], label: string, required = false): Row | null => {
    if (rows.length > 1 || (required && rows.length !== 1)) {
      fail(`Ambiguous or missing ${label} (${rows.length} rows)`);
    }
    return rows[0] ?? null;
  };

  const gateway = one(
    await tx<Row[]>`SELECT * FROM providers WHERE slug IN ${tx(VERCEL_SLUGS)}`,
    `providers/${VERCEL_SLUGS.join('|')}`,
    true,
  )!;

  const existingPlans = await tx<Row[]>`SELECT * FROM plans WHERE slug IN ${tx(TOKEN_PASS_PLAN_SLUGS)}`;
  const planBySlug = new Map<string, Row>();
  for (const slug of TOKEN_PASS_PLAN_SLUGS) {
    const found = one(existingPlans.filter(row => row.slug === slug), `plans/${slug}`);
    if (found) {
      if (
        found.provider_id !== gateway.id ||
        (found.product_id != null && found.product_id !== gateway.id)
      ) {
        fail(`Wrong plan owner for ${slug}`);
      }
      planBySlug.set(slug, found);
    }
  }

  const allModelSlugs = TOKEN_PASS_MODELS.flatMap(model => [...model.slugs]);
  const catalogModels = await tx<Row[]>`SELECT * FROM models WHERE slug IN ${tx(allModelSlugs)}`;
  const mappedModels: Row[] = [];
  const missingModels: string[] = [];
  for (const model of TOKEN_PASS_MODELS) {
    const found = one(
      catalogModels.filter(row => (model.slugs as readonly string[]).includes(String(row.slug))),
      `models/${model.slugs[0]}`,
    );
    if (found) mappedModels.push(found);
    else missingModels.push(model.name);
  }

  const existingPlanIds = [...planBySlug.values()].map(plan => plan.id);
  const existingMappings = existingPlanIds.length
    ? await tx<Row[]>`SELECT * FROM model_plan_mapping WHERE plan_id IN ${tx(existingPlanIds)}`
    : [];

  const steps: TokenPass20261219Step[] = [];
  const pending: {
    table: Table;
    existing: Row | null;
    values: Record<string, unknown>;
    id: number;
  }[] = [];
  let previewId = -1;

  if (missingModels.length) {
    steps.push({
      table: 'model_plan_mapping',
      target: 'token-pass-featured',
      action: 'skip',
      changes: {},
      reason: `Missing catalog models (not created): ${missingModels.join(', ')}`,
    });
  }

  const modelSelector = { only_extra: true, extra: mappedModels.map(model => String(model.slug)) };

  for (const tier of TOKEN_PASS_TIERS) {
    const existingPlan = planBySlug.get(tier.slug) ?? null;
    if (
      existingPlan?.last_verified != null &&
      new Date(String(existingPlan.last_verified)).getTime() > VERIFIED_AT.getTime()
    ) {
      steps.push({
        table: 'plans',
        target: tier.slug,
        action: 'skip',
        changes: {},
        reason: 'Newer last_verified on plan; skipped to preserve fresher evidence',
      });
      continue;
    }

    const planValues: Record<string, unknown> = {
      provider_id: gateway.id,
      product_id: gateway.id,
      name: tier.name,
      slug: tier.slug,
      price: tier.price,
      currency: 'USD',
      pricing_model: 'subscription',
      price_unit: 'per_month',
      annual_price: null,
      price_yearly_monthly: null,
      promo_ends_at: null,
      regular_price: null,
      regular_annual_price: null,
      plan_kind: 'gateway_subscription',
      plan_category: 'api',
      plan_line: 'vercel-token-pass',
      tier: 'team',
      tier_rank: tier.tierRank,
      billing_granularity: 'flat_monthly',
      source: 'manual',
      is_official: true,
      is_contact_sales: false,
      quota_unit: 'usd',
      monthly_api_credit_usd: tier.monthlyApiCreditUsd,
      monthly_api_credit_status: null,
      // [] = no token/request allowance published; the allowance is the USD credit above.
      quotas: [],
      included_usage_unit: null,
      included_usage_amount: null,
      pack_validity_days: null,
      has_overage_pricing: false,
      overage_input_price_per_1m: null,
      overage_output_price_per_1m: null,
      model_selector: modelSelector,
      third_party_coverage: 'full',
      third_party_coverage_note: COVERED_MODELS_NOTE,
      data_for_discount: false,
      data_for_discount_note: 'Zero Data Retention by default; prompts are not used for training.',
      region: null,
      access_from_china: null,
      features: [...tier.features],
      notes: tier.notes,
      last_verified: VERIFIED_AT,
    };

    const planChanges = seedChanges(existingPlan, planValues);
    let planId = existingPlan?.id ?? previewId--;
    if (Object.keys(planChanges).length) {
      steps.push({
        table: 'plans',
        target: tier.slug,
        action: existingPlan ? 'update' : 'insert',
        changes: planChanges,
      });
      pending.push({ table: 'plans', existing: existingPlan, values: planValues, id: planId });
    } else if (existingPlan) {
      planId = existingPlan.id;
    }

    const planMappings = existingPlan
      ? existingMappings.filter(row => row.plan_id === existingPlan.id)
      : [];
    for (const model of mappedModels) {
      const existingMapping = one(
        planMappings.filter(row => row.model_id === model.id),
        `model_plan_mapping/${tier.slug}/${model.slug}`,
      );
      const mappingValues = { model_id: model.id, plan_id: planId, source: 'manual' };
      const mappingChanges = seedChanges(existingMapping, mappingValues);
      if (Object.keys(mappingChanges).length) {
        steps.push({
          table: 'model_plan_mapping',
          target: `${tier.slug}/${model.slug}`,
          action: existingMapping ? 'update' : 'insert',
          changes: mappingChanges,
        });
        pending.push({
          table: 'model_plan_mapping',
          existing: existingMapping,
          values: mappingValues,
          id: existingMapping?.id ?? previewId--,
        });
      }
    }
  }

  if (apply) {
    const resolvedIds = new Map<number, number>();
    const resolveId = (value: unknown) =>
      typeof value === 'number' && value < 0 ? resolvedIds.get(value)! : value;

    for (const op of pending) {
      const payload: Record<string, unknown> = { ...op.values };
      if (op.table !== 'model_plan_mapping') payload.updated_at = new Date();
      if ('plan_id' in payload && payload.plan_id != null) {
        payload.plan_id = resolveId(payload.plan_id);
      }
      if (op.table === 'plans') {
        for (const key of JSON_PLAN_COLUMNS) {
          if (key in payload && payload[key] !== null) {
            payload[key] = tx.json(payload[key] as never);
          }
        }
      }
      if (op.existing) {
        await tx`UPDATE ${tx(op.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${op.existing.id}`;
      } else {
        const [inserted] = await tx<Row[]>`INSERT INTO ${tx(op.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
        resolvedIds.set(op.id, inserted.id);
      }
    }
  }

  return { steps, missingModels, counts: seedStepCounts(steps) };
}
