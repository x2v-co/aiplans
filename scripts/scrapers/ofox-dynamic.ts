import { validatePrice, type ScrapedPrice, type ScrapedPriceVariant, type ScraperResult } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

const API = 'https://api.ofox.ai/v1/models';

// Reviewed against aiplans model pages. Keep dated snapshots separate and never
// fold ofox/* Hosted aliases or media products into the vendor route.
const modelSlugs = new Map([
  ['anthropic/claude-haiku-5.5', 'claude-haiku-5.5'],
  ['anthropic/claude-opus-4.7', 'anthropic-claude-opus-4-7'],
  ['anthropic/claude-opus-4.8', 'anthropic-claude-opus-4-8'],
  ['anthropic/claude-opus-5', 'anthropic-claude-opus-5'],
  ['anthropic/claude-opus-5.5', 'anthropic-claude-opus-5-5'],
  ['anthropic/claude-sonnet-4.6', 'anthropic-claude-sonnet-4-6'],
  ['anthropic/claude-sonnet-5', 'anthropic-claude-sonnet-5'],
  ['anthropic/claude-sonnet-5.5', 'anthropic-claude-sonnet-5-5'],
  ['deepseek/deepseek-v4-flash-0731', 'deepseek-v4-flash-0731'],
  ['deepseek/deepseek-v4-pro-0813', 'deepseek-v4-pro-0813'],
  ['deepseek/deepseek-v4.1-flash', 'deepseek-v4.1-flash'],
  ['deepseek/deepseek-v4.1-flash-1017', 'deepseek-v4.1-flash-1017'],
  ['google/gemini-2.5-flash', 'gemini-2.5-flash'],
  ['google/gemini-2.5-flash-lite', 'gemini-2.5-flash-lite'],
  ['google/gemini-2.5-pro', 'gemini-2.5-pro'],
  ['google/gemini-3.1-flash-lite', 'gemini-3.1-flash-lite'],
  ['google/gemini-3.5-flash', 'gemini-3.5-flash'],
  ['google/gemini-3.5-flash-lite', 'gemini-3.5-flash-lite'],
  ['google/gemini-3.7-flash', 'gemini-3.7-flash'],
  ['google/gemini-3.8-flash', 'gemini-3.8-flash'],
  ['google/gemini-4-argon', 'gemini-4-argon'],
  ['google/gemini-4-hydrogen', 'gemini-4-hydrogen'],
  ['minimax/minimax-m2.5', 'minimax-m2.5'],
  ['minimax/minimax-m2.7', 'minimax-m2.7'],
  ['minimax/minimax-m3', 'minimax-m3'],
  ['minimax/minimax-m4', 'minimax-minimax-m4'],
  ['moonshotai/kimi-k2.6', 'kimi-k2.6'],
  ['moonshotai/kimi-k2.7-code', 'kimi-k2.7-code'],
  ['moonshotai/kimi-k2.7-code-highspeed', 'kimi-k2.7-code-highspeed'],
  ['moonshotai/kimi-k3', 'kimi-k3'],
  ['moonshotai/kimi-k3.1-pro', 'moonshotai-kimi-k3-1-pro'],
  ['openai/gpt-4o', 'gpt-4o'],
  ['openai/gpt-5.1', 'gpt-5.1'],
  ['openai/gpt-5.2', 'gpt-5.2'],
  ['openai/gpt-5.3-codex', 'gpt-5.3-codex'],
  ['openai/gpt-5.4', 'gpt-5.4'],
  ['openai/gpt-5.4-mini', 'gpt-5.4-mini'],
  ['openai/gpt-5.4-nano', 'gpt-5.4-nano'],
  ['openai/gpt-5.4-pro', 'gpt-5.4-pro'],
  ['openai/gpt-5.5', 'gpt-5.5'],
  ['openai/gpt-5.6-luna', 'gpt-5.6-luna'],
  ['openai/gpt-5.6-sol', 'gpt-5.6-sol'],
  ['openai/gpt-5.6-terra', 'gpt-5.6-terra'],
  ['openai/gpt-6-astra', 'openai-gpt-6-astra'],
  ['openai/gpt-6-luna', 'openai-gpt-6-luna'],
  ['openai/gpt-6-sol', 'openai-gpt-6-sol'],
  ['openai/gpt-6.1-sol', 'openai-gpt-6-1-sol'],
  ['openai/gpt-6.1-terra', 'gpt-6.1-terra'],
  ['openai/gpt-6.2-astra', 'gpt-6.2-astra'],
  ['openai/gpt-6.2-sol', 'gpt-6.2-sol'],
  ['openai/gpt-6.3-astra', 'gpt-6.3-astra'],
  ['qwen/qwen-flash', 'qwen-flash'],
  ['qwen/qwen-plus', 'qwen-plus'],
  ['qwen/qwen3.5-flash', 'qwen3.5-flash'],
  ['qwen/qwen3.6-flash', 'qwen3.6-flash'],
  ['qwen/qwen3.7-max', 'qwen3.7-max'],
  ['qwen/qwen3.7-plus', 'qwen3.7-plus'],
  ['qwen/qwen3.8-27b', 'qwen-qwen3-8-27b'],
  ['qwen/qwen3.8-flash', 'qwen3.8-flash'],
  ['qwen/qwen3.8-max', 'qwen3.8-max'],
  ['qwen/qwen3.8-max-0902', 'qwen-qwen3-8-max-0902'],
  ['qwen/qwen4-max', 'qwen-qwen4-max'],
  ['volcengine/doubao-seed-2.0-pro', 'doubao-seed-2.0-pro'],
  ['volcengine/doubao-seed-2.1-pro', 'doubao-seed-2.1-pro'],
  ['volcengine/doubao-seed-2.1-turbo', 'doubao-seed-2.1-turbo'],
  ['volcengine/doubao-seed-character', 'doubao-seed-character'],
  ['volcengine/doubao-seed-evolving', 'doubao-seed-evolving'],
  ['x-ai/grok-4.3', 'grok-4.3'],
  ['x-ai/grok-4.5', 'grok-4.5'],
  ['x-ai/grok-4.6', 'grok-4.6'],
  ['x-ai/grok-4.7', 'grok-4.7'],
  ['z-ai/glm-4.7', 'z-ai-glm-4-7'],
  ['z-ai/glm-4.7-flashx', 'glm-4.7-flashx'],
  ['z-ai/glm-5', 'z-ai-glm-5'],
  ['z-ai/glm-5-turbo', 'z-ai-glm-5-turbo'],
  ['z-ai/glm-5.1', 'z-ai-glm-5-1'],
  ['z-ai/glm-5.2', 'glm-5.2'],
  ['z-ai/glm-5.3', 'glm-5.3'],
  ['z-ai/glm-5.3-flash', 'glm-5.3-flash'],
  ['z-ai/glm-5.3-flashx', 'z-ai-glm-5-3-flashx'],
  ['z-ai/glm-5.4', 'z-ai-glm-5-4'],
  ['z-ai/glm-5v-turbo', 'z-ai-glm-5v-turbo'],
]);

