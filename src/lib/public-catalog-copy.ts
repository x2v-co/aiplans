/** Known persisted catalog labels may outlive the seed that introduced them.
 * Correct this identity at presentation time, without requiring a DB write.
 */
export function publicModelName(value: string): string {
  return value.replace(/DeepSeek V4 Flash \(legacy slug; API DeepSeek-V4\.1-Flash-1017\)/gi,
    'DeepSeek V4.1 Flash (1017)');
}

/** Drop entire editorial instructions, never just a marker leaving its task text.
 * Status metadata is interpreted separately and isn't product description prose.
 */
export function publicModelDescription(value?: string | null, displayedPriceNotes: readonly string[] = []): string {
  let description = value ?? '';
  // Match whole persisted paragraphs, allowing line wrapping/whitespace differences.
  // Only remove notes that the caller actually renders beside a price.
  for (const note of displayedPriceNotes.filter(note => note.trim())) {
    const pattern = note.trim().split(/\s+/).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
    description = description.replace(new RegExp(`(^|\\n)[ \t]*${pattern}[ \t]*(?=\\r?\\n|$)`, 'g'), '');
  }
  return description.split(/\r?\n/).map(line => line.trim()).filter(line =>
    !/legacy[ -](?:catalog[ -])?slug|deprecated[ -]slug|\bTODO\b|\bFIXME\b|\binternal\s+(?:note|review|only)\b|占位|内部备注|\[needs-verification\]|^Status:/i.test(line),
  ).join('\n').trim();
}

/** Provider descriptions occasionally contain raw serialized JSON metadata
 * (e.g. `{"region":"both","pricingUrl":"..."}`). Hide those internal blobs at
 * presentation time so they never leak into cards, headings, or JSON-LD.
 */
export function publicProviderDescription(value?: string | null): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return '';
      }
    } catch {
      // Fall through to prose sanitization when braces are plain text.
    }
  }
  return publicModelDescription(trimmed);
}
