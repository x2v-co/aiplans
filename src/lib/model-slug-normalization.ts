import { isGluedModelSlug } from './glued-model-slug';
import { LEGACY_MODEL_SLUGS } from './legacy-slug-redirects';
import { modelCanonicalSlug } from './seo-index-policy';

/** Known vendor prefixes sorted longest-first so compound prefixes strip cleanly. */
const VENDOR_PREFIXES = [
  'bytedance-seed-',
  'google-gemini-',
  'moonshotai-',
  'cloudflare-',
  'anthropic-',
  'deepseek-',
  'minimax-',
  'mistral-',
  'stepfun-',
  'openai-',
  'google-',
  'qwen-',
  'z-ai-',
  'x-ai-',
  'meta-',
] as const;

/** Unambiguous model-family prefixes -> vendor prefixes used in catalog rows. */
const FAMILY_VENDOR_PREFIXES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['claude-', ['anthropic-']],
  ['gpt-', ['openai-']],
  ['o1-', ['openai-']],
  ['o3-', ['openai-']],
  ['o4-', ['openai-']],
  ['gemini-', ['google-gemini-', 'google-']],
  ['deepseek-', ['deepseek-']],
  ['qwen', ['qwen-']],
  ['glm-', ['z-ai-']],
  ['kimi-', ['moonshotai-']],
  ['minimax-', ['minimax-']],
  ['grok-', ['x-ai-']],
  ['mistral-', ['mistral-']],
  ['mixtral-', ['mistral-']],
  ['step-', ['stepfun-']],
];

function addVersionVariants(target: Set<string>, slug: string): void {
  target.add(slug);
  target.add(slug.replace(/(?<=\d)-(?=\d)/g, '.'));
  target.add(slug.replace(/(?<=\d)\.(?=\d)/g, '-'));
}

function stripVendorPrefix(slug: string): string {
  for (const prefix of VENDOR_PREFIXES) {
    if (slug.startsWith(prefix) && slug.length > prefix.length) {
      return slug.slice(prefix.length);
    }
  }
  return slug;
}

/**
 * Generate a small deterministic set of equivalent slug spellings for an
 * unknown model URL (case folding, vendor-prefix strip/add, and numeric
 * version `-` <-> `.` normalization). Never guesses across generations or
 * glued multi-entity slugs.
 */
export function buildNormalizedModelSlugCandidates(rawSlug: string): string[] {
  if (!rawSlug || rawSlug.length > 160 || rawSlug.startsWith('~') || /[\s/]/.test(rawSlug)) {
    return [];
  }
  const lower = rawSlug.toLowerCase();
  if (isGluedModelSlug(rawSlug) || isGluedModelSlug(lower)) {
    return [];
  }

  const candidates = new Set<string>();
  addVersionVariants(candidates, lower);

  const bare = stripVendorPrefix(lower);
  if (bare !== lower) {
    addVersionVariants(candidates, bare);
  }

  for (const [familyPrefix, vendorPrefixes] of FAMILY_VENDOR_PREFIXES) {
    if (bare.startsWith(familyPrefix)) {
      for (const vendorPrefix of vendorPrefixes) {
        addVersionVariants(candidates, `${vendorPrefix}${bare}`);
      }
      break;
    }
  }

  candidates.delete(rawSlug);
  return [...candidates];
}

/**
 * Resolve DB-matched candidate slugs to a single 1-hop canonical destination.
 * Returns null if zero or multiple distinct canonical models match (fail closed
 * to 404 rather than risking a wrong-entity redirect).
 */
export function pickUniqueCanonicalSlug(oldSlug: string, matchedSlugs: readonly string[]): string | null {
  const destinations = new Set<string>();
  for (const matched of matchedSlugs) {
    if (!matched || matched.startsWith('~') || isGluedModelSlug(matched)) continue;
    const canonical = modelCanonicalSlug(matched);
    if (!canonical || canonical === oldSlug || canonical.startsWith('~')) continue;
    if (Object.hasOwn(LEGACY_MODEL_SLUGS, canonical)) continue;
    destinations.add(canonical);
  }
  if (destinations.size !== 1) return null;
  return destinations.values().next().value ?? null;
}
