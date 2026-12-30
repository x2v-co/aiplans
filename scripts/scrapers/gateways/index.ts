import type { ScraperResult } from '../../utils/validator';
import { gateways, type Gateway } from './common';
import { parseDropRouter } from './droprouter';
import { parseSynap402 } from './synap402';
import { parseIce, solUrl } from './icodeeasy';
import { parseModelflare } from './modelflare';
import { parsePoixe } from './poixe';
import { parseTokenDesk } from './tokendesk';

async function load(url: string, html = false) {
  const res = await fetch(url, { signal: AbortSignal.timeout(25000), redirect: 'error' });
  if (!res.ok) throw new Error(url + ' HTTP ' + res.status);
  return html ? res.text() : res.json();
}

async function scrape(key: Gateway): Promise<ScraperResult> {
  const { name, feed, pricing } = gateways[key];
  try {
    switch (key) {
      case 'droprouter': return parseDropRouter(await load(feed));
      case 'synap402': return parseSynap402(await load(feed));
      case 'poixe': return parsePoixe(await load(feed), await load('https://api.poixe.com/v1/models'));
      case 'icodeeasy': {
        const [rates, cards, details] = await Promise.all([
          load(feed), load(pricing, true),
          load(solUrl, true).catch(error => error instanceof Error ? error : new Error(String(error))),
        ]);
        return parseIce(rates, cards, details);
      }
      case 'modelflare': return parseModelflare(await load(feed));
      case 'tokendesk': return parseTokenDesk(await load(feed, true));
    }
  } catch (error) {
    return { source: name, success: false, prices: [], errors: [String(error)] };
  }
}

export const gatewayScrapers = (Object.keys(gateways) as Gateway[]).map(key => ({
  name: gateways[key].name, fn: () => scrape(key), priority: 2 as const,
  fullCatalog: false, createProducts: false,
}));

if (require.main === module) {
  for (const scraper of gatewayScrapers) void scraper.fn().then(r => {
    console.log(r.source, r.prices.length, r.variants?.length, r.errors ?? '');
    if (!r.success) process.exitCode = 1;
  });
}
