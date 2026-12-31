#!/usr/bin/env tsx

/**
 * Main scraper runner with dynamic scrapers
 * Uses provider-config.ts for metadata and prioritized execution
 */

import { DEEPSEEK_MODELS, deepseekPricingWindow, deepseekObservations, reconcileDeepSeekObservation } from '../src/lib/deepseek-pricing';
import { syncResellerPromos } from './db/promo-sync';
import { scrapeOpenRouter } from './scrapers/openrouter';
import { describePriceChange, pickCanonicalPerProduct, type ResolvedEntry } from './utils/price-history';

// Dynamic scrapers (Phase 1 - API-based, high priority ⭐⭐⭐)
import { scrapeDeepSeekDynamic } from './scrapers/deepseek-dynamic';
import { scrapeAnthropicDynamic } from './scrapers/anthropic-dynamic';
import { scrapeTogetherAIDynamic } from './scrapers/together-ai-dynamic';
import { scrapeSiliconFlowDynamic } from './scrapers/siliconflow-dynamic';

// Dynamic scrapers (Phase 2 - HTML-based, high priority ⭐⭐⭐)
import { scrapeOpenAIDynamic } from './scrapers/openai-dynamic';
import { scrapeGoogleDynamic } from './scrapers/google-gemini-dynamic';
import { scrapeAzureOpenAIDynamic } from './scrapers/azure-openai-dynamic';
import { scrapeAWSBedrockDynamic } from './scrapers/aws-bedrock-dynamic';
import { scrapeVertexAIDynamic } from './scrapers/vertex-ai-dynamic';

// Additional dynamic scrapers - Official providers
import { scrapeMistralDynamic } from './scrapers/mistral-dynamic';
import { scrapeQwenDynamic } from './scrapers/qwen-dynamic';
import { scrapeSeedDynamic } from './scrapers/seed-dynamic';
import { keepsLastKnownPrice } from './utils/variant-headlines';
import { hasScrapeAbsenceNote, stripScrapeAbsenceNote } from './utils/manual-unavailable';
import { isTencentModelName, scrapeHunyuanDynamic } from './scrapers/hunyuan-dynamic';
import { scrapeBaiduDynamic } from './scrapers/baidu-dynamic';

// Additional dynamic scrapers - Priority 2 (medium)
import { scrapeFireworksDynamic } from './scrapers/fireworks-dynamic';
import { scrapeReplicateDynamic } from './scrapers/replicate-dynamic';
import { scrapeStepFunDynamic } from './scrapers/stepfun-dynamic';
import { scrapeGrokDynamic } from './scrapers/grok-dynamic';
import { scrapeMoonshotDynamic } from './scrapers/moonshot-dynamic';
import { scrapeMoonshotGlobalDynamic } from './scrapers/moonshot-global-dynamic';
import { scrapeMiniMaxDynamic } from './scrapers/minimax-dynamic';
import { scrapeZhipuDynamic } from './scrapers/zhipu-dynamic';
import { scrapeXiuRouterDynamic } from './scrapers/xiurouter-dynamic';
import { scrapeXycAiDynamic } from './scrapers/xycai-dynamic';
import { ofoxHosted, channelRoutes } from '../src/lib/channel-routes';
import { scrapeOfoxHosted } from './scrapers/ofox-hosted';
import { PROVIDER_CONFIGS } from './utils/provider-config';
import { gatewayScrapers } from './scrapers/gateways';
import { gateways } from './scrapers/gateways/common';
import { synapQwenSlug, synapQwenName, synapQwenNote, synapQwenContext } from './scrapers/gateways/synap402';
import { scrapeKunavoDynamic } from './scrapers/kunavo-dynamic';
import { scrapeOfoxDynamic } from './scrapers/ofox-dynamic';
import { FLASH_AI, FLASH_URL, FLASH_TERMS, scrapeFlashAi } from './scrapers/flash-ai';
import { scrapeAigrow, scrapeSpicyGate, spicyName, spicyNote, spicySlug } from './scrapers/reseller-feeds';
import { scrapeImpactRelayDynamic } from './scrapers/impact-relay-dynamic';
import { scrapeQianliuDynamic } from './scrapers/qianliu-dynamic';
import { scrapeBeiluoDynamic } from './scrapers/beiluo-dynamic';
import { scrapeGikyDynamic } from './scrapers/giky-dynamic';
import { scrapeDMXAPIDynamic } from './scrapers/dmxapi-dynamic';
import { scrapeVercelAiGatewayDynamic } from './scrapers/vercel-ai-gateway-dynamic';
import { scrapeXiaomiMiMoChinaDynamic, scrapeXiaomiMiMoGlobalDynamic } from './scrapers/xiaomi-mimo-dynamic';
import { scrapeOpenCodeGoDynamic } from './scrapers/opencode-go-dynamic';
import { scrapeOpenCodeZenDynamic } from './scrapers/opencode-zen-dynamic';
import { scrapeMinimaxGlobalDynamic } from './scrapers/minimax-global-dynamic';
import { scrapeZhipuGlobalDynamic } from './scrapers/zhipu-global-dynamic';
import { scrapeBaiduGlobalDynamic } from './scrapers/baidu-global-dynamic';
import { scrapeMeituanLongCatDynamic } from './scrapers/meituan-longcat-dynamic';
import { scrapeLiquidDynamic } from './scrapers/liquid-dynamic';
import { scrapePerplexityDynamic } from './scrapers/perplexity-dynamic';
import { scrapeCloudflareWorkersAiDynamic } from './scrapers/cloudflare-workers-ai-dynamic';

import {
  upsertChannelPrice,
  batchUpsertChannelPriceVariants,
  retireUnseenChannelPriceVariants,
  upsertPlan,
  logPriceChange,
  logScrapeResult,
  getOrCreateProduct,
  getOrCreateProvider,
  db
} from './db/queries';
import type { ScraperResult } from './utils/validator';
import type { PlanScraperResult } from './utils/plan-validator';
import { canonicalizeModelSlug, normalizeModelName, normalizeSlug } from './utils/model-normalizer';
import { existingChannel, type ChannelRow } from './utils/existing-channel';
import { checkModelIdentity } from './utils/model-identity-guard';
import { closeBrowser } from './scrapers/base-fetcher';
import { runWithTransientDegrade, type ScraperRunResult } from './utils/scraper-degrade';

/**
 * Dynamic scraper configuration
 * Includes priority-based execution order
 */
interface ScraperConfig {
  name: string;
  fn: () => Promise<ScraperResult>;
  priority: number; // 1=high, 2=medium, 3=low
  fullCatalog?: boolean;
  /** Resellers/aggregators must not create canonical model rows from channel data. */
  createProducts?: boolean;
  refreshProviderSlug?: string;
  /** Write usage_prices (per image / per second) instead of token channel rows. */
  usage?: boolean;
}

/**
 * Priority-based scraper execution queue
 * Priority 1 scrapers run first, then priority 2, etc.
 */
