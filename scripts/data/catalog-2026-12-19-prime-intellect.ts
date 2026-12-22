import type { Sql } from 'postgres';
import {
  INTELLECT_4_FREE_SLUG,
  INTELLECT_4_PAID_SLUG,
  OPENROUTER_API,
  PRIME_INFERENCE_API,
  PRIME_INTELLECT_BLOG,
  PRIME_INTELLECT_DOCS,
  PRIME_INTELLECT_HF,
  PRIME_INTELLECT_INTELLECT_4,
  PRIME_INTELLECT_INTELLECT_4_FREE,
  PRIME_INTELLECT_MODELS,
  PRIME_INTELLECT_PROVIDER_SLUG,
  PRIME_INTELLECT_RELEASED,
  PRIME_INTELLECT_VERIFIED,
  PRIME_INTELLECT_WEBSITE,
} from '../../src/lib/prime-intellect-intellect-4-2026-12-19';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

export const PROVIDER_SLUG = PRIME_INTELLECT_PROVIDER_SLUG;
export const OPENROUTER_PROVIDER_SLUG = 'openrouter';
export const PAID_SLUG = INTELLECT_4_PAID_SLUG;
export const FREE_SLUG = INTELLECT_4_FREE_SLUG;
export const VERIFIED_AT = new Date(`${PRIME_INTELLECT_VERIFIED}T00:00:00Z`);
export const RELEASED_AT = new Date(`${PRIME_INTELLECT_RELEASED}T00:00:00Z`);

export const OPENROUTER_PLACEHOLDER_NOTE =
  'Identity from OpenRouter model namespace; provider metadata needs verification.';

export const PROVIDER_NOTE_ZH =
  `Prime Intellect 官方 provider（首方推理 API：Prime Inference，${PRIME_INFERENCE_API}）。官网 ${PRIME_INTELLECT_WEBSITE}，推理文档 ${PRIME_INTELLECT_DOCS}。核对日期 ${PRIME_INTELLECT_VERIFIED}。`;
export const PROVIDER_NOTE_EN =
  `Official Prime Intellect provider (first-party inference API: Prime Inference, ${PRIME_INFERENCE_API}). Website: ${PRIME_INTELLECT_WEBSITE} ; Docs: ${PRIME_INTELLECT_DOCS}. Verified ${PRIME_INTELLECT_VERIFIED}.`;
export const PROVIDER_NOTE = `${PROVIDER_NOTE_ZH}\n${PROVIDER_NOTE_EN}`;

export const PAID_PRIME_NOTE_ZH =
  `Prime Inference 官方 API（模型 ID PrimeIntellect/INTELLECT-4），每百万 tokens（USD）：输入 $0.10、输出 $0.40、缓存读取 $0.01；缓存写入 $0.10/1M（无独立字段，仅在此备注）。核对日期 ${PRIME_INTELLECT_VERIFIED}。来源：${PRIME_INFERENCE_API} ；${PRIME_INTELLECT_DOCS} ；${PRIME_INTELLECT_BLOG}`;
export const PAID_PRIME_NOTE_EN =
  `Official Prime Inference API (PrimeIntellect/INTELLECT-4), USD per 1M tokens: input $0.10, output $0.40, cache read $0.01; cache write $0.10/1M (no dedicated channel column, noted here only). Verified ${PRIME_INTELLECT_VERIFIED}. Sources: ${PRIME_INFERENCE_API} ; ${PRIME_INTELLECT_DOCS} ; ${PRIME_INTELLECT_BLOG}`;

export const PAID_OPENROUTER_NOTE_ZH =
  `OpenRouter 路由 prime-intellect/intellect-4（/api/v1/models 单 token 报价 prompt 0.0000001 / completion 0.0000004 / input_cache_read 0.00000001），折合每百万 tokens（USD）：输入 $0.10、输出 $0.40、缓存读取 $0.01。核对日期 ${PRIME_INTELLECT_VERIFIED}。来源：${OPENROUTER_API}`;
