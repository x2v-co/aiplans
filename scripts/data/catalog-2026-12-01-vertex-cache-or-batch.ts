import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';

export const SEED_ID = 'catalog-2026-12-01-vertex-cache-or-batch';
export const VERIFIED_AT = new Date('2026-12-02T00:00:00Z');
export const VERTEX_VERIFIED_AT = new Date('2026-12-01T00:00:00Z');
export const VERTEX_SOURCE = 'https://cloud.google.com/model-garden/pricing';
export const OPENROUTER_SOURCE = 'https://openrouter.ai/google/gemini-4-carbon%3Abatch';
export const OPENROUTER_API = 'https://openrouter.ai/api/v1/models';
export const GOOGLE_SOURCE = 'https://ai.google.dev/gemini-api/docs/pricing';
export const OPENROUTER_NOTE = `Verified 2026-12-02: OpenRouter google/gemini-4-carbon:batch currently lists input $2 / output $10 / cache-read $0.10 per 1M tokens on its batch page and API. Google official Batch agrees at $2 / $10 / $0.10. This is the current published list price; there is no published cutoff. This supersedes the prior inferred promo_ends_at and regular prices for this OpenRouter route; those fields are cleared. Sources: ${OPENROUTER_SOURCE} ${OPENROUTER_API} ${GOOGLE_SOURCE}`;
const CURRENT_STANDARD = 'Official Google currently lists only the Standard price of input $4 / output $20 / cache $0.20 per 1M tokens.';
export const ARGON_DEPRECATION_NOTE = 'Verified 2026-12-03: Gemini 4 Argon (`gemini-4-argon`) is deprecated. Effective December 15, 2026, it will no longer be available to select in Google AI Studio. API requests to `gemini-4-argon` will automatically route to Gemini 4 Carbon (`gemini-4-carbon`) at Gemini 4 Carbon rates. The deprecations table lists December 15, 2026 as the earliest possible shutdown date; Google will communicate the exact shutdown date to users with advance notice. For faster responses and lower per-turn token spend, consider Gemini 4 Neon (`gemini-4-neon`); Standard input $3.00 / output $15.00 (including thinking tokens) / cache $0.15 per 1M tokens, implicit caching only. Contributor Tier eligibility is managed separately and does not transfer automatically through the redirect. The Gemini API Contributor Tier is an invite-only private preview; its supported-models table currently lists only Gemini 4 Argon and Gemini 4 Hydrogen, not Carbon or Neon. Sources: https://aistudio.google.com/docs/pricing#gemini-4-argon https://aistudio.google.com/docs/pricing#gemini-4-neon https://aistudio.google.com/docs/deprecations https://aistudio.google.com/docs/logs-policy#contributor-tier';

function appendArgonDeprecation(value: unknown): string {
  const text = String(value ?? '');
  if (text.includes(ARGON_DEPRECATION_NOTE)) return text;
  return text ? `${text}\n\n${ARGON_DEPRECATION_NOTE}` : ARGON_DEPRECATION_NOTE;
}

function verificationLine(model: string) {
  return `Verified 2026-12-02: ${GOOGLE_SOURCE}; OpenRouter standard (non-batch) google/${model} already lists input $4 / output $20 / cache-read $0.20 per 1M tokens. Sources: https://openrouter.ai/google/${model} ${OPENROUTER_API}`;
}