const API_SCRAPERS: ScraperConfig[] = [
  // Priority 1 (⭐⭐⭐) - API-based
  { name: 'OpenRouter', fn: scrapeOpenRouter, priority: 1, fullCatalog: true },
  { name: 'OpenAI', fn: scrapeOpenAIDynamic, priority: 1, fullCatalog: true },
  { name: 'Anthropic', fn: scrapeAnthropicDynamic, priority: 1, fullCatalog: true },
  { name: 'DeepSeek', fn: scrapeDeepSeekDynamic, priority: 1, fullCatalog: true },
  { name: 'Google Gemini', fn: scrapeGoogleDynamic, priority: 1, fullCatalog: true },
  { name: 'Together AI', fn: scrapeTogetherAIDynamic, priority: 1, fullCatalog: true },
  { name: 'SiliconFlow', fn: scrapeSiliconFlowDynamic, priority: 1 },
  { name: 'Mistral AI', fn: scrapeMistralDynamic, priority: 1, fullCatalog: true },
  { name: 'Qwen', fn: scrapeQwenDynamic, priority: 1, fullCatalog: true },
  { name: 'Seed', fn: scrapeSeedDynamic, priority: 1, fullCatalog: true },

  // Priority 1 (⭐⭐⭐) - Cloud/HTML-based
  // Not full-catalog: the 2026-10 page only exposes Mistral token tables statically;
  // retiring unseen rows would soft-disable every Bedrock Claude price.
  { name: 'AWS Bedrock', fn: scrapeAWSBedrockDynamic, priority: 1 },
  { name: 'Vertex AI', fn: scrapeVertexAIDynamic, priority: 1, fullCatalog: true },
  { name: 'Azure OpenAI', fn: scrapeAzureOpenAIDynamic, priority: 1 },
  { name: 'Grok', fn: scrapeGrokDynamic, priority: 1, fullCatalog: true },

  // Priority 2 (⭐⭐) - Medium priority
  // 2026-12-19: Refresh-only (not fullCatalog, createProducts: false). The old
  // Hunyuan doc redirected to TokenHub, which omits most legacy hunyuan rows
  // and lists new Hy4/Hy3 models (Hy4 has a promo discount and intl Hy4 lives
  // under provider `tencent`). Keeping refresh-only prevents retiring legacy
  // hunyuan rows or creating new hy4/hy3 products under hunyuan.
  { name: 'Hunyuan', fn: scrapeHunyuanDynamic, priority: 2, createProducts: false },
  { name: 'Baidu', fn: scrapeBaiduDynamic, priority: 2, fullCatalog: true },
  { name: 'Fireworks AI', fn: scrapeFireworksDynamic, priority: 2 },
  { name: 'Replicate', fn: scrapeReplicateDynamic, priority: 2 },
  { name: 'StepFun', fn: scrapeStepFunDynamic, priority: 2, fullCatalog: true },
  { name: 'Moonshot', fn: scrapeMoonshotDynamic, priority: 2, fullCatalog: true },
  // Kimi international (moonshot-global, USD). Refresh-only: never creates
  // models or retires rows; existing rows were seeded 2026-11-02.
  { name: 'Moonshot Global', fn: () => scrapeMoonshotGlobalDynamic(), priority: 2, createProducts: false },
  { name: 'Minimax', fn: scrapeMiniMaxDynamic, priority: 2 },
  { name: 'Zhipu AI', fn: scrapeZhipuDynamic, priority: 2, fullCatalog: true },
  { name: 'XiuRouter', fn: scrapeXiuRouterDynamic, priority: 2, fullCatalog: true, createProducts: false },
  { name: 'XycAi', fn: scrapeXycAiDynamic, priority: 2, fullCatalog: true, createProducts: false },
  { name: ofoxHosted.name, fn: scrapeOfoxHosted, priority: 2, fullCatalog: true, createProducts: false },
  ...gatewayScrapers,
  { name: 'Kunavo', fn: scrapeKunavoDynamic, priority: 2, fullCatalog: true, createProducts: false },
  { name: 'Ofox', fn: scrapeOfoxDynamic, priority: 2, fullCatalog: true, createProducts: false },
  { name: FLASH_AI, fn: scrapeFlashAi, priority: 2, fullCatalog: false, createProducts: false },
  { name: 'AIGROW', fn: scrapeAigrow, priority: 2, fullCatalog: true, createProducts: false },
  { name: 'SpicyGate', fn: scrapeSpicyGate, priority: 2, createProducts: false },
  { name: 'Impact Relay', fn: scrapeImpactRelayDynamic, priority: 2, fullCatalog: true, createProducts: false },
  { name: 'Qianliu', fn: scrapeQianliuDynamic, priority: 2, fullCatalog: true, createProducts: false },
  { name: 'Beiluo', fn: scrapeBeiluoDynamic, priority: 2, fullCatalog: true, createProducts: false },
  { name: 'Giky', fn: scrapeGikyDynamic, priority: 2, createProducts: false, usage: true },
  { name: 'DMXAPI', fn: scrapeDMXAPIDynamic, priority: 2, createProducts: false },
  // Class-A official/gateway providers (refresh-only: never create models or retire unseen rows)
  { name: 'Vercel AI Gateway', fn: () => scrapeVercelAiGatewayDynamic(), priority: 2, refreshProviderSlug: 'vercel-ai-gateway', createProducts: false },
  { name: 'Xiaomi MiMo China', fn: () => scrapeXiaomiMiMoChinaDynamic(), priority: 2, refreshProviderSlug: 'xiaomi-mimo-china', createProducts: false },
  { name: 'Xiaomi MiMo Global', fn: () => scrapeXiaomiMiMoGlobalDynamic(), priority: 2, refreshProviderSlug: 'xiaomi-mimo-global', createProducts: false },
  { name: 'OpenCode Go', fn: () => scrapeOpenCodeGoDynamic(), priority: 2, refreshProviderSlug: 'opencode-go', createProducts: false },
  { name: 'OpenCode Zen', fn: () => scrapeOpenCodeZenDynamic(), priority: 2, refreshProviderSlug: 'opencode-zen', createProducts: false },
  { name: 'Minimax Global', fn: () => scrapeMinimaxGlobalDynamic(), priority: 2, refreshProviderSlug: 'minimax-global', createProducts: false },
  { name: 'Zhipu Global', fn: () => scrapeZhipuGlobalDynamic(), priority: 2, refreshProviderSlug: 'zhipu-global', createProducts: false },
  { name: 'Baidu Global', fn: () => scrapeBaiduGlobalDynamic(), priority: 2, refreshProviderSlug: 'baidu-global', createProducts: false },
  { name: 'Meituan LongCat', fn: () => scrapeMeituanLongCatDynamic(), priority: 2, refreshProviderSlug: 'meituan', createProducts: false },
  { name: 'Liquid', fn: () => scrapeLiquidDynamic(), priority: 2, refreshProviderSlug: 'liquid', createProducts: false },
  { name: 'Perplexity', fn: () => scrapePerplexityDynamic(), priority: 2, refreshProviderSlug: 'perplexity', createProducts: false },
  { name: 'Cloudflare Workers AI', fn: () => scrapeCloudflareWorkersAiDynamic(), priority: 2, refreshProviderSlug: 'cloudflare', createProducts: false },
];

function printHelp(): void {
  console.log(`Usage: npm run scrape -- [options]

Options:
  --provider=<name>  Run one scraper (for example: OpenRouter or Seed)
  --help             Show this help message

Available providers:
  ${API_SCRAPERS.map(scraper => scraper.name).join(', ')}`);
}

function parseArgs(args: string[]): { scrapers: ScraperConfig[]; showHelp: boolean } {
  const allowed = new Set(['--help']);
  const unknown = args.filter(arg => !allowed.has(arg) && !arg.startsWith('--provider='));
  if (unknown.length > 0) {
    throw new Error(`Unknown argument${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}`);
  }

  if (args.includes('--help')) {
    return { scrapers: [], showHelp: true };
  }

  const providerArgs = args.filter(arg => arg.startsWith('--provider='));
  if (providerArgs.length > 1) {
    throw new Error('Pass --provider only once');
  }

  const requested = providerArgs[0]?.slice('--provider='.length).trim();
  if (!requested) {
    if (providerArgs.length === 1) throw new Error('--provider requires a non-empty value');
    return { scrapers: API_SCRAPERS, showHelp: false };
  }

  const scraper = API_SCRAPERS.find(
    candidate => candidate.name.toLowerCase() === requested.toLowerCase()
  );
  if (!scraper) {
    throw new Error(
      `Unknown provider "${requested}". Available providers: ${API_SCRAPERS.map(item => item.name).join(', ')}`
    );
  }

  return { scrapers: [scraper], showHelp: false };
}

// Provider IDs (synced with database - providers table)
// Verified: 2026-03-18
const PROVIDER_IDS: Record<string, number> = {
  // Producers (official AI model creators)
  'OPENAI': 33,
  'ANTHROPIC': 34,
  'GOOGLE': 35,
  'DEEPSEEK': 36,
  'XAI': 37,
  'MISTRAL': 38,
  'MOONSHOT_CHINA': 39,
  'MOONSHOT_GLOBAL': 40,
  'MINIMAX_CHINA': 41,
  'MINIMAX_GLOBAL': 42,
  'ZHIPU_CHINA': 43,
  'ZHIPU_GLOBAL': 44,
  'STEPFUN': 45,
  'ALIBABA': 46,  // Qwen
  'SEED': 47,     // ByteDance
  'HUNYUAN': 48,  // Tencent
  'BAIDU': 49,

  // Cloud providers
  'AWS_BEDROCK': 50,
  'GOOGLE_VERTEX': 51,
  'AZURE_OPENAI': 52,

  // Aggregators
  'TOGETHER_AI': 53,
  'SILICONFLOW': 54,
  'FIREWORKS': 55,
  'REPLICATE': 56,
  'ANYSCALE': 57,

  // Resellers
  'DMXAPI': 58,

  // Official routing
  'OPENROUTER': 59,

  // Reseller / 中转站 (new-api/one-api style managed router)
  'XIUROUTER': 69,

  // Legacy aliases (for backward compatibility)
  'BYTEDANCE': 47,  // Same as SEED
  'AMAZON': 50,     // Same as AWS_BEDROCK
};