export const PAID_OPENROUTER_NOTE_EN =
  `OpenRouter prime-intellect/intellect-4 (/api/v1/models per-token pricing: prompt 0.0000001, completion 0.0000004, input_cache_read 0.00000001), i.e. $0.10 input / $0.40 output / $0.01 cache read per 1M tokens USD. Verified ${PRIME_INTELLECT_VERIFIED}. Source: ${OPENROUTER_API}`;

export const FREE_PRIME_NOTE_ZH =
  `Prime Inference 官方免费路由（模型 ID PrimeIntellect/INTELLECT-4-free，"INTELLECT-4 (free, non ZDR)"），每百万 tokens（USD）：输入 $0、输出 $0，无缓存读取费率（NULL）。核对日期 ${PRIME_INTELLECT_VERIFIED}。来源：${PRIME_INFERENCE_API} ；${PRIME_INTELLECT_DOCS}`;
export const FREE_PRIME_NOTE_EN =
  `Official Prime Inference free route (PrimeIntellect/INTELLECT-4-free, "INTELLECT-4 (free, non ZDR)"), USD per 1M tokens: $0 input, $0 output, cache read NULL. Verified ${PRIME_INTELLECT_VERIFIED}. Sources: ${PRIME_INFERENCE_API} ; ${PRIME_INTELLECT_DOCS}`;

export const FREE_OPENROUTER_NOTE_ZH =
  `OpenRouter 免费路由 prime-intellect/intellect-4:free（/api/v1/models 报价 prompt 0 / completion 0，无缓存字段），折合每百万 tokens（USD）：输入 $0、输出 $0，缓存读取 NULL。核对日期 ${PRIME_INTELLECT_VERIFIED}。来源：${OPENROUTER_API}`;
export const FREE_OPENROUTER_NOTE_EN =
  `OpenRouter prime-intellect/intellect-4:free (/api/v1/models pricing: prompt 0, completion 0, no cache field), i.e. $0 input / $0 output per 1M tokens USD, cache read NULL. Verified ${PRIME_INTELLECT_VERIFIED}. Source: ${OPENROUTER_API}`;

export const CHANNEL_NOTES = {
  paidPrime: `${PAID_PRIME_NOTE_ZH}\n${PAID_PRIME_NOTE_EN}`,
  paidOpenRouter: `${PAID_OPENROUTER_NOTE_ZH}\n${PAID_OPENROUTER_NOTE_EN}`,
  freePrime: `${FREE_PRIME_NOTE_ZH}\n${FREE_PRIME_NOTE_EN}`,
  freeOpenRouter: `${FREE_OPENROUTER_NOTE_ZH}\n${FREE_OPENROUTER_NOTE_EN}`,
} as const;

export const NON_CANONICAL_MODEL_ALIASES = [
  'intellect-4',
  'primeintellect-intellect-4',
  'prime-intellect/intellect-4',
  'primeintellect/intellect-4',
  'prime-intellect-intellect-4:free',
  'intellect-4-free',
  'intellect-4:free',
  'primeintellect-intellect-4-free',
  'primeintellect-intellect-4:free',
  'prime-intellect/intellect-4:free',
  'primeintellect/intellect-4-free',
  'prime-intellect/intellect-4-free',
] as const;

const TABLES = ['providers', 'models', 'model_offical', 'api_channel_prices'] as const;
type Table = typeof TABLES[number];
type Row = Record<string, unknown> & { id: number; is_available?: boolean; availability_locked?: boolean };

export interface PrimeIntellectSeedStep {
  table: Table;
  action: 'insert' | 'update';
  target: string;
  changes: ReturnType<typeof seedChanges>;
}

