/**
 * Exact-slug shutdown catalog, extended from audit A2 #1 (2026-10-15).
 * Verified 2026-10-14, re-checked 2026-10-29 and 2026-11-06: https://platform.openai.com/docs/deprecations
 * Fine-tunes follow their base; we do not invent fine-tune catalog rows.
 */
export const OPENAI_DEPRECATION_SOURCE = 'https://platform.openai.com/docs/deprecations';

export interface Shutdown {
  ids: readonly string[];
  announcedOn?: string;
  shutdownDate: string;
  replacementModel?: string;
  /** Informational only. Never use this to choose an update target. */
  snapshotFamily?: string;
}

const batchA = { announcedOn: '2026-10-14', shutdownDate: '2027-01-14', replacementModel: 'gpt-6-luna' };
const batchB = { announcedOn: '2026-04-22', shutdownDate: '2026-10-23' };
const batchC = { announcedOn: '2026-06-11', shutdownDate: '2026-12-11' };

export const OPENAI_SHUTDOWNS: readonly Shutdown[] = [
  { ...batchA, ids: ['gpt-4o-2024-08-06', 'gpt-4o-2024-11-20'], snapshotFamily: 'gpt-4o' },
  { ...batchA, ids: ['gpt-4o-mini-2024-07-18'], snapshotFamily: 'gpt-4o-mini' },
  { ...batchA, ids: ['gpt-4.1-2025-04-14'], snapshotFamily: 'gpt-4.1' },
  { ...batchA, ids: ['gpt-4.1-mini-2025-04-14'], snapshotFamily: 'gpt-4.1-mini' },
  { ...batchB, ids: ['gpt-3.5-turbo-0125', 'gpt-3.5-turbo', 'gpt-3.5-turbo-completions'], replacementModel: 'gpt-5.6-terra' },
  { ...batchB, ids: ['gpt-4-0613', 'gpt-4', 'gpt-4-0613-completions', 'gpt-4-completions'], replacementModel: 'gpt-5.6-sol' },
  { ...batchB, ids: ['gpt-4-1106-preview'], replacementModel: 'gpt-5.6-sol' },
  { ...batchB, ids: ['gpt-4-turbo', 'gpt-4-turbo-2024-04-09', 'gpt-4-turbo-completions'], replacementModel: 'gpt-5.6-sol' },
  { ...batchB, ids: ['gpt-4.1-nano', 'gpt-4.1-nano-2025-04-14'], replacementModel: 'gpt-5.6-luna' },
  { ...batchB, ids: ['gpt-4o-2024-05-13'], snapshotFamily: 'gpt-4o', replacementModel: 'gpt-5.6-sol' },
  { ...batchB, ids: ['gpt-image-1'], replacementModel: 'gpt-image-2.5-sunburst or gpt-image-2.5-flare' },
  { ...batchB, ids: ['o1-2024-12-17', 'o1'], replacementModel: 'gpt-5.6-sol' },
  { ...batchB, ids: ['o1-pro-2025-03-19', 'o1-pro'], replacementModel: 'gpt-5.6-sol (reasoning.mode: pro)' },
  { ...batchB, ids: ['o3-mini-2025-01-31', 'o3-mini'], replacementModel: 'gpt-5.6-sol' },
  { ...batchB, ids: ['o4-mini-2025-04-16', 'o4-mini'], replacementModel: 'gpt-5.6-terra' },
  // Audit explicitly includes these aliases / production slugs. Do not normalize.
  { shutdownDate: '2026-07-23', ids: ['gpt-5-codex', 'gpt-5.1-codex', 'gpt-5.1-codex-max', 'gpt-5.2-codex'] },
  { shutdownDate: '2026-07-23', ids: ['gpt-5.1-codex-mini'], replacementModel: 'gpt-5.6-terra' },
  // Production slugs use an openai- prefix and hyphenated 3-5. Official aliases
  // are gpt-3.5-turbo and gpt-4 (2026-10-23). The batch row is that same alias's
  // batch SKU; the deprecations table does not list a separate -batch id.
  { ...batchB, ids: ['openai-gpt-3-5-turbo', 'openai-gpt-3-5-turbo-batch'], replacementModel: 'gpt-5.6-terra' },
  { ...batchB, ids: ['openai-gpt-4'], replacementModel: 'gpt-5.6-sol' },
  // 2026-10-20: -high is o4-mini at reasoning effort high, -batch is o4-mini's
  // Batch API SKU. Neither is a separate model id; both stop with o4-mini
  // (o4-mini-2025-04-16 | o4-mini, 2026-10-23). Same rule as the -batch row above.
  { ...batchB, ids: ['openai-o4-mini-high', 'openai-o4-mini-batch'], replacementModel: 'gpt-5.6-terra' },
  { shutdownDate: '2026-10-23', ids: ['openai-o1-pro', 'openai-o4-mini', 'o4-mini-high', 'openai-gpt-4-turbo', 'openai-gpt-4-1-nano-batch', 'openai-gpt-4o-batch'] },
  // 2026-12-01: reviewed listed replacements; shutdown dates are unchanged.
  { shutdownDate: '2026-12-11', ids: ['openai-o3'], replacementModel: 'gpt-6.2-sol' },
  { shutdownDate: '2026-12-11', ids: ['openai-o3-pro'], replacementModel: 'gpt-6.2-sol (reasoning.mode: pro) in the Responses API' },
  { shutdownDate: '2026-12-01', ids: ['gpt-image-1.5', 'gpt-image-1.5-mini'], replacementModel: 'gpt-image-2.6-sunburst or gpt-image-2.6-flare' },
  { shutdownDate: '2026-12-01', ids: ['gpt-image-1-mini'], replacementModel: 'gpt-image-2.6-sunburst or gpt-image-2.6-flare' },
  { ...batchA, ids: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini'] },
  { announcedOn: '2026-10-01', shutdownDate: '2027-04-01', ids: ['gpt-5.1', 'gpt-5.3-codex'], replacementModel: 'gpt-6.2-sol' },
  { shutdownDate: '2027-04-01', ids: ['gpt-5.4-nano'] },
  // 2026-11-06 (Intel P0-1): announced 2026-10-01, removed 2027-01-06. Prices unchanged.
  { announcedOn: '2026-10-01', shutdownDate: '2027-01-06', ids: ['tts-1', 'tts-1-hd'], replacementModel: 'gpt-realtime-2.1-mini' },
  // 2026-11-06 (Intel P0-2): notified 2026-08-26, removed 2027-02-26. Prices unchanged.
  { announcedOn: '2026-08-26', shutdownDate: '2027-02-26', ids: ['gpt-4o-transcribe', 'gpt-4o-mini-transcribe'], replacementModel: 'gpt-live-transcribe or gpt-transcribe' },
  // 2026-10-29 (Intel P0-1): the 2026-06-11 table lists each row as
  // "alias | snapshot", e.g. "gpt-5 | gpt-5-2025-08-07", so the undated aliases
  // are covered too (the 2026-10-19 note that only snapshots were listed was a
  // misread). Re-checked live 2026-10-29: all four shut down 2026-12-11.
  // The -batch slugs are each alias's Batch API SKU (same rule as the
  // openai-gpt-3-5-turbo-batch row above).
  // Listed GPT-5 / GPT-5 Pro replacements re-checked 2026-12-01; mini/nano unchanged.
  { ...batchC, ids: ['gpt-5', 'openai-gpt-5-batch'], replacementModel: 'gpt-6.2-sol' },
  { ...batchC, ids: ['gpt-5-mini', 'openai-gpt-5-mini-batch'], replacementModel: 'gpt-5.6-terra' },
  { ...batchC, ids: ['gpt-5-nano', 'openai-gpt-5-nano-batch'], replacementModel: 'gpt-5.6-luna' },
  { ...batchC, ids: ['gpt-5-pro', 'openai-gpt-5-pro-batch'], replacementModel: 'gpt-6.2-sol (reasoning.mode: pro) in the Responses API' },
  // 2026-10-29 (Intel P2-6/P2-7): production -batch / openai- slugs of
  // gpt-4o-mini and gpt-4.1-mini follow their base (2026-10-14 table, 2027-01-14).
  { ...batchA, ids: ['openai-gpt-4o-mini-batch', 'openai-gpt-4-1-mini', 'openai-gpt-4-1-mini-batch'] },
  // gpt-5.1-codex-mini has its own 2026-07-23 row above.

];

export interface ShutdownModelRow {
  id: number;
  slug: string;
  shutdown_date: string | null;
  deprecated_at?: string | null;
  replacement_model: string | null;
  deprecation_source_url: string | null;
}

export function planOpenAIShutdowns(rows: readonly ShutdownModelRow[], shutdowns: readonly Shutdown[] = OPENAI_SHUTDOWNS) {
  const bySlug = new Map<string, ShutdownModelRow>();
  for (const row of rows) {
    if (bySlug.has(row.slug)) throw new Error(`Ambiguous model slug: ${row.slug}; nothing written.`);
    bySlug.set(row.slug, row);
  }
  const desiredDates = new Map<number, string>();
  const updates = new Map<number, { id: number; slug: string; from: Omit<ShutdownModelRow, 'id' | 'slug'>; to: Omit<ShutdownModelRow, 'id' | 'slug'> }>();
  const matches = shutdowns.flatMap(shutdown => shutdown.ids.map(apiId => {
    // Never call normalizeSlug, resolve a redirect, or match a display name here.
    const exact = bySlug.get(apiId);
    const row = exact;
    if (!row) {
      if (!shutdown.snapshotFamily) return { apiId, slug: null, status: 'not-present', reason: 'No exact model slug.' };
      // Deterministic: a dated snapshot never writes to its family row. Report whether the
      // family row is itself scheduled for the same date (covered) or not (not cataloged).
      const familyDates = shutdowns.filter(s => s.ids.includes(shutdown.snapshotFamily!)).map(s => s.shutdownDate);
      const covered = bySlug.has(shutdown.snapshotFamily) && familyDates.includes(shutdown.shutdownDate);
      return {
        apiId, slug: null, status: covered ? 'covered-by-family' : 'snapshot-not-cataloged',
        reason: covered
          ? `Snapshot not cataloged; family row ${shutdown.snapshotFamily} carries the same ${shutdown.shutdownDate} shutdown.`
          : `Snapshot not cataloged; family row ${shutdown.snapshotFamily} is not updated (different or no shutdown date).`,
      };
    }
    const previousDate = desiredDates.get(row.id);
    if (previousDate && previousDate !== shutdown.shutdownDate) throw new Error(`Conflicting shutdown dates for ${row.slug}; nothing written.`);
    desiredDates.set(row.id, shutdown.shutdownDate);
    const from = { shutdown_date: row.shutdown_date, replacement_model: row.replacement_model, deprecation_source_url: row.deprecation_source_url, deprecated_at: row.deprecated_at ?? null };
    const to = { shutdown_date: shutdown.shutdownDate, replacement_model: shutdown.replacementModel ?? row.replacement_model, deprecation_source_url: OPENAI_DEPRECATION_SOURCE, deprecated_at: shutdown.announcedOn ?? row.deprecated_at ?? null };
    if (Object.keys(to).some(key => from[key as keyof typeof to] !== to[key as keyof typeof to])) {
      const previous = updates.get(row.id);
      if (previous && JSON.stringify(previous.to) !== JSON.stringify(to)) throw new Error(`Conflicting shutdowns for ${row.slug}; nothing written.`);
      updates.set(row.id, { id: row.id, slug: row.slug, from, to });
    }
    return { apiId, slug: row.slug, status: 'exact', reason: null };
  }));
  return { matches, updates: [...updates.values()] };
}

export interface ShutdownSeedOptions {
  mode: 'apply' | 'dry-run';
  /** Null means the whole catalog. An unknown slug throws before any write. */
  slugs: Set<string> | null;
}

/** Keep only the requested exact slugs. A multi-id row is narrowed, not applied to its siblings. */
export function selectShutdowns(shutdowns: readonly Shutdown[], slugs: Set<string> | null): Shutdown[] {
  if (!slugs) return shutdowns.map(item => ({ ...item, ids: [...item.ids] }));
  const known = new Set(shutdowns.flatMap(item => item.ids));
  const unknown = [...slugs].filter(slug => !known.has(slug));
  if (unknown.length) throw new Error(`Unknown or non-seedable --slug: ${unknown.join(', ')}`);
  return shutdowns.flatMap(item => {
    const ids = item.ids.filter(id => slugs.has(id));
    return ids.length ? [{ ...item, ids }] : [];
  });
}

export function shutdownSeedMode(args: readonly string[]): ShutdownSeedOptions {
  const slugs: string[] = [];
  const flags: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--slug') {
      const value = args[i + 1];
      if (!value || value.startsWith('--')) throw new Error('Usage: seed-openai-shutdowns.ts [--dry-run | --apply] [--slug a,b]');
      slugs.push(...value.split(','));
      i++;
    } else if (arg.startsWith('--slug=')) slugs.push(...arg.slice('--slug='.length).split(','));
    else flags.push(arg);
  }
  if (flags.some(arg => !['--apply', '--dry-run'].includes(arg)) || (flags.includes('--apply') && flags.includes('--dry-run'))) {
    throw new Error('Usage: seed-openai-shutdowns.ts [--dry-run | --apply] [--slug a,b]');
  }
  const cleaned = [...new Set(slugs.map(slug => slug.trim()).filter(Boolean))];
  return { mode: flags.includes('--apply') ? 'apply' : 'dry-run', slugs: cleaned.length ? new Set(cleaned) : null };
}
