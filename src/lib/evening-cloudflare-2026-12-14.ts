import type { AiCatalogItem } from './ai-vertical-catalog';
export interface SeedRate { kind: string; price: number; currency: string; source: string; unit: string; region?: string; free_tokens?: number; resolution?: string }
export interface SeedChannel { owner: string; input: number; output: number; currency: string; source: string; cache?: number; note?: string }
export interface SeedModel { slug: string; name: string; owner: string; category: string; description: string; input: string[]; output: string[]; unit: string; url: string; context?: number; existing?: boolean; channels?: SeedChannel[]; rates?: SeedRate[] }
export interface SeedProvider { slug: string; name: string; create?: boolean; website?: string; url?: string; description?: string }
export const SEED_PROVIDERS: SeedProvider[] = [
  {
    "slug": "cloudflare",
    "name": "Cloudflare"
  }
];
export const SEED_MODELS: SeedModel[] = [
  {
    "slug": "cloudflare-clef-2",
    "name": "Cloudflare Clef 2",
    "owner": "cloudflare",
    "category": "decision",
    "description": "Workers AI model @cf/cloudflare/clef-2. Text, JSON and image decisions via the System One API. Same price as Clef: $0.24 per 1M input tokens; output tokens are not charged. Sources: https://developers.cloudflare.com/changelog/post/2026-12-11-clef-2-workers-ai/",
    "input": [
      "text",
      "image"
    ],
    "output": [
      "text"
    ],
    "unit": "per_1m_tokens",
    "url": "https://developers.cloudflare.com/changelog/post/2026-12-11-clef-2-workers-ai/",
    "channels": [
      {
        "owner": "cloudflare",
        "input": 0.24,
        "output": 0,
        "currency": "USD",
        "source": "https://developers.cloudflare.com/changelog/post/2026-12-11-clef-2-workers-ai/"
      }
    ],
    "rates": [
      {
        "kind": "input_tokens",
        "price": 0.24,
        "currency": "USD",
        "source": "https://developers.cloudflare.com/changelog/post/2026-12-11-clef-2-workers-ai/",
        "unit": "per_1m_tokens"
      },
      {
        "kind": "output_tokens",
        "price": 0,
        "currency": "USD",
        "source": "https://developers.cloudflare.com/changelog/post/2026-12-11-clef-2-workers-ai/",
        "unit": "per_1m_tokens"
      }
    ]
  }
];
export const EVENING_CATALOG: AiCatalogItem[] = [
  {
    "slug": "cloudflare-clef-2",
    "name": "Cloudflare Clef 2",
    "kind": "decision-model",
    "providerSlug": "cloudflare",
    "provider": "Cloudflare",
    "status": "available",
    "pricing": "$0.24/M input; output free",
    "unit": "1M tokens",
    "modelCategory": "decision",
    "inputModalities": [
      "text",
      "image"
    ],
    "outputModalities": [
      "text"
    ],
    "access": [
      "api"
    ],
    "capabilities": [],
    "bestFor": "Cloudflare Clef 2 official pricing.",
    "pricingUnit": "per_1m_tokens",
    "billingUnit": "per_token",
    "currency": "USD",
    "priceStatus": "priced",
    "pricingConfidence": "verified",
    "descriptionZh": "Cloudflare Clef 2（@cf/cloudflare/clef-2）决策模型，支持文本、JSON 与图像。Workers AI 输入 $0.24/百万 tokens，输出不计费，与 Clef 同价。通过 System One API 调用。",
    "notes": "Workers AI model @cf/cloudflare/clef-2. Text, JSON and image decisions via the System One API. Same price as Clef: $0.24 per 1M input tokens; output tokens are not charged.",
    "url": "https://developers.cloudflare.com/changelog/post/2026-12-11-clef-2-workers-ai/",
    "sourceUrls": [
      {
        "label": "Official pricing and model documentation",
        "url": "https://developers.cloudflare.com/changelog/post/2026-12-11-clef-2-workers-ai/",
        "publisher": "Cloudflare"
      }
    ],
    "lastVerified": "2026-12-14",
    "verifiedAt": "2026-12-14",
    "deferredDbSeed": true,
    "inputPricePer1M": 0.24,
    "pricePer1MTasks": null,
    "outputPricePer1M": 0,
    "usageRates": [
      {
        "priceKind": "input_tokens",
        "unit": "per_1m_tokens",
        "price": 0.24
      },
      {
        "priceKind": "output_tokens",
        "unit": "per_1m_tokens",
        "price": 0
      }
    ],
    "deferredDbSeedScript": "seed:catalog-2026-12-14-evening-cloudflare -- --apply"
  }
];