/** Replace only the observed introductory sentences; retain surrounding facts/sources. */
function currentIntroCopy(value: unknown, model: string, officialNotes = false): string | undefined {
  const text = String(value ?? '');
  if (!/Introductory Standard (?:prices are|input\/output\/cache)/.test(text) &&
      (officialNotes || !text.includes('Standard per 1M tokens: through 2026-11-30,'))) return;
  const updated = text
    .replace('Introductory Standard prices are live offers through 2026-11-30, not reference-only.', 'The introductory period has ended.')
    .replace('Standard per 1M tokens: through 2026-11-30, input $2 / output $10 / cache $0.10; from 2026-12-01, input $4 / output $20 / cache $0.20.', CURRENT_STANDARD)
    .replace('Introductory Standard prices are a live offer, not reference-only: input $2 / output $10 / cached input $0.10 per 1M tokens through 2026-11-30; regular $4 / $20 / $0.20 from 2026-12-01.', `The introductory period has ended. ${CURRENT_STANDARD}`)
    .replace('Introductory Standard input/output/cache $2/$10/$0.10 through 2026-11-30; regular $4/$20/$0.20 thereafter.', `The introductory period has ended. ${CURRENT_STANDARD}`)
    .replace(/ Google publishes no timezone\. promo_ends_at follows the Gemini 4 Argon convention, Pacific midnight \S+Z\./, '')
    .replace(/ Google publishes no timezone; promo_ends_at uses the Gemini 4 Argon convention, Pacific midnight, \S+Z\./, '')
    .replace(/ Google gives no timezone; cutoff assumes Pacific midnight, \S+Z\./, '')
    .replace('Batch and Flex $1 / $5 / cache $0.05, then $2 / $10 / cache $0.10.', 'Batch and Flex currently $2 / $10 / cache $0.10.')
    .replace('Priority $3.60 / $18 / cache $0.18, then $7.20 / $36 / cache $0.36.', 'Priority currently $7.20 / $36 / cache $0.36.')
    .replace('Batch and Flex $1/$5/$0.05 -> $2/$10/$0.10; Priority $3.60/$18/$0.18 -> $7.20/$36/$0.36.', 'Batch and Flex currently $2/$10/$0.10; Priority currently $7.20/$36/$0.36.');
  if (updated === text) return;
  return [updated, verificationLine(model)].join('\n');
}

function currentOpenRouterNote(value: unknown) {
  // Replace the earlier #405 verification line, including on already-applied rows.
  const retained = String(value ?? '').split('\n').filter(line =>
    !/^Verified 2026-12-0[12]: OpenRouter google\/gemini-4-carbon:batch /.test(line));
  return [...retained.filter(Boolean), OPENROUTER_NOTE].join('\n');
}

export const TARGETS = [
  { provider: 'vertex-ai', model: 'gemini-4-argon' },
  { provider: 'vertex-ai', model: 'gemini-4-carbon' },
  { provider: 'openrouter', model: 'gemini-4-carbon-batch' },
  { provider: 'google', model: 'gemini-4-carbon' },
  { provider: 'google', model: 'gemini-4-argon' },
] as const;

/** Shape expectation only, not a measured production dry-run. Missing rows skipped. */
export const PRODUCTION_SHAPED_DRY_RUN = {
  api_channel_prices: { insert: 0, update: 5 },
  models: { insert: 0, update: 2 },
} as const;

export function vertexCacheOrBatchSeedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error(`Usage: seed-${SEED_ID}.ts [--dry-run | --apply] [--db]`);
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

type Row = Record<string, unknown> & { id: number };
export interface Step {
  table: 'api_channel_prices' | 'models';
  target: string;
  action: 'update';
  changes: ReturnType<typeof seedChanges>;
}

/** Manual UPDATE-only repair; no inventory creation or deletes.
 * Vertex evidence was fetched on 2026-12-01; Google/OpenRouter current list and
 * stale production copy independently verified 2026-12-02 morning; no network lookup.
 * Argon deprecation/routing/Contributor copy uses supplied 2026-12-03 morning
 * official pages; appended after intro repair, without refreshing price verification.
 * Model Garden Standard Model TABLE 0, Global, starting December 1, 2026:
 * Argon and Carbon cache-read $0.20. Input/output and other tiers stay untouched.
 * Prior art: gemini-4-argon.ts, gemini-4-carbon.ts and
 * catalog-2026-11-11-carbon-ernie.ts; their historical values remain unchanged.
 * Run inside runRehearsable's serializable transaction for DB rehearsal/apply.
 */
