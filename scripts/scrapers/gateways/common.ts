import { validatePrice, type ScrapedPriceVariant, type ScraperResult } from '../../utils/validator';

export const gateways = {
  droprouter: {
    name: 'DropRouter', website: 'https://droprouter.com', docs: 'https://droprouter.com/docs',
    pricing: 'https://droprouter.com/v1/models', feed: 'https://droprouter.com/v1/models',
    notes: 'Prepaid primary route, USD per million text tokens. Fallback rates and referral credits excluded.',
  },
  synap402: {
    name: 'Synap402', website: 'https://synap402.com', docs: 'https://synap402.com/docs',
    pricing: 'https://synap402.com/pricing', feed: 'https://synap402.com/v1/models',
    notes: 'USD per million tokens on the named fleet or upstream route. Excludes free quotas, batch and plan credits.',
  },
  poixe: {
    name: 'Poixe AI', website: 'https://poixe.com', docs: 'https://docs.poixe.com/',
    pricing: 'https://poixe.com/pricing', feed: 'https://backend.poixe.com/api/tool/price_v2',
    notes: 'Default route, USD per million tokens after platform discount. Free quotas and Fast routes excluded.',
  },
  icodeeasy: {
    name: 'I Code Easy', website: 'https://icodeeasy.ai/', docs: 'https://icodeeasy.ai/docs/',
    pricing: 'https://icodeeasy.ai/pricing/', feed: 'https://icodeeasy.ai/api/public/model-pricing',
    notes: 'Published CNY per million text tokens. Check the selected endpoint and context limit.',
  },
  modelflare: {
    name: 'Modelflare', website: 'https://modelflare.dev', docs: 'https://docs.modelflare.dev/',
    pricing: 'https://modelflare.dev/pricing', feed: 'https://modelflare.dev/api/pricing',
    notes: 'Stable group, USD per million tokens before request-specific multipliers. Account eligibility may vary.',
  },
  tokendesk: {
    name: 'TokenDesk', website: 'https://tokendesk.vercel.app', docs: 'https://tokendesk.vercel.app/docs',
    pricing: 'https://tokendesk.vercel.app/pricing', feed: 'https://tokendesk.vercel.app/pricing',
    notes: 'Prepaid reseller. Contact seller for access. Published short-context USD rates exclude 6% invoice tax. Channel labels supplied by seller.',
  },
};

export type Gateway = keyof typeof gateways;

// Only reviewed IDs already in the catalog. Preserve the exact upstream ID separately.
const slugs = new Map<string, string>([
  ...[
    'gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'gpt-5.1', 'gpt-5.2', 'gpt-5.4',
    'gpt-5.4-mini', 'gpt-5.4-nano', 'gpt-5.5', 'gpt-5.6-luna', 'gpt-5.6-sol', 'gpt-5.6-terra',
    'gpt-6.1-terra', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.3-astra',
    'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.7-flash',
    'gemini-3.8-flash', 'gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-4-neon',
    'grok-4.3', 'grok-4.5', 'grok-4.6', 'grok-4.7', 'kimi-k2.6', 'kimi-k2.7-code',
    'kimi-k3', 'glm-5.2', 'glm-5.3', 'glm-5.3-flash', 'deepseek-v4.1-flash',
  ].map(id => [id, id] as const),
  ...['claude-opus-4-6', 'claude-opus-4-7', 'claude-opus-4-8', 'claude-opus-5', 'claude-opus-5-5',
    'claude-sonnet-4-6', 'claude-sonnet-5', 'claude-sonnet-5-5', 'claude-haiku-4-5',
    'claude-fable-5', 'claude-fable-5-1', 'claude-fable-5-2'].map(id => [id, 'anthropic-' + id] as const),
  ['gpt-6-astra', 'openai-gpt-6-astra'], ['gpt-6-luna', 'openai-gpt-6-luna'],
  ['gpt-6-sol', 'openai-gpt-6-sol'], ['gpt-6.1-sol', 'openai-gpt-6-1-sol'],
  ['kimi-k3.1-pro', 'moonshotai-kimi-k3-1-pro'], ['qwen4-max', 'qwen-qwen4-max'],
  ['minimax-m4', 'minimax-minimax-m4'],
]);

export function reviewedSlug(id: string) { return slugs.get(id); }
export function reviewed(id: string) { return slugs.has(id); }

type Rate = {
  input: number; output: number; read?: number | null; write?: number | null;
  group: string; headline: boolean; limit?: number; long?: boolean;
  constraints?: Record<string, unknown>;
};

export function variant(key: Gateway, id: string, rate: Rate, modelSlug = slugs.get(id)): ScrapedPriceVariant {
  const provider = gateways[key];
  if (!modelSlug || ![rate.input, rate.output, rate.read ?? 0, rate.write ?? 0].every(validatePrice)
      || rate.input <= 0 || rate.output <= 0 || (rate.read ?? 0) > rate.input) {
    throw new Error('Invalid rate for ' + id);
  }
  const { limit, long, group } = rate;
  const band = limit ? (long ? 'gt-' : 'le-') + limit : '';
  const label = group + (limit ? (long ? ' > ' : ' ≤ ') + limit + ' input tokens' : '');
  const constraints = limit ? { [long ? 'prompt_tokens_gt' : 'prompt_tokens_lte']: limit } : {};
  return {
    modelName: id, modelSlug, inputPricePer1M: rate.input, outputPricePer1M: rate.output,
    cachedInputPricePer1M: rate.read ?? null, cacheCreatePricePer1M: rate.write ?? undefined,
    currency: key === 'icodeeasy' ? 'CNY' : 'USD', priceUnit: 'per_1m_tokens',
    variantKey: group.toLowerCase().replace(/[^a-z0-9]+/g, '-') + (band ? '-' + band : ''),
    variantName: label, variantKind: limit ? 'context_band' : group === 'Default' ? 'default_route' : 'service_group',
    sourceGroupKey: group, sourceGroupName: group, sourceUrl: provider.pricing,
    isHeadline: rate.headline, headlineRank: rate.headline ? 0 : 1, isAvailable: true,
    isPublic: true, isPartnerOnly: false, isSelfService: key !== 'tokendesk',
    constraints: { ...constraints, ...rate.constraints }, notes: label + '. ' + provider.notes + ' ' + provider.pricing,
  };
}

export function catalog(key: Gateway, variants: ScrapedPriceVariant[], minimum: number): ScraperResult {
  const prices = variants.filter(v => v.isHeadline);
  const models = new Set(variants.map(v => v.modelSlug));
  if (models.size < minimum || models.size !== prices.length ||
      new Set(prices.map(v => v.modelSlug)).size !== prices.length ||
      new Set(variants.map(v => v.modelSlug + '/' + v.variantKey)).size !== variants.length) {
    throw new Error('Incomplete or duplicate ' + key + ' catalog');
  }
  return { source: gateways[key].name, success: true, prices, variants };
}
