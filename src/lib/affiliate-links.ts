/**
 * Affiliate (referral) links for user-facing outbound CTAs.
 *
 * Rules:
 * - Only user-facing "open / try" CTAs use these URLs. Pricing source URLs used
 *   by scrapers and cited as data sources stay on the official vendor domain.
 * - Every rendered affiliate link must use AFFILIATE_LINK_REL and show the
 *   commission disclosure next to it (see AffiliateDisclosure).
 * - Do not use partner brand terms in SEO titles, slugs or domains.
 * - Server components read runtime env via `getServerAffiliateConfig()` and
 *   pass `affiliateConfig` to client components as a prop so SSR and client
 *   hydration stay 100% identical and Docker env changes take effect without
 *   rebuilding the image.
 */
export const AFFILIATE_LINK_REL = 'sponsored nofollow noopener noreferrer';

export type AffiliatePartnerKey =
  | 'elevenlabs'
  | 'ofox'
  | 'ofox-hosted'
  | 'openrouter'
  | 'siliconflow'
  | 'volcengine'
  | 'aliyun'
  | 'deepseek'
  | 'zhipu';

export interface AffiliatePartnerConfig {
  key: AffiliatePartnerKey;
  envVars: readonly string[];
  slugs: readonly string[];
  hosts: readonly string[];
  defaultUrl?: string;
}

export const AFFILIATE_PARTNER_CONFIGS: readonly AffiliatePartnerConfig[] = [
  {
    key: 'elevenlabs',
    envVars: ['AFFILIATE_ELEVENLABS_URL', 'NEXT_PUBLIC_AFFILIATE_ELEVENLABS_URL'],
    slugs: ['elevenlabs'],
    hosts: ['elevenlabs.io'],
    defaultUrl: 'https://try.elevenlabs.io/te0zrkmvym3j',
  },
  {
    key: 'ofox-hosted',
    envVars: ['AFFILIATE_OFOX_HOSTED_URL', 'NEXT_PUBLIC_AFFILIATE_OFOX_HOSTED_URL'],
    slugs: ['ofox-hosted'],
    hosts: [],
  },
  {
    key: 'ofox',
    envVars: ['AFFILIATE_OFOX_URL', 'NEXT_PUBLIC_AFFILIATE_OFOX_URL'],
    slugs: ['ofox'],
    hosts: ['ofox.ai'],
  },
  {
    key: 'openrouter',
    envVars: ['AFFILIATE_OPENROUTER_URL', 'NEXT_PUBLIC_AFFILIATE_OPENROUTER_URL'],
    slugs: ['openrouter'],
    hosts: ['openrouter.ai'],
  },
  {
    key: 'siliconflow',
    envVars: ['AFFILIATE_SILICONFLOW_URL', 'NEXT_PUBLIC_AFFILIATE_SILICONFLOW_URL'],
    slugs: ['siliconflow', 'siliconflow-cn', 'siliconflow-global'],
    hosts: ['siliconflow.cn', 'siliconflow.com'],
  },
  {
    key: 'volcengine',
    envVars: ['AFFILIATE_VOLCENGINE_URL', 'NEXT_PUBLIC_AFFILIATE_VOLCENGINE_URL'],
    slugs: ['volcengine', 'volcengine-ark', 'doubao', 'ark', 'seed'],
    hosts: ['volcengine.com', 'volces.com'],
  },
  {
    key: 'aliyun',
    envVars: ['AFFILIATE_ALIYUN_URL', 'NEXT_PUBLIC_AFFILIATE_ALIYUN_URL'],
    slugs: ['aliyun', 'aliyun-bailian', 'dashscope', 'qwen'],
    hosts: ['aliyun.com', 'alibabacloud.com'],
  },
  {
    key: 'deepseek',
    envVars: ['AFFILIATE_DEEPSEEK_URL', 'NEXT_PUBLIC_AFFILIATE_DEEPSEEK_URL'],
    slugs: ['deepseek'],
    hosts: ['deepseek.com'],
  },
  {
    key: 'zhipu',
    envVars: ['AFFILIATE_ZHIPU_URL', 'NEXT_PUBLIC_AFFILIATE_ZHIPU_URL'],
    slugs: ['zhipu', 'zhipuai', 'zhipu-china', 'zhipu-global', 'bigmodel', 'chatglm', 'zai', 'z-ai'],
    hosts: ['bigmodel.cn', 'zhipuai.cn', 'z.ai'],
  },
] as const;

export interface ResolvedAffiliateEntry {
  key: AffiliatePartnerKey;
  url: string;
  slugs: readonly string[];
  hosts: readonly string[];
}

/** Serializable map of partner key -> validated affiliate URL passed from server to client. */
export type AffiliateConfig = Partial<Record<AffiliatePartnerKey, string>>;

export type AffiliateEnvOverrides = Partial<Record<string, string | undefined>>;

