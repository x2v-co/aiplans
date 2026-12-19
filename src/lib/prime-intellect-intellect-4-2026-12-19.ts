export const PRIME_INTELLECT_VERIFIED = '2026-12-19';
export const PRIME_INTELLECT_RELEASED = '2026-12-18';
export const PRIME_INTELLECT_WEBSITE = 'https://www.primeintellect.ai';
export const PRIME_INTELLECT_DOCS = 'https://docs.primeintellect.ai/inference/overview';
export const PRIME_INTELLECT_BLOG = 'https://www.primeintellect.ai/blog/intellect-4';
export const PRIME_INTELLECT_HF = 'https://huggingface.co/PrimeIntellect/INTELLECT-4';
export const PRIME_INFERENCE_API = 'https://api.pinference.ai/api/v1/models';
export const OPENROUTER_API = 'https://openrouter.ai/api/v1/models';

export const PRIME_INTELLECT_PROVIDER_SLUG = 'prime-intellect';
export const INTELLECT_4_PAID_SLUG = 'prime-intellect-intellect-4';
export const INTELLECT_4_FREE_SLUG = 'prime-intellect-intellect-4-free';

/** Manual seed metadata for the database-backed /models pages. */
export const PRIME_INTELLECT_INTELLECT_4 = {
  slug: INTELLECT_4_PAID_SLUG,
  name: 'INTELLECT-4',
  providerSlug: PRIME_INTELLECT_PROVIDER_SLUG,
  parameters: '284B',
  activeParameters: '13B',
  contextWindow: 1_048_576,
  maxOutputTokens: 131_072,
  openSource: true,
  license: 'MIT',
  licenseUrl: PRIME_INTELLECT_HF,
  releasedAt: PRIME_INTELLECT_RELEASED,
  inputModalities: ['text'] as const,
  outputModalities: ['text'] as const,
  capabilities: ['reasoning', 'tool-calling', 'structured-outputs'] as const,
  pricingUnit: 'per_1m_tokens',
  inputPricePer1M: 0.1,
  outputPricePer1M: 0.4,
  cachedInputPricePer1M: 0.01,
  cacheWritePricePer1M: 0.1,
  currency: 'USD',
  url: PRIME_INTELLECT_BLOG,
  weightsUrl: PRIME_INTELLECT_HF,
  verifiedAt: PRIME_INTELLECT_VERIFIED,
  deferredDbSeed: true,
  deferredDbSeedScript: 'seed:catalog-2026-12-19-prime-intellect -- --apply',
  description:
    `INTELLECT-4 by Prime Intellect (released ${PRIME_INTELLECT_RELEASED}): 284B total / 13B active Mixture-of-Experts model post-trained from DeepSeek-V4-Flash-Base as a native recursive language model (RLM) for long-running agentic work. MIT open weights (${PRIME_INTELLECT_HF}). 1M context window (1,048,576 tokens), 131,072 max output tokens, text-to-text, reasoning efforts low/high/max (default max), tool calling, and structured outputs. Official Prime Inference API (PrimeIntellect/INTELLECT-4) and OpenRouter (prime-intellect/intellect-4): $0.10 input / $0.40 output / $0.01 cache read per 1M tokens USD (Prime Inference cache write $0.10/1M noted separately). Sources: ${PRIME_INTELLECT_BLOG} ; ${PRIME_INFERENCE_API} ; ${OPENROUTER_API}. Verified ${PRIME_INTELLECT_VERIFIED}.`,
  descriptionZh:
    `Prime Intellect 发布的 INTELLECT-4（${PRIME_INTELLECT_RELEASED} 发布）：284B 总参数 / 13B 激活参数的混合专家（MoE）模型，基于 DeepSeek-V4-Flash-Base 后训练，定位为面向长程智能体任务的原生递归语言模型（RLM）。采用 MIT 开源协议（权重：${PRIME_INTELLECT_HF}）。支持 1M 上下文窗口（1,048,576 tokens）、131,072 最大输出 tokens、纯文本输入输出、low/high/max 三档推理强度（默认 max）、工具调用与结构化输出。Prime Inference 官方 API（PrimeIntellect/INTELLECT-4）与 OpenRouter（prime-intellect/intellect-4）单价均为每百万 tokens（USD）输入 $0.10、输出 $0.40、缓存读取 $0.01（Prime Inference 缓存写入 $0.10/1M 另注）。来源：${PRIME_INTELLECT_BLOG} ；${PRIME_INFERENCE_API} ；${OPENROUTER_API}，核对日期 ${PRIME_INTELLECT_VERIFIED}。`,
} as const;

