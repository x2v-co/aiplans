export const QWEN_OMNI_REALTIME_SOURCE = 'https://help.aliyun.com/zh/model-studio/model-pricing';
export const QWEN_OMNI_REALTIME_VERIFIED = '2026-12-18';

export const QWEN_OMNI_REALTIME_RATES = [
  { region: 'beijing', model: 'qwen3.5-omni-plus-realtime', inputTextImage: 10, inputAudio: 80, outputText: 60, outputAudio: 300 },
  { region: 'beijing', model: 'qwen3.5-omni-flash-realtime', inputTextImage: 3.3, inputAudio: 27, outputText: 20, outputAudio: 107 },
  { region: 'singapore', model: 'qwen3.5-omni-plus-realtime', inputTextImage: 15.74, inputAudio: 123.65, outputText: 92.93, outputAudio: 464.64 },
  { region: 'singapore', model: 'qwen3.5-omni-flash-realtime', inputTextImage: 4.12, inputAudio: 33.72, outputText: 24.73, outputAudio: 132.65 },
] as const;

export function qwenOmniRealtimeCopy(locale: string) {
  const zh = locale === 'zh';
  return {
    heading: zh
      ? '百炼 Qwen3.5-Omni-Realtime 语音输出计费与 API 刊例'
      : 'Model Studio Qwen3.5-Omni-Realtime voice output billing & API list prices',
    billingRule: zh
      ? '输出语音时，Qwen3.8-Omni-Flash-Realtime 和 Qwen3.5-Omni-Realtime 系列模型的音频及对应文本分别按音频输出和文本输出单价计费。'
      : 'When outputting voice, for Qwen3.8-Omni-Flash-Realtime and Qwen3.5-Omni-Realtime series models, audio output and corresponding text output are billed separately at audio output and text output unit prices.',
    unitNote: zh
      ? '下表为按量计费刊例，单位为人民币元/每百万 Token。'
      : 'Pay-as-you-go list prices in CNY per million tokens.',
    region: zh ? '地域 / 部署范围' : 'Region / deployment scope',
    model: zh ? '模型' : 'Model',
    inputTextImage: zh ? '文本/图像输入' : 'Input text/image',
    inputAudio: zh ? '音频输入' : 'Input audio',
    outputText: zh ? '文本输出' : 'Output text',
    outputAudio: zh ? '音频输出' : 'Output audio',
    rows: QWEN_OMNI_REALTIME_RATES.map(rate => ({
      ...rate,
      regionLabel: rate.region === 'beijing'
        ? (zh ? '华北2（北京）' : 'China North 2 (Beijing)')
        : (zh ? '新加坡 / 国际部署' : 'Singapore / International deployment'),
    })),
    verifiedAt: zh ? '核验日期' : 'Last verified',
    source: zh ? '阿里云官方模型调用价格（中国站）' : 'Official Alibaba Cloud model pricing (China site)',
  };
}