async function retireUnseenChannelPrices(
  channelProviderId: number,
  seenModelIds: Set<number>,
  source: string
): Promise<number> {
  const { data: activeRows, error } = await db
    .from('api_channel_prices')
    .select('id, model_id, notes')
    .eq('provider_id', channelProviderId)
    .eq('is_available', true);
  if (error) throw error;

  const unseen = (activeRows ?? []).filter(
    row => row.model_id != null && !seenModelIds.has(row.model_id)
  );
  if (unseen.length === 0) return 0;

  const retiredAt = new Date().toISOString();
  await Promise.all(unseen.map(async row => {
    const retirementNote = `retired ${retiredAt}: absent from successful full-catalog ${source} scrape`;
    const { error: updateError } = await db
      .from('api_channel_prices')
      .update({
        is_available: false,
        notes: row.notes ? `${row.notes} | ${retirementNote}` : retirementNote,
        updated_at: retiredAt,
      })
      .eq('id', row.id);
    if (updateError) throw updateError;
  }));

  console.log(`🧹 ${source}: Soft-disabled ${unseen.length} prices absent from the full catalog`);
  return unseen.length;
}

/** Every error counted toward the run total, one entry per counted error. */
const runErrors: { scraper: string; message: string }[] = [];
function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  return typeof e === 'string' ? e : JSON.stringify(e);
}
function recordError(scraper: string, error: unknown) {
  runErrors.push({ scraper, message: errText(error).split('\n')[0].slice(0, 500) });
}

