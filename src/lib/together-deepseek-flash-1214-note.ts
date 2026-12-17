export const TOGETHER_DEEPSEEK_FLASH_1214_SOURCE = 'https://www.together.ai/pricing';
export const TOGETHER_DEEPSEEK_FLASH_1214_VERIFIED = '2026-12-16';
export const TOGETHER_DEEPSEEK_FLASH_1214_MODEL = 'DeepSeek V4.1 Flash 1214';

export const TOGETHER_DEEPSEEK_FLASH_1214_RATES = {
  input: 0.24,
  cachedInput: 0.0048,
  output: 0.96,
} as const;

export function togetherDeepSeekFlash1214Copy(locale: string) {
  const zh = locale === 'zh';
  return {
    heading: zh
      ? `Together AI ${TOGETHER_DEEPSEEK_FLASH_1214_MODEL} 渠道刊例`
      : `Together AI ${TOGETHER_DEEPSEEK_FLASH_1214_MODEL} channel list prices`,
    body: zh
      ? '下表为 Together AI 渠道价，不是 DeepSeek 官方价；单位为美元（USD）/每百万 Token。'
      : 'These are Together AI channel rates, not official DeepSeek rates, in USD per million tokens.',
    previousVersion: zh
      ? 'Together AI 定价页仍列有 DeepSeek V4.1 Flash 1017；本注记补充 1214 渠道刊例，保留本页已有的 1017 渠道价。'
      : 'Together AI still lists DeepSeek V4.1 Flash 1017. This note adds 1214 channel list prices alongside the existing 1017 channel rates on this page.',
    model: zh ? '模型' : 'Model',
    input: zh ? '输入' : 'Input',
    cachedInput: zh ? '缓存输入' : 'Cached input',
    output: zh ? '输出' : 'Output',
    verifiedAt: zh ? '核验日期' : 'Last verified',
    source: zh ? 'Together AI 官方定价页' : 'Official Together AI pricing',
  };
}
