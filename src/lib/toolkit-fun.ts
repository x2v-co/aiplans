import type { CurrencyCode } from '@/lib/currency';
import { convertToUSD } from '@/lib/currency-conversion';
import type { CostEstimate } from '@/lib/api-cost-calculator';
import { outboundChannelDataset } from '@/lib/funnel-analytics';

export type ToolkitFunVariant = 'tool-pricing' | 'calculator' | 'guide' | 'compare' | 'model';

export const TOOLKIT_FUN_BASE_URL = 'https://toolkit.fun/document-to-markdown';
export const TOOLKIT_FUN_MIN_SAVINGS_RATIO = 0.35;
export const TOOLKIT_FUN_MAX_SAVINGS_RATIO = 0.6;
export const TOOLKIT_FUN_MID_SAVINGS_RATIO = 0.48;

export interface MarkdownTokenSavings {
  monthlyInputCostUsd: number;
  lowUsd: number;
  highUsd: number;
  midUsd: number;
}

export interface ToolkitFunCopy {
  badge: string;
  title: string;
  description: string;
  cta: string;
  footnote: string;
}

/**
 * Build the canonical sister-product URL with variant-scoped UTM tracking.
 * When `modelSlug` is supplied, appends `model=<encoded>` so Toolkit.fun can
 * show a matching cross-site welcome banner.
 */
export function buildToolkitFunUrl(
  variant: ToolkitFunVariant,
  modelSlug?: string | null,
): string {
  const url = new URL(TOOLKIT_FUN_BASE_URL);
  url.searchParams.set('utm_source', 'aiplans');
  url.searchParams.set('utm_medium', 'referral');
  url.searchParams.set('utm_campaign', `aiplans-${variant}`);
  const trimmedSlug = modelSlug?.trim();
  if (trimmedSlug) {
    return `${url.toString()}&model=${encodeURIComponent(trimmedSlug)}`;
  }
  return url.toString();
}

/**
 * Estimate monthly USD savings on input tokens when raw PDF/Word/HTML files
 * are normalized to clean Markdown before calling an LLM API.
 * Returns null when the monthly input spend is missing or negligible (< $1).
 */
export function estimateMarkdownTokenSavings(
  monthlyInputCostUsd: number | null | undefined,
): MarkdownTokenSavings | null {
  if (
    monthlyInputCostUsd == null
    || !Number.isFinite(monthlyInputCostUsd)
    || monthlyInputCostUsd < 1
  ) {
    return null;
  }

  return {
    monthlyInputCostUsd,
    lowUsd: monthlyInputCostUsd * TOOLKIT_FUN_MIN_SAVINGS_RATIO,
    highUsd: monthlyInputCostUsd * TOOLKIT_FUN_MAX_SAVINGS_RATIO,
    midUsd: monthlyInputCostUsd * TOOLKIT_FUN_MID_SAVINGS_RATIO,
  };
}

/**
 * Derive USD-normalized monthly input token spend from a calculator CostEstimate,
 * applying the same batch-rate assumption used by estimateApiCost.
 */
export function monthlyInputCostUsdFromEstimate(
  estimate: CostEstimate | null | undefined,
  currency: CurrencyCode,
  batchRatePercent = 0,
  batchDiscount = 0.5,
): number | null {
  if (!estimate) return null;
  const rawInput = estimate.uncachedInputCost + estimate.cachedInputCost;
  if (!Number.isFinite(rawInput) || rawInput <= 0) return null;
  const clampedBatch = Math.min(1, Math.max(0, batchRatePercent / 100));
  const clampedDiscount = Math.min(1, Math.max(0, batchDiscount));
  const afterBatch = rawInput * (1 - clampedBatch * clampedDiscount);
  const usdValue = convertToUSD(afterBatch, currency || 'USD');
  return Number.isFinite(usdValue) && usdValue > 0 ? usdValue : null;
}

export function formatSavingsUsd(amount: number): string {
  if (amount >= 100) {
    return `$${Math.round(amount).toLocaleString('en-US')}`;
  }
  if (amount >= 10) {
    return `$${amount.toFixed(0)}`;
  }
  return `$${amount.toFixed(2)}`;
}

export function toolkitFunDataset(
  variant: ToolkitFunVariant,
  modelSlug?: string | null,
): Record<string, string> {
  return {
    ...outboundChannelDataset({
      channelSlug: 'toolkit-fun',
      modelSlug: modelSlug || `toolkit-${variant}`,
    }),
    'data-toolkit-variant': variant,
  };
}

