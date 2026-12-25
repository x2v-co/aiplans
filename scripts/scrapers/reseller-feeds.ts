import { validatePrice, type ScrapedPriceVariant, type ScraperResult } from '../utils/validator';

const growUrl = 'https://aigrow.gg/v1/pricing';
const spicyUrl = 'https://spicygate.cc/api/pricing.json';
export const spicySlug = 'spicygate-deepseek-v4-1-flash-uncensored';
export const spicyName = 'SpicyGate DeepSeek V4.1 Flash (Uncensored)';
export const spicyNote = 'SpicyGate reports a modified checkpoint. Upstream identity and modifications are unverified. This is a separate third-party variant.';

// Only reviewed token models with a matching catalog entry. In particular,
// gemini-helium cannot be assumed to be the Cyber Permissive model.
const growSlugs = new Map(Object.entries({
  'claude-opus-5.6': 'claude-opus-5.6',
  'claude-sonnet-5.6': 'claude-sonnet-5.6',
  'claude-opus-5.5': 'anthropic-claude-opus-5-5',
  'claude-sonnet-5.5': 'anthropic-claude-sonnet-5-5',
  'claude-haiku-5.5': 'claude-haiku-5.5',
  'gpt-6.3-astra': 'gpt-6.3-astra',
  'gpt-6.2-astra': 'gpt-6.2-astra',
  'gpt-6.2-sol': 'gpt-6.2-sol',
  'gpt-6.1-sol': 'openai-gpt-6-1-sol',
  'gpt-6.1-terra': 'gpt-6.1-terra',
  'gpt-6-astra': 'openai-gpt-6-astra',
  'gpt-6-luna': 'openai-gpt-6-luna',
  'grok-4.7': 'grok-4.7',
  'gemini-4-argon': 'gemini-4-argon',
  'gemini-4-carbon': 'gemini-4-carbon',
  'gemini-4-hydrogen': 'gemini-4-hydrogen',
  'gemini-4-neon': 'gemini-4-neon',
  'gemini-3.8-flash': 'gemini-3.8-flash',
  'qwen3.8-max': 'qwen3.8-max',
  'qwen4-max': 'qwen-qwen4-max',
  'kimi-k3.1-pro': 'moonshotai-kimi-k3-1-pro',
  'minimax-m4': 'minimax-minimax-m4',
  'glm-5.4': 'z-ai-glm-5-4',
}));

function rate(value: unknown): number {
  if (typeof value !== 'number' || !validatePrice(value) || value <= 0) throw new Error('Invalid USD rate');
  return value;
}

function variant(modelSlug: string, modelName: string, id: string, sourceUrl: string,
  input: unknown, output: unknown, notes: string): ScrapedPriceVariant {
  const inputPricePer1M = rate(input);
  const outputPricePer1M = rate(output);
  if (outputPricePer1M < inputPricePer1M) throw new Error('Inverted rates for ' + id);
  return {
    modelSlug, modelName, inputPricePer1M, outputPricePer1M, currency: 'USD', isAvailable: true,
    variantKey: 'default', variantName: 'Default', variantKind: 'default_route',
    sourceUrl, priceUnit: 'per_1m_tokens', isHeadline: true, headlineRank: 0,
    isPublic: true, isSelfService: true, isPartnerOnly: false, headlineReason: notes,
    constraints: { vendor_id: id }, notes,
  };
}

export function parseAigrow(payload: Record<string, unknown>): ScraperResult {
  if (payload?.object !== 'price_list' || payload.currency !== 'USD' ||
      payload.unit !== 'per_1m_tokens' || !Array.isArray(payload.models)) throw new Error('Unexpected AIGROW units');
  const variants: ScrapedPriceVariant[] = [];
  const seen = new Set<string>();
  for (const row of payload.models) {
    const slug = growSlugs.get(row?.id);
    if (!slug) continue;
    if (seen.has(slug) || typeof row.available !== 'boolean') throw new Error('Ambiguous AIGROW row ' + slug);
    seen.add(slug);
    if (!row.available) continue;
    const usd = row.usd;
    const price = variant(slug, row.id, row.id, growUrl, usd?.input, usd?.output,
      'AIGROW prepaid USD per million tokens. Credit conversion already included.');
    if (usd.cached_input != null) {
      price.cachedInputPricePer1M = rate(usd.cached_input);
      if (price.cachedInputPricePer1M > price.inputPricePer1M) throw new Error('Invalid cache discount');
    }
    if (usd.cache_write != null) price.cacheCreatePricePer1M = rate(usd.cache_write);
    variants.push(price);
  }
  if (seen.size !== growSlugs.size || !variants.length) throw new Error('Incomplete AIGROW catalog');
  return { source: 'AIGROW', success: true, prices: variants, variants };
}

export function parseSpicyGate(payload: Record<string, unknown>): ScraperResult {
  if (payload?.provider !== 'SpicyGate' || payload.currency !== 'USD' || !Array.isArray(payload.data)) {
    throw new Error('Unexpected SpicyGate feed');
  }
  const rows = payload.data.filter(row => row?.id === 'deepseek-v4.1-flash');
  const row = rows[0];
  if (rows.length !== 1 || row.type !== 'chat' || row.moderated !== false ||
      !/^uncensored\b/i.test(row.description) || row.available === false) throw new Error('SpicyGate identity changed');
  const p = row.pricing;
  const price = variant(spicySlug, spicyName, row.id, spicyUrl, p.input_per_1m, p.output_per_1m, spicyNote);
  if (Math.abs(rate(Number(p.prompt)) * 1e6 - price.inputPricePer1M) > 1e-9 ||
      Math.abs(rate(Number(p.completion)) * 1e6 - price.outputPricePer1M) > 1e-9) {
    throw new Error('SpicyGate token units disagree');
  }
  return { source: 'SpicyGate', success: true, prices: [price], variants: [price] };
}

async function scrape(source: string, url: string, parse: typeof parseAigrow): Promise<ScraperResult> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return parse(await response.json());
  } catch (error) {
    return { source, success: false, prices: [], errors: [String(error)] };
  }
}

export const scrapeAigrow = () => scrape('AIGROW', growUrl, parseAigrow);
export const scrapeSpicyGate = () => scrape('SpicyGate', spicyUrl, parseSpicyGate);
