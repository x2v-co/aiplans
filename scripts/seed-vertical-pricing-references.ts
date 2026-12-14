#!/usr/bin/env tsx
/**
 * Seed official pricing/plan reference rows for audited Video / Music / World / Decision models.
 *
 * Reference plans have price=NULL. Usage prices come only from audited static
 * video/music/decision values; unknown prices remain NULL. Other units retain
 * auditable placeholders until source-specific parsing is available.
 *
 * Usage:
 *   npm run seed:vertical-pricing -- --slug omnihuman-2-0            # dry-run, field diff
 *   npm run seed:vertical-pricing -- --slug omnihuman-2-0 --apply    # write changed rows only
 *
 * Dry-run previews price inserts for a catalog model that is not in the database
 * yet. seed-catalog.sh runs seed:vertical-models first in the same invocation, so
 * that preview is the apply those inserts would get. Apply still refuses a missing
 * model row (exit 1) and writes nothing for it.
 *
 * Duplicate usage rows (same model, provider, price kind, and unit) are all updated.
 * Dry-run prints every id. plan_id is left as stored, so a plan-less twin is not
 * reattached and is not deleted. A single maybeSingle() used to update only one
 * row and abort with PGRST116 when two rows shared the official plan.
 */
import { db } from './db/queries';
import { AI_VERTICAL_CATALOG, RIGOROUS_MODEL_KINDS, type AiCatalogItem } from '../src/lib/ai-vertical-catalog';
import { diffRow, formatChanges, parseSeedArgs, prepareSeedRow } from './utils/seed-diff';
import { shutdownReached } from '../src/lib/model-shutdown';
import { KIMI_K3_CONTEXT_FIX } from './data/catalog-2026-10-29';
import { legacyVideoUsageKeys } from './data/catalog-audit-vertical';

// Default is dry-run. Only `--apply` writes; `--slug a,b` narrows the run.
// `--sync-availability` lets existing usage rows change is_available in either
// direction. Without that flag, only a discontinued/retired catalog row, or a
// model whose shutdown_date (UTC) has been reached, may change an existing row,
// and only from available to false.
const ARGS = parseSeedArgs(process.argv);
const APPLY = ARGS.apply;
const stats = { inserted: 0, updated: 0, unchanged: 0 };
const NOW = new Date();

type Unit = 'credit' | 'generation' | 'second' | 'minute' | 'compute_hour' | 'license' | 'availability' | 'per_1m_tokens';

interface ProviderRow { id: number; slug: string; name: string }
interface ModelRow { id: number; slug: string; name: string; provider_ids: number[] | null; shutdown_date?: string | Date | null }
interface PlanRow { id: number; slug: string; provider_id: number | null }

const UNIT_PRICE_KIND: Record<Unit, string> = {
  per_1m_tokens: 'video_output_tokens',
  credit: 'credit',
  generation: 'generation',
  second: 'video_second',
  minute: 'minute',
  compute_hour: 'compute_hour',
  license: 'license',
  availability: 'availability',
};

const UNIT_PATTERNS: Array<[Unit, RegExp]> = [
  ['credit', /credit/i],
  ['generation', /generation|song/i],
  ['second', /second/i],
  ['minute', /minute|character/i],
  ['compute_hour', /compute/i],
  ['license', /license|enterprise/i],
  ['availability', /availability|not commercially priced/i],
];

