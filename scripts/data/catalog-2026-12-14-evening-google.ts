import { AI_VERTICAL_CATALOG } from '../../src/lib/ai-vertical-catalog';
import { verticalModelDescription } from './catalog-audit-vertical';
import type { Sql } from 'postgres';
import { SEED_MODELS, SEED_PROVIDERS } from '../../src/lib/evening-google-2026-12-14';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

const VERIFIED = new Date('2026-12-14T12:00:00Z');
const TABLES = ['providers', 'models', 'model_offical', 'api_channel_prices', 'usage_prices'] as const;
type Table = typeof TABLES[number];
type Row = Record<string, unknown> & { id: number; is_available?: boolean; availability_locked?: boolean };

/** Manual only. Caller owns transaction; default validates all operations with SELECTs only. */
export async function seedEvening(tx: Sql, apply = false) {
  const rows = {} as Record<Table, Row[]>;
  for (const table of TABLES) rows[table] = await tx<Row[]>`SELECT * FROM ${tx(table)}`;
  const pending: { table: Table; old: Row | null; values: Record<string, unknown>; id: number; target: string; changes: ReturnType<typeof seedChanges> }[] = [];
  let previewId = -1;
  const one = (matches: Row[], label: string, required = false) => {
    if (matches.length > 1 || (required && !matches.length)) throw new Error(`Missing or ambiguous ${label}`);
    return matches[0] ?? null;
  };
  const save = (table: Table, matches: Row[], values: Record<string, unknown>, target: string): Row => {
    const old = one(matches, `${table}/${target}`);
    if (old?.last_verified && new Date(String(old.last_verified)).getTime() > VERIFIED.getTime()) throw new Error(`Newer evidence/${target}`);
    const changes = seedChanges(old, values);
    if (!Object.keys(changes).length) return old!;
    const id = old?.id ?? previewId--;
    pending.push({ table, old, values, id, target, changes });
    return { ...old, ...values, id };
  };
  const owners = new Map<string, Row>();
  for (const p of SEED_PROVIDERS) {
    const old = one(rows.providers.filter(row => row.slug === p.slug), `provider/${p.slug}`, !p.create);
    if (old && !['official', 'producer', 'cloud'].includes(String(old.type))) throw new Error(`Wrong provider type/${p.slug}`);
    owners.set(p.slug, old ?? save('providers', [], {
      slug: p.slug, name: p.name, type: 'official', website: p.website,
      pricing_url: p.url, api_docs_url: p.url, currency: 'USD',
      region: 'global', access_from_china: null,
      description: p.description,
    }, p.slug));
  }
  for (const spec of SEED_MODELS) {
    const owner = owners.get(spec.owner)!;
    const old = one(rows.models.filter(row => row.slug === spec.slug), `model/${spec.slug}`, spec.existing);
    if (old?.provider_ids && !(old.provider_ids as number[]).includes(owner.id)) throw new Error(`Wrong model ownership/${spec.slug}`);
    const m = save('models', old ? [old] : [], {
      slug: spec.slug, name: old?.name ?? spec.name, type: old?.type ?? (spec.category === 'text' ? 'llm' : 'multimodal'),
      model_category: spec.category, pricing_unit: spec.unit,
      provider_ids: [...new Set([...((old?.provider_ids as number[] | undefined) ?? []), owner.id])],
      input_type: spec.input, input_modalities: spec.input, output_type: spec.output, output_modalities: spec.output,
      description: spec.description, offical_link: spec.url,
      ...(spec.context == null ? {} : { context_window: spec.context }),
    }, spec.slug);
    const official = rows.model_offical.filter(row => row.model_id === m.id);
    if (official.some(row => row.producer_id !== owner.id)) throw new Error(`Wrong official producer/${spec.slug}`);
    save('model_offical', official, { model_id: m.id, producer_id: owner.id }, spec.slug);
    for (const c of spec.channels ?? []) {
      const provider = owners.get(c.owner)!;
      const matches = rows.api_channel_prices.filter(row => row.model_id === m.id && row.provider_id === provider.id);
      const current = one(matches, `channel/${spec.slug}/${c.owner}`);
      if (current && (current.currency !== c.currency || current.price_unit !== 'per_1m_tokens')) throw new Error(`Wrong channel currency/unit/${spec.slug}`);
      save('api_channel_prices', matches, retainLockedUnavailable({
        model_id: m.id, provider_id: provider.id, input_price_per_1m: c.input, output_price_per_1m: c.output,
        ...(c.cache == null ? {} : { cached_input_price_per_1m: c.cache }),
        currency: c.currency, price_unit: 'per_1m_tokens', is_available: true, last_verified: VERIFIED,
        notes: `${c.note ?? ''} ${spec.description} Source: ${c.source}`,
      }, current), `${spec.slug}/${c.owner}`);
    }
    for (const r of spec.rates ?? []) {
      const matches = rows.usage_prices.filter(row => row.model_id === m.id && row.provider_id === owner.id && row.plan_id == null && row.price_kind === r.kind && row.currency === r.currency);
      if (matches.some(row => row.unit !== r.unit)) throw new Error(`Wrong usage unit/${spec.slug}/${r.kind}`);
      const current = one(matches, `usage/${spec.slug}/${r.kind}/${r.currency}`);
      save('usage_prices', matches, retainLockedUnavailable({
        model_id: m.id, provider_id: owner.id, plan_id: null, price_kind: r.kind, unit: r.unit,
        price: r.price, currency: r.currency, source_url: r.source, last_verified: VERIFIED, is_available: current?.is_available !== false,
        constraints_json: { ...r, note: spec.description },
      }, current), `${spec.slug}/${r.kind}/${r.currency}`);
    }
  }
  for (const slug of ['gemini-omni-1-1-flash', 'gemini-omni-1-2-flash']) {
    const item = AI_VERTICAL_CATALOG.find(i => i.slug === slug)!;
    const old = one(rows.models.filter(row => row.slug === slug), `model/${slug}`);
    if (old) save('models', [old], { description: verticalModelDescription(item) }, slug);
  }
  // Resolve inserted foreign keys only after every operation has passed validation.
  if (apply) {
    const ids = new Map<number, number>();
    for (const op of pending) {
      const payload = { ...op.values };
      for (const key of ['model_id', 'provider_id', 'producer_id']) if (typeof payload[key] === 'number' && Number(payload[key]) < 0) {
        const id = ids.get(Number(payload[key]));
        if (!id) throw new Error('Unresolved planned identity');
        payload[key] = id;
      }
      if (Array.isArray(payload.provider_ids)) payload.provider_ids = payload.provider_ids.map((id: number) => id < 0 ? ids.get(id)! : id);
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
