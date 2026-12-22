import { sql, TEXT_ARRAY } from '@/lib/db';
import {
  buildNormalizedModelSlugCandidates,
  pickUniqueCanonicalSlug,
} from '@/lib/model-slug-normalization';
import { modelCanonicalSlug } from '@/lib/seo-index-policy';

/**
 * Old model slug -> current slug, via model_slug_redirects (keyed by model id
 * so a later rename still lands on the live slug), followed by deterministic
 * vendor-prefix / dot-hyphen normalization when it uniquely matches a live
 * canonical model. Returns null when there is no unique redirect, it points at
 * itself, or the table is not migrated yet.
 */
export async function findModelSlugRedirect(oldSlug: string): Promise<string | null> {
  try {
    const rows = await sql<Array<{ slug: string }>>`
      SELECT m.slug FROM model_slug_redirects r
      JOIN models m ON m.id = r.model_id
      WHERE r.old_slug = ${oldSlug} AND m.slug <> ${oldSlug}
      LIMIT 1
    `;
    const explicit = rows[0]?.slug;
    if (explicit && !explicit.startsWith('~')) {
      const canonical = modelCanonicalSlug(explicit);
      if (canonical && canonical !== oldSlug && !canonical.startsWith('~')) {
        return canonical;
      }
    }
  } catch {
    // Table may not be migrated in minimal environments; fall through to normalization.
  }

  const candidates = buildNormalizedModelSlugCandidates(oldSlug);
  if (candidates.length === 0) return null;

  try {
    const matched = await sql<Array<{ slug: string }>>`
      SELECT slug FROM models
      WHERE slug = ANY(${sql.array(candidates, TEXT_ARRAY)})
        AND slug <> ${oldSlug}
        AND slug NOT LIKE '~%'
      LIMIT 5
    `;
    return pickUniqueCanonicalSlug(oldSlug, matched.map((row) => row.slug));
  } catch {
    return null;
  }
}