function normalizeProviderSlug(item: AiCatalogItem): string {
  if (item.pricingProviderSlug) return item.pricingProviderSlug;
  if (item.providerSlug) return item.providerSlug;
  return item.provider
    .toLowerCase()
    .replace(/\/.*$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function sourceUrl(item: AiCatalogItem): string | undefined {
  return item.sourceUrls?.find((source) => /pricing|api|docs|platform|model/i.test(source.label))?.url
    ?? item.sourceUrls?.[0]?.url
    ?? item.url;
}

function planSlug(item: AiCatalogItem): string {
  return `${item.slug}-official-pricing`;
}

function planName(item: AiCatalogItem): string {
  return `${item.name} official pricing`;
}

/** Catalog statuses whose usage reference must not stay marked available. */
function usageRetired(status: string): boolean {
  return status === 'discontinued' || status === 'retired';
}

/** Retired by status, or past its shutdown day (catalog date first, then the DB row). */
function usageOff(item: AiCatalogItem, model: ModelRow): boolean {
  return usageRetired(item.status) || shutdownReached(item.shutdownDate ?? model.shutdown_date, NOW);
}

function inferPrimaryUnit(item: AiCatalogItem): Unit {
  if (item.billingUnit === 'per_1m_tokens') return 'per_1m_tokens';
  const text = `${item.pricingUnit ?? ''} ${item.unit ?? ''}`;
  return UNIT_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? 'availability';
}

async function loadProviders(): Promise<Map<string, ProviderRow>> {
  const { data, error } = await db.from('providers').select('id, slug, name');
  if (error) throw error;
  return new Map((data ?? []).map((provider: ProviderRow) => [provider.slug, provider]));
}

async function loadModels(slugs: string[]): Promise<Map<string, ModelRow>> {
  const { data, error } = await db.from('models').select('id, slug, name, provider_ids, shutdown_date').in('slug', slugs);
  if (error) throw error;
  return new Map((data ?? []).map((model: ModelRow) => [model.slug, model]));
}

async function upsertPlan(item: AiCatalogItem, provider: ProviderRow): Promise<PlanRow | null> {
  const slug = planSlug(item);
  const unit = inferPrimaryUnit(item);
  const existing = await db.from('plans').select('*').eq('provider_id', provider.id).eq('slug', slug).maybeSingle();
  if (existing.error) throw existing.error;

  const row = prepareSeedRow(existing.data, {
    provider_id: provider.id,
    product_id: provider.id,
    name: planName(item),
    slug,
    pricing_model: item.pricingConfidence === undefined ? undefined : item.pricingConfidence === 'not-commercial' ? 'research' : 'official_reference',
    price: null,
    annual_price: null,
    currency: item.currency,
    price_unit: item.pricingUnit ?? item.unit,
    tier: item.pricingConfidence === undefined ? undefined : item.pricingConfidence === 'not-commercial' ? 'research' : 'official',
    is_official: true,
    is_contact_sales: item.access?.includes('enterprise'),
    access_from_china: null,
    region: ['qwen', 'minimax-china', 'volcengine'].includes(provider.slug) ? 'china' : 'global',
    source: 'manual',
    plan_kind: 'creative',
    plan_category: 'creative',
    plan_line: item.modelCategory ? `${item.modelCategory}-${provider.slug}` : undefined,
    included_usage_unit: unit,
    included_usage_amount: null,
    features: item.capabilities,
    notes: [
      `Official pricing reference for ${item.name}.`,
      `Pricing confidence: ${item.pricingConfidence}.`,
      `Unit: ${item.pricingUnit}.`,
      `Source: ${sourceUrl(item) ?? 'unknown'}`,
    ].join('\n'),
    last_verified: item.lastVerified ? new Date(item.lastVerified) : undefined,
    updated_at: NOW,
  }, { currency: 'USD', is_contact_sales: false, pricing_model: 'official_reference', tier: 'official', last_verified: NOW });

  if (existing.data) {
    const current = existing.data as Record<string, unknown>;
    const { changes, patch } = diffRow(current, row);
    const planRow = { id: current.id, slug: current.slug, provider_id: current.provider_id } as PlanRow;
    if (changes.length === 0) {
      console.log(`  ✓ plan ${provider.slug}/${slug}: unchanged`);
      stats.unchanged++;
      return planRow;
    }
    console.log(`  ↻ plan ${provider.slug}/${slug} (id ${current.id})\n${formatChanges(changes)}`);
    stats.updated++;
    if (APPLY) {
      const { error } = await db.from('plans').update({ ...patch, updated_at: NOW }).eq('id', current.id);
      if (error) throw error;
    }
    return planRow;
  }

  console.log(`  ➕ plan ${provider.slug}/${slug}`);
  stats.inserted++;
  if (!APPLY) return { id: -1, slug, provider_id: provider.id };
  const { data, error } = await db.from('plans').insert(row).select('id, slug, provider_id').single();
  if (error) throw error;
  return data as PlanRow;
}

async function upsertMapping(model: ModelRow, plan: PlanRow) {
  if (plan.id < 0) {
    console.log(`    ↳ map ${model.slug} → ${plan.slug}`);
    return;
  }
  const existing = await db.from('model_plan_mapping').select('id, source').eq('model_id', model.id).eq('plan_id', plan.id).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) {
    if (existing.data.source !== 'manual') {
      console.log(`    ↻ map ${model.slug} → ${plan.slug}\n      source: ${JSON.stringify(existing.data.source)} → "manual"`);
      stats.updated++;
    } else stats.unchanged++;
    if (APPLY && existing.data.source !== 'manual') {
      const { error } = await db.from('model_plan_mapping').update({ source: 'manual' }).eq('id', existing.data.id);
      if (error) throw error;
    }
    return;
  }
  console.log(`    ↳ map ${model.slug} → ${plan.slug}`);
  stats.inserted++;
  if (APPLY) {
    const { error } = await db.from('model_plan_mapping').insert({ model_id: model.id, plan_id: plan.id, priority: 50, source: 'manual' });
    if (error) throw error;
  }
}

interface UsageReference { unit: string; priceKind: string; price: number | null | undefined }

function usageReferences(item: AiCatalogItem): UsageReference[] {
  if (['video-model', 'music-model'].includes(item.kind) && item.usageRates?.length) {
    return item.usageRates;
  }
  if (item.kind === 'decision-model' && item.usageRates?.length) return [
    ...item.usageRates, { unit: 'per_1m_tasks', priceKind: 'tasks', price: item.pricePer1MTasks },
  ];
  const unit = inferPrimaryUnit(item);
  const references: UsageReference[] = [{
    unit,
    priceKind: UNIT_PRICE_KIND[unit],
    price: ['video-model', 'music-model'].includes(item.kind) ? item.pricePerUnit : null,
  }];
  if (item.kind === 'decision-model') {
    references.push(
      { unit: 'per_1m_tokens', priceKind: 'input_tokens', price: item.inputPricePer1M },
      { unit: 'per_1m_tokens', priceKind: 'output_tokens', price: item.outputPricePer1M },
      { unit: 'per_1m_tasks', priceKind: 'tasks', price: item.pricePer1MTasks },
    );
  }
  return references;
}

function byId(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...rows].sort((a, b) => Number(a.id) - Number(b.id));
}

