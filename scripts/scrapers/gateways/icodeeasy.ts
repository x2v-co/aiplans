import { z } from 'zod';
import { catalog, variant } from './common';

// Feed rows without a model_id are only usable if the display label maps
// unambiguously to a current model on the public text pricing page.
const models = new Map([
  ['Claude Opus 5.5', 'claude-opus-5-5'], ['Grok 4.7', 'grok-4.7'],
  ['Gemini 3.8 Flash', 'gemini-3.8-flash'], ['GLM-5.3', 'glm-5.3'],
  ['GLM-5.3-Flash', 'glm-5.3-flash'], ['Kimi K3.1 Pro', 'k3.1-pro'],
  ['GPT-6.1 Sol', 'gpt-6.1-sol'],
  ['GPT-6.3 Astra', 'gpt-6.3-astra'], ['GPT-6.2 Sol', 'gpt-6.2-sol'], ['GPT-6.1 Terra', 'gpt-6.1-terra'],
]);

export const solUrl = 'https://icodeeasy.ai/models/gpt-6-1-sol/';

function solLongBand(html: string) {
  const text = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const marker = '长输入档 站内报价 · 人民币 / 百万 Token · 单次请求的输入超过 500K Token 时，整次请求按长输入档计费。';
  const parts = text.split(marker);
  const band = parts[1]?.split('查看官方价目')[0];
  const prices = [...(band ?? '').matchAll(/(输入|输出|缓存读取|缓存写入) ¥([\d.]+)/g)];
  if (!parts[0].includes('GPT-6.1 Sol') || parts.length !== 2 ||
      prices.map(m => m[1]).join() !== '输入,输出,缓存读取,缓存写入') {
    throw new Error('Unverified GPT-6.1 Sol long-input band');
  }
  const [input, output, read, write] = prices.map(m => Number(m[2]));
  return { ...variant('icodeeasy', 'gpt-6.1-sol', {
    group: 'Default', headline: false, limit: 500000, long: true, input, output, read, write,
    constraints: { model_id: 'gpt-6.1-sol', applies_to: 'entire_request' },
  }), sourceUrl: solUrl };
}

export function parseIce(payload: unknown, html: string, solHtml: string | Error = '') {
  const text = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  if (!text.includes('人民币 / 百万 Token')) throw new Error('I Code Easy unit changed');
  const rows = z.object({ pricing: z.array(z.object({
    model_display: z.string().nullish(), model_id: z.string().nullish(),
    input_rmb: z.number().nullish(), output_rmb: z.number().nullish(),
    cache_read_rmb: z.number().nullish(), cache_write_rmb: z.number().nullish(),
  })) }).parse(payload).pricing;
  const variants = [];
  const warnings: string[] = [];
  for (const row of rows) {
    const id = models.get(row.model_display ?? '');
    if (!id) continue;
    if (id === 'gpt-6.1-sol') {
      if (!row.model_id) continue;
      try {
        if (solHtml instanceof Error) throw solHtml;
        variants.push(solLongBand(solHtml));
      } catch (error) {
        // Keep both bands at their previous observation if the detail page fails.
        warnings.push(`Skipping ${id}: ${String(error)}`);
        continue;
      }
    }
    const slug = id.replaceAll('.', '-');
    const section = html.split('href="/models/' + slug + '/"')[1]?.split('href="/models/')[0];
    const visible = section?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const input = visible?.match(/输入 ¥([\d.]+)/);
    const output = visible?.match(/输出(?:（含推理）)? ¥([\d.]+)/);
    const limit = id.startsWith('gpt-') ? 500000 : undefined;
    if ((row.model_id && row.model_id !== id) || !visible || !input || !output ||
        !row.input_rmb || !row.output_rmb || Number(input[1]) !== row.input_rmb ||
        Number(output[1]) !== row.output_rmb || visible.includes('高峰') ||
        (limit ? !visible.includes('输入 ≤500K') : visible.includes('输入 ≤'))) {
      throw new Error('Unverified I Code Easy row ' + id);
    }
    variants.push(variant('icodeeasy', id === 'k3.1-pro' ? 'kimi-k3.1-pro' : id, {
      group: 'Default', headline: true, input: row.input_rmb, output: row.output_rmb,
      read: row.cache_read_rmb, write: row.cache_write_rmb, limit, constraints: { model_id: id },
    }));
  }
  return { ...catalog('icodeeasy', variants, 6), warnings };
}
