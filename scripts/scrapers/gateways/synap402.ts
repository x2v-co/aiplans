import { z } from 'zod';
import { catalog, variant } from './common';

// Match exact catalog identities only. Routers, team aliases, embeddings,
// modified weights and unconfirmed release aliases have no comparable rate.
const routes = new Map([
  ['qwen/qwen4-35b-a3b', 'qwen-qwen4-35b-a3b'],
  ['qwen/qwen3-vl-30b-a3b-instruct', 'qwen-qwen3-vl-30b-a3b-instruct'],
  ['z-ai/glm-5.3', 'glm-5.3'],
  ['z-ai/glm-5.3-flash', 'glm-5.3-flash'],
  ['deepseek/deepseek-v4-pro', 'deepseek-v4-pro'],
  ['deepseek/deepseek-v4-flash', 'deepseek-v4-flash'],
  ['deepseek/deepseek-v4-flash-0731', 'deepseek-v4-flash-0731'],
  ['deepseek/deepseek-v4.1-flash-1017', 'deepseek-v4.1-flash-1017'],
  ['minimax/minimax-m3.1-flash', 'minimax-m3.1-flash'],
]);

const quote = z.object({
  route: z.enum(['fleet', 'upstream']),
  architecture: z.object({ output_modalities: z.tuple([z.literal('text')]) }),
  pricing: z.object({
    currency: z.literal('USD'), basis: z.enum(['engine', 'brokered']),
    prompt_per_million: z.number().positive(), completion_per_million: z.number().positive(),
    cached_prompt_per_million: z.number().nonnegative().nullish(),
  }),
});

export function parseSynap402(payload: unknown) {
  const rows = z.object({ data: z.array(z.object({ id: z.string() }).passthrough()) }).parse(payload);
  const variants = [];
  const unavailableModelSlugs: string[] = [];
  const seen = new Set<string>();
  for (const row of rows.data) {
    const slug = routes.get(row.id);
    if (!slug) continue;
    if (seen.has(row.id)) throw new Error('Duplicate Synap402 ID ' + row.id);
    seen.add(row.id);
    if (!z.boolean().parse(row.available)) {
      unavailableModelSlugs.push(slug);
      continue;
    }
    const { route, pricing } = quote.parse(row);
    const current = variant('synap402', row.id, {
      group: route, headline: true, input: pricing.prompt_per_million,
      output: pricing.completion_per_million, read: pricing.cached_prompt_per_million,
      constraints: { model_id: row.id, basis: pricing.basis },
    }, slug);
    // Each model has one offer. A route change must update the same database row.
    variants.push({ ...current, variantKey: 'default' });
  }
  // Unavailable models still count towards feed coverage even when rates are absent.
  if (seen.size < 6) throw new Error('Incomplete Synap402 catalog');
  return { ...catalog('synap402', variants, 0), unavailableModelSlugs };
}
