import { AI_VERTICAL_CATALOG } from './ai-vertical-catalog';
import { publicModelDescription } from './public-catalog-copy';
import { DOUBAO_SEED_2_2_TURBO } from './doubao-seed-2.2-turbo-2026-12-16';
import { FUGU_MAX_V2 } from './fugu-max-v2-2026-12-15';
import { PRIME_INTELLECT_MODELS } from './prime-intellect-intellect-4-2026-12-19';

/**
 * Model pages render the DB description, which the vertical seeds write in English
 * (bestFor + notes + Sources). Catalog rows with `descriptionZh` supply the zh copy;
 * the source links are kept, with a localized label.
 */
export function localizedModelDescription(slug: string, dbDescription: string | null | undefined, locale: string, displayedPriceNotes: readonly string[] = []): string {
  if (locale === 'zh' && slug === "inclusionai-ling-3-2-air") return "Ling 3.2 Air，百炼华北2（北京）官方模型码 antdigital/ling-3.2-air，输入 2 元、输出 6 元/百万 Token，无免费额度。上下文窗口上限为 1M（1,000,000 Token）。来源：https://help.aliyun.com/zh/model-studio/model-pricing | https://help.aliyun.com/zh/model-studio/newly-released-models";
  if (locale === 'zh' && slug === "minimax-minimax-m4-highspeed") return "MiniMax-M4-Highspeed 仅对按量付费开放。国内 CNY/百万 tokens：输入 ¥10.00、输出 ¥40.00、缓存读取 ¥0.60。国际 USD/百万 tokens：输入 $1.60、输出 $6.20、缓存读取 $0.10。来源：https://platform.minimax.cn/docs/guides/pricing.md | https://platform.minimax.io/docs/pricing/overview.md | https://platform.minimax.cn/docs/guides/models-intro.md";
  if (locale === 'zh') {
    if (slug === DOUBAO_SEED_2_2_TURBO.slug) return DOUBAO_SEED_2_2_TURBO.descriptionZh;
    if (slug === FUGU_MAX_V2.slug) return FUGU_MAX_V2.descriptionZh;
    const primeModel = PRIME_INTELLECT_MODELS.find(entry => entry.slug === slug);
    if (primeModel) return primeModel.descriptionZh;
    const item = AI_VERTICAL_CATALOG.find(entry => entry.slug === slug && entry.descriptionZh);
    if (item?.descriptionZh) {
      const sources = item.sourceUrls?.map(source => `${source.publisher}: ${source.url}`).join(' | ');
      return [item.descriptionZh, sources ? `来源：${sources}` : undefined].filter(Boolean).join('\n');
    }
  }
  return publicModelDescription(dbDescription, displayedPriceNotes);
}

/** Vertical pages render catalog notes. zh uses descriptionZh when the row has one. */
export function localizedCatalogNotes(item: { notes?: string; descriptionZh?: string }, locale: string): string | undefined {
  if (locale === 'zh' && item.descriptionZh) return item.descriptionZh;
  return item.notes;
}