export function getToolkitFunCopy(
  variant: ToolkitFunVariant,
  locale: string,
  monthlyInputCostUsd?: number | null,
  modelName?: string | null,
): ToolkitFunCopy {
  const isZh = locale === 'zh';
  const savings = variant === 'calculator'
    ? estimateMarkdownTokenSavings(monthlyInputCostUsd)
    : null;

  switch (variant) {
    case 'tool-pricing':
      return isZh
        ? {
            badge: '文档预处理降本',
            title: '把 PDF / Word / 网页先转为干净 Markdown，降低解析与 Token 费用',
            description:
              '在调用模型或付费文档解析 API 之前，先剥离 HTML 标签、版式噪声与冗余格式，通常可减少 35%–60% 的输入 Token 消耗，同时让长文档结构更清晰。',
            cta: '打开 Document to Markdown',
            footnote: 'aiplans.dev 姐妹工具 · 浏览器即用',
          }
        : {
            badge: 'Lower input token cost',
            title: 'Convert PDF, Word, and web pages to clean Markdown before sending to an LLM',
            description:
              'Stripping layout noise and HTML boilerplate before calling paid file-parse or LLM APIs typically cuts input token usage by 35%–60% while preserving headings and tables.',
            cta: 'Open Document to Markdown',
            footnote: 'Sister tool from the aiplans.dev team · Runs in browser',
          };

    case 'calculator':
      if (savings) {
        const midLabel = formatSavingsUsd(savings.midUsd);
        const rangeLabel = `${formatSavingsUsd(savings.lowUsd)}–${formatSavingsUsd(savings.highUsd)}`;
        return isZh
          ? {
              badge: '输入 Token 省钱测算',
              title: `预处理文档原文，每月预计省 ${midLabel}`,
              description: `传入 PDF/Word/网页原文先转干净 Markdown 通常省 35%–60% 输入 Token ≈ 每月预计省 ${midLabel}（按当前最低付费渠道输入成本 ${formatSavingsUsd(savings.monthlyInputCostUsd)}/月估算，区间约 ${rangeLabel}）。`,
              cta: '免费转 Markdown 测一测',
              footnote: 'aiplans.dev 姐妹工具 · 不涉及模型换型',
            }
          : {
              badge: 'Input token savings estimate',
              title: `Clean up raw docs before prompting — save ~${midLabel}/mo`,
              description: `Converting raw PDFs, Word docs, or web pages into clean Markdown typically cuts input tokens by 35%–60% ≈ ${midLabel}/mo saved (est. ${rangeLabel}/mo off your ${formatSavingsUsd(savings.monthlyInputCostUsd)}/mo input spend on the lowest paid channel).`,
              cta: 'Try Document to Markdown',
              footnote: 'Sister tool from the aiplans.dev team · Same model, fewer input tokens',
            };
      }
      return isZh
        ? {
            badge: '输入 Token 优化',
            title: '先转干净 Markdown，再计算真实输入 Token 预算',
            description:
              '传入 PDF/Word/网页原文先转干净 Markdown 通常省 35%–60% 输入 Token，在高频 RAG 与长文档摘要场景下比单纯切换便宜渠道省得更明显。',
            cta: '打开 Document to Markdown',
            footnote: 'aiplans.dev 姐妹工具 · 免费文档预处理',
          }
        : {
            badge: 'Input token optimization',
            title: 'Convert raw documents to clean Markdown to trim input tokens',
            description:
              'Converting raw PDF, Word, or web pages into clean Markdown typically cuts input tokens by 35%–60% — often a larger win on RAG and summarization bills than switching providers alone.',
            cta: 'Try Document to Markdown',
            footnote: 'Sister tool from the aiplans.dev team · Free document cleanup',
          };

    case 'guide':
      return isZh
        ? {
            badge: '实用降本技巧',
            title: '除了比价选渠道，文档转 Markdown 也能直接砍掉 35%–60% 输入 Token',
            description:
              '如果业务需要频繁把 PDF、Docx、PPT 或网页喂给模型，先把原文清洗成结构化 Markdown，再配合 Prompt Caching，往往能同步降低输入成本与上下文占用。',
            cta: '使用 Document to Markdown',
            footnote: 'aiplans.dev 姐妹工具 · 适用于 RAG / 文档问答',
          }
        : {
            badge: 'Practical cost reduction',
            title: 'Pair channel selection with clean Markdown input to cut input tokens 35%–60%',
            description:
              'When your pipeline feeds PDFs, Word files, or web pages into an LLM, normalizing them to structured Markdown before prompt caching cuts token bloat and context overhead.',
            cta: 'Open Document to Markdown',
            footnote: 'Sister tool from the aiplans.dev team · Built for RAG & doc workflows',
          };

    case 'compare':
      return isZh
        ? {
            badge: '进一步压低单次调用成本',
            title: '选完模型后，先把输入文档转为干净 Markdown',
            description:
              '无论最终选择哪一款模型，把 PDF、Word 或网页原文先转成干净 Markdown，通常都能减少 35%–60% 的无效输入 Token，直接拉低月度 API 账单。',
            cta: '打开 Document to Markdown',
            footnote: 'aiplans.dev 姐妹工具 · 无需注册',
          }
        : {
            badge: 'Cut per-request token cost further',
            title: 'Whichever model wins, convert raw files to clean Markdown first',
            description:
              'Normalizing PDFs, Word files, and web pages into clean Markdown typically removes 35%–60% of redundant input tokens across both models, lowering your monthly bill immediately.',
            cta: 'Open Document to Markdown',
            footnote: 'Sister tool from the aiplans.dev team · No signup required',
          };

    case 'model': {
      const cleanName = modelName?.trim();
      return isZh
        ? {
            badge: '长上下文输入 Token 降本',
            title: cleanName
              ? `给 ${cleanName} 传入长文档前，先转为干净 Markdown`
              : '给长上下文模型传入文档前，先转为干净 Markdown',
            description:
              '把 PDF、Word、PPT 或网页原文先清洗为结构化 Markdown，通常可减少 35%–60% 冗余输入 Token，在 128K+ 长上下文场景下直接压低单次调用费用并减少版式噪声。',
            cta: '打开 Document to Markdown',
            footnote: 'aiplans.dev 姐妹工具 · 浏览器即用，无需注册',
          }
        : {
            badge: 'Long-context input token savings',
            title: cleanName
              ? `Convert raw documents to Markdown before prompting ${cleanName}`
              : 'Convert raw documents to clean Markdown before long-context prompts',
            description:
              'Normalizing PDFs, Word files, and web pages into structured Markdown typically trims 35%–60% of redundant input tokens, cutting per-request API cost across 128K+ context windows.',
            cta: 'Open Document to Markdown',
            footnote: 'Sister tool from the aiplans.dev team · Runs in browser, no signup',
          };
    }
  }
}