/** Rows already stored for this price. A model that only exists in the dry-run preview has no rows. */
async function storedUsageRows(model: ModelRow, provider: ProviderRow, priceKind: string, unit: string): Promise<Record<string, unknown>[]> {
  if (model.id < 0) return [];
  const found = await db.from('usage_prices').select('*')
    .eq('model_id', model.id).eq('provider_id', provider.id).eq('price_kind', priceKind).eq('unit', unit);
  if (found.error) throw found.error;
  return byId((found.data ?? []) as Record<string, unknown>[]);
}

async function legacyUsageRows(item: AiCatalogItem, model: ModelRow, provider: ProviderRow): Promise<Record<string, unknown>[]> {
  if (model.id < 0) return [];
  const legacy = legacyVideoUsageKeys(item);
  if (!legacy.length) return [];
  const previous = await db.from('usage_prices').select('*').eq('model_id', model.id).eq('provider_id', provider.id);
  if (previous.error) throw previous.error;
  return byId(((previous.data ?? []) as Record<string, unknown>[]).filter((row) =>
    legacy.some(([kind, oldUnit]) => row.price_kind === kind && row.unit === oldUnit)));
}

async function upsertUsagePrice(item: AiCatalogItem, model: ModelRow, provider: ProviderRow, plan: PlanRow | null, reference: UsageReference) {
  const { unit, priceKind, price } = reference;
  const src = sourceUrl(item);
  const officialPlanId = plan && plan.id > 0 ? plan.id : null;
  // Same model + provider + kind + unit, whatever plan_id they carry. Updating
  // every match keeps a twin from staying on an old last_verified. plan_id is
  // copied from the stored row so a plan-less twin is not reattached or deleted.
  let matches = await storedUsageRows(model, provider, priceKind, unit);
  if (!matches.length && priceKind === 'video_output_tokens') matches = await legacyUsageRows(item, model, provider);

  const desiredFor = (existing: Record<string, unknown> | null) => prepareSeedRow(existing, {
    model_id: model.id,
    provider_id: provider.id,
    plan_id: existing ? existing.plan_id ?? null : officialPlanId,
    price_kind: priceKind,
    unit,
    price,
    currency: item.currency,
    constraints_json: {
      confidence: item.pricingConfidence,
      pricingUnit: item.pricingUnit,
      publishedPricingText: item.pricing,
      ...(item.pricePerUnitHigh == null ? {} : { price_high: item.pricePerUnitHigh }),
      approximate: item.approximatePrice,
      note: price === undefined ? undefined : price === null ? 'Numeric price intentionally null until parsed and verified from source.' : 'Numeric price from audited static catalog.',
    },
    source_url: src,
    is_available: item.status !== 'announced' && !usageOff(item, model),
    last_verified: item.lastVerified ? new Date(item.lastVerified) : undefined,
    updated_at: NOW,
  }, { currency: 'USD', price: null, source_url: null, last_verified: NOW });

  if (matches.length) {
    for (const current of matches) {
      const row = desiredFor(current);
      const { changes, patch } = diffRow(current, row, {
        syncAvailability: ARGS.syncAvailability,
        retireAvailability: usageOff(item, model),
      });
      if (changes.length === 0) {
        console.log(`    ✓ usage ${model.slug}/${priceKind}/${unit} (id ${current.id}): unchanged`);
        stats.unchanged++;
        continue;
      }
      console.log(`    ↻ usage ${model.slug}/${priceKind}/${unit} (id ${current.id})\n${formatChanges(changes, '        ')}`);
      stats.updated++;
      if (APPLY) {
        const { error } = await db.from('usage_prices').update({ ...patch, updated_at: NOW }).eq('id', current.id);
        if (error) throw error;
      }
    }
    return;
  }

  console.log(`    ➕ usage ${model.slug}/${priceKind}/${unit}`);
  stats.inserted++;
  if (APPLY) {
    const { error } = await db.from('usage_prices').insert(desiredFor(null));
    if (error) throw error;
  }
}

