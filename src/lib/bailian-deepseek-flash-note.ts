export const BAILIAN_DEEPSEEK_FLASH_SOURCE = 'https://help.aliyun.com/zh/model-studio/model-pricing';
export const BAILIAN_DEEPSEEK_FLASH_VERIFIED = '2026-12-18';
export const BAILIAN_DEEPSEEK_FLASH_MODEL = 'deepseek-v4.1-flash-1214';

export const BAILIAN_DEEPSEEK_FLASH_RATES = [
  { region: 'beijing', peakInput: 2, peakOutput: 8, offPeakInput: 1, offPeakOutput: 4 },
  { region: 'singapore', peakInput: 2.188, peakOutput: 8.75, offPeakInput: 1.094, offPeakOutput: 4.375 },
] as const;

export function bailianDeepSeekFlashCopy(locale: string) {
  const zh = locale === 'zh';
  return {
    heading: zh ? `百炼 ${BAILIAN_DEEPSEEK_FLASH_MODEL} API 刊例` : `Model Studio ${BAILIAN_DEEPSEEK_FLASH_MODEL} API list prices`,
    body: zh
      ? '下表为按量计费刊例，单位为人民币元/每百万 Token；输入单价不含缓存命中价格，输出包含思维链与回答。华北2（北京）和新加坡国际部署的单价分别与同地域、同部署范围的 1017 版本相同。'
      : 'Pay-as-you-go list prices in CNY per million tokens. Input rates exclude cache-hit pricing; output includes reasoning and answers. Beijing and Singapore international deployment rates each match the 1017 version in the same region and deployment scope.',
    timing: zh
      ? '忙时：UTC+8 周一至周五 09:00–12:00、14:00–18:00；闲时：其余时段，周末（含调休补班的周末）及中国法定节假日全天为闲时。以响应结束时刻所属时段确定适用单价。'
      : 'Peak: UTC+8 Mon–Fri 09:00–12:00 and 14:00–18:00; off-peak: all other times, with weekends (including statutory make-up work weekends) and Chinese statutory holidays off-peak all day. The response completion time determines the applicable rate.',
    region: zh ? '地域 / 部署范围' : 'Region / deployment scope',
    peakInput: zh ? '忙时输入' : 'Peak input',
    peakOutput: zh ? '忙时输出' : 'Peak output',
    offPeakInput: zh ? '闲时输入' : 'Off-peak input',
    offPeakOutput: zh ? '闲时输出' : 'Off-peak output',
    rows: BAILIAN_DEEPSEEK_FLASH_RATES.map(rate => ({
      ...rate,
      label: rate.region === 'beijing'
        ? (zh ? '华北2（北京）' : 'China North 2 (Beijing)')
        : (zh ? '新加坡 / 国际部署' : 'Singapore / International deployment'),
    })),
    verifiedAt: zh ? '核验日期' : 'Last verified',
    source: zh ? '阿里云官方模型调用价格（中国站）' : 'Official Alibaba Cloud model pricing (China site)',
  };
}