export const PRIME_INTELLECT_INTELLECT_4_FREE = {
  slug: INTELLECT_4_FREE_SLUG,
  name: 'INTELLECT-4 (free)',
  providerSlug: PRIME_INTELLECT_PROVIDER_SLUG,
  parameters: '284B',
  activeParameters: '13B',
  contextWindow: 1_048_576,
  maxOutputTokens: 131_072,
  openSource: true,
  license: 'MIT',
  licenseUrl: PRIME_INTELLECT_HF,
  releasedAt: PRIME_INTELLECT_RELEASED,
  inputModalities: ['text'] as const,
  outputModalities: ['text'] as const,
  capabilities: ['reasoning', 'tool-calling', 'structured-outputs'] as const,
  pricingUnit: 'per_1m_tokens',
  inputPricePer1M: 0,
  outputPricePer1M: 0,
  cachedInputPricePer1M: null,
  currency: 'USD',
  url: PRIME_INTELLECT_BLOG,
  weightsUrl: PRIME_INTELLECT_HF,
  verifiedAt: PRIME_INTELLECT_VERIFIED,
  deferredDbSeed: true,
  deferredDbSeedScript: 'seed:catalog-2026-12-19-prime-intellect -- --apply',
  description:
    `Free route of INTELLECT-4 by Prime Intellect (released ${PRIME_INTELLECT_RELEASED}): same 284B total / 13B active MoE open-weights model (MIT, ${PRIME_INTELLECT_HF}) with 1M context window (1,048,576 tokens), 131,072 max output tokens, text-to-text, reasoning efforts low/high/max (default max), tool calling, and structured outputs. Available at $0 input / $0 output per 1M tokens USD (no cache-read rate) via Prime Inference official free route (PrimeIntellect/INTELLECT-4-free, non ZDR) and OpenRouter (prime-intellect/intellect-4:free). Sources: ${PRIME_INTELLECT_BLOG} ; ${PRIME_INFERENCE_API} ; ${OPENROUTER_API}. Verified ${PRIME_INTELLECT_VERIFIED}.`,
  descriptionZh:
    `Prime Intellect INTELLECT-4 的免费路由（${PRIME_INTELLECT_RELEASED} 发布）：与付费版相同的 284B 总参数 / 13B 激活参数 MoE 开源模型（MIT，${PRIME_INTELLECT_HF}），支持 1M 上下文窗口（1,048,576 tokens）、131,072 最大输出 tokens、纯文本输入输出、low/high/max 三档推理强度（默认 max）、工具调用与结构化输出。Prime Inference 官方免费路由（PrimeIntellect/INTELLECT-4-free，非 ZDR）与 OpenRouter（prime-intellect/intellect-4:free）均为 $0 输入 / $0 输出（每百万 tokens USD，无缓存读取费率）。来源：${PRIME_INTELLECT_BLOG} ；${PRIME_INFERENCE_API} ；${OPENROUTER_API}，核对日期 ${PRIME_INTELLECT_VERIFIED}。`,
} as const;

export const PRIME_INTELLECT_MODELS = [
  PRIME_INTELLECT_INTELLECT_4,
  PRIME_INTELLECT_INTELLECT_4_FREE,
] as const;
