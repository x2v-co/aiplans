import type { AiCatalogItem } from './ai-vertical-catalog';
export interface SeedRate { kind: string; price: number; currency: string; source: string; unit: string; region?: string; free_tokens?: number; resolution?: string }
export interface SeedChannel { owner: string; input: number; output: number; currency: string; source: string; cache?: number; note?: string }
export interface SeedModel { slug: string; name: string; owner: string; category: string; description: string; input: string[]; output: string[]; unit: string; url: string; context?: number; existing?: boolean; channels?: SeedChannel[]; rates?: SeedRate[] }
export interface SeedProvider { slug: string; name: string; create?: boolean; website?: string; url?: string; description?: string }
export const SEED_PROVIDERS: SeedProvider[] = [
  {
    "slug": "qwen",
    "name": "Alibaba Cloud (Qwen)"
  },
  {
    "slug": "inclusionai",
    "name": "inclusionAI"
  }
];
export const SEED_MODELS: SeedModel[] = [
  {
    "slug": "qwen-audio-3.1-tts-flash",
    "name": "Qwen-Audio-3.1-TTS-Flash",
    "owner": "qwen",
    "category": "speech",
    "description": "Text-to-speech; separately billed input/output tokens, per 1M. Domestic site CNY: Beijing ¥1.5/¥12 (1M free tokens), Singapore ¥1.677/¥13.636, Frankfurt (EU) ¥1.677/¥13.636. International site USD: Singapore $0.23/$1.87 (1M free tokens), Beijing $0.212/$1.696, Frankfurt (EU) $0.23/$1.87. No free quota listed for the other regions. Domestic Beijing quota lasts 90 days from activation or model release, whichever is later; international Singapore quota lasts 90 days from activation, model release or application approval, whichever is later. Sources: https://help.aliyun.com/zh/model-studio/model-pricing | https://www.alibabacloud.com/help/en/model-studio/model-pricing",
    "input": [
      "text"
    ],
    "output": [
      "audio"
    ],
    "unit": "per_1m_tokens",
    "url": "https://help.aliyun.com/zh/model-studio/model-pricing",
    "rates": [
      {
        "kind": "beijing_cny_input_tokens",
        "price": 1.5,
        "currency": "CNY",
        "source": "https://help.aliyun.com/zh/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国内站北京 / Domestic Beijing",
        "free_tokens": 1000000
      },
      {
        "kind": "beijing_cny_output_tokens",
        "price": 12,
        "currency": "CNY",
        "source": "https://help.aliyun.com/zh/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国内站北京 / Domestic Beijing",
        "free_tokens": 1000000
      },
      {
        "kind": "singapore_cny_input_tokens",
        "price": 1.677,
        "currency": "CNY",
        "source": "https://help.aliyun.com/zh/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国内站新加坡 / Domestic Singapore",
        "free_tokens": 0
      },
      {
        "kind": "singapore_cny_output_tokens",
        "price": 13.636,
        "currency": "CNY",
        "source": "https://help.aliyun.com/zh/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国内站新加坡 / Domestic Singapore",
        "free_tokens": 0
      },
      {
        "kind": "frankfurt_cny_input_tokens",
        "price": 1.677,
        "currency": "CNY",
        "source": "https://help.aliyun.com/zh/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国内站法兰克福（欧盟） / Domestic Frankfurt (EU)",
        "free_tokens": 0
      },
      {
        "kind": "frankfurt_cny_output_tokens",
        "price": 13.636,
        "currency": "CNY",
        "source": "https://help.aliyun.com/zh/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国内站法兰克福（欧盟） / Domestic Frankfurt (EU)",
        "free_tokens": 0
      },
      {
        "kind": "singapore_usd_input_tokens",
        "price": 0.23,
        "currency": "USD",
        "source": "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国际站新加坡 / International Singapore",
        "free_tokens": 1000000
      },
      {
        "kind": "singapore_usd_output_tokens",
        "price": 1.87,
        "currency": "USD",
        "source": "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国际站新加坡 / International Singapore",
        "free_tokens": 1000000
      },
      {
        "kind": "beijing_usd_input_tokens",
        "price": 0.212,
        "currency": "USD",
        "source": "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国际站北京 / International Beijing",
        "free_tokens": 0
      },
      {
        "kind": "beijing_usd_output_tokens",
        "price": 1.696,
        "currency": "USD",
        "source": "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国际站北京 / International Beijing",
        "free_tokens": 0
      },
      {
        "kind": "frankfurt_usd_input_tokens",
        "price": 0.23,
        "currency": "USD",
        "source": "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国际站法兰克福（欧盟） / International Frankfurt (EU)",
        "free_tokens": 0
      },
      {
        "kind": "frankfurt_usd_output_tokens",
        "price": 1.87,
        "currency": "USD",
        "source": "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        "unit": "per_1m_tokens",
        "region": "国际站法兰克福（欧盟） / International Frankfurt (EU)",
        "free_tokens": 0
      }
    ]
  },
  {
    "slug": "inclusionai-ling-3-2-air",
    "name": "Ling 3.2 Air",
    "owner": "inclusionai",
    "existing": true,
    "category": "text",
    "context": 1000000,
    "description": "Ling 3.2 Air. Alibaba Cloud Model Studio Beijing model ID antdigital/ling-3.2-air: CNY 2 input / 6 output per 1M tokens, no free quota. Context window up to 1M tokens. Sources: https://help.aliyun.com/zh/model-studio/model-pricing | https://help.aliyun.com/zh/model-studio/newly-released-models",
    "input": [
      "text",
      "image"
    ],
    "output": [
      "text"
    ],
    "unit": "per_1m_tokens",
    "url": "https://help.aliyun.com/zh/model-studio/newly-released-models",
    "channels": [
      {
        "owner": "qwen",
        "input": 2,
        "output": 6,
        "currency": "CNY",
        "source": "https://help.aliyun.com/zh/model-studio/model-pricing",
        "note": "Beijing / 华北2（北京）; antdigital/ling-3.2-air; no free quota / 无免费额度."
      }
    ]
  }
];
export const EVENING_CATALOG: AiCatalogItem[] = [
  {
    "slug": "qwen-audio-3.1-tts-flash",
    "name": "Qwen-Audio-3.1-TTS-Flash",
    "kind": "voice-model",
    "providerSlug": "qwen",
    "provider": "Alibaba Cloud (Qwen)",
    "status": "available",
    "pricing": "Domestic Beijing: ¥1.5/M input; ¥12/M output. See regional CNY/USD rates.",
    "unit": "1M tokens",
    "modelCategory": "speech",
    "inputModalities": [
      "text"
    ],
    "outputModalities": [
      "audio"
    ],
    "access": [
      "api"
    ],
    "capabilities": [],
    "bestFor": "Qwen-Audio-3.1-TTS-Flash official pricing.",
    "pricingUnit": "per_1m_tokens",
    "billingUnit": "per_1m_tokens",
    "currency": "CNY",
    "priceStatus": "priced",
    "pricingConfidence": "verified",
    "descriptionZh": "语音合成，输入和输出 Token 分别计费，以下均为每百万 Token。国内站 CNY：北京输入 ¥1.5、输出 ¥12，100 万 Token 免费额度；新加坡 ¥1.677/¥13.636；法兰克福（欧盟部署）¥1.677/¥13.636。国际站 USD：新加坡 $0.23/$1.87，100 万 Token 免费额度；北京 $0.212/$1.696；法兰克福（欧盟部署）$0.23/$1.87。其他地域未列免费额度。国内北京额度自开通百炼或模型发布较晚日期起 90 天；国际新加坡额度自开通、模型发布、申请通过较晚日期起 90 天。",
    "notes": "Text-to-speech; separately billed input/output tokens, per 1M. Domestic site CNY: Beijing ¥1.5/¥12 (1M free tokens), Singapore ¥1.677/¥13.636, Frankfurt (EU) ¥1.677/¥13.636. International site USD: Singapore $0.23/$1.87 (1M free tokens), Beijing $0.212/$1.696, Frankfurt (EU) $0.23/$1.87. No free quota listed for the other regions. Domestic Beijing quota lasts 90 days from activation or model release, whichever is later; international Singapore quota lasts 90 days from activation, model release or application approval, whichever is later.",
    "url": "https://help.aliyun.com/zh/model-studio/model-pricing",
    "sourceUrls": [
      {
        "label": "Official pricing and model documentation",
        "url": "https://help.aliyun.com/zh/model-studio/model-pricing",
        "publisher": "Alibaba Cloud (Qwen)"
      },
      {
        "label": "International USD pricing",
        "url": "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        "publisher": "Alibaba Cloud"
      }
    ],
    "lastVerified": "2026-12-14",
    "verifiedAt": "2026-12-14",
    "deferredDbSeed": true,
    "inputPricePer1M": 1.5,
    "pricePerUnit": 1.5,
    "outputPricePer1M": 12,
    "usageRates": [
      {
        "priceKind": "beijing_cny_input_tokens",
        "unit": "per_1m_tokens",
        "price": 1.5
      },
      {
        "priceKind": "beijing_cny_output_tokens",
        "unit": "per_1m_tokens",
        "price": 12
      }
    ],
    "deferredDbSeedScript": "seed:catalog-2026-12-14-evening-bailian -- --apply"
  }
];
