import data from '../../public/reports/google-ai-ultra-5x-gemini4-2026-12-18.json';

/** x2v first-party measurement of Google AI Ultra (5x) Antigravity Gemini pool; not an official Google quota. */
export const GOOGLE_ULTRA_5X_QUOTA_DATE = data.date;
export const GOOGLE_ULTRA_5X_QUOTA_REPORT = '/reports/google-ai-ultra-5x-gemini4-2026-12-18.md';
export const GOOGLE_ULTRA_5X_QUOTA_LEDGER = '/reports/google-ai-ultra-5x-gemini4-2026-12-18.json';
export const GOOGLE_ULTRA_5X_PRICING_SOURCE = data.pricing.source;

const COPY = {
  zh: {
    heading: 'Google AI Ultra (5x)（$99.99/月）Antigravity Gemini 池实测',
    verifiedAt: '实测日期',
    window: '窗口',
    neon: 'gemini-4-neon（$3 / $15 / $0.15）',
    carbon: 'gemini-4-carbon（$4 / $20 / $0.20）',
    w5h: '5 小时（实测）',
    wWeek: '周（实测）',
    wMonth: '月（周 × 4.35，粗估）',
    r5hNeon: '≈ $150（$149.96–$150.04）',
    r5hCarbon: '≈ $50（$49.27–$50.00）',
    rWeekNeon: '≈ $600（$599.75–$600.23）',
    rWeekCarbon: '≈ $200（$197.06–$200.01）',
    rMonthNeon: '≈ $2,610（约 26× 月费）',
    rMonthCarbon: '≈ $870（约 8.7× 月费）',
    notes: [
      '来源：x2v 实测（2026-12-18，Google Antigravity CLI agy v1.6.0，账号持有人确认 Ultra 5x $99.99/月），非 Google 官方额度承诺。',
      '方法：顺序运行 6 个批次（15 轮有效调用，覆盖普通输入、长输出含思考 token 及 78%–93% 隐式缓存读取），每轮前后读取 agy usage --json 64 位浮点余量。',
      '关键规律：5 小时窗口精确等于周窗口的 25%（1:4）；单模型内严格按公开 Standard API 标价线性扣量；同属 Gemini Models 共享池下，gemini-4-neon 换得的 API 美元价值是 gemini-4-carbon 的精确 3.0 倍（$600/周 vs $200/周），两者共享同一池、容量不可相加。',
      '边界：仅测 Antigravity Gemini Models 池；未计入独立的 Claude/GPT 池（3p-weekly/3p-5h 全程保持 100% 未动用）、Gemini 应用、AI Studio 赠送额度及其他权益；仅适用于 Ultra (5x)，不代表 Ultra (20x) 或 Pro。',
    ],
    report: '完整实测报告（Markdown）',
    ledger: '脱敏逐次账本（JSON）',
    pricingSource: 'Gemini API 官方标价',
    question: 'Google AI Ultra (5x) 在 Antigravity 里能换多少 API 额度？',
  },
  en: {
    heading: 'Google AI Ultra (5x) ($99.99/mo) Antigravity Gemini Pool Measurement',
    verifiedAt: 'Measured',
    window: 'Window',
    neon: 'gemini-4-neon ($3 / $15 / $0.15)',
    carbon: 'gemini-4-carbon ($4 / $20 / $0.20)',
    w5h: '5 hours (measured)',
    wWeek: 'Week (measured)',
    wMonth: 'Month (week × 4.35, rough)',
    r5hNeon: '≈ $150 ($149.96–$150.04)',
    r5hCarbon: '≈ $50 ($49.27–$50.00)',
    rWeekNeon: '≈ $600 ($599.75–$600.23)',
    rWeekCarbon: '≈ $200 ($197.06–$200.01)',
    rMonthNeon: '≈ $2,610 (≈ 26× fee)',
    rMonthCarbon: '≈ $870 (≈ 8.7× fee)',
    notes: [
      'Source: x2v first-party measurement (2026-12-18, Google Antigravity CLI agy v1.6.0, owner-confirmed Ultra 5x at $99.99/mo); not an official Google allowance.',
      'Method: 6 sequential batches (15 valid calls across fresh-input, output-heavy with thinking tokens, and 78%–93% implicit cache reads), reading 64-bit float remaining fractions via agy usage --json before and after each call.',
      'Key finding: 5-hour limit is exactly 25% of weekly (1:4). Within each model, deductions scale linearly with public Standard API list price. Inside the shared Gemini Models pool, gemini-4-neon yields exactly 3.0× the API dollar value of gemini-4-carbon ($600/wk vs $200/wk); both share one pool and capacities cannot be added.',
      'Scope: Covers only the Antigravity Gemini Models pool; excludes the separate Claude/GPT pool (3p-weekly/3p-5h stayed at 100% untouched), Gemini web app, AI Studio credits, and other perks. Applies only to Ultra (5x), not Ultra (20x) or Pro.',
    ],
    report: 'Full report (Markdown, Chinese)',
    ledger: 'Sanitized per-call ledger (JSON)',
    pricingSource: 'Gemini API list pricing',
    question: 'How much API value does Google AI Ultra (5x) provide in Antigravity?',
  },
} as const;

export const googleAiUltraQuotaCopy = (locale: string) => (locale === 'zh' ? COPY.zh : COPY.en);

export function googleAiUltraQuotaRows(locale: string) {
  const c = googleAiUltraQuotaCopy(locale);
  return [
    [c.w5h, c.r5hNeon, c.r5hCarbon],
    [c.wWeek, c.rWeekNeon, c.rWeekCarbon],
    [c.wMonth, c.rMonthNeon, c.rMonthCarbon],
  ] as const;
}

export function googleAiUltraQuotaFaq(locale: string) {
  const c = googleAiUltraQuotaCopy(locale);
  const rows = googleAiUltraQuotaRows(locale)
    .map(([w, neon, carbon]) => `${w}: ${c.neon} ${neon}; ${c.carbon} ${carbon}.`)
    .join(' ');
  return {
    question: c.question,
    answer: `${c.verifiedAt}: ${GOOGLE_ULTRA_5X_QUOTA_DATE}. ${rows} ${c.notes.join(' ')}`,
  };
}