async function processAPIScraper(
  result: ScraperResult,
  channelName: string,
  fullCatalog = false,
  createProducts = true,
  refreshProviderSlug?: string,
) {
  console.log(`\n🔄 Processing ${result.source} API results...`);

  if (!result.success) {
    const errs = result.errors?.length ? result.errors : ['failed without error message'];
    console.error(`❌ ${result.source} failed (${errs.length} error${errs.length === 1 ? '' : 's'}):`);
    for (const e of errs) {
      console.error(`   ✗ [${result.source}] ${e}`);
      recordError(result.source, e);
    }
    return { updated: 0, errors: errs.length, warnings: 0 };
  }

  const warningCount = result.warnings?.length ?? 0;
  if (warningCount > 0) {
    console.warn(`⚠️ ${result.source}: ${warningCount} item(s) skipped:\n   ${result.warnings!.join('\n   ')}`);
  }

  let existing: ReturnType<typeof existingChannel> | undefined;
  if (refreshProviderSlug) {
    const { databaseSql } = await import('./db/postgres-admin');
    const rows = await databaseSql<ChannelRow[]>`
      SELECT cp.provider_id, cp.model_id, m.slug, cp.currency, v.variant_key
      FROM providers p JOIN api_channel_prices cp ON cp.provider_id = p.id
      JOIN models m ON m.id = cp.model_id
      LEFT JOIN api_channel_price_variants v ON v.provider_id = p.id AND v.model_id = m.id
        AND v.is_available AND v.price_unit = cp.price_unit AND v.currency = cp.currency
      WHERE p.slug = ${refreshProviderSlug} AND cp.is_available AND cp.price_unit = 'per_1m_tokens'
        AND (m.shutdown_date IS NULL OR m.shutdown_date > (now() AT TIME ZONE 'UTC')::date)`;
    existing = existingChannel(result, rows);
    if (!existing.prices.length) {
      console.warn('No matching active prices for ' + refreshProviderSlug + ', skipping refresh');
      return { updated: 0, errors: 0, warnings: warningCount + 1 };
    }
    result = { source: result.source, success: true, prices: existing.prices, variants: existing.variants };
  }
  const channelProviderId = existing
    ? existing.products.values().next().value?.provider_id
    : await getChannelProviderId(result.source);

  if (!channelProviderId) {
    console.error(`❌ No provider ID found for channel: ${result.source}`);
    recordError(result.source, 'No provider ID found for channel');
    return { updated: 0, errors: 1, warnings: warningCount };
  }

  // Infer currency based on channel region
  const currency = inferRegion(result.source) === 'china' ? 'CNY' : 'USD';

  let updatedCount = 0;
  let errorCount = 0;
  const seenModelIds = new Set<number>();
  const modelIdBySlug = new Map<string, number>();
  const headlinePriceByModelId = new Map<number, typeof result.prices[number]>();
  const resolveProduct = async (price: { modelName: string; modelSlug?: string; contextWindow?: number; releasedAt?: string; producerSlug?: string }) => {
    const providerId = inferProviderId(price.modelName, channelName);
    const normalizedName = normalizeModelName(price.modelName);
    const normalizedSlug = canonicalizeModelSlug(price.modelSlug || normalizeSlug(price.modelName));
    // #475 is a separate checkpoint. Never follow a redirect or fuzzy name match.
    if (result.source === 'SpicyGate') {
      if (price.modelSlug !== spicySlug || normalizedSlug !== spicySlug) throw new Error('Unexpected SpicyGate slug');
      // Only this reviewed identity may be inserted. The upstream producer is unknown.
      const { databaseSql: sql } = await import('./db/postgres-admin');
      await sql`INSERT INTO models (name, slug, type, model_category, description, provider_ids)
        VALUES (${spicyName}, ${spicySlug}, 'llm', 'text', ${spicyNote}, '{}')
        ON CONFLICT (slug) DO NOTHING`;
      const [model] = await sql`SELECT id, slug FROM models WHERE slug = ${spicySlug} AND name = ${spicyName}`;
      if (!model) throw new Error('SpicyGate model identity conflict');
      return model;
    }
    // Like SpicyGate, this modified checkpoint needs its own model page.
    // Resolve only the exact reviewed slug; never follow standard-model redirects.
    if (result.source === 'Synap402' && price.modelSlug === synapQwenSlug) {
      if (normalizedSlug !== synapQwenSlug) throw new Error('Unexpected Synap402 modified-model slug');
      const { databaseSql: sql } = await import('./db/postgres-admin');
      await sql`INSERT INTO models (name, slug, type, model_category, description, context_window, provider_ids)
        VALUES (${synapQwenName}, ${synapQwenSlug}, 'llm', 'text', ${synapQwenNote}, ${synapQwenContext}, '{}')
        ON CONFLICT (slug) DO NOTHING`;
      const [model] = await sql`SELECT id, slug FROM models WHERE slug = ${synapQwenSlug} AND name = ${synapQwenName}`;
      if (!model) throw new Error('Synap402 modified-model identity conflict');
      return model;
    }
    if (existing) {
      const row = existing.products.get(normalizedSlug);
      return row ? { id: row.model_id, slug: row.slug } : null;
    }
    const OFFICIAL_PROVIDER_IDS = [33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50];

    // OpenRouter namespaces identify producers even when our hardcoded producer
    // ID list predates them. Resolve by slug and create only guarded identities.
    if (createProducts && result.source === 'OpenRouter' && price.producerSlug) {
      const { data: known, error: knownError } = await db.from('models').select('*').eq('slug', normalizedSlug).single();
      if (knownError && knownError.code !== 'PGRST116') throw knownError;
      if (known) return getOrCreateProduct({ name: known.name, slug: known.slug,
        provider_ids: known.provider_ids, type: known.type || 'llm',
        context_window: price.contextWindow, released_at: price.releasedAt });
      const identity = checkModelIdentity(normalizedName, normalizedSlug);
      if (!identity.ok) {
        console.warn(`MANUAL_REVIEW OpenRouter ${normalizedSlug}: ${identity.reasons.join(', ')}`);
        return null;
      }
      const { data: producer, error: producerError } = await db.from('providers')
        .select('id').eq('slug', price.producerSlug).single();
      if (producerError && producerError.code !== 'PGRST116') throw producerError;
      let producerId = producer?.id;
      if (!producerId) {
        const { data: created, error } = await db.from('providers').insert({
          slug: price.producerSlug, name: price.producerSlug, type: 'producer',
          region: null, access_from_china: null,
          notes: 'Identity from OpenRouter model namespace; provider metadata needs verification.',
        }).select('id').single();
        if (error) throw error;
        producerId = created.id;
      }
      return getOrCreateProduct({ name: normalizedName, slug: normalizedSlug,
        provider_id: producerId, type: 'llm',
        model_category: ['scaledown', 'typesafe'].includes(price.producerSlug) ? 'decision' : 'text', context_window: price.contextWindow,
        released_at: price.releasedAt });
    }

    if (!createProducts || providerId === -1 || !OFFICIAL_PROVIDER_IDS.includes(providerId)) {
      const { data: existingProduct } = await db
        .from('models')
        .select('*')
        .eq('slug', normalizedSlug)
        .single();

      let found = existingProduct;
      if (!found) {
        // Slug repaired after the old name-match rename: the scraper's slug now
        // lives in model_slug_redirects. Errors (table not migrated) are ignored.
        const { data: redirect } = await db
          .from('model_slug_redirects')
          .select('model_id')
          .eq('old_slug', normalizedSlug)
          .single();
        if (redirect?.model_id) {
          const { data: redirected } = await db.from('models').select('*').eq('id', redirect.model_id).single();
          found = redirected ?? null;
        }
      }
      if (found) {
        const existingProduct = found;
        return getOrCreateProduct({
          name: existingProduct.name,
          slug: existingProduct.slug,
          provider_ids: existingProduct.provider_ids,
          type: existingProduct.type || 'llm',
          context_window: price.contextWindow,
          released_at: price.releasedAt,
        });
      }
      console.log(`⚠️ Skipping ${normalizedName} - unknown provider or model slug ${normalizedSlug}`);
      return null;
    }

    const identity = checkModelIdentity(normalizedName, normalizedSlug);
    if (!identity.ok) {
      // Never auto-create a public model page from promo copy, dates, etc.
      console.warn(`🛑 MANUAL_REVIEW ${result.source}: refusing to create model ${JSON.stringify(normalizedName)} (slug ${normalizedSlug}): ${identity.reasons.join(', ')}`);
      return null;
    }

    return getOrCreateProduct({
      name: normalizedName,
      slug: normalizedSlug,
      provider_id: providerId,
      type: 'llm',
      context_window: price.contextWindow,
      released_at: price.releasedAt,
    });
  };

  // Resolve every entry first, then keep one per model: several entries can
  // map to the same model row, and upserting each in turn made price_history
  // cycle between their prices within a single round.
  const resolvedEntries: ResolvedEntry<typeof result.prices[number]>[] = [];
  for (const price of result.prices) {
    try {
      const product = await resolveProduct(price);
      if (!product) continue;
      const scrapedSlug = canonicalizeModelSlug(price.modelSlug || normalizeSlug(price.modelName));
      modelIdBySlug.set(scrapedSlug, product.id);
      resolvedEntries.push({ productId: product.id, productSlug: product.slug, scrapedSlug, price });
    } catch (error) {
      console.error(`  ❌ Error resolving ${price.modelName}:`, error);
      recordError(result.source, `${price.modelName}: ${errText(error)}`);
      errorCount++;
    }
  }
  const { kept: canonicalEntries, dropped: collapsedEntries } = pickCanonicalPerProduct(resolvedEntries);
  if (collapsedEntries.length > 0) {
    console.warn(`⚠️ ${result.source}: ${collapsedEntries.length} entr(ies) collapsed onto an already-priced model: ` +
      collapsedEntries.map((e) => `${e.scrapedSlug}->${e.productSlug}`).join(', '));
  }

  for (const { productId, price: scrapedPrice } of canonicalEntries) {
    try {
      const product = { id: productId };
      let price = scrapedPrice;
      let windowOnly = false;

      // Get existing price for comparison
      const { data: existingPrice } = await db
        .from('api_channel_prices')
        .select('*')
        .eq('model_id', product.id)
        .eq('provider_id', channelProviderId)
        .single();

      if (price.deepseekWindow) {
        const official = result.source === 'DeepSeek-API';
        const { data: priorVariant, error } = await db.from('api_channel_price_variants')
          .select('*').eq('model_id', product.id).eq('provider_id', channelProviderId)
          .eq('variant_key', official ? 'peak' : 'openrouter-auto').single();
        if (error && error.code !== 'PGRST116') throw error;
        const prior = deepseekObservations(priorVariant?.raw_json);
        // Bootstrap a legacy dynamic route from its last observation timestamp.
        if (!official && !Object.keys(prior).length && existingPrice?.last_verified) {
          const verified = new Date(existingPrice.last_verified);
          if (Number.isFinite(verified.getTime())) prior[deepseekPricingWindow(verified)] = {
            input: existingPrice.input_price_per_1m, output: existingPrice.output_price_per_1m,
            cache: existingPrice.cached_input_price_per_1m, observed_at: verified.toISOString(),
          };
        }
        const knownPeak = official ? (priorVariant ? {
          input: priorVariant.input_price_per_1m, output: priorVariant.output_price_per_1m,
          cache: priorVariant.cached_input_price_per_1m,
        } : DEEPSEEK_MODELS.find(model => model.slug === price.modelSlug)?.peak) : undefined;
        const observation = reconcileDeepSeekObservation({ input: price.inputPricePer1M,
          output: price.outputPricePer1M, cache: price.cachedInputPricePer1M },
          new Date(price.observedAt ?? Date.now()), prior, existingPrice ? {
            input: existingPrice.input_price_per_1m, output: existingPrice.output_price_per_1m,
            cache: existingPrice.cached_input_price_per_1m,
          } : undefined, knownPeak);
        windowOnly = observation.windowOnly;
        const headlineVariant = result.variants?.find(variant => variant.isHeadline && variant.modelSlug === price.modelSlug);
        if (headlineVariant) headlineVariant.raw = { ...headlineVariant.raw, pricing_observations: observation.observations };
        price = { ...price, inputPricePer1M: observation.listRate.input,
          outputPricePer1M: observation.listRate.output, cachedInputPricePer1M: observation.listRate.cache };
      }
      headlinePriceByModelId.set(product.id, price);

      // Use currency from scraper if specified, otherwise infer from channel region
      const priceCurrency = price.currency || currency;

      // A successful sight clears a previous "absent from scrape" marker. That
      // marker is an extractor miss, not a vendor retirement (Qwen 2026-08-20).
      const notes = price.notes !== undefined
        ? stripScrapeAbsenceNote(price.notes)
        : hasScrapeAbsenceNote(existingPrice?.notes)
          ? stripScrapeAbsenceNote(existingPrice?.notes)
          : undefined;

      // Upsert channel price - using channel's provider_id
      const newPrice = await upsertChannelPrice({
        model_id: product.id,
        provider_id: channelProviderId, // Channel is now a provider
        input_price_per_1m: price.inputPricePer1M,
        output_price_per_1m: price.outputPricePer1M,
        cached_input_price_per_1m: price.cachedInputPricePer1M,
        promo_ends_at: price.promoEndsAt,
        regular_input_price_per_1m: price.regularInputPricePer1M,
        regular_output_price_per_1m: price.regularOutputPricePer1M,
        regular_cached_input_price_per_1m: price.regularCachedInputPricePer1M,
        rate_limit: price.rateLimit,
        is_available: price.isAvailable,
        last_verified: new Date(),
        currency: priceCurrency,
        price_unit: 'per_1m_tokens',
        notes,
      });
      seenModelIds.add(product.id);

      // Log price change if significant
      if (existingPrice && !windowOnly) {
        const { changed, changePercent } = describePriceChange(
          { input: existingPrice.input_price_per_1m, output: existingPrice.output_price_per_1m },
          { input: price.inputPricePer1M, output: price.outputPricePer1M },
        );

        if (changed) {
          await logPriceChange({
            channel_price_id: newPrice.id,
            old_input_price: existingPrice.input_price_per_1m,
            new_input_price: price.inputPricePer1M,
            old_output_price: existingPrice.output_price_per_1m,
            new_output_price: price.outputPricePer1M,
            change_percent: changePercent,
            currency: priceCurrency,
          });

          console.log(`  💰 Price change detected for ${price.modelName}: ${changePercent.toFixed(1)}%`);
        }
      }

      updatedCount++;
    } catch (error) {
      console.error(`  ❌ Error processing ${scrapedPrice.modelName}:`, error);
      recordError(result.source, `${scrapedPrice.modelName}: ${errText(error)}`);
      errorCount++;
    }
  }

  // Explicit unknown base rates still get a visible official channel and tier details.
  for (const price of result.unverifiedPrices ?? []) {
    try {
      const product = await resolveProduct(price);
      if (!product) continue;
      const { data: existingRow } = await db.from('api_channel_prices').select('input_price_per_1m, output_price_per_1m')
        .eq('model_id', product.id).eq('provider_id', channelProviderId).single();
      if (keepsLastKnownPrice(existingRow)) {
        console.warn(`⚠️ ${result.source}: ${price.modelSlug} base price not parsed this run; keeping last-known ${existingRow!.input_price_per_1m}/${existingRow!.output_price_per_1m}`);
        modelIdBySlug.set(price.modelSlug, product.id);
        seenModelIds.add(product.id);
        continue;
      }
      await upsertChannelPrice({ model_id: product.id, provider_id: channelProviderId,
        input_price_per_1m: null, output_price_per_1m: null, cached_input_price_per_1m: null,
        currency: 'USD', price_unit: 'per_1m_tokens', is_available: true,
        last_verified: null, notes: price.notes });
      modelIdBySlug.set(price.modelSlug, product.id);
      seenModelIds.add(product.id);
      updatedCount++;
    } catch (error) {
      console.error(`Failed to record unverified ${price.modelSlug}:`, error);
      recordError(result.source, `unverified ${price.modelSlug}: ${errText(error)}`);
      errorCount++;
    }
  }

  if ((result.variants?.length ?? 0) > 0 && errorCount === 0) {
    const seenVariants: Array<{ model_id: number; variant_key: string }> = [];
    const variantRows = [];
    for (const variant of result.variants ?? []) {
      const modelId = modelIdBySlug.get(canonicalizeModelSlug(variant.modelSlug || normalizeSlug(variant.modelName)));
      // Variants are details of an already-published headline channel price;
      // they must never create/resolve products independently. This keeps
      // aggregators like OpenRouter from doing thousands of duplicate DB
      // lookups for endpoints whose base model was intentionally skipped.
      if (!modelId) continue;
      if (variant.deepseekWindow) {
        const { data: previous, error } = await db.from('api_channel_price_variants')
          .select('raw_json').eq('model_id', modelId).eq('provider_id', channelProviderId)
          .eq('variant_key', variant.variantKey).single();
        if (error && error.code !== 'PGRST116') throw error;
        const rate = { input: variant.inputPricePer1M, output: variant.outputPricePer1M, cache: variant.cachedInputPricePer1M };
        const date = new Date(variant.observedAt ?? Date.now());
        const published = variant.raw?.published_window;
        const prior = { ...deepseekObservations(previous?.raw_json), ...deepseekObservations(variant.raw) };
        const observations = published === 'peak' || published === 'off-peak'
          ? { ...prior, [published]: { ...rate, observed_at: date.toISOString() } }
          : reconcileDeepSeekObservation(rate, date, prior).observations;
        variant.raw = { ...variant.raw, pricing_observations: observations };
      }
      const headlinePrice = variant.isHeadline ? headlinePriceByModelId.get(modelId) : undefined;
      variantRows.push({
        model_id: modelId,
        provider_id: channelProviderId,
        variant_key: variant.variantKey,
        variant_name: variant.variantName,
        variant_kind: variant.variantKind,
        source_group_key: variant.sourceGroupKey,
        source_group_name: variant.sourceGroupName,
        source_pricing_version: variant.sourcePricingVersion,
        source_updated_at: variant.sourceUpdatedAt,
        source_url: variant.sourceUrl,
        input_price_per_1m: headlinePrice?.inputPricePer1M ?? variant.inputPricePer1M,
        output_price_per_1m: headlinePrice?.outputPricePer1M ?? variant.outputPricePer1M,
        cached_input_price_per_1m: headlinePrice?.cachedInputPricePer1M ?? variant.cachedInputPricePer1M,
        cache_create_price_per_1m: variant.cacheCreatePricePer1M,
        currency: headlinePrice?.currency || variant.currency || currency,
        price_unit: variant.priceUnit || 'per_1m_tokens',
        is_available: variant.isAvailable,
        is_public: variant.isPublic,
        is_self_service: variant.isSelfService,
        is_partner_only: variant.isPartnerOnly,
        is_headline: variant.isHeadline,
        headline_rank: variant.headlineRank,
        headline_reason: variant.headlineReason,
        constraints_json: variant.constraints,
        raw_json: variant.raw,
        notes: variant.notes,
        last_verified: new Date(),
      });
      seenVariants.push({ model_id: modelId, variant_key: variant.variantKey });
    }
    try {
      const variantCount = await batchUpsertChannelPriceVariants(variantRows);
      if (variantCount > 0) console.log(`✅ ${result.source}: Updated ${variantCount} price variants`);
    } catch (error) {
      console.error(`  ❌ Error batch-processing ${result.source} variants:`, error);
      recordError(result.source, `variants batch: ${errText(error)}`);
      errorCount++;
    }
    if (fullCatalog && warningCount === 0 && seenVariants.length > 0) {
      try {
        const retiredVariants = await retireUnseenChannelPriceVariants(channelProviderId, seenVariants, result.source);
        if (retiredVariants > 0) console.log(`🧹 ${result.source}: Soft-disabled ${retiredVariants} variants absent from full-catalog scrape`);
      } catch (error) {
        console.error(`❌ ${result.source}: Failed to retire unseen variants:`, error);
        recordError(result.source, `retire unseen variants: ${errText(error)}`);
        errorCount++;
      }
    }
  }

  // A partial catalog can explicitly withdraw a model without publishing a
  // replacement price. Keep the last observed amounts and verification time.
  if (result.unavailableModelSlugs?.length) {
    const slugs = result.unavailableModelSlugs.map(canonicalizeModelSlug);
    const { databaseSql: sql } = await import('./db/postgres-admin');
    await sql`
      WITH withdrawn AS (
        SELECT id FROM models WHERE slug IN ${sql(slugs)}
      ), disabled_variants AS (
        UPDATE api_channel_price_variants SET is_available = false, is_headline = false, updated_at = now()
        WHERE provider_id = ${channelProviderId} AND model_id IN (SELECT id FROM withdrawn)
          AND price_unit = 'per_1m_tokens' AND is_available
      )
      UPDATE api_channel_prices SET is_available = false, updated_at = now()
      WHERE provider_id = ${channelProviderId} AND model_id IN (SELECT id FROM withdrawn)
        AND price_unit = 'per_1m_tokens' AND is_available
    `;
  }

  // A model skipped for a malformed price is absent from seenModelIds; retiring
  // it would turn one bad listing into a soft-deleted price. Wait for a clean run.
  if (result.mentionedModelSlugs?.length) {
    const slugs = [...new Set(result.mentionedModelSlugs.map(slug => canonicalizeModelSlug(slug)))];
    const missing = slugs.filter(slug => !modelIdBySlug.has(slug));
    if (missing.length) {
      const { data: rows, error: mentionError } = await db.from('models').select('id, slug').in('slug', missing);
      if (mentionError) throw mentionError;
      for (const row of rows ?? []) if (row.slug && row.id != null) modelIdBySlug.set(row.slug, row.id);
    }
    for (const slug of slugs) {
      const id = modelIdBySlug.get(slug);
      if (id != null) seenModelIds.add(id);
    }
  }

  if (fullCatalog && warningCount > 0) {
    console.warn(`⚠️ ${result.source}: not retiring unseen prices this run (${warningCount} skipped item(s))`);
  }
  if (fullCatalog && errorCount === 0 && warningCount === 0 && seenModelIds.size > 0) {
    try {
      await retireUnseenChannelPrices(channelProviderId, seenModelIds, result.source);
    } catch (error) {
      console.error(`❌ ${result.source}: Failed to retire unseen prices:`, error);
      recordError(result.source, `retire unseen prices: ${errText(error)}`);
      errorCount++;
    }
  }

  console.log(`✅ ${result.source} API: Updated ${updatedCount} prices, ${errorCount} errors`);
  return { updated: updatedCount, errors: errorCount, warnings: warningCount };
}

