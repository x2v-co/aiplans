import { CLAUDE_PRO_QUOTA_DATE } from '@/lib/claude-pro-opus55';
import { CODEX_QUOTA_DATE } from '@/lib/codex-pro200';
import { GOOGLE_ULTRA_5X_QUOTA_DATE } from '@/lib/google-ai-ultra-5x';

export type QuotaBenchSpokeSlug =
  | 'claude-pro'
  | 'google-ai-ultra-5x'
  | 'codex-pro-200'
  | 'volcengine-pro'
  | 'cursor-ultra-legacy';

export interface QuotaBenchSpoke {
  slug: QuotaBenchSpokeSlug;
  /** Legacy anchor on /quota-bench preserved on the Hub card for backward compatibility. */
  legacyAnchorId: string;
  date: string;
  feeLabel: { zh: string; en: string };
  multipleLabel: { zh: string; en: string };
  headlineValue: { zh: string; en: string };
  planName: { zh: string; en: string };
  modelSummary: string;
  title: { zh: string; en: string };
  description: { zh: string; en: string };
  summary: { zh: string; en: string };
  relatedGuide?: { path: string; label: { zh: string; en: string } };
  reportSource:
    | { kind: 'claude-pro' }
    | { kind: 'google-ai-ultra-5x' }
    | { kind: 'bench-record'; recordId: 'codex-pro' | 'volcengine-pro' | 'cursor-ultra' };
}

