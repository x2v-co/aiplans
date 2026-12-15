// Frozen parser from origin/main (39f5e62a005f9763429c36d1b21a9ca984e5d6ed).
// Keep unchanged: this is the regression oracle for all non-Astra output.
import type { PriceData } from '../lib/playwright-scraper';

export function parseOpenAIPricingTables(tables: string[][][]): PriceData[] {
  const prices: PriceData[] = [];
  const seen = new Set<string>();
  for (const rows of tables) {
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

  return prices;
}

function parseDollar(value: string | undefined): number | null {
  const match = value?.match(/\$([\d.]+)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}