function safeHttpUrl(value: string | undefined | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function safeOutboundUrl(value: string | undefined | null): { href: string; protocol: string } | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return { href: parsed.toString(), protocol: parsed.protocol };
    }
    return null;
  } catch {
    return null;
  }
}

/** Static built-in defaults only (safe for deterministic SSR/client fallback when no prop is passed). */
export const DEFAULT_AFFILIATE_CONFIG: Readonly<AffiliateConfig> = Object.freeze(
  AFFILIATE_PARTNER_CONFIGS.reduce<AffiliateConfig>((acc, config) => {
    const url = safeHttpUrl(config.defaultUrl);
    if (url) acc[config.key] = url;
    return acc;
  }, {}),
);

/**
 * Read runtime affiliate URLs on the server.
 * Supports both `AFFILIATE_<PARTNER>_URL` (preferred for runtime Docker env)
 * and `NEXT_PUBLIC_AFFILIATE_<PARTNER>_URL` (backward-compatible fallback).
 * Pass the returned object to client views via props to guarantee hydration parity.
 */
export function getServerAffiliateConfig(
  env: AffiliateEnvOverrides = typeof process !== 'undefined' ? process.env : {},
): AffiliateConfig {
  const resolved: AffiliateConfig = {};

  for (const config of AFFILIATE_PARTNER_CONFIGS) {
    let url: string | null = null;
    for (const envVar of config.envVars) {
      url = safeHttpUrl(env[envVar]);
      if (url) break;
    }
    if (!url) {
      url = safeHttpUrl(config.defaultUrl);
    }
    if (url) {
      resolved[config.key] = url;
    }
  }

  return resolved;
}

export function buildAffiliateRegistry(
  config: AffiliateConfig = DEFAULT_AFFILIATE_CONFIG,
): ResolvedAffiliateEntry[] {
  const entries: ResolvedAffiliateEntry[] = [];

  for (const partner of AFFILIATE_PARTNER_CONFIGS) {
    const url = safeHttpUrl(config[partner.key]);
    if (!url) continue;
    entries.push({
      key: partner.key,
      url,
      slugs: partner.slugs,
      hosts: partner.hosts,
    });
  }

  return entries;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function matchesEntry(
  entry: ResolvedAffiliateEntry,
  host: string | null,
  normalizedSlug: string | null,
): boolean {
  if (normalizedSlug && entry.slugs.includes(normalizedSlug)) {
    return true;
  }
  if (host && entry.hosts.some((h) => host === h || host.endsWith(`.${h}`))) {
    return true;
  }
  return false;
}

/** Affiliate URL for a provider slug, if configured in `affiliateConfig`. */
export function getAffiliateUrl(
  providerSlug: string | undefined | null,
  affiliateConfig: AffiliateConfig = DEFAULT_AFFILIATE_CONFIG,
): string | undefined {
  const normalized = providerSlug?.trim().toLowerCase();
  if (!normalized) return undefined;
  const entry = buildAffiliateRegistry(affiliateConfig).find((item) => item.slugs.includes(normalized));
  return entry?.url;
}

/**
 * Resolve a user-facing outbound link:
 * - Returns `null` when `url` is null/empty or uses an unsafe protocol (e.g. `javascript:`, `data:`).
 * - Swaps valid `http:` / `https:` links matching a configured partner domain or slug for the affiliate URL.
 * - Preserves `mailto:` and non-partner `http:` / `https:` URLs with `affiliate: false`.
 * Do NOT use for data-source citations.
 */
export function resolveOutboundLink(
  url: string | undefined | null,
  providerSlug?: string | null,
  affiliateConfig: AffiliateConfig = DEFAULT_AFFILIATE_CONFIG,
): { href: string; affiliate: boolean } | null {
  const safe = safeOutboundUrl(url);
  if (!safe) return null;

  if (safe.protocol === 'http:' || safe.protocol === 'https:') {
    const host = hostOf(safe.href);
    const normalizedSlug = providerSlug?.trim().toLowerCase() || null;

    // A separately registered route must not inherit a same-host partner URL.
    // An empty host list means only that route's explicit link is eligible.
    const scoped = normalizedSlug && AFFILIATE_PARTNER_CONFIGS.find(
      partner => !partner.hosts.length && partner.slugs.includes(normalizedSlug)
    );
    if (scoped) {
      const href = safeHttpUrl(affiliateConfig[scoped.key]);
      return href ? { href, affiliate: true } : { href: safe.href, affiliate: false };
    }
    for (const entry of buildAffiliateRegistry(affiliateConfig)) {
      if (matchesEntry(entry, host, normalizedSlug)) {
        return { href: entry.url, affiliate: true };
      }
    }
  }

  return { href: safe.href, affiliate: false };
}

export function affiliateDisclosureText(locale: string): string {
  return locale === 'zh'
    ? '联盟推广链接：通过此链接注册或购买，我们可能获得佣金，你无需额外付费。'
    : 'Affiliate link — we may earn a commission, at no extra cost to you.';
}
