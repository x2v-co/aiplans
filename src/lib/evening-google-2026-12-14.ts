import type { AiCatalogItem } from './ai-vertical-catalog';
export interface SeedRate { kind: string; price: number; currency: string; source: string; unit: string; region?: string; free_tokens?: number; resolution?: string }
export interface SeedChannel { owner: string; input: number; output: number; currency: string; source: string; cache?: number; note?: string }
export interface SeedModel { slug: string; name: string; owner: string; category: string; description: string; input: string[]; output: string[]; unit: string; url: string; context?: number; existing?: boolean; channels?: SeedChannel[]; rates?: SeedRate[] }
export interface SeedProvider { slug: string; name: string; create?: boolean; website?: string; url?: string; description?: string }
export const SEED_PROVIDERS: SeedProvider[] = [
  {
    "slug": "google",
    "name": "Google"
  }
];
export const SEED_MODELS: SeedModel[] = [
  {
    "slug": "gemini-transcribe-1",
    "name": "Gemini Transcribe 1",
    "owner": "google",
    "category": "speech",
    "description": "Paid tier: audio input $1.25/M tokens; text output $7.50/M tokens. Approximate blended cost $0.0032/minute, estimated from 25 audio tokens/second and 175 text tokens/minute; actual billing is token-based. Free tier available. Google’s 2026-12-10 changelog states paid-tier pricing is 37% lower than Gemini 3.5 Transcribe. Sources: https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-1 | https://ai.google.dev/gemini-api/docs/changelog",
    "input": [
      "audio"
    ],
    "output": [
      "text"
    ],
    "unit": "per_1m_tokens",
    "url": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-1",
    "rates": [
      {
        "kind": "audio_input_tokens",
        "price": 1.25,
        "currency": "USD",
        "source": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-1",
        "unit": "per_1m_tokens"
      },
      {
        "kind": "text_output_tokens",
        "price": 7.5,
        "currency": "USD",
        "source": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-1",
        "unit": "per_1m_tokens"
      }
    ]
  },
  {
    "slug": "gemini-transcribe-live-1",
    "name": "Gemini Transcribe Live 1",
    "owner": "google",
    "category": "speech",
    "description": "Paid tier: audio input $2.50/M tokens; text output $15.00/M tokens. Approximate blended cost $0.0064/minute, estimated from 25 audio tokens/second and 175 text tokens/minute; actual billing is token-based. Free tier available. Sources: https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-live-1 | https://ai.google.dev/gemini-api/docs/changelog",
    "input": [
      "audio"
    ],
    "output": [
      "text"
    ],
    "unit": "per_1m_tokens",
    "url": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-live-1",
    "rates": [
      {
        "kind": "audio_input_tokens",
        "price": 2.5,
        "currency": "USD",
        "source": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-live-1",
        "unit": "per_1m_tokens"
      },
      {
        "kind": "text_output_tokens",
        "price": 15,
        "currency": "USD",
        "source": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-live-1",
        "unit": "per_1m_tokens"
      }
    ]
  }
];
export const EVENING_CATALOG: AiCatalogItem[] = [
  {
    "slug": "gemini-transcribe-1",
    "name": "Gemini Transcribe 1",
    "kind": "voice-model",
    "providerSlug": "google",
    "provider": "Google",
    "status": "available",
    "pricing": "$1.25/M audio input; $7.50/M text output",
    "unit": "1M tokens",
    "modelCategory": "speech",
    "inputModalities": [
      "audio"
    ],
    "outputModalities": [
      "text"
    ],
    "access": [
      "api"
    ],
    "capabilities": [],
    "bestFor": "Gemini Transcribe 1 official pricing.",
    "pricingUnit": "per_1m_tokens",
    "billingUnit": "per_1m_tokens",
    "currency": "USD",
    "priceStatus": "priced",
    "pricingConfidence": "verified",
    "descriptionZh": "Gemini Transcribe 1 语音转文字。付费档音频输入 $1.25/百万 tokens，文本输出 $7.50/百万 tokens；按每秒 25 音频 tokens、每分钟 175 文本 tokens 估算，合计约 $0.0032/分钟，实际按 tokens 计费。提供免费档。 官方 2026-12-10 更新记录称付费档比 Gemini 3.5 Transcribe 低 37%。",
    "notes": "Paid tier: audio input $1.25/M tokens; text output $7.50/M tokens. Approximate blended cost $0.0032/minute, estimated from 25 audio tokens/second and 175 text tokens/minute; actual billing is token-based. Free tier available. Google’s 2026-12-10 changelog states paid-tier pricing is 37% lower than Gemini 3.5 Transcribe.",
    "url": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-1",
    "sourceUrls": [
      {
        "label": "Official pricing and model documentation",
        "url": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-1",
        "publisher": "Google"
      },
      {
        "label": "Gemini API changelog",
        "url": "https://ai.google.dev/gemini-api/docs/changelog",
        "publisher": "Google"
      }
    ],
    "lastVerified": "2026-12-14",
    "verifiedAt": "2026-12-14",
    "deferredDbSeed": true,
    "inputPricePer1M": 1.25,
    "pricePerUnit": 1.25,
    "outputPricePer1M": 7.5,
    "costPerMinute": 0.0032,
    "usageRates": [
      {
        "priceKind": "audio_input_tokens",
        "unit": "per_1m_tokens",
        "price": 1.25
      },
      {
        "priceKind": "text_output_tokens",
        "unit": "per_1m_tokens",
        "price": 7.5
      }
    ],
    "deferredDbSeedScript": "seed:catalog-2026-12-14-evening-google -- --apply"
  },
  {
    "slug": "gemini-transcribe-live-1",
    "name": "Gemini Transcribe Live 1",
    "kind": "voice-model",
    "providerSlug": "google",
    "provider": "Google",
    "status": "available",
    "pricing": "$2.50/M audio input; $15.00/M text output",
    "unit": "1M tokens",
    "modelCategory": "speech",
    "inputModalities": [
      "audio"
    ],
    "outputModalities": [
      "text"
    ],
    "access": [
      "api"
    ],
    "capabilities": [],
    "bestFor": "Gemini Transcribe Live 1 official pricing.",
    "pricingUnit": "per_1m_tokens",
    "billingUnit": "per_1m_tokens",
    "currency": "USD",
    "priceStatus": "priced",
    "pricingConfidence": "verified",
    "descriptionZh": "Gemini Transcribe Live 1 语音转文字。付费档音频输入 $2.50/百万 tokens，文本输出 $15.00/百万 tokens；按每秒 25 音频 tokens、每分钟 175 文本 tokens 估算，合计约 $0.0064/分钟，实际按 tokens 计费。提供免费档。",
    "notes": "Paid tier: audio input $2.50/M tokens; text output $15.00/M tokens. Approximate blended cost $0.0064/minute, estimated from 25 audio tokens/second and 175 text tokens/minute; actual billing is token-based. Free tier available.",
    "url": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-live-1",
    "sourceUrls": [
      {
        "label": "Official pricing and model documentation",
        "url": "https://ai.google.dev/gemini-api/docs/pricing#gemini-transcribe-live-1",
        "publisher": "Google"
      },
      {
        "label": "Gemini API changelog",
        "url": "https://ai.google.dev/gemini-api/docs/changelog",
        "publisher": "Google"
      }
    ],
    "lastVerified": "2026-12-14",
    "verifiedAt": "2026-12-14",
    "deferredDbSeed": true,
    "inputPricePer1M": 2.5,
    "pricePerUnit": 2.5,
    "outputPricePer1M": 15,
    "costPerMinute": 0.0064,
    "usageRates": [
      {
        "priceKind": "audio_input_tokens",
        "unit": "per_1m_tokens",
        "price": 2.5
      },
      {
        "priceKind": "text_output_tokens",
        "unit": "per_1m_tokens",
        "price": 15
      }
    ],
    "deferredDbSeedScript": "seed:catalog-2026-12-14-evening-google -- --apply"
  }
];
