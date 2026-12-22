import type { Sql } from 'postgres';
import { seedChanges } from './gemini-4-argon';
import { retainLockedUnavailable } from '../utils/manual-unavailable';

export const SLUG = '~google-gemini-helium-latest';
export const PROVIDER_SLUG = 'google';
export const SOURCE = 'https://ai.google.dev/gemini-api/docs/pricing';
export const VERIFIED_AT = new Date('2026-12-19T00:00:00Z');
export const NOTE_ZH =
  'Google Gemini API 官方 Standard 价（gemini-helium，统一 1M 上下文窗口，仅支持隐式缓存），每百万 tokens（USD）：输入 $1.50、输出 $7.50、缓存输入 $0.075。Batch & Flex 价为 $0.75 / $3.75 / $0.0375，Priority 价为 $2.70 / $13.50 / $0.135（2026-12-19 核实）。';
export const NOTE =
  `Official Google Gemini API Standard pricing for gemini-helium (unified 1M context window, implicit caching only), USD per 1M tokens: input $1.50, output $7.50, cached input $0.075. Batch & Flex: $0.75/$3.75/$0.0375 (input/output/cached input); Priority: $2.70/$13.50/$0.135. Verified 2026-12-19. Source: ${SOURCE}`;

type Row = Record<string, unknown> & { id: number; is_available?: boolean; availability_locked?: boolean };

export interface GeminiHeliumOfficialStep {
  table: 'api_channel_prices';
  action: 'insert' | 'update';
  target: string;
  changes: ReturnType<typeof seedChanges>;
}

export function officialChannel(modelId: number, providerId: number) {
  return {
    model_id: modelId,
    provider_id: providerId,
    input_price_per_1m: 1.5,
    output_price_per_1m: 7.5,
    cached_input_price_per_1m: 0.075,
    currency: 'USD',
    price_unit: 'per_1m_tokens',
    is_available: true,
    last_verified: VERIFIED_AT,
    notes: `${NOTE_ZH}\n${NOTE}`,
  };
}

export function geminiHeliumOfficialSeedOptions(args: string[]) {
  if (
    args.some(arg => !['--dry-run', '--db', '--apply'].includes(arg)) ||
    (args.includes('--apply') && args.includes('--dry-run'))
  ) {
    throw new Error('Usage: seed-catalog-2026-12-19-gemini-helium-official.ts [--dry-run | --apply] [--db]');
  }
  const apply = args.includes('--apply');
  return { apply, db: apply || args.includes('--db') };
}

/** Caller owns a serializable transaction. Dry-run is SELECT-only; inserts or updates only the Google official channel. */
export async function seedGeminiHeliumOfficial(
  tx: Sql,
  apply = false,
  now = new Date(),
): Promise<GeminiHeliumOfficialStep[]> {
  const one = (rows: Row[], label: string) => {
    if (rows.length !== 1) throw new Error(`Missing or ambiguous ${label}; nothing committed.`);
    return rows[0];
  };
  const provider = one(await tx<Row[]>`SELECT * FROM providers WHERE slug = ${PROVIDER_SLUG}`, `providers/${PROVIDER_SLUG}`);
  if (!['official', 'producer'].includes(String(provider.type))) {
    throw new Error('Google provider must be official/producer; nothing committed.');
  }
  const model = one(await tx<Row[]>`SELECT * FROM models WHERE slug = ${SLUG}`, `models/${SLUG}`);
  const channels = await tx<Row[]>`SELECT * FROM api_channel_prices WHERE model_id = ${model.id} AND provider_id = ${provider.id}`;
  if (channels.length > 1) throw new Error('Ambiguous Google channel; nothing committed.');
  const channel = channels[0] ?? null;
  if (channel?.last_verified) {
    const verifiedMs = channel.last_verified instanceof Date
      ? channel.last_verified.getTime()
      : new Date(String(channel.last_verified)).getTime();
    if (!Number.isNaN(verifiedMs) && verifiedMs > VERIFIED_AT.getTime()) {
      throw new Error('Newer Google channel evidence; nothing committed.');
    }
  }
  const values = retainLockedUnavailable(officialChannel(model.id, provider.id), channel);
  const changes = seedChanges(channel, values);
  if (!Object.keys(changes).length) return [];
  const action = channel ? 'update' : 'insert';
  if (apply) {
    const payload: Record<string, unknown> = { ...values, updated_at: now };
    if (channel) {
      await tx`UPDATE ${tx('api_channel_prices')} SET ${tx(payload, ...Object.keys(payload))} WHERE id = ${channel.id}`;
    } else {
      await tx<Row[]>`INSERT INTO ${tx('api_channel_prices')} ${tx(payload, ...Object.keys(payload))} RETURNING id`;
    }
  }
  return [{ table: 'api_channel_prices', action, target: `${SLUG}/${PROVIDER_SLUG}`, changes }];
}