const PRICE_EVIDENCE_KEYS = [
  'last_verified',
  'notes',
  'currency',
  'price_unit',
  'is_available',
  'input_price_per_1m',
  'output_price_per_1m',
  'cached_input_price_per_1m',
  'promo_ends_at',
  'regular_input_price_per_1m',
  'regular_output_price_per_1m',
  'regular_cached_input_price_per_1m',
] as const;

export function primeIntellectSeedOptions(args: string[]) {
  if (
    args.some(arg => !['--dry-run', '--db', '--apply'].includes(arg)) ||
    (args.includes('--apply') && args.includes('--dry-run'))
  ) {
    throw new Error('Usage: seed-catalog-2026-12-19-prime-intellect.ts [--dry-run | --apply] [--db]');
  }
  const apply = args.includes('--apply');
  return { apply, db: apply || args.includes('--db') };
}

function modelCapabilities(existing: Row | null, wanted: readonly string[]) {
  const current = Array.isArray(existing?.capabilities) ? (existing.capabilities as string[]) : [];
  const merged = [...new Set([...current, ...wanted])];
  return existing && merged.length === current.length ? {} : { capabilities: merged };
}

function resolveProviderNotes(existing: unknown): string {
  const prev = typeof existing === 'string' ? existing.trim() : '';
  if (!prev || prev === OPENROUTER_PLACEHOLDER_NOTE) return PROVIDER_NOTE;
  if (prev.includes(PROVIDER_NOTE)) return prev;
  return `${prev}\n${PROVIDER_NOTE}`;
}

function hasNewerEvidence(existing: Row | null): boolean {
  if (!existing?.last_verified) return false;
  const verifiedMs = existing.last_verified instanceof Date
    ? existing.last_verified.getTime()
    : new Date(String(existing.last_verified)).getTime();
  return !Number.isNaN(verifiedMs) && verifiedMs > VERIFIED_AT.getTime();
}

/**
 * Manual only. Caller owns a serializable transaction.
 * Default (`apply = false`) is SELECT-only and validates all operations before returning the planned diff.
 * On `apply = true`, resolves inserted foreign keys only after full validation passes.
 */