// Map scraper source names to provider keys
function getChannelProviderKey(source: string): string {
  const mapping: Record<string, string> = {
    'OpenRouter': 'OPENROUTER',
    'OpenAI': 'OPENAI',
    'OpenAI-API': 'OPENAI',
    'Anthropic': 'ANTHROPIC',
    'Anthropic-API': 'ANTHROPIC',
    'DeepSeek': 'DEEPSEEK',
    'DeepSeek-API': 'DEEPSEEK',
    'Google Gemini': 'GOOGLE',
    'Google-Gemini-API': 'GOOGLE',
    'Together AI': 'TOGETHER_AI',
    'Together-AI': 'TOGETHER_AI',
    'SiliconFlow': 'SILICONFLOW',
    'Mistral AI': 'MISTRAL',
    'Mistral-AI': 'MISTRAL',
    'Qwen': 'ALIBABA',
    'Seed': 'BYTEDANCE',
    'Seed-Volcengine': 'BYTEDANCE',
    'AWS Bedrock': 'AWS_BEDROCK',
    'AWS-Bedrock': 'AWS_BEDROCK',
    'Vertex AI': 'GOOGLE_VERTEX',
    'Vertex-AI': 'GOOGLE_VERTEX',
    'Azure OpenAI': 'AZURE_OPENAI',
    'Azure-OpenAI': 'AZURE_OPENAI',
    'Hunyuan': 'HUNYUAN',
    'Hunyuan-Tencent': 'HUNYUAN',
    'Baidu': 'BAIDU',
    'Baidu-ERNIE': 'BAIDU',
    'Fireworks AI': 'FIREWORKS',
    'Fireworks-AI': 'FIREWORKS',
    'Replicate': 'REPLICATE',
    'Anyscale': 'ANYSCALE',
    'XiuRouter': 'XIUROUTER',
    'XycAi': 'XYCAI',
    Kunavo: 'KUNAVO',
    Ofox: 'OFOX',
    [FLASH_AI]: 'FLASH_AI',
    'Impact Relay': 'IMPACT_RELAY',
    'Qianliu': 'QIANLIU',
    'Beiluo': 'BEILUO',
    'Giky': 'GIKY',
    'StepFun': 'STEPFUN',
    'DMXAPI': 'DMXAPI',
    'Grok': 'XAI',
    'Grok-API': 'XAI',
    'Moonshot': 'MOONSHOT_CHINA',
    'Moonshot Global': 'MOONSHOT_GLOBAL',
    'Minimax': 'MINIMAX_CHINA',
    'Zhipu-AI': 'ZHIPU_CHINA',
  };
  return mapping[source] || '';
}

