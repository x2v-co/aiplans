export const VOLCENGINE_AGENT_PLAN_OVERVIEW_SOURCE = 'https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-plan-overview.md';
export const VOLCENGINE_AGENT_PLAN_DISCOUNT_SOURCE = 'https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-model-discount.md';
export const VOLCENGINE_AGENT_PLAN_VERIFIED = '2026-12-15';
export const VOLCENGINE_AGENT_PLAN_TIERS = [
  { name: 'Small', cny: 40, afp: 20_000, supports1214: false },
  { name: 'Medium', cny: 200, afp: 100_000, supports1214: true },
  { name: 'Large', cny: 500, afp: 250_000, supports1214: true },
  { name: 'Max', cny: 1000, afp: 500_000, supports1214: true },
] as const;

export function volcengineAgentPlanCopy(locale: string) {
  const zh = locale === 'zh';
  return {
    heading: zh ? '火山方舟 Agent Plan 个人版' : 'Volcengine Ark Agent Plan (Personal)',
    body: zh
      ? '官方标准月价以 CNY（人民币）计费，月额度单位为 Agent 燃料值（AFP）。'
      : 'Official standard monthly prices in CNY (Chinese yuan). Monthly allowances are measured in Agent Fuel Points (AFP).',
    tiers: VOLCENGINE_AGENT_PLAN_TIERS.map(tier => ({
      name: tier.name,
      text: zh
        ? `¥${tier.cny}/月；${tier.afp.toLocaleString('en-US')} AFP/月；${tier.supports1214 ? '支持' : '不支持'} deepseek-v4.1-flash-1214。`
        : `¥${tier.cny}/month; ${tier.afp.toLocaleString('en-US')} AFP/month; deepseek-v4.1-flash-1214 ${tier.supports1214 ? 'supported' : 'not supported'}.`,
    })),
    discountHeading: zh ? 'deepseek-v4.1-flash-1214 限时三折' : 'deepseek-v4.1-flash-1214: limited-time 70% off',
    discount: zh
      ? '仅限 Agent/Coding Plan 个人版 Medium、Large 和 Max 套餐（Small 不支持）。2026-12-15 至 2027-01-31 23:59:59，模型抵扣系数为 0.75，即原抵扣系数 2.5 的 3 折。活动自动生效，无需申请。优惠调整的是模型的 AFP 抵扣系数，套餐月价与月额度不变。'
      : 'Only for Agent/Coding Plan Personal Medium, Large and Max tiers (Small is not supported). From 2026-12-15 through 2027-01-31 23:59:59, the model deduction coefficient is 0.75, or 30% of the original 2.5 (70% off). The offer takes effect automatically; no application is needed. It changes the model’s AFP deduction coefficient; monthly plan prices and allowances stay the same.',
    longTerm: zh
      ? '限时活动结束后，长期模型抵扣系数为 1.25，即原抵扣系数 2.5 的 5 折。具体规则以官方活动页为准。'
      : 'After the limited-time offer ends, the long-term model deduction coefficient is 1.25, or 50% of the original 2.5 (50% off). See the official offer page for the applicable rules.',
    verifiedAt: zh ? '核验日期' : 'Last verified',
    overviewSource: zh ? '火山引擎官方套餐概览' : 'Official Volcengine plan overview',
    discountSource: zh ? '火山引擎官方模型折扣活动' : 'Official Volcengine model discount offer',
  };
}
