import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import * as pricing from '../src/lib/deepseek-pricing';
import * as history from './utils/price-history';
import * as normalizer from './utils/model-normalizer';
import { hasScrapeAbsenceNote, stripScrapeAbsenceNote } from './utils/manual-unavailable';
import type { ScraperResult } from './utils/validator';

type Row = Record<string, unknown> & { id: number };

const INDEX_DYNAMIC_SOURCE = readFileSync(new URL('./index-dynamic.ts', import.meta.url), 'utf8');

function extractSlice(startMarker: string, endMarker: string): string {
  const start = INDEX_DYNAMIC_SOURCE.indexOf(startMarker);
  const end = INDEX_DYNAMIC_SOURCE.indexOf(endMarker, start);
  assert.ok(start >= 0, `Missing start marker: ${startMarker}`);
  assert.ok(end > start, `Missing end marker: ${endMarker}`);
  return INDEX_DYNAMIC_SOURCE.slice(start, end);
}

test('processAPIScraper records original per-model error without throwing ReferenceError', async () => {
  const tables: Record<string, Row[]> = {
    models: [
      { id: 1, slug: 'qwen3-asr-1.7b', name: 'Qwen3-ASR-1.7B', provider_ids: [46], type: 'llm' },
      { id: 2, slug: 'deepseek-v3', name: 'DeepSeek-V3', provider_ids: [36], type: 'llm' },
    ],
    api_channel_prices: [],
    api_channel_price_variants: [],
  };
  const loggedErrors: string[] = [];
  const db = {
    from(table: string) {
      assert.ok(tables[table], `Unexpected table ${table}`);
      const filters: Array<(row: Row) => boolean> = [];
      const query = {
        select() { return query; },
        eq(key: string, value: unknown) { filters.push(row => row[key] === value); return query; },
        async single() {
          return { data: structuredClone(tables[table].find(row => filters.every(f => f(row))) ?? null), error: null };
        },
      };
      return query;
    },
  };

  const errorHelpers = extractSlice('const runErrors:', 'async function processAPIScraper(');
  const processFn = extractSlice('async function processAPIScraper(', '// Map scraper source names');
  const compiled = ts.transpileModule(
    `${errorHelpers}\n${processFn}\nexports.run = processAPIScraper;\nexports.runErrors = runErrors;`,
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText;

  const exported: {
    run?: (result: ScraperResult, name: string, full: boolean, create: boolean) => Promise<{ updated: number; errors: number; warnings: number }>;
    runErrors?: Array<{ scraper: string; message: string }>;
  } = {};

  runInNewContext(compiled, {
    exports: exported,
    ...pricing,
    ...history,
    ...normalizer,
    Date,
    Error,
    db,
    hasScrapeAbsenceNote,
    stripScrapeAbsenceNote,
    inferProviderId: () => -1,
    getChannelProviderId: async () => 54,
    inferRegion: () => 'china',
    getOrCreateProduct: async (data: { slug: string }) => {
      const found = tables.models.find(m => m.slug === data.slug);
      assert.ok(found, `Expected seeded model ${data.slug}`);
      return found;
    },
    upsertChannelPrice: async (row: Record<string, unknown>) => {
      const input = row.input_price_per_1m as number;
      const output = row.output_price_per_1m as number;
      if (input > 0 && output > 0 && output < input) {
        throw new Error(
          `upsertChannelPrice: output ($${output}) < input ($${input}) is physically impossible for LLM per-token pricing (model_id=${row.model_id} provider_id=${row.provider_id}) — likely parser bug`
        );
      }
      const saved = { ...structuredClone(row), id: tables.api_channel_prices.length + 1 };
      tables.api_channel_prices.push(saved);
      return saved;
    },
    batchUpsertChannelPriceVariants: async () => 0,
    logPriceChange: async () => {},
    console: {
      log() {},
      warn() {},
      error(...args: unknown[]) {
        loggedErrors.push(args.map(a => (a instanceof Error ? a.message : String(a))).join(' '));
      },
    },
  });

  const result: ScraperResult = {
    source: 'SiliconFlow',
    success: true,
    prices: [
      {
        modelName: 'Qwen3-ASR-1.7B',
        modelSlug: 'qwen3-asr-1.7b',
        inputPricePer1M: 3,
        outputPricePer1M: 1.7,
        isAvailable: true,
        currency: 'CNY',
      },
      {
        modelName: 'DeepSeek-V3',
        modelSlug: 'deepseek-v3',
        inputPricePer1M: 2,
        outputPricePer1M: 8,
        isAvailable: true,
        currency: 'CNY',
      },
    ],
  };

  const summary = await exported.run!(result, 'SiliconFlow', false, false);

  assert.deepEqual({ ...summary }, { updated: 1, errors: 1, warnings: 0 });
  assert.equal(tables.api_channel_prices.length, 1);
  assert.equal(tables.api_channel_prices[0].model_id, 2);
  assert.equal(exported.runErrors!.length, 1);
  assert.equal(exported.runErrors![0].scraper, 'SiliconFlow');
  assert.match(exported.runErrors![0].message, /^Qwen3-ASR-1\.7B: upsertChannelPrice: output \(\$1\.7\) < input \(\$3\)/);
  assert.ok(loggedErrors.some(line => line.includes('Qwen3-ASR-1.7B') && !line.includes('ReferenceError')));
});

test('processUsageScraper inserts new rows with NOT NULL price_kind/unit and updates existing rows', async () => {
  const USAGE_PRICE_COLUMNS = new Set([
    'id',
    'model_id',
    'provider_id',
    'plan_id',
    'price_kind',
    'unit',
    'price',
    'currency',
    'constraints_json',
    'source_url',
    'is_available',
    'last_verified',
    'created_at',
    'updated_at',
  ]);

  const tables: Record<string, Row[]> = {
    models: [
      { id: 101, slug: 'gpt-image-2', name: 'GPT Image 2' },
      { id: 102, slug: 'dola-seedream-5-0-pro', name: 'Seedream 5 Pro' },
    ],
    usage_prices: [
      {
        id: 1,
        model_id: 102,
        provider_id: 77,
        plan_id: null,
        price_kind: 'text-to-image 2K',
        unit: 'image',
        price: 0.04,
        currency: 'USD',
        constraints_json: { operation: 'text-to-image', resolution: '2K', revision: 1 },
        source_url: 'https://gikyapi.com/api/catalog',
        is_available: true,
      },
      {
        id: 2,
        model_id: 102,
        provider_id: 77,
        plan_id: null,
        price_kind: 'obsolete-tier',
        unit: 'image',
        price: 0.09,
        currency: 'USD',
        constraints_json: {},
        source_url: 'https://gikyapi.com/api/catalog',
        is_available: true,
      },
    ],
  };

  let nextId = 3;
  const db = {
    from(table: string) {
      assert.ok(tables[table], `Unexpected table ${table}`);
      const makeSelectQuery = () => {
        const filters: Array<(row: Row) => boolean> = [];
        const query = {
          eq(key: string, value: unknown) {
            filters.push(row => row[key] === value);
            return query;
          },
          async single() {
            const match = tables[table].find(row => filters.every(f => f(row))) ?? null;
            return { data: structuredClone(match), error: match ? null : { code: 'PGRST116', message: 'not found' } };
          },
          then(resolve: (value: { data: Row[]; error: null }) => unknown, reject?: (err: unknown) => unknown) {
            const matches = tables[table].filter(row => filters.every(f => f(row)));
            return Promise.resolve({ data: structuredClone(matches), error: null }).then(resolve, reject);
          },
        };
        return query;
      };

      return {
        select() {
          return makeSelectQuery();
        },
        async insert(payload: Record<string, unknown>) {
          if (table === 'usage_prices') {
            for (const key of Object.keys(payload)) {
              if (!USAGE_PRICE_COLUMNS.has(key)) {
                return {
                  data: null,
                  error: { code: '42703', message: `column "${key}" of relation "usage_prices" does not exist` },
                };
              }
            }
            if (payload.price_kind == null) {
              return {
                data: null,
                error: { code: '23502', message: 'null value in column "price_kind" of relation "usage_prices" violates not-null constraint' },
              };
            }
            if (payload.unit == null) {
              return {
                data: null,
                error: { code: '23502', message: 'null value in column "unit" of relation "usage_prices" violates not-null constraint' },
              };
            }
          }
          const created = { ...structuredClone(payload), id: nextId++ };
          tables[table].push(created);
          return { data: structuredClone(created), error: null };
        },
        update(patch: Record<string, unknown>) {
          const filters: Array<(row: Row) => boolean> = [];
          const query = {
            eq(key: string, value: unknown) {
              filters.push(row => row[key] === value);
              return query;
            },
            then(resolve: (value: { data: Row[]; error: Record<string, unknown> | null }) => unknown, reject?: (err: unknown) => unknown) {
              if (table === 'usage_prices') {
                for (const key of Object.keys(patch)) {
                  if (!USAGE_PRICE_COLUMNS.has(key)) {
                    return Promise.resolve({
                      data: [],
                      error: { code: '42703', message: `column "${key}" of relation "usage_prices" does not exist` },
                    }).then(resolve, reject);
                  }
                }
              }
              const updated: Row[] = [];
              for (const row of tables[table]) {
                if (filters.every(f => f(row))) {
                  Object.assign(row, structuredClone(patch));
                  updated.push(structuredClone(row));
                }
              }
              return Promise.resolve({ data: updated, error: null }).then(resolve, reject);
            },
          };
          return query;
        },
      };
    },
  };

  const errorHelpers = extractSlice('const runErrors:', 'async function processAPIScraper(');
  const processUsageFn = extractSlice('async function processUsageScraper(', 'async function runScraperQueue(');
  const compiled = ts.transpileModule(
    `${errorHelpers}\n${processUsageFn}\nexports.run = processUsageScraper;\nexports.runErrors = runErrors;`,
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText;

  const exported: {
    run?: (result: ScraperResult) => Promise<{ updated: number; errors: number; warnings: number }>;
    runErrors?: Array<{ scraper: string; message: string }>;
  } = {};

  runInNewContext(compiled, {
    exports: exported,
    Date,
    Error,
    db,
    getChannelProviderId: async () => 77,
    console: {
      log() {},
      warn() {},
      error(...args: unknown[]) {
        throw new Error(`Unexpected console.error: ${args.join(' ')}`);
      },
    },
  });

  const result: ScraperResult = {
    source: 'Giky',
    success: true,
    prices: [],
    usagePrices: [
      {
        modelName: 'GPT Image 2',
        modelSlug: 'gpt-image-2',
        priceKind: 'text-to-image 1K quality=low',
        unit: 'image',
        price: 0.013572,
        currency: 'USD',
        sourceUrl: 'https://gikyapi.com/api/catalog',
        notes: 'Giky text-to-image 1K quality=low; revision 2',
        constraints: {
          operation: 'text-to-image',
          resolution: '1K',
          revision: 2,
          note: 'Giky text-to-image 1K quality=low; revision 2',
        },
      },
      {
        modelName: 'Seedream 5 Pro',
        modelSlug: 'dola-seedream-5-0-pro',
        priceKind: 'text-to-image 2K',
        unit: 'image',
        price: 0.055,
        currency: 'USD',
        sourceUrl: 'https://gikyapi.com/api/catalog',
        notes: 'Giky text-to-image 2K; revision 3',
        constraints: {
          operation: 'text-to-image',
          resolution: '2K',
          revision: 3,
          note: 'Giky text-to-image 2K; revision 3',
        },
      },
    ],
  };

  const summary = await exported.run!(result);

  assert.deepEqual({ ...summary }, { updated: 2, errors: 0, warnings: 0 });
  assert.deepEqual([...exported.runErrors!], []);

  // Existing row (id=1) updated in-place
  const existing = tables.usage_prices.find(r => r.id === 1)!;
  assert.equal(existing.model_id, 102);
  assert.equal(existing.provider_id, 77);
  assert.equal(existing.price_kind, 'text-to-image 2K');
  assert.equal(existing.unit, 'image');
  assert.equal(existing.price, 0.055);
  assert.equal(existing.is_available, true);
  assert.equal((existing.constraints_json as Record<string, unknown>).revision, 3);
  assert.equal('notes' in existing, false);

  // Obsolete unseen row (id=2) soft-retired
  const obsolete = tables.usage_prices.find(r => r.id === 2)!;
  assert.equal(obsolete.is_available, false);

  // New row (id=3) inserted with price_kind and unit
  assert.equal(tables.usage_prices.length, 3);
  const inserted = tables.usage_prices.find(r => r.model_id === 101)!;
  assert.equal(inserted.provider_id, 77);
  assert.equal(inserted.price_kind, 'text-to-image 1K quality=low');
  assert.equal(inserted.unit, 'image');
  assert.equal(inserted.price, 0.013572);
  assert.equal(inserted.currency, 'USD');
  assert.equal(inserted.source_url, 'https://gikyapi.com/api/catalog');
  assert.equal(inserted.is_available, true);
  assert.equal(inserted.plan_id, null);
  assert.equal('notes' in inserted, false);
});
