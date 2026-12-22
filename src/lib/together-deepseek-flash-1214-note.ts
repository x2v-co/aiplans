export const TOGETHER_DEEPSEEK_FLASH_1214_SOURCE = 'https://www.together.ai/pricing';
export const TOGETHER_DEEPSEEK_FLASH_1214_VERIFIED = '2026-12-18';
export const TOGETHER_DEEPSEEK_FLASH_1214_MODEL = 'DeepSeek V4.1 Flash 1214';
export const TOGETHER_DEEPSEEK_FLASH_1214_FAST_MODEL = 'DeepSeek V4.1 Flash 1214 Fast';

export const TOGETHER_DEEPSEEK_FLASH_1214_RATES = {
  input: 0.24,
  cachedInput: 0.0048,
  output: 0.96,
} as const;

export const TOGETHER_DEEPSEEK_FLASH_1214_FAST_RATES = {
  input: 0.48,
  cachedInput: 0.0096,
  output: 1.92,
} as const;

export const TOGETHER_DEEPSEEK_FLASH_1214_ROWS = [
  {
    model: TOGETHER_DEEPSEEK_FLASH_1214_MODEL,
    rates: TOGETHER_DEEPSEEK_FLASH_1214_RATES,
  },
  {
    model: TOGETHER_DEEPSEEK_FLASH_1214_FAST_MODEL,
    rates: TOGETHER_DEEPSEEK_FLASH_1214_FAST_RATES,
  },
] as const;

export function togetherDeepSeekFlash1214Copy(locale: string) {
  const zh = locale === 'zh';
  return {
    heading: zh
      ? `Together AI ${TOGETHER_DEEPSEEK_FLASH_1214_MODEL} / 1214 Fast 渠道刊例`
      : `Together AI ${TOGETHER_DEEPSEEK_FLASH_1214_MODEL} / 1214 Fast channel list prices`,
    body: zh
      ? '下表为 Together AI 渠道价，不是 DeepSeek 官方价；单位为美元（USD）/每百万 Token。'
      : 'These are Together AI channel rates, not official DeepSeek rates, in USD per million tokens.',
    previousVersion: zh
      ? 'Together AI 同区还列有 DeepSeek V4.1 Flash 1017 及 1017 Fast（输入 $0.60 / 缓存输入 $0.012 / 输出 $2.40，每百万 Token）；本注记补充 1214 与 1214 Fast 渠道刊例，保留本页已有的 1017 渠道价。'
      : 'Together AI also lists DeepSeek V4.1 Flash 1017 and 1017 Fast ($0.60 input / $0.012 cached input / $2.40 output per million tokens) in the same section. This note adds 1214 and 1214 Fast channel list prices alongside the existing 1017 channel rates on this page.',
    model: zh ? '模型' : 'Model',
    input: zh ? '输入' : 'Input',
    cachedInput: zh ? '缓存输入' : 'Cached input',
    output: zh ? '输出' : 'Output',
    verifiedAt: zh ? '核验日期' : 'Last verified',
    source: zh ? 'Together AI 官方定价页' : 'Official Together AI pricing',
  };
}
