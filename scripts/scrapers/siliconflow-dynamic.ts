/**
 * SiliconFlow API Scraper - Uses Playwright for real HTML parsing
 * NO FALLBACK DATA - Fails cleanly when scraping fails
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice, slugify, normalizeModelName } from '../utils/validator';
import { PlaywrightScraper, PriceData } from './lib/playwright-scraper';

const SILICONFLOW_PRICING_URL = 'https://siliconflow.cn/pricing';

// Do not truncate tier/vendor/model to tier/vendor or merge tier prices
// into standard quotes. Skip ambiguous paths until tier mapping is reviewed.
export function siliconFlowPath(text: string): string | undefined {
  const path = text.match(/[a-zA-Z][\w.-]+\/[a-zA-Z][\w.-]+/);
  if (!path || path.index == null || text[path.index - 1] === '/'
      || text[path.index + path[0].length] === '/') return undefined;
  return path[0];
}

export interface SiliconFlowTableRow {
  text: string;
  inputText: string;
  outputText: string;
}

export interface SiliconFlowExtracted {
  prices: PriceData[];
  warnings: string[];
}

function inferSiliconFlowContextWindow(model: string): number {
  const contextWindows: Record<string, number> = {
    'gpt-4o': 128000,
    'gpt-4o-mini': 128000,
    'claude-3': 200000,
    'deepseek': 128000,
    'qwen': 32000,
    'llama': 131072,
    'glm': 128000,
  };

  const normalizedModel = model.toLowerCase();
  for (const [key, value] of Object.entries(contextWindows)) {
    if (normalizedModel.includes(key)) {
      return value;
    }
  }
  return 128000;
}

function recordSiliconFlowCandidate(
  prices: PriceData[],
  warnings: string[],
  seenPaths: Set<string>,
  seenSkipped: Set<string>,
  modelPath: string,
  inputPrice: number,
  outputPrice: number,
): void {
  if (!validatePrice(inputPrice) || !validatePrice(outputPrice)) return;

  const normalizedName = normalizeModelName(modelPath.split('/')[1] || modelPath);

  // Per scripts/README.md write boundary contract, upsertChannelPrice rejects
  // output > 0 && output < input for LLM per-token rows. Non-token / audio /
  // image listings (e.g. Qwen3-ASR-1.7B at 3 / 1.7 CNY) are skipped as warnings
  // rather than emitted as token channel prices.
  if (outputPrice > 0 && outputPrice < inputPrice) {
    if (!seenSkipped.has(modelPath)) {
      seenSkipped.add(modelPath);
      warnings.push(
        `Skipping ${modelPath} (${normalizedName}): output (${outputPrice} CNY) < input (${inputPrice} CNY) — non-token/audio/image rate cannot be stored as LLM token channel price`
      );
    }
    return;
  }

  if (seenPaths.has(modelPath)) return;
  seenPaths.add(modelPath);
  prices.push({
    modelName: normalizedName,
    inputPricePer1M: inputPrice,
    outputPricePer1M: outputPrice,
    contextWindow: inferSiliconFlowContextWindow(modelPath),
    isAvailable: true,
    currency: 'CNY',
  });
}

export function parseSiliconFlowTableRows(rows: SiliconFlowTableRow[]): SiliconFlowExtracted {
  const prices: PriceData[] = [];
  const warnings: string[] = [];
  const seenPaths = new Set<string>();
  const seenSkipped = new Set<string>();

  for (const row of rows) {
    const modelPath = siliconFlowPath(row.text);
    if (!modelPath) continue;

    const inputMatch = row.inputText.match(/([\d.]+)/);
    const outputMatch = row.outputText.match(/([\d.]+)/);
    if (!inputMatch || !outputMatch) continue;

    recordSiliconFlowCandidate(
      prices,
      warnings,
      seenPaths,
      seenSkipped,
      modelPath,
      parseFloat(inputMatch[1]),
      parseFloat(outputMatch[1]),
    );
  }

  return { prices, warnings };
}

export function parseSiliconFlowCards(cardTexts: string[]): SiliconFlowExtracted {
  const prices: PriceData[] = [];
  const warnings: string[] = [];
  const seenPaths = new Set<string>();
  const seenSkipped = new Set<string>();

  for (const text of cardTexts) {
    const modelPath = siliconFlowPath(text);
    if (!modelPath) continue;

    // Look for price patterns: 数字 followed by 元/M tokens context
    const priceMatches = [...text.matchAll(/([\d.]+)\s*(?:元)?/g)];
    const validPrices = priceMatches
      .map(m => parseFloat(m[1]))
      .filter(p => p > 0 && p < 1000);

    if (validPrices.length >= 2) {
      recordSiliconFlowCandidate(
        prices,
        warnings,
        seenPaths,
        seenSkipped,
        modelPath,
        validPrices[0],
        validPrices[1],
      );
    }
  }

  return { prices, warnings };
}

export function parseSiliconFlowBodyText(pageContent: string): SiliconFlowExtracted {
  const prices: PriceData[] = [];
  const warnings: string[] = [];
  const seenPaths = new Set<string>();
  const seenSkipped = new Set<string>();

  // Look for patterns like: "deepseek-ai/DeepSeek-V3 2.00 8.00"
  const lines = pageContent.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const modelPath = siliconFlowPath(line);
    if (!modelPath) continue;
    const contextLines = lines.slice(i, i + 3).join(' ');

    // Look for price patterns nearby
    const priceMatches = [...contextLines.matchAll(/([\d.]+)\s*(?:元)?/g)];
    const validPrices = priceMatches
      .map(m => parseFloat(m[1]))
      .filter(p => p > 0 && p < 100);

    if (validPrices.length >= 2) {
      recordSiliconFlowCandidate(
        prices,
        warnings,
        seenPaths,
        seenSkipped,
        modelPath,
        validPrices[0],
        validPrices[1],
      );
    }
  }

  return { prices, warnings };
}

class SiliconFlowScraper extends PlaywrightScraper {
  getSourceName(): string {
    return 'SiliconFlow';
  }

  getSourceUrl(): string {
    return SILICONFLOW_PRICING_URL;
  }

  async scrape(): Promise<ScraperResult> {
    const errors: string[] = [];

    await this.navigate(SILICONFLOW_PRICING_URL);

    // Wait for pricing content to load
    await this.page!.waitForTimeout(3000);

    // Get all text content from the page
    const pageContent = await this.page!.textContent('body') || '';

    // Try to find pricing tables
    const tableRows: SiliconFlowTableRow[] = [];
    const tables = await this.page!.$$('table');
    for (const table of tables) {
      const rows = await table.$$('tr');
      for (const row of rows) {
        const text = await row.textContent();
        if (!text || !siliconFlowPath(text)) continue;

        // Extract prices - look for numbers in the row
        // Format: 输入 (元 / M tokens) and 输出 (元 / M tokens)
        const cells = await row.$$('td');
        if (cells.length >= 2) {
          const inputText = await cells[cells.length - 2].textContent() || '';
          const outputText = await cells[cells.length - 1].textContent() || '';
          tableRows.push({ text, inputText, outputText });
        }
      }
    }
    let extracted = parseSiliconFlowTableRows(tableRows);

    // Alternative: Look for card-based pricing layout
    if (extracted.prices.length === 0) {
      const cards = await this.page!.$$('[class*="pricing"], [class*="card"], [class*="model"]');
      const cardTexts: string[] = [];
      for (const card of cards) {
        const text = await card.textContent();
        if (text) cardTexts.push(text);
      }
      const cardExtracted = parseSiliconFlowCards(cardTexts);
      if (cardExtracted.prices.length > 0 || extracted.warnings.length === 0) {
        extracted = cardExtracted;
      }
    }

    // Third attempt: Parse from body text
    if (extracted.prices.length === 0) {
      const bodyExtracted = parseSiliconFlowBodyText(pageContent);
      if (bodyExtracted.prices.length > 0 || extracted.warnings.length === 0) {
        extracted = bodyExtracted;
      }
    }

    const { prices, warnings } = extracted;

    if (prices.length === 0) {
      errors.push('No pricing data could be extracted from SiliconFlow pricing page. The page structure may have changed.');
    }

    return {
      success: errors.length === 0 && prices.length > 0,
      source: this.getSourceName(),
      prices,
      errors: errors.length > 0 ? errors : undefined,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }
}

export async function scrapeSiliconFlowDynamic(): Promise<ScraperResult> {
  const scraper = new SiliconFlowScraper();
  return scraper.run();
}

// CLI test
if (require.main === module) {
  scrapeSiliconFlowDynamic().then(result => {
    console.log('\n📊 Scrape Result:');
    console.log(JSON.stringify(result, null, 2));
  });
}