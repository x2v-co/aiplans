import { z } from 'zod';
import { catalog, variant } from './common';

// Feed rows without a model_id are only usable if the display label maps
// unambiguously to a current model on the public text pricing page.
const models = new Map([
  ['Claude Opus 5.5', 'claude-opus-5-5'], ['Grok 4.7', 'grok-4.7'],
  ['Gemini 3.8 Flash', 'gemini-3.8-flash'], ['GLM-5.3', 'glm-5.3'],
  ['GLM-5.3-Flash', 'glm-5.3-flash'], ['Kimi K3.1 Pro', 'k3.1-pro'],
  ['GPT-6.3 Astra', 'gpt-6.3-astra'], ['GPT-6.2 Sol', 'gpt-6.2-sol'], ['GPT-6.1 Terra', 'gpt-6.1-terra'],
]);

export function parseIce(payload: unknown, html: string) {
  const text = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  if (!text.includes('人民币 / 百万 Token')) throw new Error('I Code Easy unit changed');
  const rows = z.object({ pricing: z.array(z.object({
    model_display: z.string().nullish(), model_id: z.string().nullish(),
    input_rmb: z.number().nullish(), output_rmb: z.number().nullish(),
    cache_read_rmb: z.number().nullish(), cache_write_rmb: z.number().nullish(),
  })) }).parse(payload).pricing;
  const variants = [];
  for (const row of rows) {
    const id = models.get(row.model_display ?? '');
    if (!id) continue;
    const slug = id.replaceAll('.', '-');
    const section = html.split('href="/models/' + slug + '/"')[1]?.split('href="/models/')[0];
    const visible = section?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const input = visible?.match(/输入 ¥([\d.]+)/);
    const output = visible?.match(/输出 ¥([\d.]+)/);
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
  return catalog('icodeeasy', variants, 6);
}