interface DynamicProviderMetadata {
  name: string;
  slug: string;
  website_url: string;
  region: 'china' | 'global';
  type: 'official' | 'producer' | 'cloud' | 'aggregator' | 'reseller';
  access_from_china: boolean | null;
  pricing_url?: string;
  api_docs_url?: string;
  logo_url?: string;
  notes?: string;
}

const DYNAMIC_CHANNEL_PROVIDERS: Record<string, DynamicProviderMetadata> = {
  XycAi: {
    name: 'XycAi',
    slug: 'xycai',
    website_url: 'https://www.xyc.ai',
    region: 'china',
    type: 'reseller',
    access_from_china: null,
    pricing_url: 'https://www.xyc.ai/api/provider/pricing',
    api_docs_url: 'https://docs.xyc.ai/',
    logo_url: 'https://www.xyc.ai/logo.png',
    notes: 'OpenAI-compatible API reseller/router with China-accessible xycai.cn and apicdn.xyc.ai endpoints. Pricing is ingested from its public machine-readable JSON endpoint.',
  },
  ...Object.fromEntries(channelRoutes.map(route => {
    const config = PROVIDER_CONFIGS[route.slug];
    return [route.name, {
      name: route.name, slug: route.slug, website_url: route.catalog,
      region: 'global', type: 'aggregator', access_from_china: null,
      pricing_url: route.catalog, api_docs_url: route.docs, notes: config.notes,
    } satisfies DynamicProviderMetadata];
  })),
  ...Object.fromEntries(Object.entries(gateways).map(([slug, g]) => {
    return [g.name, {
      name: g.name, slug, website_url: g.website, region: 'global',
      type: slug === 'tokendesk' ? 'reseller' : 'aggregator', access_from_china: null,
      pricing_url: g.pricing, api_docs_url: g.docs, notes: g.notes,
    } satisfies DynamicProviderMetadata];
  })),
  Kunavo: {
    name: 'Kunavo',
    slug: 'kunavo',
    website_url: 'https://kunavo.com',
    region: 'global',
    type: 'aggregator',
    access_from_china: null,
    pricing_url: PROVIDER_CONFIGS.kunavo.pricingUrl,
    api_docs_url: PROVIDER_CONFIGS.kunavo.apiDocsUrl,
    notes: PROVIDER_CONFIGS.kunavo.notes,
  },
  Ofox: {
    name: 'Ofox',
    slug: 'ofox',
    website_url: 'https://ofox.ai',
    region: 'global',
    type: 'aggregator',
    access_from_china: null,
    pricing_url: 'https://ofox.ai/models',
    api_docs_url: 'https://ofox.ai/docs',
    notes: 'OpenAI-compatible gateway. Public catalog rates for vendor-qualified model IDs, excluding separate Ofox Hosted routes.',
  },
  [FLASH_AI]: {
    name: FLASH_AI, slug: 'flash-ai', website_url: FLASH_URL,
    region: 'global', type: 'reseller', access_from_china: null,
    pricing_url: FLASH_URL, api_docs_url: FLASH_URL, notes: FLASH_TERMS,
  },
  AIGROW: {
    name: 'AIGROW', slug: 'aigrow', website_url: 'https://aigrow.gg',
    region: 'global', type: 'reseller', access_from_china: null,
    pricing_url: 'https://aigrow.gg/ai-api', api_docs_url: 'https://aigrow.gg/ai-api/guide',
    notes: 'Independent prepaid reseller. Public USD rates already reflect the credit conversion.',
  },
  SpicyGate: {
    name: 'SpicyGate', slug: 'spicygate', website_url: 'https://spicygate.cc',
    region: 'global', type: 'reseller', access_from_china: null,
    pricing_url: 'https://spicygate.cc/pricing', api_docs_url: 'https://spicygate.cc/docs',
    notes: spicyNote,
  },
  'Impact Relay': {
    name: 'Impact Relay',
    slug: 'impact-relay',
    website_url: 'https://impact-relay.com',
    region: 'global',
    type: 'aggregator',
    access_from_china: null,
    pricing_url: 'https://impact-relay.com/models',
    api_docs_url: 'https://impact-relay.com/llms.txt',
    notes: 'OpenAI-compatible multi-model aggregator. USD per 1M token rates come from the public GET https://api.impact-relay.com/v1/models catalog. One self-service group. access_from_china and payment methods are unknown.',
  },
  Qianliu: {
    name: '千流 API',
    slug: 'qianliu',
    website_url: 'https://www.plusapi.cn/',
    region: 'china',
    type: 'reseller',
    access_from_china: null,
    pricing_url: 'https://www.plusapi.cn/pricing',
    api_docs_url: 'https://www.plusapi.cn/customersupport',
    notes: 'Third-party API reseller (千流 API). USD per 1M token retail rates come from the public prices.json feed. Group names are preserved. The site URL has no referral channel parameter. access_from_china and payment methods are unknown.',
  },
  Beiluo: {
    name: '北洛API',
    slug: 'beiluo',
    website_url: 'https://beiluoxi.xyz',
    region: 'china',
    type: 'reseller',
    access_from_china: null,
    pricing_url: 'https://beiluoxi.xyz/api/provider/pricing',
    api_docs_url: 'https://beiluoxi.xyz/help/_full.html',
    notes: 'Third-party API reseller (北洛API). CNY per 1M token rates come from the public pricing JSON. Distill/crack, key-account, and image groups are not published. access_from_china and payment methods are unknown.',
  },
  Giky: {
    name: 'Giky API',
    slug: 'giky',
    website_url: 'https://gikyapi.com/',
    region: 'global',
    type: 'aggregator',
    access_from_china: null,
    pricing_url: 'https://gikyapi.com/api/catalog',
    api_docs_url: 'https://gikyapi.com/docs/',
    notes: 'Image and video API aggregator. Native USD per-image and per-second rates come from the public catalog. They are not stored as token prices. access_from_china and payment methods are unknown.',
  },
};

