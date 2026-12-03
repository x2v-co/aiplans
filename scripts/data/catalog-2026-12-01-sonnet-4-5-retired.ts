import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';
import { SONNET_45_SHUTDOWN, SONNET_45_VERIFIED, withSonnetNote } from './catalog-p1-2026-10-19';

export const VERIFIED_AT = new Date(`${SONNET_45_VERIFIED}T00:00:00Z`);
export const SEED_TABLES = ['models', 'api_channel_prices'] as const;
/** Production-shaped fixture expectation, NOT a measured production dry-run:
 * both catalog slugs exist, each with one existing Anthropic official channel.
 * Actual counts depend on which alias/channel rows exist. No rows are created. */
export const PRODUCTION_SHAPED_DRY_RUN = {
  models: { insert: 0, update: 2 },
  api_channel_prices: { insert: 0, update: 2 },
} as const;

export function sonnet45RetiredSeedOptions(args: string[]) {
  if (args.some(arg => !['--apply', '--dry-run', '--db'].includes(arg)) ||
      (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error('Usage: seed-catalog-2026-12-01-sonnet-4-5-retired.ts [--dry-run | --apply] [--db]');
  }
  return { apply: args.includes('--apply'), db: args.includes('--db') || args.includes('--apply') };
}

type Row = Record<string, unknown> & { id: number };
type Table = typeof SEED_TABLES[number];
export interface Step { table: Table; target: string; action: 'update'; changes: ReturnType<typeof seedChanges> }

function day(value: unknown): string | null {
  if (value == null) return null;
  return (value instanceof Date ? value.toISOString() : String(value)).slice(0, 10);
}

/** Manual UPDATE-only seed. Caller owns the serializable transaction.
 * The canonical model is required; a missing legacy alias or channel is skipped.
 * Only Anthropic official channel evidence is updated. Partner availability,
 * prices, variants and every other model are untouched. Validate before writing. */
export async function seedSonnet45Retired(tx: Sql, apply = false): Promise<Step[]> {
  const providers = await tx<Row[]>`SELECT * FROM providers WHERE slug = ${'anthropic'}`;
  if (providers.length !== 1 || !['official', 'producer'].includes(String(providers[0].type))) {
    throw new Error('Ambiguous or unexpected providers/anthropic; nothing written.');
  }
  const models = await tx<Row[]>`SELECT * FROM models WHERE slug IN ${tx([...SONNET_45_SHUTDOWN.slugs])}`;
  const steps: Step[] = [];
  const pending: { table: Table; id: number; values: Record<string, unknown> }[] = [];
  const save = (table: Table, row: Row, values: Record<string, unknown>, target: string) => {
    const changes = seedChanges(row, values);
    if (!Object.keys(changes).length) return;
    steps.push({ table, target, action: 'update', changes });
    pending.push({ table, id: row.id, values: Object.fromEntries(Object.keys(changes).map(key => [key, values[key]])) });
  };
  for (const slug of SONNET_45_SHUTDOWN.slugs) {
    const matches = models.filter(row => row.slug === slug);
    if (matches.length > 1 || (slug === SONNET_45_SHUTDOWN.slugs[0] && !matches.length)) {
      throw new Error(`Ambiguous or missing models/${slug}; nothing written.`);
    }
    if (!matches.length) continue;
    const model = matches[0];
    save('models', { ...model, shutdown_date: day(model.shutdown_date), deprecated_at: day(model.deprecated_at) }, {
      shutdown_date: SONNET_45_SHUTDOWN.shutdown_date,
      deprecated_at: SONNET_45_SHUTDOWN.deprecated_at,
      replacement_model: SONNET_45_SHUTDOWN.replacement_model,
      deprecation_source_url: SONNET_45_SHUTDOWN.deprecation_source_url,
      description: withSonnetNote(model.description as string | null),
    }, slug);
    const channels = await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${model.id} AND provider_id = ${providers[0].id}`;
    if (channels.length > 1) throw new Error(`Ambiguous anthropic/${slug} channel; nothing written.`);
    if (channels.length) {
      const channel = channels[0];
      save('api_channel_prices', channel, {
        notes: withSonnetNote(channel.notes as string | null),
        // Keep later verification timestamps on a rerun.
        last_verified: channel.last_verified && new Date(String(channel.last_verified)) > VERIFIED_AT
          ? channel.last_verified : VERIFIED_AT,
      }, `anthropic/${slug}`);
    }
  }
  if (apply) for (const operation of pending) {
    await tx`UPDATE ${tx(operation.table)} SET ${tx(operation.values, ...Object.keys(operation.values))} WHERE id = ${operation.id}`;
  }
  return steps;
}

export function seedStepCounts(steps: Step[]) {
  return Object.fromEntries(SEED_TABLES.map(table => [table, {
    insert: 0, update: steps.filter(step => step.table === table).length,
  }]));
}
