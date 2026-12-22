/** Official cards plus the documentation's context/batch tiers. No fallback prices. */
import { chromium } from 'playwright';
import type { ScraperResult, ScrapedPrice, ScrapedPriceVariant } from '../utils/validator';

import { addStandardHeadlines } from '../utils/variant-headlines';

export const ANTHROPIC_PRICING_SOURCE = 'https://platform.claude.com/docs/en/about-claude/pricing';
export const HAIKU_UNVERIFIED_NOTE = '[needs-verification] Official <=100K prompt price row not parsed; withheld. Source: ' + ANTHROPIC_PRICING_SOURCE;
export const ANTHROPIC_FAST_MODE_SOURCE = 'https://docs.claude.com/en/docs/build-with-claude/fast-mode';
export const ANTHROPIC_FAST_MODE_DEPRECATIONS: Readonly<Record<string, {
  deprecatedAt: string; removalDate: string; replacement: string; deprecationSourceUrl: string;
  replacementName: string; apiModelId: string;
}>> = {
  'claude-opus-4.8': {
    deprecatedAt: '2026-10-30', removalDate: '2026-11-30', replacement: 'claude-opus-5.5',
    deprecationSourceUrl: 'https://docs.anthropic.com/en/release-notes/api',
    replacementName: 'Claude Opus 5.5', apiModelId: 'claude-opus-4-8',
  },
};
export interface AnthropicPricingRow { cells: string[]; heading: string }

/** Fast mode pricing table. Opus 5.5 is GA (Claude API + Microsoft Foundry on Azure);
 * any other model in the table is research preview (access request + beta header). */
export function parseAnthropicFastMode(rows: AnthropicPricingRow[], now: Date = new Date()): ScrapedPriceVariant[] {
  const variants: ScrapedPriceVariant[] = [];
  for (const row of rows) {
    const label = row.cells[0]?.trim() ?? '';
    const dollars = row.cells.slice(1).map(cell => cell.match(/\$\s*(\d+(?:\.\d+)?)/)?.[1]).map(Number);
    if (dollars.length !== 2 || dollars.some(price => !Number.isFinite(price) || price <= 0)) continue;
    const versions = [...label.matchAll(/Opus\s+(\d+(?:\.\d+)?)/gi)].map(match => match[1]);
    for (const version of versions) {
      // Opus 5.6 fast mode is Google Cloud only. This scraper writes Claude API rates.
      if (version === '5.6') continue;
      const ga = version === '5.5';
      const slug = `claude-opus-${version}`;
      const deprecation = ANTHROPIC_FAST_MODE_DEPRECATIONS[slug];
      const deprecationNote = deprecation
        ? `Deprecated ${deprecation.deprecatedAt}; removed ${deprecation.removalDate} (speed:"fast" on ${deprecation.apiModelId} will return an error) — migrate to ${deprecation.replacementName} fast mode. Source: ${deprecation.deprecationSourceUrl}. `
        : '';
      variants.push({ modelName: `Claude Opus ${version}`, modelSlug: slug, variantKey: 'fast-mode',
        variantName: deprecation ? `Fast mode (research preview, removal ${deprecation.removalDate})`
          : ga ? 'Fast mode' : 'Fast mode (research preview)', variantKind: 'tier',
        inputPricePer1M: dollars[0], outputPricePer1M: dollars[1], currency: 'USD', sourceUrl: ANTHROPIC_FAST_MODE_SOURCE,
        isAvailable: !deprecation || now.getTime() < Date.parse(`${deprecation.removalDate}T00:00:00Z`), isPublic: ga, isSelfService: ga, isHeadline: false,
        constraints: { speed: 'fast', status: ga ? 'ga' : 'research_preview',
          ...(deprecation ? { deprecatedAt: deprecation.deprecatedAt, removalDate: deprecation.removalDate,
            replacement: deprecation.replacement, deprecationSourceUrl: deprecation.deprecationSourceUrl } : {}),
          platforms: ga ? ['claude-api', 'microsoft-foundry-azure'] : ['claude-api'] },
        notes: deprecationNote + (ga ? 'Fast mode GA (2026-10-15): Claude API incl. Managed Agents, and Microsoft Foundry deployments hosted on Azure.'
          : 'Fast mode research preview: access request/waitlist and fast-mode-2026-02-01 beta header; Claude API only.')
          + ' Up to 2.5x output tokens/s. Not available with Batch API, Priority Tier or Claude Platform on AWS. Prompt caching and data residency multipliers stack. Source: '
          + ANTHROPIC_FAST_MODE_SOURCE });
    }
  }
  return variants;
}