async function getChannelProviderId(source: string): Promise<number | null> {
  const channelProviderKey = getChannelProviderKey(source);
  const staticId = PROVIDER_IDS[channelProviderKey];
  if (staticId) return staticId;

  const metadata = DYNAMIC_CHANNEL_PROVIDERS[source];
  if (!metadata) return null;

  const provider = await getOrCreateProvider({
    name: metadata.name,
    slug: metadata.slug,
    website_url: metadata.website_url,
    logo_url: metadata.logo_url,
    region: metadata.region,
  });

  const updates: Record<string, unknown> = {
    region: metadata.region,
    type: metadata.type,
    access_from_china: metadata.access_from_china,
    pricing_url: metadata.pricing_url,
    api_docs_url: metadata.api_docs_url,
    ...(metadata.logo_url !== undefined ? { logo: metadata.logo_url, logo_url: metadata.logo_url } : {}),
    notes: metadata.notes,
    updated_at: new Date().toISOString(),
  };
  const { error } = await db
    .from('providers')
    .update(updates)
    .eq('id', provider.id);
  if (error) throw error;

  return provider.id;
}


/**
 * Keep browser-heavy scrapers below the machine's resource limit. Running all
 * Playwright providers at once caused otherwise healthy pages (notably Vertex
 * and Anthropic) to hit their 30s navigation timeout.
 */
/**
 * Image/video channels publish native-unit rows on usage_prices. They never
 * create model products and never write token channel prices.
 */
async function processUsageScraper(result: ScraperResult): Promise<ScraperRunResult> {
  console.log(`\n🔄 Processing ${result.source} usage prices...`);
  if (!result.success) {
    const errs = result.errors?.length ? result.errors : ['failed without error message'];
    for (const error of errs) {
      console.error(`   ✗ [${result.source}] ${error}`);
      recordError(result.source, error);
    }
    return { updated: 0, errors: errs.length, warnings: 0 };
  }

  const providerId = await getChannelProviderId(result.source);
  if (!providerId) {
    recordError(result.source, 'No provider ID found for channel');
    return { updated: 0, errors: 1, warnings: 0 };
  }

  const rows = result.usagePrices ?? [];
  const seen = new Set<string>();
  let updated = 0;
  let errors = 0;
  const now = new Date().toISOString();

  for (const row of rows) {
    try {
      const found = await db.from('models').select('id').eq('slug', row.modelSlug).single();
      if (found.error && found.error.code !== 'PGRST116') throw found.error;
      const modelId = found.data?.id as number | undefined;
      if (!modelId) {
        console.log(`⚠️ Skipping ${row.modelSlug} — no existing catalog row`);
        continue;
      }
      const key = `${modelId}|${row.priceKind}|${row.unit}`;
      seen.add(key);
      const desired = {
        price: row.price,
        currency: row.currency ?? 'USD',
        constraints_json: row.constraints ?? {},
        source_url: row.sourceUrl ?? null,
        is_available: true,
        plan_id: null,
        last_verified: now,
        updated_at: now,
      };
      const existing = await db.from('usage_prices').select('id')
        .eq('model_id', modelId)
        .eq('provider_id', providerId)
        .eq('price_kind', row.priceKind)
        .eq('unit', row.unit);
      if (existing.error) throw existing.error;
      const matches = (existing.data ?? []) as Array<{ id: number }>;
      if (matches.length === 0) {
        const inserted = await db.from('usage_prices').insert({
          model_id: modelId,
          provider_id: providerId,
          price_kind: row.priceKind,
          unit: row.unit,
          ...desired,
        });
        if (inserted.error) throw inserted.error;
      } else {
        for (const match of matches) {
          const saved = await db.from('usage_prices').update(desired).eq('id', match.id);
          if (saved.error) throw saved.error;
        }
      }
      updated++;
    } catch (error) {
      console.error(`  ❌ usage ${row.modelSlug} ${row.priceKind}:`, error);
      recordError(result.source, `${row.modelSlug}: ${errText(error)}`);
      errors++;
    }
  }

  if (errors === 0) {
    const stored = await db.from('usage_prices').select('id, model_id, price_kind, unit, is_available').eq('provider_id', providerId);
    if (stored.error) throw stored.error;
    for (const row of (stored.data ?? []) as Array<{ id: number; model_id: number; price_kind: string; unit: string; is_available: boolean | null }>) {
      const key = `${row.model_id}|${row.price_kind}|${row.unit}`;
      if (seen.has(key) || row.is_available === false) continue;
      const retired = await db.from('usage_prices').update({ is_available: false, updated_at: now }).eq('id', row.id);
      if (retired.error) throw retired.error;
    }
  }

  console.log(`✅ ${result.source} usage: wrote ${updated} rates, ${errors} errors`);
  return { updated, errors, warnings: 0 };
}

