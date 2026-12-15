import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';

export const SLUG = 'gpt-6.2-astra';
export const SOURCE = 'https://developers.openai.com/api/docs/pricing';
export const MODEL_SOURCE = 'https://developers.openai.com/api/docs/models/gpt-6.2-astra';
export const VERIFIED_AT = new Date('2026-12-15T00:00:00Z');
export const NOTE = `Standard short-context pricing (up to 272K input tokens), USD per 1M tokens: input $8.00, output $40.00, cached input $0.40. Ultrafast is $24.00/$120.00/$1.20 (input/output/cached input) as verified on 2026-12-15; it is not the Standard price. Sources: ${SOURCE} ; ${MODEL_SOURCE}`;
export const NOTE_ZH = 'OpenAI 官方 Standard 短上下文价（输入不超过 272K tokens），每百万 tokens：输入 $8.00、输出 $40.00、缓存输入 $0.40；2026-12-15 核实的 Ultrafast 价为 $24/$120/$1.20（输入/输出/缓存输入），不作为 Standard 官方价。';
type Row = Record<string, unknown> & { id: number };

export function officialChannel() {
  return {
    input_price_per_1m: 8, output_price_per_1m: 40, cached_input_price_per_1m: 0.4,
    currency: 'USD', price_unit: 'per_1m_tokens', last_verified: VERIFIED_AT,
    notes: `${NOTE_ZH}\n${NOTE}`,
  };
}

/** Caller owns a serializable transaction. Only updates the existing OpenAI channel. */
export async function seedAstraStandard(tx: Sql, apply = false) {
  const one = (rows: Row[], label: string) => {
    if (rows.length !== 1) throw new Error(`Missing or ambiguous ${label}; nothing committed.`);
    return rows[0];
  };
  const provider = one(await tx<Row[]>`SELECT * FROM providers WHERE slug = ${'openai'}`, 'providers/openai');
  if (!['official', 'producer'].includes(String(provider.type))) throw new Error('OpenAI provider must be official/producer');
  const model = one(await tx<Row[]>`SELECT * FROM models WHERE slug = ${SLUG}`, `models/${SLUG}`);
  const channel = one(await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${model.id} AND provider_id = ${provider.id}`, 'OpenAI channel');
  if (channel.last_verified && new Date(String(channel.last_verified)).getTime() > VERIFIED_AT.getTime()) {
    throw new Error('Newer OpenAI channel evidence; nothing committed.');
  }
  const values = officialChannel();
  const changes = seedChanges(channel, values);
  if (!Object.keys(changes).length) return [];
  if (apply) {
    const payload: Record<string, unknown> = { ...values, updated_at: new Date() };
    await tx`UPDATE ${tx('api_channel_prices')} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${channel.id}`;
  }
  return [{ table: 'api_channel_prices', target: `${SLUG}/openai`, changes }];
}
