/**
 * Affiliate (referral) links for user-facing outbound CTAs.
 *
 * Rules:
 * - Only user-facing "open / try" CTAs use these URLs. Pricing source URLs used
 *   by scrapers and cited as data sources stay on the official vendor domain.
 * - Every rendered affiliate link must use AFFILIATE_LINK_REL and show the
 *   commission disclosure next to it (see AffiliateDisclosure).
 * - Do not use partner brand terms in SEO titles, slugs or domains.
 */
export const AFFILIATE_LINK_REL = 'sponsored nofollow noopener noreferrer';

export type AffiliatePartnerKey =
  | 'elevenlabs'
  | 'openrouter'
  | 'siliconflow'
  | 'volcengine'
  | 'aliyun'
  | 'deepseek'
  | 'zhipu';

export interface AffiliatePartnerConfig {
  key: AffiliatePartnerKey;
  envVar: string;
  slugs: readonly string[];
  hosts: readonly string[];
  defaultUrl?: string;
}

export const AFFILIATE_PARTNER_CONFIGS: readonly AffiliatePartnerConfig[] = [
  {
    key: 'elevenlabs',
    envVar: 'NEXT_PUBLIC_AFFILIATE_ELEVENLABS_URL',
    slugs: ['elevenlabs'],
    hosts: ['elevenlabs.io'],
    defaultUrl: 'https://try.elevenlabs.io/te0zrkmvym3j',
  },
  {
    key: 'openrouter',
    envVar: 'NEXT_PUBLIC_AFFILIATE_OPENROUTER_URL',
    slugs: ['openrouter'],
    hosts: ['openrouter.ai'],
  },
  {
    key: 'siliconflow',
    envVar: 'NEXT_PUBLIC_AFFILIATE_SILICONFLOW_URL',
    slugs: ['siliconflow', 'siliconflow-cn', 'siliconflow-global'],
    hosts: ['siliconflow.cn', 'siliconflow.com'],
  },
  {
    key: 'volcengine',
    envVar: 'NEXT_PUBLIC_AFFILIATE_VOLCENGINE_URL',
    slugs: ['volcengine', 'volcengine-ark', 'doubao', 'ark'],
    hosts: ['volcengine.com', 'volces.com'],
  },
  {
    key: 'aliyun',
    envVar: 'NEXT_PUBLIC_AFFILIATE_ALIYUN_URL',
    slugs: ['aliyun', 'aliyun-bailian', 'dashscope', 'qwen'],
    hosts: ['aliyun.com', 'alibabacloud.com'],
  },
  {
    key: 'deepseek',
    envVar: 'NEXT_PUBLIC_AFFILIATE_DEEPSEEK_URL',
    slugs: ['deepseek'],
    hosts: ['deepseek.com'],
  },
  {
    key: 'zhipu',
    envVar: 'NEXT_PUBLIC_AFFILIATE_ZHIPU_URL',
    slugs: ['zhipu', 'zhipuai', 'bigmodel', 'chatglm'],
    hosts: ['bigmodel.cn', 'zhipuai.cn'],
  },
] as const;

export interface ResolvedAffiliateEntry {
  key: AffiliatePartnerKey;
  url: string;
  slugs: readonly string[];
  hosts: readonly string[];
}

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

/**
 * Static NEXT_PUBLIC_* accesses so Next.js can inline configured partner URLs
 * into client bundles while still reading runtime values in Node/server tests.
 */
function readRuntimeAffiliateEnv(): AffiliateEnvOverrides {
  return {
    NEXT_PUBLIC_AFFILIATE_ELEVENLABS_URL: process.env.NEXT_PUBLIC_AFFILIATE_ELEVENLABS_URL,
    NEXT_PUBLIC_AFFILIATE_OPENROUTER_URL: process.env.NEXT_PUBLIC_AFFILIATE_OPENROUTER_URL,
    NEXT_PUBLIC_AFFILIATE_SILICONFLOW_URL: process.env.NEXT_PUBLIC_AFFILIATE_SILICONFLOW_URL,
    NEXT_PUBLIC_AFFILIATE_VOLCENGINE_URL: process.env.NEXT_PUBLIC_AFFILIATE_VOLCENGINE_URL,
    NEXT_PUBLIC_AFFILIATE_ALIYUN_URL: process.env.NEXT_PUBLIC_AFFILIATE_ALIYUN_URL,
    NEXT_PUBLIC_AFFILIATE_DEEPSEEK_URL: process.env.NEXT_PUBLIC_AFFILIATE_DEEPSEEK_URL,
    NEXT_PUBLIC_AFFILIATE_ZHIPU_URL: process.env.NEXT_PUBLIC_AFFILIATE_ZHIPU_URL,
  };
}

export function buildAffiliateRegistry(
  envOverrides?: AffiliateEnvOverrides,
): ResolvedAffiliateEntry[] {
  const env = envOverrides ?? readRuntimeAffiliateEnv();
  const entries: ResolvedAffiliateEntry[] = [];

  for (const config of AFFILIATE_PARTNER_CONFIGS) {
    const url = safeHttpUrl(env[config.envVar]) ?? safeHttpUrl(config.defaultUrl);
    if (!url) continue;
    entries.push({
      key: config.key,
      url,
      slugs: config.slugs,
      hosts: config.hosts,
    });
  }

  return entries;
}

function hostOf(url: string | undefined | null): string | null {
  if (!url) return null;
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

/** Affiliate URL for a provider slug, if we have a configured partnership. */
export function getAffiliateUrl(
  providerSlug: string | undefined | null,
  envOverrides?: AffiliateEnvOverrides,
): string | undefined {
  const normalized = providerSlug?.trim().toLowerCase();
  if (!normalized) return undefined;
  const entry = buildAffiliateRegistry(envOverrides).find((item) => item.slugs.includes(normalized));
  return entry?.url;
}

/**
 * Resolve a user-facing outbound link: any link that points at a configured
 * partner's domain, or belongs to a configured partner provider (by slug),
 * is swapped for the affiliate URL. Do NOT use for data-source citations.
 */
export function resolveOutboundLink(
  url: string | undefined | null,
  providerSlug?: string | null,
  envOverrides?: AffiliateEnvOverrides,
): { href: string; affiliate: boolean } | null {
  const host = hostOf(url);
  const normalizedSlug = providerSlug?.trim().toLowerCase() || null;

  for (const entry of buildAffiliateRegistry(envOverrides)) {
    if (matchesEntry(entry, host, normalizedSlug)) {
      return { href: entry.url, affiliate: true };
    }
  }

  return url ? { href: url, affiliate: false } : null;
}

export function affiliateDisclosureText(locale: string): string {
  return locale === 'zh'
    ? '联盟推广链接：通过此链接注册或购买，我们可能获得佣金，你无需额外付费。'
    : 'Affiliate link — we may earn a commission, at no extra cost to you.';
}
