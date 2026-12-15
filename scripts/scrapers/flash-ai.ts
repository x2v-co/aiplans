import { validatePrice, type ScraperResult, type ScrapedPriceVariant } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const FLASH_AI = 'flash-ai (API.market)';
export const FLASH_URL = 'https://api.market/store/flash-ai/claude';
export const FLASH_TERMS = 'Third-party seller flash-ai on API.market. Listed USD rates per million tokens at the Start plan conversion ($1/month for 1M credits). Discount included. Other tiers may differ.';
const models = {
  'claude-opus-5-5': 'anthropic-claude-opus-5-5',
  'claude-sonnet-5-5': 'anthropic-claude-sonnet-5-5',
  'claude-haiku-5-5': 'claude-haiku-5.5',
};

function rate(cell: string) {
  const match = cell.match(/^\$(\d+(?:\.\d+)?) \(50% Discount\)$/);
  const value = Number(match?.[1]);
  if (!match || !validatePrice(value) || value <= 0) throw new Error('Invalid flash-ai USD rate');
  return value;
}

export function parseFlashListing(html: string): ScraperResult {
  const data = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  const product = data && JSON.parse(data)?.props?.pageProps?.publicProduct;
  if (product?.workspace?.slug !== 'flash-ai' || product.slug !== 'claude' ||
      product.status !== 'PUBLISHED' || !Array.isArray(product.pricingPlans)) {
    throw new Error('Missing published flash-ai Claude listing');
  }
  const starts = product.pricingPlans.map((p: { currentProductConfig?: unknown }) => p.currentProductConfig)
    .filter((c: { name?: string } | null) => c?.name === 'Start');
  const plan = starts[0]?.pricingPlanConfig;
  if (starts.length !== 1 || starts[0].access !== 'public' || plan?.subscriptionPricePerMonth !== 1 ||
      plan.apiCallLimit !== 1_000_000 || plan.aPILimitType !== 'HARD') {
    throw new Error('Start credit conversion changed');
  }

  const description: string = product.description;
  const header = '| Model | Input Cost (per 1M tokens) | Output Cost (per 1M tokens) | Supported Endpoints |';
  const sections = description.split(header);
  if (sections.length !== 2 || !sections[0].includes('1,000,000 credits = $1 ') ||
      !sections[0].includes('**already include the 50% discount**')) {
    throw new Error('Unexpected flash-ai units or discount basis');
  }
  const rows = sections[1].trim().split(/\n\s*\n/)[0].split('\n').map(line => line.split('|').map(s => s.trim()));
  const variants: ScrapedPriceVariant[] = Object.entries(models).map(([id, modelSlug]) => {
    const matches = rows.filter(row => row[1] === id);
    const row = matches[0];
    if (matches.length !== 1 || row.length !== 6 || !row[4].includes('`/messages`')) {
      throw new Error('Missing or ambiguous flash-ai row for ' + id);
    }
    const input = rate(row[2]);
    const output = rate(row[3]);
    if (output < input) throw new Error('Inverted flash-ai prices');
    return {
      modelSlug, modelName: id, currency: 'USD', isAvailable: true,
      inputPricePer1M: input, outputPricePer1M: output, cachedInputPricePer1M: null,
      notes: FLASH_TERMS + ' ' + FLASH_URL,
      variantKey: 'start', variantName: 'Start', variantKind: 'default_route',
      sourceUrl: FLASH_URL, priceUnit: 'per_1m_tokens', isHeadline: true, headlineRank: 0,
      isPublic: true, isSelfService: true, isPartnerOnly: false, headlineReason: FLASH_TERMS,
      constraints: { vendor_id: id, monthly_usd: 1, monthly_credits: 1_000_000 },
    };
  });
  return { source: FLASH_AI, success: true, prices: variants, variants };
}

export async function scrapeFlashAi(): Promise<ScraperResult> {
  try {
    const res = await fetch(FLASH_URL, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error('API.market HTTP ' + res.status);
    return parseFlashListing(await res.text());
  } catch (err) {
    return { source: FLASH_AI, success: false, prices: [], errors: [String(err)] };
  }
}

if (require.main === module) void runScraperCli(scrapeFlashAi, console.log);