export async function seedVertexCacheOrBatch(tx: Sql, apply = false): Promise<Step[]> {
  const one = (rows: Row[], target: string): Row | undefined => {
    if (rows.length > 1) throw new Error(`Ambiguous ${target}; nothing written.`);
    return rows[0];
  };
  const providerSlugs = [...new Set(TARGETS.map(target => target.provider))];
  const modelSlugs = [...new Set(TARGETS.map(target => target.model))];
  const providers = await tx<Row[]>`SELECT * FROM providers WHERE slug IN ${tx(providerSlugs)}`;
  const models = await tx<Row[]>`SELECT * FROM models WHERE slug IN ${tx(modelSlugs)}`;
  const owners = new Map(providerSlugs.map(slug => [slug, one(providers.filter(row => row.slug === slug), `providers/${slug}`)]));
  const byModel = new Map(modelSlugs.map(slug => [slug, one(models.filter(row => row.slug === slug), `models/${slug}`)]));
  for (const [slug, provider] of owners) {
    const expected = slug === 'google' ? ['official', 'producer'] : [slug === 'vertex-ai' ? 'cloud' : 'aggregator'];
    if (provider?.type != null && !expected.includes(String(provider.type))) throw new Error(`Unexpected providers/${slug} type; nothing written.`);
  }

  const steps: Step[] = [];
  const pending: { table: Step['table']; id: number; values: Record<string, unknown> }[] = [];
  const plan = (table: Step['table'], target: string, row: Row, values: Record<string, unknown>) => {
    const changes = seedChanges(row, values);
    if (!Object.keys(changes).length) return;
    steps.push({ table, target, action: 'update', changes });
    pending.push({ table, id: row.id, values: Object.fromEntries(Object.entries(changes).map(([key, change]) => [key, change.to])) });
  };
  for (const target of TARGETS) {
    const provider = owners.get(target.provider);
    const model = byModel.get(target.model);
    if (!provider || !model) continue;
    const label = `${target.provider}/${target.model}`;
    const row = one(await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${model.id} AND provider_id = ${provider.id}`, label);
    if (!row) continue;
    if (target.provider === 'google') {
      let notes = currentIntroCopy(row.notes, target.model, true);
      if (target.model === 'gemini-4-argon') notes = appendArgonDeprecation(notes ?? row.notes);
      if (notes !== undefined) plan('api_channel_prices', label, row, { notes });
      continue;
    }
    if (row.currency !== 'USD' || row.price_unit !== 'per_1m_tokens') {
      throw new Error(`Unexpected currency/unit for ${label}; nothing written.`);
    }
    const values = target.provider === 'vertex-ai' ? {
      cached_input_price_per_1m: 0.2,
      regular_cached_input_price_per_1m: 0.2,
      last_verified: VERTEX_VERIFIED_AT,
    } : {
      input_price_per_1m: 2, output_price_per_1m: 10, cached_input_price_per_1m: 0.1,
      promo_ends_at: null,
      regular_input_price_per_1m: null, regular_output_price_per_1m: null,
      regular_cached_input_price_per_1m: null,
      last_verified: VERIFIED_AT,
      notes: currentOpenRouterNote(row.notes),
    };
    plan('api_channel_prices', label, row, values);
  }
  for (const slug of ['gemini-4-carbon', 'gemini-4-argon'] as const) {
    const model = byModel.get(slug);
    if (!model) continue;
    let description = currentIntroCopy(model.description, slug);
    if (slug === 'gemini-4-argon') description = appendArgonDeprecation(description ?? model.description);
    if (description !== undefined) plan('models', slug, model, { description });
  }
  // Validate every identity before the first write; the CLI transaction is atomic.
  if (apply) for (const operation of pending) {
    const payload: Record<string, unknown> = { ...operation.values, updated_at: new Date() };
    await tx`UPDATE ${tx(operation.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${operation.id}`;
  }
  return steps;
}

export function seedStepCounts(steps: Step[]) {
  return {
    api_channel_prices: { insert: 0, update: steps.filter(step => step.table === 'api_channel_prices').length },
    models: { insert: 0, update: steps.filter(step => step.table === 'models').length },
  };
}

/** Observed production shapes, not a database dump. Offline rehearsal only.
 * Carbon description snapshots the supplied 2026-12-02 page capture; stale
 * official notes snapshot the historical seeds cited above, never modified. */
export function productionShapedFixture() {
  const base = { currency: 'USD', price_unit: 'per_1m_tokens', is_available: true,
    last_verified: new Date('2026-11-30T00:00:00Z') };
  return {
    providers: [{ id: 1, slug: 'vertex-ai', type: 'cloud' }, { id: 2, slug: 'openrouter', type: 'aggregator' }, { id: 3, slug: 'google', type: 'official' }],
    models: [{ id: 10, slug: 'gemini-4-argon', description: "Since 2026-10-17, Google AI Pro subscriptions (including trials) can use Gemini 4 Argon in AI Studio Build and Playground. Gemini App access is unconfirmed. Source: https://x.com/GoogleAIStudio/status/2111240722426802258" },
      { id: 11, slug: 'gemini-4-carbon', description: "Paid Gemini API model id gemini-4-carbon is generally available to paying developers and enterprises in Google AI Studio and Gemini for business. Introductory Standard prices are live offers through 2026-11-30, not reference-only. Fairwind remains the cyber-access program and is not the only access path.\nNot available on the free tier. Implicit caching only; explicit caching is not supported. Thinking tokens are billed as output.\nStandard per 1M tokens: through 2026-11-30, input $2 / output $10 / cache $0.10; from 2026-12-01, input $4 / output $20 / cache $0.20. Google publishes no timezone. promo_ends_at follows the Gemini 4 Argon convention, Pacific midnight 2026-12-01T08:00:00.000Z.\nContext length is not stored. The Vercel changelog says \"1M-token context window\" and does not print an integer. OpenRouter context_length is 1048576. Model Garden says completions can be up to 1 million tokens. 1000000 and 1048576 are not written.\nInput types on the Model Garden price row are text, image, video and audio. Text output includes response and reasoning.\nVerified 2026-11-11. Catalog 2026-11-11. Source: https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon ; https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-carbon-now-available/ ; https://cloud.google.com/model-garden/pricing ; https://vercel.com/changelog/gemini-4-carbon-now-available-on-ai-gateway ; https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-carbon/" },
      { id: 12, slug: 'gemini-4-carbon-batch' }],
    api_channel_prices: [
      { ...base, id: 100, provider_id: 1, model_id: 10, input_price_per_1m: 4, output_price_per_1m: 20,
        cached_input_price_per_1m: null, regular_cached_input_price_per_1m: null },
      { ...base, id: 101, provider_id: 1, model_id: 11, input_price_per_1m: 4, output_price_per_1m: 20,
        cached_input_price_per_1m: 0.1, regular_cached_input_price_per_1m: null },
      { ...base, id: 102, provider_id: 2, model_id: 12, input_price_per_1m: 1, output_price_per_1m: 5,
        cached_input_price_per_1m: 0.05, promo_ends_at: '2026-12-01T08:00:00.000Z',
        regular_input_price_per_1m: 2, regular_output_price_per_1m: 10, regular_cached_input_price_per_1m: 0.1,
        notes: 'Prior inferred Google Batch cutoff; retained historical explanation.' },
      { ...base, id: 103, provider_id: 3, model_id: 11, input_price_per_1m: 4, output_price_per_1m: 20, cached_input_price_per_1m: 0.2,
        promo_ends_at: '2026-12-01T08:00:00.000Z', regular_input_price_per_1m: 4, regular_output_price_per_1m: 20, regular_cached_input_price_per_1m: 0.2,
        notes: "Paid Gemini API Standard tier for gemini-4-carbon. Not on the free tier. Implicit caching only; explicit caching is not supported. Thinking tokens are billed as output. Every token is billed, including internal tool system instructions and function declarations when using grounding. Introductory Standard prices are a live offer, not reference-only: input $2 / output $10 / cached input $0.10 per 1M tokens through 2026-11-30; regular $4 / $20 / $0.20 from 2026-12-01. Cached input stays 5% of input. Google publishes no timezone; promo_ends_at uses the Gemini 4 Argon convention, Pacific midnight, 2026-12-01T08:00:00.000Z. Batch and Flex $1 / $5 / cache $0.05, then $2 / $10 / cache $0.10. Priority $3.60 / $18 / cache $0.18, then $7.20 / $36 / cache $0.36. Those tiers are recorded in this note: Google does not currently use api_channel_price_variants for them. Grounding with Google Search: 5,000 free requests/month shared across Gemini 3 and newer, then $14 / 1,000 requests, daily cap 1,500/day. No other tool price is stored. Fairwind remains the cyber-access program and is not the only API path. The 2026-10-29 availability lock (API not yet available) is cleared. Verified 2026-11-11. Source: https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon ; https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-carbon-now-available/" },
      { ...base, id: 104, provider_id: 3, model_id: 10, input_price_per_1m: 4, output_price_per_1m: 20, cached_input_price_per_1m: 0.2,
        notes: "Source: https://ai.google.dev/gemini-api/docs/pricing (updated 2026-10-13). Introductory Standard input/output/cache $2/$10/$0.10 through 2026-11-30; regular $4/$20/$0.20 thereafter. Cache is implicit only. Google gives no timezone; cutoff assumes Pacific midnight, 2026-12-01T08:00:00.000Z. Batch and Flex $1/$5/$0.05 -> $2/$10/$0.10; Priority $3.60/$18/$0.18 -> $7.20/$36/$0.36. Tiers recorded in notes: Google does not currently use api_channel_price_variants. No Free API tier. Since 2026-10-17, Google AI Pro subscriptions (including trials) can use Gemini 4 Argon in AI Studio Build and Playground. Gemini App access is unconfirmed. Source: https://x.com/GoogleAIStudio/status/2111240722426802258" },
    ],
  };
}
