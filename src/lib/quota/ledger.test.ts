import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadQuotaLedgerBundle, validateLedgerBatch } from './ledger';

const validBatch = {
  schemaVersion: 2,
  batchId: 'synthetic-batch-001',
  planSlug: 'synthetic-pro',
  servedModel: 'synthetic-model-v1',
  windowKind: 'weekly',
  measuredAt: '2026-12-24T00:00:00Z',
  independentRunId: 'run-2026-12-24-a',
  meter: {
    before: 10,
    after: 30,
    step: 1,
    quantization: 'round',
    meterCapsAt100: true,
  },
  censoring: {
    capStatus: 'confirmed_not_capped',
    ledgerComplete: true,
  },
  tokensConsumed: {
    input: 500_000,
    cacheRead: 19_400_000,
    cacheWrite: 0,
    output: 100_000,
  },
  officialPriceSnapshot: {
    input: 3,
    cacheRead: 0.3,
    cacheWrite: 3.75,
    cacheWriteBasis: '5m_ttl',
    output: 15,
    verifiedAt: '2026-12-24',
    sourceUrl: 'https://example.com/pricing',
  },
  conditions: {
    scenarioId: 'coding-high-cache',
    contextTier: 'standard',
    peakStatus: 'unknown',
    isolatedFromPool: true,
  },
  evidenceUrls: ['https://example.com/evidence/1'],
};

test('loads repository data/quota bundle with verified plan-windows and shared-pools', () => {
  const bundle = loadQuotaLedgerBundle();
  assert.deepEqual(bundle.batches, []);
  assert.deepEqual(bundle.priceOverrides, []);
  assert.deepEqual(bundle.planWindows['claude-pro']?.activeWindows, ['5h', 'weekly']);
  assert.deepEqual(bundle.planWindows['volcengine-pro']?.activeWindows, ['5h', 'weekly', 'monthly']);
  assert.deepEqual(bundle.planWindows['google-ai-ultra-5x']?.activeWindows, ['5h', 'weekly']);
  assert.equal(bundle.sharedPools.length, 1);
  assert.equal(bundle.sharedPools[0].poolId, 'google-ai-ultra-5x-gemini-pool');
});

test('validates well-formed v2 batch and rejects malformed records', () => {
  const parsed = validateLedgerBatch(validBatch);
  assert.equal(parsed.batchId, 'synthetic-batch-001');
  assert.equal(parsed.scenarioId, 'coding-high-cache');

  assert.throws(() => validateLedgerBatch({ ...validBatch, schemaVersion: 1 }), TypeError);
  assert.throws(() => validateLedgerBatch({ ...validBatch, evidenceUrls: [] }), TypeError);
  assert.throws(() => validateLedgerBatch({
    ...validBatch,
    tokensConsumed: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
  }), RangeError);
  assert.throws(() => validateLedgerBatch({
    ...validBatch,
    meter: { ...validBatch.meter, quantization: 'round', step: 0 },
  }), RangeError);
});

test('loads synthetic temp directory with batches, plan-windows, shared-pools, and price-overrides', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiplans-quota-ledger-'));
  try {
    fs.mkdirSync(path.join(tmp, 'measurements'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'measurements', 'synthetic.json'), JSON.stringify([validBatch]));
    fs.writeFileSync(path.join(tmp, 'plan-windows.json'), JSON.stringify({
      schemaVersion: 1,
      plans: {
        'synthetic-pro': {
          activeWindows: ['5h', 'weekly'],
          effectiveFrom: '2026-12-01',
          sourceUrl: 'https://example.com/limits',
        },
      },
    }));
    fs.writeFileSync(path.join(tmp, 'shared-pools.json'), JSON.stringify({
      schemaVersion: 1,
      pools: [
        {
          poolId: 'pool-1',
          planSlug: 'synthetic-pro',
          models: ['model-a', 'model-b'],
          sourceUrl: 'https://example.com/pool',
        },
      ],
    }));
    fs.writeFileSync(path.join(tmp, 'price-overrides.json'), JSON.stringify({
      schemaVersion: 1,
      overrides: [
        {
          providerSlug: 'synthetic-vendor',
          modelSlug: 'synthetic-model-v1',
          cacheWrite: 3.75,
          cacheWriteBasis: '5m_ttl',
          verifiedAt: '2026-12-24',
          sourceUrl: 'https://example.com/pricing',
        },
      ],
    }));

    const bundle = loadQuotaLedgerBundle(tmp);
    assert.equal(bundle.batches.length, 1);
    assert.deepEqual(bundle.planWindows['synthetic-pro'].activeWindows, ['5h', 'weekly']);
    assert.equal(bundle.sharedPools.length, 1);
    assert.equal(bundle.priceOverrides[0].cacheWrite, 3.75);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