function perMillion(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value)) return null;
  const rate = Number((Number(value) * 1_000_000).toFixed(6));
  return validatePrice(rate) ? rate : null;
}

export function parseOfox(payload: unknown) {
  if (!payload || typeof payload !== 'object' || !('data' in payload) || !Array.isArray(payload.data)) {
    throw new Error('Missing Ofox model list');
  }
  const prices: ScrapedPrice[] = [];
  const variants: ScrapedPriceVariant[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  for (const row of payload.data) {
    const slug = modelSlugs.get(row?.id);
    if (!slug || row.is_deprecated) continue;
    if (seen.has(slug)) throw new Error('Duplicate Ofox route: ' + row.id);
    seen.add(slug);
    const outputs = row.architecture?.output_modalities;
    const input = perMillion(row.pricing?.prompt);
    const output = perMillion(row.pricing?.completion);
    const cache = perMillion(row.pricing?.input_cache_read);
    if (!Array.isArray(outputs) || outputs.length !== 1 || outputs[0] !== 'text' ||
        !input || !output || output < input ||
        (row.pricing.input_cache_read != null && (cache === null || cache > input))) {
      warnings.push(row.id + ': invalid text token rates or modality');
      continue;
    }
    const price: ScrapedPrice = {
      modelName: slug, modelSlug: slug, currency: 'USD', isAvailable: true,
      inputPricePer1M: input, outputPricePer1M: output, cachedInputPricePer1M: cache,
      contextWindow: Number.isSafeInteger(row.context_length) && row.context_length > 0 ? row.context_length : undefined,
      notes: 'Ofox catalog: https://ofox.ai/models/' + row.id,
    };
    prices.push(price);
    variants.push({
      ...price, variantKey: 'default', variantKind: 'default_route', variantName: row.id,
      sourceUrl: API, priceUnit: 'per_1m_tokens', isHeadline: true, headlineRank: 0,
      isPublic: true, isSelfService: true, isPartnerOnly: false,
      headlineReason: 'Ofox public catalog price for the vendor-qualified model ID.',
      constraints: { vendor_id: row.id },
    });
  }
  return { source: 'Ofox', success: true, prices, variants, warnings };
}

export async function scrapeOfoxDynamic(): Promise<ScraperResult> {
  try {
    const response = await fetch(API, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error('Ofox HTTP ' + response.status);
    const result = parseOfox(await response.json());
    // A truncated response must not retire the rest of the channel.
    if (result.prices.length < modelSlugs.size * 0.8) {
      throw new Error('Incomplete Ofox catalog: ' + result.prices.length + '/' + modelSlugs.size + ' mapped prices');
    }
    return result;
  } catch (error) {
    return { source: 'Ofox', success: false, prices: [], errors: [String(error)] };
  }
}

if (require.main === module) {
  void runScraperCli(scrapeOfoxDynamic, result => {
    console.log({ count: result.prices.length, errors: result.errors, warnings: result.warnings,
      kimi: result.prices.find(price => price.modelSlug === 'kimi-k3') });
  });
}
