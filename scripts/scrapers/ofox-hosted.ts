import { ofoxHosted as route } from '../../src/lib/channel-routes';
import type { ScraperResult } from '../utils/validator';
import { routeResult } from './lib/channel-route';
import { runScraperCli } from './lib/cli-exit';

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export function hostedCards(html: string) {
  const cards = new Map<string, { input: number; output: number }>();
  const page = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  if (!text(page).includes('USD per million tokens')) {
    throw new Error('Hosted pricing unit changed');
  }
  for (const [article] of page.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/gi)) {
    const id = article.match(/<h3\b[^>]*>\s*<a[^>]*href="\/models\/(ofox\/[\w.-]+)#providers-heading"/)?.[1];
    if (!id) continue;
    const header = article.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/)?.[1];
    const rows = [...article.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)]
      .map(row => text(row[1])).filter(row => row.startsWith('Ofox Hosted '));
    const prices = rows[0]?.match(/^Ofox Hosted \$(\d+(?:\.\d+)?) \$(\d+(?:\.\d+)?)$/);
    if (!header || !text(header).endsWith('Uncached input Output') || rows.length !== 1 || !prices || cards.has(id)) {
      throw new Error('Ambiguous Hosted card: ' + id);
    }
    cards.set(id, { input: Number(prices[1]), output: Number(prices[2]) });
  }
  return cards;
}

export function hostedDetail(html: string, id: string, card: { input: number; output: number }) {
  const section = html.match(/<h2\b[^>]*id="providers-heading"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
  const standardId = section.match(/href="\/models\/([\w.-]+\/[\w.-]+)#providers-heading">View Ofox Standard/)?.[1];
  const body = text(section);
  const rates = body.match(/Input Tokens \$(\d+(?:\.\d+)?)\/M Output Tokens \$(\d+(?:\.\d+)?)\/M(?= |$)/);
  const cache = body.match(/Cache Read \$(\d+(?:\.\d+)?)\/M(?= |$)/);
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const routeHeader = new RegExp(`^API routes (?:[A-Za-z][\\w-]*(?: [A-Za-z][\\w-]*)? )?Ofox Hosted ${escapedId} `);
  if ((body.match(/\bInput Tokens\b/g)?.length ?? 0) !== 1 ||
      (body.match(/\bOutput Tokens\b/g)?.length ?? 0) !== 1 ||
      (body.match(/\bCache Read\b/g)?.length ?? 0) > 1 ||
      (section.match(/>View Ofox Standard/g)?.length ?? 0) !== 1 ||
      !standardId || !routeHeader.test(body) || !rates ||
      Number(rates[1]) !== card.input || Number(rates[2]) !== card.output ||
      (body.includes('Cache Read') && !cache)) {
    throw new Error('Hosted detail does not match catalog rates: ' + id);
  }
  return { ...card, id, standardId, cache: cache ? Number(cache[1]) : null };
}

async function get(url: string) {
  const response = await fetch(url, { headers: { 'Accept-Language': 'en' }, signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error(url + ' HTTP ' + response.status);
  return response;
}

export async function scrapeOfoxHosted(): Promise<ScraperResult> {
  try {
    // The generic catalog lists undiscounted rates. Use it only for availability and context.
    const [html, catalog] = await Promise.all([
      get(route.catalog).then(r => r.text()),
      get('https://api.ofox.ai/v1/models').then(r => r.json()),
    ]);
    const cards = hostedCards(html);
    if (!Array.isArray(catalog?.data)) throw new Error('Missing Ofox model catalog');
    const quotes = await Promise.all(Object.values(route.models).map(async ({ id }) => {
      const card = cards.get(id);
      const models = catalog.data.filter((m: { id?: string } | null) => m?.id === id);
      const model = models[0];
      // Only explicit deprecation can omit a mapped ID from the successful
      // full-catalog result. A lost card or truncated API response cannot.
      if (models.length === 1 && model.is_deprecated === true) return null;
      const outputs = model?.architecture?.output_modalities;
      if (!card || models.length !== 1 || model.is_deprecated !== false ||
          !Array.isArray(outputs) || outputs.length !== 1 || outputs[0] !== 'text') {
        throw new Error('Missing or ambiguous Hosted model: ' + id);
      }
      const detail = await (await get(route.modelUrl + id)).text();
      return { ...hostedDetail(detail, id, card),
        contextWindow: Number.isSafeInteger(model.context_length) && model.context_length > 0 ? model.context_length : undefined };
    }));
    return routeResult(route, quotes.filter(quote => quote !== null));
  } catch (error) {
    return { source: route.name, success: false, prices: [], errors: [String(error)] };
  }
}

if (require.main === module) {
  void runScraperCli(scrapeOfoxHosted, result => console.log(result.errors ?? result.prices));
}