async function main() {
  const eligible = AI_VERTICAL_CATALOG.filter((item) => RIGOROUS_MODEL_KINDS.includes(item.kind) && !item.deferredDbSeed);
  const items = ARGS.slugs ? eligible.filter((item) => ARGS.slugs!.has(item.slug!)) : eligible;
  if (ARGS.slugs) {
    const unknown = [...ARGS.slugs].filter((slug) => slug !== KIMI_K3_CONTEXT_FIX.slug && !items.some((item) => item.slug === slug));
    if (unknown.length) {
      console.error(`Unknown or non-seedable --slug: ${unknown.join(', ')}`);
      process.exitCode = 1;
      return;
    }
    if (ARGS.slugs.has(KIMI_K3_CONTEXT_FIX.slug)) {
      console.log(`${KIMI_K3_CONTEXT_FIX.slug}: context-only repair in seed:vertical-models; no vertical pricing references`);
    }
  }
  if (!items.length) return;
  const providers = await loadProviders();
  const models = await loadModels(items.map((item) => item.slug!).filter(Boolean));

  let seeded = 0;
  let skipped = 0;
  console.log(`\n💵 seed-vertical-pricing-references ${APPLY ? '[APPLY]' : '[DRY-RUN]'} (${items.length} rows)\n`);

  for (const item of items) {
    let provider = providers.get(normalizeProviderSlug(item));
    let model = models.get(item.slug!);
    // seed-catalog.sh dry-runs models before pricing, without writing. A missing
    // row here is one that seed would create in the same run, so preview its prices
    // and exit 0. Apply still requires the row: models --apply has already run.
    if (!APPLY && !provider) {
      const slug = normalizeProviderSlug(item);
      provider = { id: -1, slug, name: item.provider.replace(/\s*\/.*$/, '') };
      console.log(`  ⏳ ${item.slug}: provider ${slug} is not in the database; preview assumes seed:vertical-models creates it`);
    }
    if (!APPLY && provider && !model) {
      model = {
        id: -1,
        slug: item.slug!,
        name: item.name,
        provider_ids: provider.id > 0 ? [provider.id] : [],
        shutdown_date: item.shutdownDate ?? null,
      };
      console.log(`  ⏳ ${item.slug}: model row is not in the database; previewing price inserts seed:vertical-models would create in this run`);
    }
    if (!provider || !model) {
      const missing = [provider ? '' : 'provider', model ? '' : 'model'].filter(Boolean).join(' and ');
      console.log(`  ⚠ ${item.slug}: missing ${missing}; run seed:vertical-models --apply first`);
      skipped++;
      continue;
    }

    const plan = await upsertPlan(item, provider);
    if (plan) await upsertMapping(model, plan);
    for (const reference of usageReferences(item)) {
      await upsertUsagePrice(item, model, provider, plan, reference);
    }
    seeded++;
  }

  console.log('\n━━━ Summary ━━━');
  console.log(`Seeded references: ${seeded}`);
  console.log(`Skipped: ${skipped}`);
  console.log(`Rows: ${stats.inserted} insert, ${stats.updated} update, ${stats.unchanged} unchanged`);
  if (!APPLY) console.log('Dry-run only. Re-run with --apply to write the rows listed above.');
  if (skipped > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
