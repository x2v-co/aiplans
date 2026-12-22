import { catalog, reviewed, variant } from './common';

function visible(html: string) {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function pair(cell: string) {
  const match = cell.match(/^\$([\d.]+) \/ \$([\d.]+)$/);
  if (!match) throw new Error('Invalid TokenDesk price pair');
  return [Number(match[1]), Number(match[2])];
}

export function parseTokenDesk(html: string) {
  const text = visible(html);
  if (!text.includes('USD per 1M tokens, input / output') || !text.includes('6% tax is added')) {
    throw new Error('TokenDesk billing terms changed');
  }
  const variants = [];
  for (const [table] of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)) {
    const headers = Array.from(table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi), m => visible(m[1]));
    if (headers[1] !== 'Official list in / out') continue;
    for (const [tr] of table.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
      const cells = Array.from(tr.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi), m => visible(m[1]));
      if (!cells.length) continue;
      const id = cells[0].toLowerCase().replace(/^claude (opus|sonnet) (\d)(?:\.(\d))?$/, (_, family, major, minor) =>
        'claude-' + family + '-' + major + (minor ? '-' + minor : ''));
      if (!reviewed(id)) continue;
      if (cells.length !== headers.length) throw new Error('TokenDesk column mismatch');
      const list = pair(cells[1]);
      const primary = id.startsWith('gpt-') ? 'Azure official relay' :
        id.startsWith('claude-') ? 'AWS Bedrock relay channel A' : 'Google Cloud relay';
      for (let i = 2; i < headers.length; i++) {
        if (cells[i] === '—') continue;
        const match = headers[i].match(/^(.+) (\d+(?:\.\d+)?)%$/);
        if (!match) throw new Error('Missing TokenDesk channel percentage');
        const group = match[1], percent = Number(match[2]);
        const amounts = pair(cells[i]);
        if (amounts.some((n, j) => Math.abs(n - list[j] * percent / 100) > 0.00501)) {
          throw new Error('TokenDesk channel disagrees with listed percentage for ' + id);
        }
        variants.push(variant('tokendesk', id, {
          group, headline: group === primary, input: amounts[0], output: amounts[1],
          constraints: { list_percent: percent, invoice_tax_percent: 6, prepaid: true, contact_sales: true },
        }));
      }
    }
  }
  return catalog('tokendesk', variants, 12);
}
