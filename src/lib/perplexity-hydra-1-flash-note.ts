export const PERPLEXITY_HYDRA_1_FLASH_SOURCE = 'https://docs.perplexity.ai/docs/agent-api/models';
export const PERPLEXITY_HYDRA_1_FLASH_ORCHESTRATOR_SOURCE = 'https://docs.perplexity.ai/docs/orchestrator/models';
export const PERPLEXITY_HYDRA_1_FLASH_VERIFIED = '2026-12-17';
export const PERPLEXITY_HYDRA_1_FLASH_MODEL = 'perplexity/hydra-1-flash';
export const PERPLEXITY_HYDRA_1_FLASH_CONTEXT = '1,048,576';
export const PERPLEXITY_HYDRA_1_FLASH_MAX_OUTPUT = '32,768';

export const PERPLEXITY_HYDRA_1_FLASH_RATES = {
  input: 0.15,
  output: 0.5,
  cacheRead: 0.03,
} as const;

export function perplexityHydra1FlashCopy(locale: string) {
  const zh = locale === 'zh';
  return {
    heading: zh
      ? `Perplexity 官方 ${PERPLEXITY_HYDRA_1_FLASH_MODEL} 刊例`
      : `Perplexity official ${PERPLEXITY_HYDRA_1_FLASH_MODEL} list prices`,
    body: zh
      ? '下表为 Perplexity 官方刊例，单位为美元（USD）/每百万 Token；仅列 Perplexity 官方模型，不包含 Orchestrator API 上的第三方模型价格。'
      : 'Official Perplexity list prices in USD per million tokens. Only Perplexity’s own model is listed; third-party Orchestrator API models are not included.',
    availability: zh
      ? '自 2026-12-16 起在 Perplexity Agent API 与 Orchestrator API 上架。'
      : 'Available on the Perplexity Agent API and Orchestrator API since 2026-12-16.',
    limits: zh
      ? `上下文窗口 ${PERPLEXITY_HYDRA_1_FLASH_CONTEXT} tokens；最大输出 ${PERPLEXITY_HYDRA_1_FLASH_MAX_OUTPUT} tokens。`
      : `Context window ${PERPLEXITY_HYDRA_1_FLASH_CONTEXT} tokens; maximum output ${PERPLEXITY_HYDRA_1_FLASH_MAX_OUTPUT} tokens.`,
    model: zh ? '模型' : 'Model',
    input: zh ? '输入' : 'Input',
    output: zh ? '输出' : 'Output',
    cacheRead: zh ? '缓存读取' : 'Cache read',
    verifiedAt: zh ? '核验日期' : 'Last verified',
    source: zh ? 'Perplexity Agent API 官方模型文档' : 'Official Perplexity Agent API models documentation',
    orchestratorSource: zh ? 'Perplexity Orchestrator API 模型文档' : 'Perplexity Orchestrator API models documentation',
  };
}
