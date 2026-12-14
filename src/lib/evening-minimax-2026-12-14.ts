import type { AiCatalogItem } from './ai-vertical-catalog';
export interface SeedRate { kind: string; price: number; currency: string; source: string; unit: string; region?: string; free_tokens?: number; resolution?: string }
export interface SeedChannel { owner: string; input: number; output: number; currency: string; source: string; cache?: number; note?: string }
export interface SeedModel { slug: string; name: string; owner: string; category: string; description: string; input: string[]; output: string[]; unit: string; url: string; context?: number; existing?: boolean; channels?: SeedChannel[]; rates?: SeedRate[] }
export interface SeedProvider { slug: string; name: string; create?: boolean; website?: string; url?: string; description?: string }
export const SEED_PROVIDERS: SeedProvider[] = [
  {
    "slug": "minimax-china",
    "name": "MiniMax 中国"
  },
  {
    "slug": "minimax-global",
    "name": "MiniMax International"
  }
];
export const SEED_MODELS: SeedModel[] = [
  {
    "slug": "minimax-minimax-m4-highspeed",
    "name": "MiniMax-M4-Highspeed",
    "owner": "minimax-china",
    "category": "text",
    "description": "MiniMax-M4-Highspeed. Pay-as-you-go only. Domestic CNY per 1M tokens: input 10.00 / output 40.00 / cache read 0.60. International USD per 1M tokens: input 1.60 / output 6.20 / cache read 0.10. Sources: https://platform.minimax.cn/docs/guides/pricing.md | https://platform.minimax.io/docs/pricing/overview.md | https://platform.minimax.cn/docs/guides/models-intro.md",
    "input": [
      "text",
      "image"
    ],
    "output": [
      "text"
    ],
    "unit": "per_1m_tokens",
    "url": "https://platform.minimax.cn/docs/guides/models-intro.md",
    "channels": [
      {
        "owner": "minimax-china",
        "input": 10,
        "output": 40,
        "currency": "CNY",
        "source": "https://platform.minimax.cn/docs/guides/pricing.md",
        "cache": 0.6,
        "note": "仅对按量付费开放 / Pay-as-you-go only."
      },
      {
        "owner": "minimax-global",
        "input": 1.6,
        "output": 6.2,
        "currency": "USD",
        "source": "https://platform.minimax.io/docs/pricing/overview.md",
        "cache": 0.1,
        "note": "Pay-as-you-go only / 仅对按量付费开放."
      }
    ]
  }
];
export const EVENING_CATALOG: AiCatalogItem[] = [];
