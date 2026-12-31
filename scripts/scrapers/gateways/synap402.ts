import { z } from 'zod';
import { catalog, variant } from './common';

export const synapQwenSlug = 'synap402-qwen4-35b-a3b-abliterated';
export const synapQwenName = 'Synap402 Qwen4 35B A3B (Abliterated)';
export const synapQwenContext = 131072;
export const synapQwenNote = 'Synap402 reports a nonstandard route with modified Qwen4 weights: refusal tuning is removed (abliterated) on its fleet. It may fall back to standard upstream Qwen4 weights, so refusal behavior can differ. This separate third-party route has a 128K (131,072 token) context window; it is not the standard Qwen4 35B A3B model.';

// Match exact catalog identities only. Routers, team aliases, embeddings,
// and unconfirmed release aliases have no comparable rate. Modified weights
// require a separately reviewed identity, never the standard model's slug.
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

const modifiedQwen = z.object({
  runtime_variant: z.object({
    fleet: z.string().regex(/\babliterated\b/i),
    fallback: z.string().min(1),
  }),
  context_length: z.literal(synapQwenContext),
});

export function parseSynap402(payload: unknown) {
  const rows = z.object({ data: z.array(z.object({ id: z.string() }).passthrough()) }).parse(payload);
  const variants = [];
  const unavailableModelSlugs: string[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  for (const row of rows.data) {
    let slug = routes.get(row.id);
    if (!slug) continue;
    if (seen.has(row.id)) throw new Error('Duplicate Synap402 ID ' + row.id);
    seen.add(row.id);
    const available = z.boolean().parse(row.available);
    const isQwen = row.id === 'qwen/qwen4-35b-a3b';
    const modified = row.runtime_variant != null;
    if (modified) {
      // Omission cannot retire a partial-catalog quote. Explicitly withdraw
      // the old standard identity, including every stored price variant.
      unavailableModelSlugs.push(slug);
      if (!isQwen || !modifiedQwen.safeParse(row).success) {
        if (isQwen) unavailableModelSlugs.push(synapQwenSlug);
        warnings.push('Unreviewed Synap402 runtime_variant or context for ' + row.id);
        continue;
      }
      slug = synapQwenSlug;
    } else if (isQwen) {
      // Restored standard weights replace the dedicated modified route.
      unavailableModelSlugs.push(synapQwenSlug);
    }
    if (!available) {
      unavailableModelSlugs.push(slug);
      continue;
    }
    const { route, pricing } = quote.parse(row);
    const current = variant('synap402', row.id, {
      group: route, headline: true, input: pricing.prompt_per_million,
      output: pricing.completion_per_million, read: pricing.cached_prompt_per_million,
      constraints: { model_id: row.id, basis: pricing.basis,
        ...(modified ? { runtime_variant: row.runtime_variant, context_length: synapQwenContext } : {}) },
    }, slug);
    if (modified) {
      current.modelName = synapQwenName;
      current.notes = synapQwenNote + ' ' + current.notes;
    }
    // Each model has one offer. A route change must update the same database row.
    variants.push({ ...current, variantKey: 'default' });
  }
  // Unavailable models still count towards feed coverage even when rates are absent.
  if (seen.size < 6) throw new Error('Incomplete Synap402 catalog');
  return { ...catalog('synap402', variants, 0), unavailableModelSlugs, warnings };
}