export const QUOTA_BENCH_SPOKES: readonly QuotaBenchSpoke[] = [
  {
    slug: 'claude-pro',
    legacyAnchorId: 'claude-pro-quota',
    date: CLAUDE_PRO_QUOTA_DATE,
    feeLabel: { zh: '$20 / 月', en: '$20 / mo' },
    multipleLabel: { zh: '约 42–70×', en: '~42–70×' },
    headlineValue: { zh: '≈ $800–1,390 / 月（粗估）', en: '≈ $800–1,390 / mo (rough)' },
    planName: { zh: 'Claude Pro', en: 'Claude Pro' },
    modelSummary: 'claude-opus-5-5',
    title: {
      zh: 'Claude Pro 额度实测报告（42–70× 月费倍数）| aiplans',
      en: 'Claude Pro Quota Measurement (42–70× Fee Multiple) | aiplans',
    },
    description: {
      zh: 'x2v 实测 Claude Pro（$20/月）在 Opus 5.5 输出为主与 Agent 负载下的 5 小时与周额度，按 API 标价折合约 $800–1,390/月（42–70×）。',
      en: 'x2v first-party measurement of Claude Pro ($20/mo) 5-hour and weekly quota on Opus 5.5 across output-heavy and agentic workloads (≈ $800–1,390/mo API value, 42–70×).',
    },
    summary: {
      zh: '5 小时与周窗口独立实测，按输出为主与 Agent（缓存读为主）两类负载分别折算；月额度按周 × 4.35 推算。',
      en: 'Native 5-hour and weekly measurements split across output-heavy and cache-read agentic workloads; monthly value projected via week × 4.35.',
    },
    relatedGuide: {
      path: '/guides/claude-pro-opus-5-5-quota',
      label: { zh: '阅读 Claude Pro Opus 5.5 额度完整指南', en: 'Read full Claude Pro Opus 5.5 quota guide' },
    },
    reportSource: { kind: 'claude-pro' },
  },
  {
    slug: 'google-ai-ultra-5x',
    legacyAnchorId: 'google-ai-ultra-5x-quota',
    date: GOOGLE_ULTRA_5X_QUOTA_DATE,
    feeLabel: { zh: '$99.99 / 月', en: '$99.99 / mo' },
    multipleLabel: { zh: 'Neon 26× · Carbon 8.7×', en: 'Neon 26× · Carbon 8.7×' },
    headlineValue: { zh: 'Neon $600/周 · Carbon $200/周', en: 'Neon $600/wk · Carbon $200/wk' },
    planName: { zh: 'Google AI Ultra (5x)', en: 'Google AI Ultra (5x)' },
    modelSummary: 'gemini-4-neon / gemini-4-carbon (Antigravity)',
    title: {
      zh: 'Google AI Ultra (5x) 额度实测报告（Antigravity Gemini 共享池）| aiplans',
      en: 'Google AI Ultra (5x) Quota Measurement (Antigravity Gemini Pool) | aiplans',
    },
    description: {
      zh: 'x2v 实测 Google AI Ultra (5x)（$99.99/月）Antigravity Gemini 共享池：gemini-4-neon $600/周（26×），gemini-4-carbon $200/周（8.7×），5h 与周窗口比例 1:4。',
      en: 'x2v measurement of Google AI Ultra (5x) ($99.99/mo) Antigravity Gemini shared pool: gemini-4-neon $600/wk (26×) and gemini-4-carbon $200/wk (8.7×) across native 5h and weekly windows.',
    },
    summary: {
      zh: '5 小时与周窗口独立实测（1:4 比例）；Neon 与 Carbon 共用 Gemini 池不可相加，未计入独立 Claude/GPT 池。',
      en: 'Native 5-hour and weekly measurements (1:4 ratio). Neon and Carbon share one Gemini pool (non-additive); excludes the separate Claude/GPT pool.',
    },
    reportSource: { kind: 'google-ai-ultra-5x' },
  },
  {
    slug: 'codex-pro-200',
    legacyAnchorId: 'codex-pro',
    date: CODEX_QUOTA_DATE,
    feeLabel: { zh: '$200 / 月', en: '$200 / mo' },
    multipleLabel: { zh: '约 27×', en: '~27×' },
    headlineValue: { zh: '≈ $1,222 / 周（≈ $5,300 / 月）', en: '≈ $1,222 / wk (≈ $5,300 / mo)' },
    planName: { zh: 'ChatGPT Pro 200 (Codex)', en: 'ChatGPT Pro 200 (Codex)' },
    modelSummary: 'gpt-6-astra',
    title: {
      zh: 'Codex Pro 200 周额度实测报告（约 27× 月费倍数）| aiplans',
      en: 'Codex Pro 200 Weekly Quota Measurement (~27× Fee Multiple) | aiplans',
    },
    description: {
      zh: 'x2v 实测 ChatGPT Pro 200（$200/月）Codex 周额度：gpt-6-astra 同负载折合 API 标价约 $1,222/周（区间 $978–$1,630），推算月费倍数约 27×。',
      en: 'x2v measurement of ChatGPT Pro 200 ($200/mo) Codex weekly allowance on gpt-6-astra: ≈ $1,222/week at API list price ($978–$1,630 range, ~27× monthly fee).',
    },
    summary: {
      zh: '原生周窗口实测，含完整 token 账本、各模型单轮消耗与 API 标价折算区间；月额度按周 × 4.35 粗估。',
      en: 'Native weekly window benchmark with full token ledger, per-model runs, and API list-price conversion range; monthly value projected via week × 4.35.',
    },
    relatedGuide: {
      path: '/guides/codex-pro-200-quota-benchmark',
      label: { zh: '阅读 Codex Pro 200 额度深度解析指南', en: 'Read full Codex Pro 200 quota benchmark guide' },
    },
    reportSource: { kind: 'bench-record', recordId: 'codex-pro' },
  },
  {
    slug: 'volcengine-pro',
    legacyAnchorId: 'volcengine-pro',
    date: '2026-10-28',
    feeLabel: { zh: '¥200 / 月（≈ $29）', en: 'CNY 200 / mo (≈ $29)' },
    multipleLabel: { zh: '约 22×', en: '~22×' },
    headlineValue: { zh: '≈ $640 / 月（三窗口独立实测）', en: '≈ $640 / mo (3 native windows)' },
    planName: { zh: '火山方舟 Coding Plan Pro', en: 'Volcengine Coding Plan Pro' },
    modelSummary: 'kimi-k3',
    title: {
      zh: '火山方舟 Coding Plan Pro 额度实测报告（5h / 周 / 月三窗口）| aiplans',
      en: 'Volcengine Coding Plan Pro Quota Measurement (5h / Week / Month) | aiplans',
    },
    description: {
      zh: 'x2v 独立实测火山方舟 Coding Plan Pro（¥200/月）的 5 小时、周、月三个原生窗口，按 Kimi K3 国际 API 标价折合约 $640/月（约 22×）。',
      en: 'x2v native 5-hour, weekly and monthly quota measurements for Volcengine Coding Plan Pro (CNY 200/mo), valued at Kimi K3 list prices (≈ $640/mo, ~22×).',
    },
    summary: {
      zh: '少数同时独立实测 5h / 周 / 月三个原生窗口的套餐，按 Kimi K3 国际标价估值（不按周 × 4.35 推算）。',
      en: 'All three native windows (5h, week, month) measured independently and valued at Kimi K3 international API list prices without weekly extrapolation.',
    },
    reportSource: { kind: 'bench-record', recordId: 'volcengine-pro' },
  },
  {
    slug: 'cursor-ultra-legacy',
    legacyAnchorId: 'cursor-ultra',
    date: '2026-10-29',
    feeLabel: { zh: '$200 / 月', en: '$200 / mo' },
    multipleLabel: { zh: '约 15×（仅池①）', en: '~15× (Pool 1 only)' },
    headlineValue: { zh: '≈ $3,022 / 月（条件粗估）', en: '≈ $3,022 / mo (conditional rough)' },
    planName: { zh: 'Cursor Ultra（旧套餐）', en: 'Cursor Ultra (legacy)' },
    modelSummary: 'composer-2.5 (Pool 1)',
    title: {
      zh: 'Cursor Ultra（旧套餐）三池额度实测与口径报告 | aiplans',
      en: 'Cursor Ultra (Legacy) Three-Pool Quota Measurement | aiplans',
    },
    description: {
      zh: 'x2v 对旧套餐 Cursor Ultra（$200/月）三池额度的实测与核对：池① Cursor Models（composer-2.5）条件估算约 $3,022/月（15×），另列 Other Models 与 Grok Bot 池口径。',
      en: 'x2v measurement and three-pool breakdown of legacy Cursor Ultra ($200/mo): Pool 1 composer-2.5 conditional rough estimate ≈ $3,022/mo (15×), plus Other Models and Grok Bot pool notes.',
    },
    summary: {
      zh: '按三池分列：池① composer-2.5 条件估算 ≈ $3,022/月；池② Other Models 曾公开 ≈ $400；池③ Grok Bot 不计入倍数。',
      en: 'Tracked as three separate pools: Pool 1 composer-2.5 ≈ $3,022/mo rough estimate; Pool 2 Other Models ≈ $400 listed; Pool 3 Grok Bot excluded from multiple.',
    },
    relatedGuide: {
      path: '/guides/cursor-x-subscription-pricing',
      label: { zh: '阅读 Cursor 与 X Subscription 套餐定价对比指南', en: 'Read Cursor & X Subscription pricing guide' },
    },
    reportSource: { kind: 'bench-record', recordId: 'cursor-ultra' },
  },
];

export const QUOTA_BENCH_SPOKE_SLUGS: QuotaBenchSpokeSlug[] = QUOTA_BENCH_SPOKES.map((s) => s.slug);

export function getQuotaBenchSpoke(slug: string): QuotaBenchSpoke | undefined {
  return QUOTA_BENCH_SPOKES.find((entry) => entry.slug === slug);
}
