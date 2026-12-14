import type { Sql } from 'postgres';
import { QWEN_AUDIO_CATALOG as item, QWEN_AUDIO_REGIONS, QWEN_AUDIO_SLUG } from '../../src/lib/qwen-audio-2026-12-14';
import { seedChanges } from './gemini-4-argon';
import { verticalModelDescription } from './catalog-audit-vertical';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

const VERIFIED_AT = new Date('2026-12-14T00:00:00Z');
type Row = Record<string, unknown> & { id: number; is_available?: boolean; availability_locked?: boolean };
export const TABLES = ['providers', 'models', 'model_offical', 'plans', 'model_plan_mapping', 'usage_prices'] as const;
type Table = typeof TABLES[number];

/** Manual only; caller owns the transaction. Default SELECT-only, no .env or DB client imports. */
export async function seedQwenAudio(tx: Sql, apply = false) {
  const rows = {} as Record<Table, Row[]>;
  for (const table of TABLES) rows[table] = await tx<Row[]>`SELECT * FROM ${tx(table)}`;
  const one = (matches: Row[], label: string, required = false) => {
    if (matches.length > 1 || (required && !matches.length)) throw new Error(`Missing or ambiguous ${label}; transaction aborted.`);
    return matches[0] ?? null;
  };
  const owner = one(rows.providers.filter(row => row.slug === 'qwen'), 'providers/qwen', true)!;
  if (!['official', 'producer', 'cloud'].includes(String(owner.type))) throw new Error('Unexpected qwen provider type');
  const pending: { table: Table; existing: Row | null; values: Record<string, unknown>; id: number; target: string; changes: ReturnType<typeof seedChanges> }[] = [];
  let previewId = -1;
  const save = (table: Table, matches: Row[], values: Record<string, unknown>, target: string): Row => {
    const existing = one(matches, `${table}/${target}`);
    if (existing?.last_verified && new Date(String(existing.last_verified)).getTime() > VERIFIED_AT.getTime()) throw new Error(`Newer evidence/${target}; transaction aborted.`);
    const changes = seedChanges(existing, values);
    if (!Object.keys(changes).length) return existing!;
    const id = existing?.id ?? previewId--;
    pending.push({ table, existing, values, id, target, changes });
    return { ...existing, ...values, id };
  };
  const old = one(rows.models.filter(row => row.slug === QWEN_AUDIO_SLUG), `models/${QWEN_AUDIO_SLUG}`);
  if (old?.provider_ids && !(old.provider_ids as number[]).includes(owner.id)) throw new Error('Wrong model ownership');
  const model = save('models', old ? [old] : [], {
    slug: QWEN_AUDIO_SLUG, name: item.name, type: old?.type ?? 'multimodal', model_category: 'speech',
    provider_ids: [...new Set([...((old?.provider_ids as number[] | undefined) ?? []), owner.id])],
    input_type: item.inputModalities, output_type: item.outputModalities,
    input_modalities: item.inputModalities, output_modalities: item.outputModalities,
    capabilities: item.capabilities, pricing_unit: 'per_1m_tokens', offical_link: item.url,
    description: verticalModelDescription(item),
  }, QWEN_AUDIO_SLUG);
  const official = rows.model_offical.filter(row => row.model_id === model.id);
  if (official.some(row => row.producer_id !== owner.id)) throw new Error('Wrong official producer');
  save('model_offical', official, { model_id: model.id, producer_id: owner.id }, QWEN_AUDIO_SLUG);
  for (const region of QWEN_AUDIO_REGIONS) {
    const planSlug = region.key === 'singapore' ? `${QWEN_AUDIO_SLUG}-official-pricing` : `${QWEN_AUDIO_SLUG}-${region.key}-official-pricing`;
    const oldPlan = one(rows.plans.filter(row => row.slug === planSlug), planSlug);
    if (oldPlan && (oldPlan.provider_id !== owner.id || oldPlan.currency !== region.currency)) throw new Error(`Wrong plan ownership/currency/${planSlug}`);
    const plan = save('plans', oldPlan ? [oldPlan] : [], {
      slug: planSlug, name: `${item.name} — ${region.label}`, provider_id: owner.id, product_id: owner.id,
      pricing_model: 'official_reference', price: null, annual_price: null, currency: region.currency,
      price_unit: 'per_1m_tokens', tier: 'official', is_official: true, source: 'manual',
      plan_kind: 'creative', plan_category: 'creative', region: region.key === 'singapore' ? 'singapore' : 'china',
      included_usage_amount: null, included_usage_unit: 'token',
      notes: `${region.label}: ${region.currency} ${region.input}/${region.output} per 1M input/output tokens. Free quota: ${region.free} tokens, subject to official validity rules. ${item.notes} Source: ${region.source}`,
      last_verified: VERIFIED_AT,
    }, planSlug);
    save('model_plan_mapping', rows.model_plan_mapping.filter(row => row.model_id === model.id && row.plan_id === plan.id), {
      model_id: model.id, plan_id: plan.id, source: 'manual', priority: 50,
    }, planSlug);
    for (const [direction, price] of [['input', region.input], ['output', region.output]] as const) {
      const kind = `${region.key.replace('-usd', '').replaceAll('-', '_')}_${direction}_tokens`;
      const matches = rows.usage_prices.filter(row => row.model_id === model.id && row.provider_id === owner.id && row.price_kind === kind && row.currency === region.currency);
      // Update duplicates in this exact identity; preserve plan-less/foreign-plan rows.
      if (matches.some(row => row.unit !== 'per_1m_tokens' || (row.plan_id != null && row.plan_id !== plan.id))) throw new Error(`Wrong usage identity/${kind}`);
      for (const existing of matches.length ? matches : [null]) save('usage_prices', existing ? [existing] : [], retainLockedUnavailable({
        model_id: model.id, provider_id: owner.id, plan_id: existing ? existing.plan_id ?? null : plan.id,
        price_kind: kind, unit: 'per_1m_tokens', price, currency: region.currency,
        source_url: region.source, last_verified: VERIFIED_AT, is_available: true,
        constraints_json: { region: region.label, free_tokens: region.free, note: item.notes, sources: item.sourceUrls },
      }, existing), `${region.key}/${direction}`);
    }
  }
  if (apply) {
    const ids = new Map<number, number>();
    for (const op of pending) {
      const payload = { ...op.values };
      for (const key of ['model_id', 'plan_id']) if (typeof payload[key] === 'number' && (payload[key] as number) < 0) {
        const id = ids.get(payload[key] as number);
        if (!id) throw new Error('Unresolved planned identity');
        payload[key] = id;
      }
      if (!['model_offical', 'model_plan_mapping'].includes(op.table)) payload.updated_at = new Date();
      if (op.existing) await tx`UPDATE ${tx(op.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${op.existing.id}`;
      else {
        const [inserted] = await tx<Row[]>`INSERT INTO ${tx(op.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
        ids.set(op.id, inserted.id);
      }
    }
  }
  return pending.map(({ table, target, changes }) => ({ table, target, changes }));
}
