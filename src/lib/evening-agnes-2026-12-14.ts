import type { AiCatalogItem } from './ai-vertical-catalog';
export interface SeedRate { kind: string; price: number; currency: string; source: string; unit: string; region?: string; free_tokens?: number; resolution?: string }
export interface SeedChannel { owner: string; input: number; output: number; currency: string; source: string; cache?: number; note?: string }
export interface SeedModel { slug: string; name: string; owner: string; category: string; description: string; input: string[]; output: string[]; unit: string; url: string; context?: number; existing?: boolean; channels?: SeedChannel[]; rates?: SeedRate[] }
export interface SeedProvider { slug: string; name: string; create?: boolean; website?: string; url?: string; description?: string }
export const SEED_PROVIDERS: SeedProvider[] = [
  {
    "slug": "agnes",
    "name": "Agnes",
    "create": true,
    "website": "https://agnes-ai.com",
    "url": "https://wiki.agnes-ai.com/en/docs/agnes-video-30-preview",
    "description": "Agnes AI — 1080P text-to-video / 1080P 文生视频。"
  }
];
export const SEED_MODELS: SeedModel[] = [
  {
    "slug": "agnes-video-3.0-preview",
    "name": "Agnes Video 3.0 Preview",
    "owner": "agnes",
    "category": "video",
    "description": "International site text-to-video model agnes-video-3.0-preview, 1080P. List price $0.08 per output second ($0.40 for 5 seconds). Agent Plan offers priority access using plan Credits converted from the list price; console access, discounts and billing rules apply. Sources: https://wiki.agnes-ai.com/en/docs/agnes-video-30-preview",
    "input": [
      "text"
    ],
    "output": [
      "video"
    ],
    "unit": "per_second",
    "url": "https://wiki.agnes-ai.com/en/docs/agnes-video-30-preview",
    "rates": [
      {
        "kind": "video_second",
        "unit": "second",
        "price": 0.08,
        "currency": "USD",
        "source": "https://wiki.agnes-ai.com/en/docs/agnes-video-30-preview",
        "resolution": "1080P"
      }
    ]
  }
];
export const EVENING_CATALOG: AiCatalogItem[] = [
  {
    "slug": "agnes-video-3.0-preview",
    "name": "Agnes Video 3.0 Preview",
    "kind": "video-model",
    "providerSlug": "agnes",
    "provider": "Agnes",
    "status": "preview",
    "pricing": "$0.08 / second (1080P)",
    "unit": "second",
    "modelCategory": "video",
    "inputModalities": [
      "text"
    ],
    "outputModalities": [
      "video"
    ],
    "access": [
      "api"
    ],
    "capabilities": [],
    "bestFor": "Agnes Video 3.0 Preview official pricing.",
    "pricingUnit": "per_second",
    "billingUnit": "per_second",
    "currency": "USD",
    "priceStatus": "priced",
    "pricingConfidence": "verified",
    "descriptionZh": "Agnes Video 3.0 Preview（agnes-video-3.0-preview）国际站 1080P 文生视频，刊例价 $0.08/秒；5 秒 $0.40。Agent Plan 可优先访问，按刊例折算套餐 Credits，实际访问、折扣与扣费以控制台规则为准。",
    "notes": "International site text-to-video model agnes-video-3.0-preview, 1080P. List price $0.08 per output second ($0.40 for 5 seconds). Agent Plan offers priority access using plan Credits converted from the list price; console access, discounts and billing rules apply.",
    "url": "https://wiki.agnes-ai.com/en/docs/agnes-video-30-preview",
    "sourceUrls": [
      {
        "label": "Official pricing and model documentation",
        "url": "https://wiki.agnes-ai.com/en/docs/agnes-video-30-preview",
        "publisher": "Agnes"
      }
    ],
    "lastVerified": "2026-12-14",
    "verifiedAt": "2026-12-14",
    "deferredDbSeed": true,
    "pricePerUnit": 0.08,
    "resolutionTier": "1080P",
    "deferredDbSeedScript": "seed:catalog-2026-12-14-evening-agnes -- --apply"
  }
];
