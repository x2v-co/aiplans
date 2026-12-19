export const QWEN_TOKEN_PLAN_CN_SOURCE = 'https://help.aliyun.com/zh/model-studio/token-plan-personal-overview';
export const QWEN_TOKEN_PLAN_INTL_SOURCE = 'https://www.alibabacloud.com/help/en/model-studio/token-plan-personal-overview';
export const QWEN_TOKEN_PLAN_VERIFIED = '2026-12-08';
export const QWEN_TOKEN_PLAN_NIGHT_VERIFIED = '2026-12-18';
export const QWEN_TOKEN_PLAN_OFFPEAK_MODELS = [
  'deepseek-v4-pro-0813',
  'deepseek-v4-flash-0731',
  'deepseek-v4.1-flash-1214',
  'deepseek-v4.1-flash-1017',
  'deepseek-v4.1-flash',
] as const;
export const QWEN_TOKEN_PLAN_NIGHT_MODELS = [
  'qwen3.8-max',
  'qwen3.8-flash',
] as const;
export const QWEN_TOKEN_PLAN_NEW_USER_UNTIL = '2027-01-01 00:00:00 UTC+8';
export const QWEN_TOKEN_PLAN_TIERS = [
  { tier: 'lite', name: 'Lite', credits: 20_000, cny: 39, usd: 6, newCny: 19.5, newUsd: 3, concurrent: '1-2' },
  { tier: 'essential', name: 'Essential', credits: 45_000, cny: 79, usd: 10, newCny: 39.5, newUsd: 5, concurrent: '2-3' },
  { tier: 'standard', name: 'Standard', credits: 80_000, cny: 139, usd: 18, newCny: null, newUsd: null, concurrent: '3-4' },
  { tier: 'pro', name: 'Pro', credits: 200_000, cny: 312, usd: 43, newCny: null, newUsd: null, concurrent: '6-8' },
] as const;

/** Product information stays visible after the dated new-user offer ends. */
export function qwenTokenPlanCopy(locale: string) {
  const zh = locale === 'zh';
  return {
    heading: zh ? '百炼 Token Plan 个人版' : 'Model Studio Token Plan (Personal)',
    body: zh
      ? '以下为官方标准月价：北京地域仅支持 CNY（人民币），新加坡地域仅支持 USD（美元）。按 Credits 计费，每月未用完的 Credits 不结转。仅限在编程或智能体工具中交互使用，不支持批量任务或后端服务。新客半价仅适用于 Lite、Essential，且同一用户下所有账号均从未购买过 Token Plan 个人版。新客限时价有效期至 2027-01-01 00:00:00（UTC+8）。Standard、Pro 无新客半价，包含 Harness 权益；Lite、Essential 不包含。'
      : 'Official standard monthly list prices below: Beijing region only in CNY; Singapore region only in USD. Billed in Credits; unused monthly Credits do not roll over. Interactive use in coding/agent tools only, not batch tasks or backend services. New-user half price applies to Lite and Essential only, provided all accounts under the same user have never bought Token Plan Personal. The limited-time new-user price is valid until 2027-01-01 00:00:00 UTC+8. Standard and Pro have no new-user half price and include Harness benefits; Lite and Essential do not.',
    offPeakDiscount: zh
      ? `中国站 Token Plan 个人版限时空闲时段折扣：空闲时段（UTC+8 周一至周五 09:00–12:00、14:00–18:00 以外时段；周末含调休补班的周末及中国法定节假日全天为闲时）调用 ${QWEN_TOKEN_PLAN_OFFPEAK_MODELS.join('、')} 共 5 款模型享 5 折。`
      : `Limited-time off-peak discount for Token Plan Personal on the China site: during off-peak hours (outside UTC+8 Mon–Fri 09:00–12:00 and 14:00–18:00; weekends including statutory make-up work weekends and Chinese statutory holidays all day), calls to 5 models (${QWEN_TOKEN_PLAN_OFFPEAK_MODELS.join(', ')}) receive 50% off.`,
    nightDiscount: zh
      ? `中国站 Token Plan 个人版限时夜间折扣：每晚 22:00 至次日 08:00（UTC+8），调用 ${QWEN_TOKEN_PLAN_NIGHT_MODELS.join(' / ')} 享 4 折。`
      : `Limited-time night discount for Token Plan Personal on the China site: every night 22:00–08:00 the next day (UTC+8), calls to ${QWEN_TOKEN_PLAN_NIGHT_MODELS.join(' / ')} are billed at 40% of the standard rate (60% off).`,
    discountTerms: zh
      ? '活动内容和有效期以官方最新说明为准。'
      : 'Offer terms and validity are subject to the latest official documentation.',
    tiers: QWEN_TOKEN_PLAN_TIERS.map(tier => ({
      name: tier.name,
      text: zh
        ? `${tier.credits.toLocaleString('en-US')} Credits/月；标准月价 ¥${tier.cny} / US$${tier.usd}；${tier.newCny == null ? '无新客半价' : `新客月价 ¥${tier.newCny} / US$${tier.newUsd}`}；并发智能体 ${tier.concurrent}。`
        : `${tier.credits.toLocaleString('en-US')} Credits/month; standard ¥${tier.cny} / US$${tier.usd} per month; ${tier.newCny == null ? 'no new-user half price' : `new-user ¥${tier.newCny} / US$${tier.newUsd} per month`}; concurrent agents ${tier.concurrent}.`,
    })),
    verifiedAt: zh ? '核验日期' : 'Last verified',
    cnSource: zh ? '阿里云官方说明（中国站）' : 'Official Alibaba Cloud documentation (China)',
    intlSource: zh ? '阿里云官方说明（国际站）' : 'Official Alibaba Cloud documentation (International)',
  };
}
