import type { Sql } from 'postgres';
import { LIQUID_D1_3_CATALOG, LIQUID_D1_VERIFIED } from '../../src/lib/liquid-d1-3-2026-12-15';
import { verticalModelDescription } from './catalog-audit-vertical';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

const VERIFIED = new Date(`${LIQUID_D1_VERIFIED}T00:00:00Z`);
const TABLES = ['providers', 'models', 'model_offical', 'api_channel_prices'] as const;
type Table = typeof TABLES[number];
type Row = Record<string, unknown> & { id: number; is_available?: boolean; availability_locked?: boolean };

/** Manual only. Caller owns transaction; default validates all operations with SELECTs only. */
export async function seedLiquidD13(tx: Sql, apply = false) {
  const rows = {} as Record<Table, Row[]>;
  for (const table of TABLES) rows[table] = await tx<Row[]>`SELECT * FROM ${tx(table)}`;
  const one = (matches: Row[], label: string, required = false) => {
    if (matches.length > 1 || (required && !matches.length)) throw new Error(`Missing or ambiguous ${label}`);
    return matches[0] ?? null;
  };
  const owner = one(rows.providers.filter(row => row.slug === 'liquid'), 'providers/liquid', true)!;
  if (!['official', 'producer'].includes(String(owner.type))) throw new Error('Wrong provider type/liquid');
  const pending: { table: Table; old: Row | null; values: Record<string, unknown>; id: number; target: string; changes: ReturnType<typeof seedChanges> }[] = [];
  let previewId = -1;
  const save = (table: Table, matches: Row[], values: Record<string, unknown>, target: string): Row => {
    const old = one(matches, `${table}/${target}`);
    if (old?.last_verified && new Date(String(old.last_verified)).getTime() > VERIFIED.getTime()) throw new Error(`Newer evidence/${target}`);
    const changes = seedChanges(old, values);
    if (!Object.keys(changes).length) return old!;
    const id = old?.id ?? previewId--;
    pending.push({ table, old, values, id, target, changes });
    return { ...old, ...values, id };
  };
  for (const item of LIQUID_D1_3_CATALOG) {
    const old = one(rows.models.filter(row => row.slug === item.slug), `models/${item.slug}`);
    if (old?.provider_ids && !(old.provider_ids as number[]).includes(owner.id)) throw new Error(`Wrong model ownership/${item.slug}`);
    const model = save('models', old ? [old] : [], {
      // Match existing Liquid decision rows so /models sitemap eligibility is retained.
      slug: item.slug, name: item.name, type: 'llm', model_category: 'decision', open_source: false,
      provider_ids: [...new Set([...((old?.provider_ids as number[] | undefined) ?? []), owner.id])],
      input_type: item.inputModalities, input_modalities: item.inputModalities,
      output_type: item.outputModalities, output_modalities: item.outputModalities,
      context_window: item.contextWindow, capabilities: item.capabilities, pricing_unit: item.pricingUnit,
      description: verticalModelDescription(item), offical_link: item.url,
    }, item.slug!);
    const official = rows.model_offical.filter(row => row.model_id === model.id);
    if (official.some(row => row.producer_id !== owner.id)) throw new Error(`Wrong official producer/${item.slug}`);
    save('model_offical', official, { model_id: model.id, producer_id: owner.id }, item.slug!);
    const matches = rows.api_channel_prices.filter(row => row.model_id === model.id && row.provider_id === owner.id);
    const current = one(matches, `channel/${item.slug}/liquid`);
    if (current && (current.currency !== 'USD' || current.price_unit !== 'per_1m_tokens')) throw new Error(`Wrong channel currency/unit/${item.slug}`);
    save('api_channel_prices', matches, retainLockedUnavailable({
      model_id: model.id, provider_id: owner.id,
      input_price_per_1m: item.inputPricePer1M, output_price_per_1m: 0,
      currency: 'USD', price_unit: 'per_1m_tokens', is_available: true, last_verified: VERIFIED,
      notes: item.notes,
    }, current), `${item.slug}/liquid`);
  }
  // Resolve inserted foreign keys only after every operation has passed validation.
  if (apply) {
    const ids = new Map<number, number>();
    for (const op of pending) {
      const payload = { ...op.values };
      if (typeof payload.model_id === 'number' && payload.model_id < 0) {
        const id = ids.get(payload.model_id);
        if (!id) throw new Error('Unresolved planned identity');
        payload.model_id = id;
      }
      if (op.table !== 'model_offical') payload.updated_at = new Date();
      if (op.old) await tx`UPDATE ${tx(op.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${op.old.id}`;
      else {
        const [inserted] = await tx<Row[]>`INSERT INTO ${tx(op.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
        ids.set(op.id, inserted.id);
      }
    }
  }
  return pending.map(({ table, target, changes }) => ({ table, target, changes }));
}