export function parseAnthropicPricing(cards: string[], rows: AnthropicPricingRow[]): ScraperResult {
  const prices: ScrapedPrice[] = [];
  for (const card of cards) {
    const compact = card.replace(/\s+/g, ' ').trim();
    const model = compact.match(/^(Fable|Opus|Sonnet|Haiku)\s+(\d+(?:\.\d+)?)/i);
    if (!model || /^Haiku 5\.5$/i.test(model[0])) continue;
    const input = parseLabeledPrice(compact, 'Input');
    const output = parseLabeledPrice(compact, 'Output');
    if (input == null || output == null) continue;
    const slug = `claude-${model[1].toLowerCase()}-${model[2]}`;
    prices.push({ modelName: slug, modelSlug: slug, inputPricePer1M: input, outputPricePer1M: output,
      cachedInputPricePer1M: parseLabeledPrice(compact, 'Read'),
      // https://platform.claude.com/docs/en/about-claude/models/overview
      contextWindow: /^claude-(opus|sonnet)-5\.6$/.test(slug) ? 1_000_000 : 200_000,
      isAvailable: true, currency: 'USD' });
  }
  const variants: ScrapedPriceVariant[] = [];
  let foundHaiku = cards.some(card => /Haiku\s+5\.5/i.test(card));
  let haikuBase: ScrapedPrice | null = null;
  for (const row of rows) {
    if (!/^(?:Claude\s+)?Haiku\s+5[.\-]5\b/i.test(row.cells[0]?.trim() ?? '')) continue;
    foundHaiku = true;
    const text = [...row.cells, row.heading].join(' ');
    const dollars = [...row.cells.join(' ').matchAll(/\$\s*(\d+(?:\.\d+)?)/g)].map(match => Number(match[1]));
    if (dollars.some(price => !Number.isFinite(price))) continue;
    const batch = /\bbatch\b/i.test(text);
    // Model pricing table: base, 5m write, 1h write, cache hit, output. Batch table: input, output.
    const rate = dollars.length === 5 && !batch ? { input: dollars[0], output: dollars[4], cached: dollars[3] }
      : dollars.length === 2 ? { input: dollars[0], output: dollars[1], cached: undefined } : null;
    if (!rate) continue;
    // Require an explicit prompt-length condition on every Haiku 5.5 row.
    if (/up to\s*100(?:[,.]?000|k)\b|(?:<=|≤)\s*100(?:[,.]?000|k)\b/i.test(text)) {
      if (batch) {
        variants.push({ modelName: 'Claude Haiku 5.5', modelSlug: 'claude-haiku-5.5', variantKey: 'batch-prompt-le-100k',
          variantName: 'Batch <=100K prompt', variantKind: 'batch', inputPricePer1M: rate.input, outputPricePer1M: rate.output,
          currency: 'USD', sourceUrl: ANTHROPIC_PRICING_SOURCE, isAvailable: true, isPublic: true, isHeadline: false,
          constraints: { prompt_tokens_lte: 100000, processing: 'batch' } });
      } else if (!haikuBase) {
        haikuBase = { modelName: 'Claude Haiku 5.5', modelSlug: 'claude-haiku-5.5', inputPricePer1M: rate.input,
          outputPricePer1M: rate.output, cachedInputPricePer1M: rate.cached ?? null, isAvailable: true, currency: 'USD',
          notes: `Standard price for prompts up to 100,000 tokens; >100K and batch in variants. Source: ${ANTHROPIC_PRICING_SOURCE}` } as ScrapedPrice;
      }
      continue;
    }
    if (!/(?:>|&gt;|over|above)\s*100(?:[,.]?000|k)\b/i.test(text)) continue;
    variants.push({ modelName: 'Claude Haiku 5.5', modelSlug: 'claude-haiku-5.5',
      variantKey: batch ? 'batch-prompt-gt-100k' : 'prompt-gt-100k',
      variantName: batch ? 'Batch >100K prompt' : '>100K prompt', variantKind: batch ? 'batch' : 'context_band',
      inputPricePer1M: rate.input, outputPricePer1M: rate.output, currency: 'USD',
      sourceUrl: ANTHROPIC_PRICING_SOURCE, isAvailable: true, isPublic: true, isHeadline: false,
      constraints: { prompt_tokens_gt: 100000, processing: batch ? 'batch' : 'standard' } });
  }
  if (haikuBase) {
    prices.push(haikuBase);
    // The <=100K standard rate is Haiku 5.5's single headline variant (equals the channel price).
    variants.push({ modelName: 'Claude Haiku 5.5', modelSlug: 'claude-haiku-5.5', variantKey: 'prompt-le-100k',
      variantName: '<=100K prompt', variantKind: 'context_band', inputPricePer1M: haikuBase.inputPricePer1M,
      outputPricePer1M: haikuBase.outputPricePer1M, currency: 'USD', sourceUrl: ANTHROPIC_PRICING_SOURCE,
      isAvailable: true, isPublic: true, isHeadline: true, constraints: { prompt_tokens_lte: 100000, processing: 'standard' } });
  }
  const unverifiedPrices: NonNullable<ScraperResult['unverifiedPrices']> = foundHaiku && !haikuBase ? [{
    modelName: 'Claude Haiku 5.5', modelSlug: 'claude-haiku-5.5', notes: HAIKU_UNVERIFIED_NOTE,
  }] : [];
  const warnings = foundHaiku && variants.filter(v => v.variantKey.includes('gt-100k')).length < 2 ? ['Haiku 5.5: not all >100K standard/batch rows parsed; preserve existing tier data.'] : [];
  return { source: 'Anthropic-API', success: prices.length + unverifiedPrices.length > 0,
    prices, variants, unverifiedPrices, ...(warnings.length ? { warnings } : {}),
    ...(prices.length + unverifiedPrices.length ? {} : { errors: ['No official Anthropic model pricing found.'] }) };
}

