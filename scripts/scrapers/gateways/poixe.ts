import { z } from 'zod';
import { catalog, reviewed, variant } from './common';

const listing = z.object({
  level_config: z.object({ '2000': z.number().positive().max(1) }).strict(),
  price_config: z.object({ input: z.number(), output: z.number() }),
  billing: z.object({
    type: z.string(),
    rows: z.array(z.object({
      condition: z.string(),
      components: z.array(z.object({ name: z.string(), price: z.number().nonnegative() })),
    })),
  }),
});

export function parsePoixe(payload: unknown, available: unknown) {
  const models = z.object({ data: z.array(z.object({ id: z.string() })) }).parse(available);
  const active = new Set(models.data.map(m => m.id));
  const families = z.record(z.string(), z.object({ default: z.record(z.string(), z.unknown()) })).parse(payload);
  const variants = [];
  for (const [family, group] of Object.entries(families)) {
    for (const [id, raw] of Object.entries(group.default)) {
      if (!active.has(id) || !reviewed(id) || family === 'deepseek') continue;
      const { level_config, price_config, billing } = listing.parse(raw);
      const factor = level_config['2000'];
      // Exclude Fast, Flex and Ultrafast. The default service has at most two bands.
      const rows = billing.rows.filter(r => !r.condition.includes(' · '));
      const match = rows[1]?.condition.match(/^上下文 > (\d+)(k?) tokens$/);
      const limit = match ? Number(match[1]) * (match[2] ? 1000 : 1) : undefined;
      if (billing.type !== (family === 'kimi' ? 'standard' : family) || rows[0]?.condition !== '标准' || rows.length > 2 || (rows[1] && !limit)) {
        throw new Error('Unknown Poixe billing for ' + id);
      }
      for (const [i, row] of rows.entries()) {
        const rates = new Map(row.components.map(c => [c.name, c.price]));
        const input = rates.get('输入'), output = rates.get('输出'), read = rates.get('缓存读取');
        if (input == null || output == null || rates.size !== row.components.length ||
            (!i && (price_config.input !== input || price_config.output !== output))) {
          throw new Error('Inconsistent Poixe prices for ' + id);
        }
        variants.push(variant('poixe', id, {
          group: 'Default', input: input * factor, output: output * factor,
          read: read == null ? null : read * factor, limit, long: i > 0, headline: i === 0,
          constraints: { multiplier: factor },
        }));
      }
    }
  }
  return catalog('poixe', variants, 20);
}