async function runScraperQueue(
  scrapers: ScraperConfig[],
  concurrency = 4
): Promise<PromiseSettledResult<ScraperRunResult>[]> {
  const results: PromiseSettledResult<ScraperRunResult>[] = [];
  let nextIndex = 0;

  const worker = async (): Promise<void> => {
    while (true) {
      const index = nextIndex++;
      if (index >= scrapers.length) return;
      const scraper = scrapers[index];
      try {
        results[index] = {
          status: 'fulfilled',
          value: await runWithTransientDegrade(scraper.name, scraper.fn,
            result => scraper.usage
              ? processUsageScraper(result)
              : processAPIScraper(result, scraper.name, scraper.fullCatalog, scraper.createProducts, scraper.refreshProviderSlug)),
        };
      } catch (reason) {
        results[index] = { status: 'rejected', reason };
      }
    }
  };

  const workers = Array.from(
    { length: Math.min(concurrency, scrapers.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

function inferProviderId(modelName: string, channelName?: string): number {
  const name = modelName.toLowerCase();
  const channel = channelName?.toLowerCase() || '';

  // OpenAI models
  if (name.includes('gpt') || name.includes('openai') || name === 'chat-latest'
      || name.startsWith('o1') || name.startsWith('o3') || name.startsWith('o4')) {
    return PROVIDER_IDS['OPENAI'];
  }

  // Anthropic models
  if (name.includes('claude') || name.includes('anthropic')) return PROVIDER_IDS['ANTHROPIC'];

  // DeepSeek models
  if (name.includes('deepseek')) return PROVIDER_IDS['DEEPSEEK'];

  // Google models
  if (name.includes('gemini') || name.includes('palm') || name.includes('gemma')) return PROVIDER_IDS['GOOGLE'];

  // Meta models - No official provider in database, will be skipped
  // Models from Meta (Llama, etc.) are provided through aggregators/cloud providers
  if (name.includes('llama') || name.includes('meta') || name.includes('llamaguard')) {
    return -1; // No official Meta provider ID in database
  }

  // Mistral models
  if (name.includes('mistral') || name.includes('ministral') || name.includes('mixtral') || name.includes('codestral')) {
    return PROVIDER_IDS['MISTRAL'];
  }

  // Alibaba Qwen models
  if (name.includes('qwen') || name.includes('tongyi') || name.includes('qwq')) return PROVIDER_IDS['ALIBABA'];

  // xAI Grok models
  if (name.includes('grok')) return PROVIDER_IDS['XAI'];

  // 月之暗面
  if (name.includes('moonshot') || name.includes('kimi')) {
    if (channel.includes('global') || channel.includes('国际版')) {
      return PROVIDER_IDS['MOONSHOT_GLOBAL'];
    }
    return PROVIDER_IDS['MOONSHOT_CHINA'];
  }

  // 智谱AI
  if (name.includes('glm') || name.includes('chatglm')) {
    if (channel.includes('global') || channel.includes('国际版')) {
      return PROVIDER_IDS['ZHIPU_GLOBAL'];
    }
    return PROVIDER_IDS['ZHIPU_CHINA'];
  }

  // Minimax
  if (name.includes('minimax')) {
    if (channel.includes('global') || channel.includes('国际版')) {
      return PROVIDER_IDS['MINIMAX_GLOBAL'];
    }
    return PROVIDER_IDS['MINIMAX_CHINA'];
  }

  if (name.includes('seed') && name.includes('bytedance') === false) return PROVIDER_IDS['SEED'];
  if (name.includes('bytedance') || name.includes('doubao')) return PROVIDER_IDS['BYTEDANCE'];
  if (name.includes('step') || name.includes('stepfun')) return PROVIDER_IDS['STEPFUN'];
  if (isTencentModelName(name)) return PROVIDER_IDS['HUNYUAN'];
  if (name.includes('ernie') || name.includes('baidu')) return PROVIDER_IDS['BAIDU'];

  return -1;
}

function inferChannelType(source: string): string {
  const aggregators = ['openrouter', 'together', 'siliconflow', 'fireworks', 'replicate', 'anyscale', 'dmxapi'];
  const cloud = ['aws', 'bedrock', 'vertex', 'azure', 'aliyun', 'bailian', 'volcengine', 'qianfan'];
  const official = ['openai-api', 'anthropic-api', 'deepseek-api'];
  const china = ['moonshot', 'minimax', 'zhipu', 'stepfun', 'qwen', 'seed', 'hunyuan', 'baidu'];

  const slug = source.toLowerCase();

  if (aggregators.some(agg => slug.includes(agg))) return 'aggregator';
  if (cloud.some(c => slug.includes(c))) return 'cloud';
  if (china.some(ch => slug.includes(ch))) return 'official';
  if (official.some(off => slug.includes(off))) return 'official';

  return 'aggregator';
}

function inferRegion(source: string): string {
  const chinaChannels = ['moonshot', 'minimax', 'zhipu', 'stepfun', 'qwen', 'seed', 'hunyuan', 'baidu', 'aliyun', 'bailian', 'volcengine', 'qianfan', 'siliconflow', 'dmxapi', 'mimo', 'meituan'];
  const globalChannels = ['global', '国际版'];
  const slug = source.toLowerCase();

  if (globalChannels.some(ch => slug.includes(ch))) return 'global';
  if (chinaChannels.some(ch => slug.includes(ch))) return 'china';

  return 'global';
}

function getChannelWebsite(source: string): string {
  const route = channelRoutes.find(item => item.name === source);
  if (route) return route.catalog;
  const websites: Record<string, string> = {
    'OpenRouter': 'https://openrouter.ai',
    'SiliconFlow': 'https://siliconflow.cn',
    'Together-AI': 'https://together.ai',
    'Fireworks-AI': 'https://fireworks.ai',
    'Replicate': 'https://replicate.com',
    'Anyscale': 'https://anyscale.com',
    'XiuRouter': 'https://router.xiu.ai',
    Kunavo: 'https://kunavo.com',
    Ofox: 'https://ofox.ai',
    [FLASH_AI]: FLASH_URL,
    'Impact Relay': 'https://impact-relay.com',
    'Qianliu': 'https://www.plusapi.cn/',
    'Beiluo': 'https://beiluoxi.xyz',
    'Giky': 'https://gikyapi.com/',
    'DMXAPI': 'https://www.dmxapi.cn',
    'AWS-Bedrock': 'https://aws.amazon.com/bedrock',
    'Vertex-AI': 'https://cloud.google.com/vertex-ai',
    'Azure-OpenAI': 'https://azure.microsoft.com/services/cognitive-services/openai',
    'OpenAI-API': 'https://openai.com',
    'Anthropic-API': 'https://anthropic.com',
    'DeepSeek-API': 'https://deepseek.com',
    'Google-Gemini-API': 'https://ai.google.dev',
    'Grok-API': 'https://docs.x.ai',
    'Mistral-AI': 'https://mistral.ai',
    'Moonshot': 'https://platform.moonshot.cn',
    'Minimax': 'https://platform.minimaxi.com',
    'Zhipu-AI': 'https://bigmodel.cn',
    'Qwen': 'https://bailian.console.aliyun.com',
    'Seed': 'https://www.volcengine.com',
    'Hunyuan': 'https://hunyuan.tencent.com',
    'Baidu': 'https://cloud.baidu.com',
    'StepFun': 'https://platform.stepfun.com',
  };

  for (const [key, url] of Object.entries(websites)) {
    if (source.toLowerCase().includes(key.toLowerCase())) {
      return url;
    }
  }

  return '';
}

async function main() {
  const { scrapers, showHelp } = parseArgs(process.argv.slice(2));
  if (showHelp) {
    printHelp();
    return;
  }

  console.log('🚀 Starting pricing data scraper (Dynamic Mode)...\n');
  const startTime = Date.now();

  // Run API scrapers by priority order
  const priority1Scrapers = scrapers.filter(s => s.priority === 1);
  const priority2Scrapers = scrapers.filter(s => s.priority === 2);

  console.log(`\n🔄 Running ${priority1Scrapers.length} priority 1 scrapers...`);

  const apiResults = await runScraperQueue(priority1Scrapers);

  let totalUpdated = 0;
  let totalErrors = 0;
  let totalWarnings = 0;

  // Process priority 1 results
  apiResults.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      totalUpdated += result.value.updated;
      totalErrors += result.value.errors;
      totalWarnings += result.value.warnings;
    } else {
      console.error(`❌ Scraper ${priority1Scrapers[index].name} crashed:`, result.reason);
      recordError(priority1Scrapers[index].name, `crashed: ${errText(result.reason)}`);
      totalErrors++;
    }
  });

  // Run priority 2 scrapers
  if (priority2Scrapers.length > 0) {
    console.log(`\n🔄 Running ${priority2Scrapers.length} priority 2 scrapers...`);

    const priority2Results = await runScraperQueue(priority2Scrapers);

    priority2Results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        totalUpdated += result.value.updated;
        totalErrors += result.value.errors;
        totalWarnings += result.value.warnings;
      } else {
        console.error(`❌ Scraper ${priority2Scrapers[index].name} crashed:`, result.reason);
        recordError(priority2Scrapers[index].name, `crashed: ${errText(result.reason)}`);
        totalErrors++;
      }
    });
  }

  try {
    await syncResellerPromos(true);
  } catch (error) {
    console.error('Promo expiry sync failed:', error);
    recordError('promo-sync', error);
    totalErrors++;
  }

  // A published shutdown date wins over any stale source still advertising prices.
  const { databaseSql } = await import('./db/postgres-admin');
  await databaseSql.begin(async rawTx => {
    const tx = rawTx as unknown as typeof databaseSql;
    for (const table of ['api_channel_prices', 'api_channel_price_variants']) {
      await tx`UPDATE ${tx(table)} SET is_available = false, availability_locked = true, updated_at = now()
        WHERE is_available = true AND model_id IN (SELECT id FROM models
          WHERE shutdown_date <= (now() AT TIME ZONE 'UTC')::date)`;
    }
  });

  const duration = Math.round((Date.now() - startTime) / 1000);

  // Log overall result
  await logScrapeResult({
    source: 'all-dynamic',
    status: totalErrors === 0 && totalWarnings === 0 ? 'success' : totalUpdated > 0 ? 'partial' : 'failed',
    models_found: totalUpdated,
    prices_updated: totalUpdated,
    errors: totalErrors > 0 || totalWarnings > 0
      ? [totalErrors > 0 ? `${totalErrors} errors encountered` : '', totalWarnings > 0 ? `${totalWarnings} items skipped (warnings)` : '']
          .filter(Boolean).join('; ')
      : undefined,
    started_at: new Date(startTime),
    completed_at: new Date(),
  });

  console.log(`\n✅ Scraping completed in ${duration}s`);
  console.log(`   - Total items updated: ${totalUpdated}`);
  console.log(`   - Total errors: ${totalErrors}`);
  console.log(`   - Total warnings (skipped items, run not failed): ${totalWarnings}`);
  if (runErrors.length > 0) {
    console.error(`   - Error list (${runErrors.length}):`);
    for (const { scraper, message } of runErrors) console.error(`     ✗ [${scraper}] ${message}`);
    if (runErrors.length !== totalErrors) {
      console.error(`     (counted ${totalErrors}, itemized ${runErrors.length})`);
    }
  }

  // Close Playwright browser
  await closeBrowser();

  if (totalErrors > 0) {
    throw new Error(`Scraping completed with ${totalErrors} error${totalErrors === 1 ? '' : 's'}`);
  }
}

// Run if called directly
if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('💥 Fatal error:', error);
      process.exit(1);
    });
}

export { main as runScraper };
