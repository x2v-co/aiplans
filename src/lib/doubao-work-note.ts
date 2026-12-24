/** Static informational copy only; does not alter catalog plans or prices. */
export const DOUBAO_WORK_VERIFIED = '2026-12-23';

export const DOUBAO_WORK_NOTE = {
  heading: {
    en: 'Doubao Work (豆包工作): subscription and Kimi K3.2 Flash offer',
    zh: '豆包工作：订阅与 Kimi K3.2 Flash 限时优惠',
  },
  body: {
    en: 'On 2026-12-22, Doubao Work added Kimi K3.2 Flash as a selectable model. Usage is deducted from the user’s Doubao subscription quota, with a limited-time quota consumption multiplier of 0.08x. The offer’s end date has not been announced.',
    zh: '2026-12-22，豆包工作新增可选模型 Kimi K3.2 Flash，使用额度统一从用户的豆包订阅中扣减。限时优惠期间额度消耗倍率为 0.08x，结束日期未公布。',
  },
  model: {
    en: 'According to The Paper, Kimi K3.2 Flash is Kimi’s first Flash model, with a 1M-token context window and native image and video input. The official Doubao web app displayed a “新上线 0.08x” (newly launched, 0.08x) tag beside the model in Doubao Work when checked on 2026-12-23.',
    zh: '据澎湃新闻报道，Kimi K3.2 Flash 是 Kimi 的首个 Flash 模型，支持 1M tokens 上下文及原生图片、视频输入。2026-12-23 核验时，豆包官方网页版在豆包工作中的该模型旁显示“新上线 0.08x”标签。',
  },
  pricingHeading: {
    en: 'Official team / enterprise seat plans',
    zh: '官方团队 / 企业席位套餐',
  },
  pricingBody: {
    en: 'The official Doubao Work pricing page lists team / enterprise seat plans only. Personal-plan pricing is not listed on the official Doubao Work pricing page.',
    zh: '豆包工作官方定价页仅列出团队 / 企业席位套餐；个人版价格官方定价页未列出。',
  },
  plans: {
    en: [
      'Standard (标准套餐, Doubao team subscription, teams of 1–500): ¥99 / seat / month with monthly billing; ¥990 / seat / year with annual billing (equivalent to ¥82.5 / seat / month). Base points: 1,000 / seat / month; limited-time bonus: 500 / seat / month.',
      'Navigator (领航套餐, enterprises with higher AI usage): ¥198 / seat / month with monthly billing; ¥1,988 / seat / year with annual billing (equivalent to ¥166 / seat / month). Base points: 2,000 / seat / month; limited-time bonus: 2,000 / seat / month.',
      'Advanced custom solution (高阶定制方案): custom quote / contact sales; no listed price.',
    ],
    zh: [
      '标准套餐（豆包团队订阅，1～500 人团队）：月付 ¥99 / 席 / 月；年付 ¥990 / 席 / 年（折合 ¥82.5 / 席 / 月）。基础点数 1,000 点/席/月，限时加赠 500 点/席/月。',
      '领航套餐（面向 AI 用量较大的企业）：月付 ¥198 / 席 / 月；年付 ¥1,988 / 席 / 年（折合 ¥166 / 席 / 月）。基础点数 2,000 点/席/月，限时加赠 2,000 点/席/月。',
      '高阶定制方案：定制化报价 / 联系销售，未列出价格。',
    ],
  },
  bonus: {
    en: 'Limited-time bonus points apply to new purchases, add-ons or renewals before December 31. Bonus points are issued monthly during the subscription and shared within the organization; unused points reset monthly.',
    zh: '限时加赠点数：12 月 31 日前新购、增购或续费可获赠；赠送点数在订阅期间按月发放，组织内共享，未使用点数每月重置。',
  },
  verifiedAtLabel: {
    en: 'Last verified',
    zh: '核验日期',
  },
} as const;

export const DOUBAO_WORK_SOURCES = [
  {
    label: {
      en: 'The Paper report (2026-12-22 21:05)',
      zh: '澎湃新闻报道（2026-12-22 21:05）',
    },
    url: 'https://www.thepaper.cn/newsDetail_forward_34762213',
  },
  {
    label: {
      en: 'Official Doubao web app',
      zh: '豆包官方网页版',
    },
    url: 'https://www.doubao.com/',
  },
  {
    label: {
      en: 'Official Doubao Work pricing',
      zh: '豆包工作官方定价页',
    },
    url: 'https://www.doubao.com/work/pricing',
  },
] as const;
