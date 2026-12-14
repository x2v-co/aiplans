import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';
import { effectivePrice } from '../../src/lib/effective-price';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

export const SLUG = 'meta-muse-ember-1-1-free';
export const SOURCE = 'https://dev.meta.ai/docs/pricing-rate-limits';
export const MARKDOWN_SOURCE = `${SOURCE}.md`;
export const VERIFIED_AT = new Date('2026-12-14T00:00:00Z');
// Official last minute is Dec 15 23:59 PST = Dec 16 15:59 Beijing.
// Existing promo fields use an exclusive cutoff: midnight PST after that minute.
export const PROMO_ENDS_AT = '2026-12-16T08:00:00.000Z';
export const NOTE = `Muse Ember 1.1 (muse-ember-1.1), Meta Model API Standard only. Regular USD per 1M tokens: cached input $0.002, input $0.07, output $0.35. Free from December 8 through December 15, 2026 11:59pm Pacific Time (December 16 15:59 Beijing); after the final minute these regular rates resume. During the free period: 150 RPM / 3,000,000 TPM. Verified 2026-12-14. Sources: ${SOURCE} ; ${MARKDOWN_SOURCE}`;
export const NOTE_ZH = 'Meta 官方 Standard 刊例：缓存输入 $0.002、输入 $0.07、输出 $0.35 / 百万 tokens。Model API 自 2026-12-08 起限免至 2026-12-15 23:59 太平洋时间（北京时间 2026-12-16 15:59），之后恢复刊例；限免期间 150 RPM / 300 万 TPM。';
const MARKER = '[aiplans:meta-ember-1.1-official]';
type Row = Record<string, unknown> & { id: number; is_available?: boolean; availability_locked?: boolean };

export function officialChannel(modelId: number, providerId: number, now = new Date()) {
  return effectivePrice({
    model_id: modelId, provider_id: providerId,
    input_price_per_1m: 0, output_price_per_1m: 0, cached_input_price_per_1m: 0,
    regular_input_price_per_1m: 0.07, regular_output_price_per_1m: 0.35, regular_cached_input_price_per_1m: 0.002,
    promo_ends_at: PROMO_ENDS_AT, currency: 'USD', price_unit: 'per_1m_tokens',
    is_available: true, last_verified: VERIFIED_AT, notes: `${NOTE_ZH}\n${NOTE}`,
  }, now);
}

/** Caller owns a serializable transaction. Dry-run is SELECT-only. Never touches OpenRouter. */
export async function seedMuseEmber(tx: Sql, apply = false, now = new Date()) {
  const one = (rows: Row[], label: string) => {
    if (rows.length !== 1) throw new Error(`Missing or ambiguous ${label}; nothing committed.`);
    return rows[0];
  };
  const provider = one(await tx<Row[]>`SELECT * FROM providers WHERE slug = ${'meta'}`, 'providers/meta');
  if (!['official', 'producer'].includes(String(provider.type))) throw new Error('Meta provider must be official/producer');
  const model = one(await tx<Row[]>`SELECT * FROM models WHERE slug = ${SLUG}`, `models/${SLUG}`);
  const channels = await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${model.id} AND provider_id = ${provider.id}`;
  if (channels.length > 1) throw new Error('Ambiguous Meta channel; nothing committed.');
  const channel = channels[0];
  if (channel?.last_verified && new Date(String(channel.last_verified)).getTime() > VERIFIED_AT.getTime()) throw new Error('Newer Meta channel evidence; nothing committed.');
  const original = String(model.description ?? '').split(MARKER)[0].trimEnd();
  const operations = [
    { table: 'models', existing: model, values: {
      provider_ids: [...new Set([...((model.provider_ids as number[] | undefined) ?? []), provider.id])],
      description: [original, `${MARKER}\n${NOTE_ZH}\n${NOTE}`].filter(Boolean).join('\n'),
    } as Record<string, unknown> },
    { table: 'api_channel_prices', existing: channel, values: retainLockedUnavailable(officialChannel(model.id, provider.id, now), channel) as Record<string, unknown> },
  ];
  const steps = operations.map(op => ({ ...op, changes: seedChanges(op.existing, op.values) })).filter(op => Object.keys(op.changes).length);
  if (apply) for (const op of steps) {
    const payload: Record<string, unknown> = { ...op.values, updated_at: new Date() };
    if (op.existing) await tx`UPDATE ${tx(op.table)} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${op.existing.id}`;
    else await tx`INSERT INTO ${tx(op.table)} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
  }
  return steps.map(({ table, changes }) => ({ table, target: SLUG, changes }));
}