export async function seedPrimeIntellectIntellect4(
  tx: Sql,
  apply = false,
  now = new Date(),
): Promise<PrimeIntellectSeedStep[]> {
  const fail = (why: string): never => {
    throw new Error(`${why}; nothing written.`);
  };
  const rows = {} as Record<Table, Row[]>;
  for (const table of TABLES) {
    rows[table] = await tx<Row[]>`SELECT * FROM ${tx(table)}`;
  }

  const one = (matches: Row[], label: string, required = false): Row | null => {
    if (matches.length > 1 || (required && matches.length !== 1)) {
      fail(`Missing or ambiguous ${label}`);
    }
    return matches[0] ?? null;
  };

  const openrouter = one(
    rows.providers.filter(row => row.slug === OPENROUTER_PROVIDER_SLUG),
    `providers/${OPENROUTER_PROVIDER_SLUG}`,
    true,
  )!;
  if (openrouter.type != null && openrouter.type !== 'aggregator') {
    fail(`Wrong provider type/${OPENROUTER_PROVIDER_SLUG} (${String(openrouter.type)})`);
  }

  const existingPrime = one(
    rows.providers.filter(row => row.slug === PROVIDER_SLUG),
    `providers/${PROVIDER_SLUG}`,
  );
  if (existingPrime && !['official', 'producer'].includes(String(existingPrime.type))) {
    fail(`Wrong provider type/${PROVIDER_SLUG} (${String(existingPrime.type)})`);
  }

  const aliasRow = rows.models.find(row => {
    const slug = String(row.slug ?? '');
    const lower = slug.toLowerCase();
    if (NON_CANONICAL_MODEL_ALIASES.includes(lower as typeof NON_CANONICAL_MODEL_ALIASES[number])) {
      return true;
    }
    return (lower === PAID_SLUG && slug !== PAID_SLUG) || (lower === FREE_SLUG && slug !== FREE_SLUG);
  });
  if (aliasRow) {
    fail(`Non-canonical model alias exists (${String(aliasRow.slug)})`);
  }

  const steps: PrimeIntellectSeedStep[] = [];
  const pending: { table: Table; old: Row | null; values: Record<string, unknown>; id: number }[] = [];
  let previewId = -1;

  const save = (
    table: Table,
    matches: Row[],
    desired: Record<string, unknown>,
    target: string,
  ): Row => {
    const old = one(matches, `${table}/${target}`);
    let values = desired;
    // #347: a dated seed must not roll back a newer live scrape's prices or evidence.
    if (table === 'api_channel_prices' && hasNewerEvidence(old)) {
      values = { ...desired };
      for (const key of PRICE_EVIDENCE_KEYS) delete values[key];
    }
    const changes = seedChanges(old, values);
    if (!Object.keys(changes).length) return old!;
    const id = old?.id ?? previewId--;
    steps.push({ table, action: old ? 'update' : 'insert', target, changes });
    pending.push({ table, old, values, id });
    return { ...old, ...values, id };
  };

  const primeProvider = save(
    'providers',
    existingPrime ? [existingPrime] : [],
    {
      slug: PROVIDER_SLUG,
      name: 'Prime Intellect',
      type: 'official',
      website: PRIME_INTELLECT_WEBSITE,
      api_docs_url: PRIME_INTELLECT_DOCS,
      currency: 'USD',
      notes: resolveProviderNotes(existingPrime?.notes),
      ...(existingPrime
        ? {}
        : {
            logo: null,
            region: null,
            access_from_china: null,
            supported_regions: null,
            regions_source_url: null,
            regions_verified_at: null,
          }),
    },
    PROVIDER_SLUG,
  );

  const resolvedModels = new Map<string, Row>();
  for (const item of PRIME_INTELLECT_MODELS) {
    const existingModel = one(
      rows.models.filter(row => row.slug === item.slug),
      `models/${item.slug}`,
    );
    const existingProviderIds = Array.isArray(existingModel?.provider_ids)
      ? (existingModel.provider_ids as unknown[]).map(Number)
      : [];
    if (existingProviderIds.length > 0 && !existingProviderIds.includes(primeProvider.id)) {
      fail(`Wrong model ownership/${item.slug}`);
    }

    const model = save(
      'models',
      existingModel ? [existingModel] : [],
      {
        slug: item.slug,
        name: item.name,
        type: 'llm',
        model_category: 'text',
        provider_ids: [...new Set([...existingProviderIds, primeProvider.id])],
        parameters: item.parameters,
        'active parameters': item.activeParameters,
        context_window: item.contextWindow,
        max_output_tokens: item.maxOutputTokens,
        open_source: item.openSource,
        license: item.license,
        license_url: item.licenseUrl,
        released_at: RELEASED_AT,
        input_type: [...item.inputModalities],
        output_type: [...item.outputModalities],
        input_modalities: [...item.inputModalities],
        output_modalities: [...item.outputModalities],
        ...modelCapabilities(existingModel, item.capabilities),
        pricing_unit: item.pricingUnit,
        offical_link: item.url,
        description: item.description,
      },
      item.slug,
    );
    resolvedModels.set(item.slug, model);

    const officialMatches = rows.model_offical.filter(row => row.model_id === model.id);
    if (officialMatches.some(row => row.producer_id !== primeProvider.id)) {
      fail(`Wrong official producer/${item.slug}`);
    }
    save(
      'model_offical',
      officialMatches,
      { model_id: model.id, producer_id: primeProvider.id },
      item.slug,
    );
  }

  const paidModel = resolvedModels.get(PAID_SLUG)!;
  const freeModel = resolvedModels.get(FREE_SLUG)!;

  const channelSpecs = [
    {
      model: paidModel,
      modelSlug: PAID_SLUG,
      provider: primeProvider,
      providerSlug: PROVIDER_SLUG,
      input: PRIME_INTELLECT_INTELLECT_4.inputPricePer1M,
      output: PRIME_INTELLECT_INTELLECT_4.outputPricePer1M,
      cache: PRIME_INTELLECT_INTELLECT_4.cachedInputPricePer1M,
      notes: CHANNEL_NOTES.paidPrime,
    },
    {
      model: paidModel,
      modelSlug: PAID_SLUG,
      provider: openrouter,
      providerSlug: OPENROUTER_PROVIDER_SLUG,
      input: PRIME_INTELLECT_INTELLECT_4.inputPricePer1M,
      output: PRIME_INTELLECT_INTELLECT_4.outputPricePer1M,
      cache: PRIME_INTELLECT_INTELLECT_4.cachedInputPricePer1M,
      notes: CHANNEL_NOTES.paidOpenRouter,
    },
    {
      model: freeModel,
      modelSlug: FREE_SLUG,
      provider: primeProvider,
      providerSlug: PROVIDER_SLUG,
      input: PRIME_INTELLECT_INTELLECT_4_FREE.inputPricePer1M,
      output: PRIME_INTELLECT_INTELLECT_4_FREE.outputPricePer1M,
      cache: PRIME_INTELLECT_INTELLECT_4_FREE.cachedInputPricePer1M,
      notes: CHANNEL_NOTES.freePrime,
    },
    {
      model: freeModel,
      modelSlug: FREE_SLUG,
      provider: openrouter,
      providerSlug: OPENROUTER_PROVIDER_SLUG,
      input: PRIME_INTELLECT_INTELLECT_4_FREE.inputPricePer1M,
      output: PRIME_INTELLECT_INTELLECT_4_FREE.outputPricePer1M,
      cache: PRIME_INTELLECT_INTELLECT_4_FREE.cachedInputPricePer1M,
      notes: CHANNEL_NOTES.freeOpenRouter,
    },
  ] as const;

  for (const spec of channelSpecs) {
    const target = `${spec.modelSlug}/${spec.providerSlug}`;
    const matches = rows.api_channel_prices.filter(
      row => row.model_id === spec.model.id && row.provider_id === spec.provider.id,
    );
    const current = one(matches, `api_channel_prices/${target}`);
    save(
      'api_channel_prices',
      matches,
      retainLockedUnavailable(
        {
          model_id: spec.model.id,
          provider_id: spec.provider.id,
          input_price_per_1m: spec.input,
          output_price_per_1m: spec.output,
          cached_input_price_per_1m: spec.cache,
          currency: 'USD',
          price_unit: 'per_1m_tokens',
          is_available: true,
          last_verified: VERIFIED_AT,
          notes: spec.notes,
        },
        current,
      ),
      target,
    );
  }

  // Resolve inserted foreign keys only after every operation has passed validation.
  if (apply) {
    const ids = new Map<number, number>();
    const resolveId = (value: unknown): unknown => {
      if (typeof value === 'number' && value < 0) {
        const resolved = ids.get(value);
        if (!resolved) throw new Error('Unresolved planned identity');
        return resolved;
      }
      return value;
    };

    for (const op of pending) {
      const payload: Record<string, unknown> = { ...op.values };
      for (const key of ['model_id', 'provider_id', 'producer_id']) {
        if (key in payload) payload[key] = resolveId(payload[key]);
      }
      if (Array.isArray(payload.provider_ids)) {
        payload.provider_ids = payload.provider_ids.map(resolveId);
      }
      if (op.table !== 'model_offical') payload.updated_at = now;
      if (op.old) {
        await tx`UPDATE ${tx(op.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${op.old.id}`;
      } else {
        const [inserted] = await tx<Row[]>`INSERT INTO ${tx(op.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
        ids.set(op.id, inserted.id);
      }
    }
  }

  return steps;
}

export { PRIME_INTELLECT_HF };
