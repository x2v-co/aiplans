/**
 * OpenAI API pricing scraper.
 *
 * The marketing pricing page is Cloudflare-protected. OpenAI's official
 * developer documentation exposes the same data in semantic HTML tables.
 */
import { PlaywrightScraper, type PriceData, type ScraperResult } from './lib/playwright-scraper';

const OPENAI_PRICING_URL = 'https://developers.openai.com/api/docs/pricing';

export interface OpenAIPricingTable {
  tier: string | null;
  rows: string[][];
  /** Attribute text from the flagship table's Astro island, including collapsed rows. */
  latestProps?: string | null;
}

/** Runs in the browser; keep it self-contained so offline snapshots use the same extraction. */
export function collectOpenAIPricingTables(doc: Document = document): OpenAIPricingTable[] {
  return Array.from(doc.querySelectorAll('main table')).map(table => ({
    tier: table.closest('[data-value]')?.getAttribute('data-value') ?? null,
    rows: Array.from(table.querySelectorAll('tr')).map(row =>
      Array.from(row.querySelectorAll('th, td')).map(cell =>
        (cell.textContent || '').replace(/\s+/g, ' ').trim()
      )
    ),
    ...(table.closest('#content-switcher-latest-pricing') ? {
      latestProps: table.closest('astro-island')?.getAttribute('props') ?? null,
    } : {}),
  }));
}

class OpenAIScraper extends PlaywrightScraper {
  getSourceName(): string { return 'OpenAI-API'; }
  getSourceUrl(): string { return OPENAI_PRICING_URL; }

  async scrape(): Promise<ScraperResult> {
    await this.navigate(OPENAI_PRICING_URL);

    const tables = await this.page!.evaluate(collectOpenAIPricingTables, undefined);
    const prices = parseOpenAIPricingTables(tables);

    const errors = prices.length === 0
      ? ['No standard token prices found in the official OpenAI pricing table.']
      : undefined;
    return {
      success: errors == null,
      source: this.getSourceName(),
      prices,
      errors,
    };
  }
}

/**
 * Pure parser for the official pricing tables. The pricing page carries no
 * context window, so none is emitted: the previous hard-coded 128_000 was
 * written as context_window whenever this scraper created a model row (GPT-6 /
 * GPT-5 rows showed 128K instead of 1.05M / 400K, Intel audit 2026-10-29).
 */
export function parseOpenAIPricingTables(
  tables: (OpenAIPricingTable | string[][])[],
  warn: (message: string) => void = console.warn,
): PriceData[] {
  const prices: PriceData[] = [];
  const seen = new Set<string>();
  for (const table of tables) {
    // Preserve origin/main's DOM order, tier handling, deduplication and prices.
    const rows = Array.isArray(table) ? table : table.rows;
    const header = rows.find(row => row.some(cell => /^Model$/i.test(cell)));
    if (!header) continue;
    if (header.some(cell => /^Training$/i.test(cell))) continue;
    const modelIndex = header.findIndex(cell => /^Model$/i.test(cell));
    const inputIndex = header.findIndex(cell => /^Input$/i.test(cell));
    const cachedIndex = header.findIndex(cell => /^Cached input$/i.test(cell));
    const outputIndex = header.findIndex(cell => /^Output(?: \/ cost)?$/i.test(cell));
    if ([modelIndex, inputIndex, cachedIndex, outputIndex].some(index => index < 0)) continue;

    for (const cells of rows.slice(rows.indexOf(header) + 1)) {
      const modelName = (cells[modelIndex] || '').toLowerCase();
      if (!/^(?:gpt-|o\d|chat-latest)/i.test(modelName) || seen.has(modelName)) continue;

      const input = parseDollar(cells[inputIndex]);
      const cachedInput = parseDollar(cells[cachedIndex]);
      const output = parseDollar(cells[outputIndex]);
      if (input == null || output == null || output < input) continue;

      prices.push({
        modelName,
        inputPricePer1M: input,
        outputPricePer1M: output,
        cachedInputPricePer1M: cachedInput,
        isAvailable: true,
        currency: 'USD',
      });
      seen.add(modelName);
    }
  }

  // Only Astra may use the complete Standard data; never emit other collapsed rows.
  try {
    const standard = tables.filter((table): table is OpenAIPricingTable =>
      !Array.isArray(table) && table.tier === 'standard' && table.latestProps !== undefined);
    if (standard.length !== 1) throw new Error('Missing or ambiguous Standard pricing data.');
    const astra = standardAstraPrice(standard[0].latestProps ?? null);
    const index = prices.findIndex(price => price.modelName === astra.modelName);
    if (index < 0) prices.push(astra);
    else prices[index] = astra;
  } catch (error) {
    warn(`[OpenAI-API] Keeping legacy gpt-6.2-astra pricing: ${error instanceof Error ? error.message : String(error)}`);
  }

  return prices;
}

/** Astro serializes scalars/objects as [0, value] and arrays as [1, entries]. */
function decodeAstro(value: unknown): unknown {
  if (!Array.isArray(value) || value.length !== 2) throw new Error('Invalid OpenAI pricing props.');
  const [kind, payload] = value;
  if (kind === 1 && Array.isArray(payload)) return payload.map(decodeAstro);
  if (kind !== 0) throw new Error('Invalid OpenAI pricing props.');
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    return Object.fromEntries(Object.entries(payload).map(([key, entry]) => [key, decodeAstro(entry)]));
  }
  return payload;
}

function standardAstraPrice(raw: string | null): PriceData {
  const props = JSON.parse(raw || '{}') as Record<string, unknown>;
  if (decodeAstro(props.tier) !== 'standard') throw new Error('Expected OpenAI Standard pricing props.');
  const rows = decodeAstro(props.rows);
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Missing OpenAI Standard rows.');
  const matches = rows.filter(row => Array.isArray(row) &&
    (typeof row[0] === 'string' ? row[0] : row[0]?.label) === 'gpt-6.2-astra');
  if (matches.length !== 1) throw new Error('Missing or ambiguous Standard gpt-6.2-astra row.');
  const row = matches[0];
  // Older rows omit cache-write pricing (4 cells); newer rows include it (5).
  if (![4, 5].includes(row.length)) throw new Error('Invalid Standard gpt-6.2-astra row.');
  const [input, cachedInput, output] = [row[1], row[2], row[row.length - 1]];
  if ([input, cachedInput, output].some(value =>
    typeof value !== 'number' || !Number.isFinite(value) || value < 0) || output < input) {
    throw new Error('Invalid Standard gpt-6.2-astra price.');
  }
  return {
    modelName: 'gpt-6.2-astra',
    inputPricePer1M: input,
    outputPricePer1M: output,
    cachedInputPricePer1M: cachedInput,
    isAvailable: true,
    currency: 'USD',
  };
}

function parseDollar(value: string | undefined): number | null {
  const match = value?.match(/\$([\d.]+)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function scrapeOpenAIDynamic(): Promise<ScraperResult> {
  return new OpenAIScraper().run();
}

if (require.main === module) {
  scrapeOpenAIDynamic().then(result => {
    console.log('\n📊 Scrape Result:');
    console.log(JSON.stringify(result, null, 2));
  });
}
