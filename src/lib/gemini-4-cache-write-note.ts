export const GEMINI_4_CACHE_WRITE_SOURCE = 'https://ai.google.dev/gemini-api/docs/caching#gemini-4-caching-pricing-changes';
const SLUGS = new Set(['gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon', 'gemini-4-hydrogen', 'gemini-4-neon-cyber-permissive']);
export function gemini4CacheWriteNote(slug: string, locale: string): string | null {
  if (!SLUGS.has(slug)) return null;
  return locale === 'zh'
    ? '自 2027-01-12 起，所有 Gemini 4 模型的缓存写入按所用服务层级基础输入价的 1.25 倍收费；Batch 暂不受影响。缓存读取价格另列。'
    : "Starting January 12, 2027 (2027-01-12), cache writes on all Gemini 4 models cost 1.25× your service tier’s base input rate. Batch jobs are unaffected for now. Cache-read rates are listed separately.";
}
