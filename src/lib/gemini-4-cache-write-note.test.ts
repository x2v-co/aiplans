import assert from 'node:assert/strict';
import test from 'node:test';
import { gemini4CacheWriteNote } from './gemini-4-cache-write-note';
import { AI_VERTICAL_CATALOG } from './ai-vertical-catalog';
import { EVENING_CATALOG } from './evening-google-2026-12-14';
test('all five Gemini 4 pages carry bilingual dated write notice', () => {
  for (const slug of ['gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon', 'gemini-4-hydrogen', 'gemini-4-neon-cyber-permissive']) {
    for (const locale of ['zh', 'en']) assert.match(gemini4CacheWriteNote(slug, locale)!, /2027-01-12.*1.25.*Batch/);
  }
  assert.equal(gemini4CacheWriteNote('gemini-3.5-pro', 'en'), null);
});
test('Omni routing and Transcribe token prices match the current official documents', () => {
  for (const slug of ['gemini-omni-1-1-flash', 'gemini-omni-1-2-flash']) {
    const row = AI_VERTICAL_CATALOG.find(i => i.slug === slug)!;
    assert.match(row.notes!, /December 10, 2026/); assert.match(row.descriptionZh!, /2026-12-10/);
    assert.doesNotMatch(row.notes! + row.descriptionZh!, /December 3, 2026|2026-12-03/);
  }
  assert.deepEqual(EVENING_CATALOG.map(i => i.usageRates!.map(r => r.price)), [[1.25, 7.5], [2.5, 15]]);
  assert.deepEqual(EVENING_CATALOG.map(i => i.costPerMinute), [0.0032, 0.0064]);
});