function parseLabeledPrice(card: string, label: string): number | null {
  const match = card.match(new RegExp(`${label}\\s*\\$([\\d.]+)`, 'i'));
  return match && Number.isFinite(Number(match[1])) ? Number(match[1]) : null;
}

export async function scrapeAnthropicDynamic(): Promise<ScraperResult> {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const response = await page.goto('https://www.anthropic.com/pricing', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    if (!response?.ok()) throw new Error(`Cards HTTP ${response?.status()}`);
    const cards = await page.locator('div[class*="modelCard"], .card_pricing_api_wrap').allInnerTexts();
    const docsResponse = await page.goto(ANTHROPIC_PRICING_SOURCE, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    if (!docsResponse?.ok()) throw new Error(`Documentation HTTP ${docsResponse?.status()}`);
    const rows = await page.evaluate(() => {
      let heading = '';
      const rows: AnthropicPricingRow[] = [];
      for (const element of document.querySelectorAll('h2, h3, h4, table')) {
        if (element.tagName !== 'TABLE') { heading = element.textContent ?? ''; continue; }
        const headers = [...element.querySelectorAll('th')].map(h => h.textContent?.trim());
        const outputSecond = headers.join('|').includes('Name|Input|Output|5m writes|1h writes|Hits and refreshes');
        for (const row of element.querySelectorAll('tr')) {
          const cells = [...row.querySelectorAll('td')].map(cell => cell.innerText.trim());
          if (!cells.length) continue;
          // The >100K rate shares its model name with the preceding row.
          const previous = row.previousElementSibling?.querySelector('td');
          if (previous?.rowSpan === 2 && previous.parentElement?.children.length === cells.length + 1) {
            cells.unshift(previous.innerText.trim());
          }
          // Normalize the new layout to input, writes, hits, output.
          if (outputSecond && cells.length === 6) cells.push(...cells.splice(2, 1));
          rows.push({ cells, heading });
        }
      }
      return rows;
    });
    const result = parseAnthropicPricing(cards, rows);
    const fastResponse = await page.goto(ANTHROPIC_FAST_MODE_SOURCE, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    if (!fastResponse?.ok()) return { ...result, warnings: [...(result.warnings ?? []), `Fast mode docs HTTP ${fastResponse?.status()}; existing fast-mode variants preserved.`] };
    const fastRows = await page.evaluate(() => [...document.querySelectorAll('table tr')]
      .map(row => ({ cells: [...row.querySelectorAll('td')].map(cell => cell.textContent?.trim() ?? ''), heading: '' }))
      .filter(row => row.cells.length === 3));
    const fast = parseAnthropicFastMode(fastRows);
    // Fast mode alone would leave Opus groups without a headline (audit variants.no_headline).
    return { ...result, variants: addStandardHeadlines(result.prices, [...(result.variants ?? []), ...fast], ANTHROPIC_PRICING_SOURCE),
      ...(fast.length ? {} : { warnings: [...(result.warnings ?? []), 'Fast mode pricing table not parsed; existing fast-mode variants preserved.'] }) };
  } catch (error) {
    return { source: 'Anthropic-API', success: false, prices: [], errors: [String(error)] };
  } finally {
    await browser.close();
  }
}

if (require.main === module) scrapeAnthropicDynamic().then(result => console.log(JSON.stringify(result, null, 2)));
