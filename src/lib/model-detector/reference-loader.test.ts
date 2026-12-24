import assert from 'node:assert/strict';
import test from 'node:test';
import {
  loadVerifiedReferenceAsset,
  sha256Hex,
  validateReferenceManifest,
  type ReferenceManifestV1,
} from './reference-loader';

test('loadVerifiedReferenceAsset validates manifest, byte length, and SHA-256 digest', async () => {
  const payload = new TextEncoder().encode('synthetic-fingerprint-bank-v1');
  const digest = await sha256Hex(payload);

  const manifest: ReferenceManifestV1 = {
    schemaVersion: 1,
    generatedAt: '2026-12-24T00:00:00Z',
    pinnedUpstreamCommits: {
      dubias: '567fb2bf8c381a30f5871a7311babc1530cb7492',
      modeltrace: '9dfc8ae9e6a162b5a7f27e088bf7db7e2ecca6ab',
    },
    indexedModels: ['claude-opus-5.5', 'gpt-6.3-astra'],
    assets: [
      {
        id: 'dubias-shared',
        path: '/model-detector/shared_detector.deadbeef.bin',
        sha256: digest,
        bytes: payload.byteLength,
      },
    ],
  };

  const mockFetch = (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith('manifest.json')) {
      return new Response(JSON.stringify(manifest), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(payload, { status: 200, headers: { 'content-type': 'application/octet-stream' } });
  }) as typeof fetch;

  const loaded = await loadVerifiedReferenceAsset({ assetId: 'dubias-shared', fetcher: mockFetch });
  assert.equal(loaded.bytes.byteLength, payload.byteLength);
  assert.deepEqual(loaded.manifest.indexedModels, ['claude-opus-5.5', 'gpt-6.3-astra']);

  // Tampered bytes MUST fail SHA-256 check
  const tamperedFetch = (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith('manifest.json')) {
      return new Response(JSON.stringify(manifest), { status: 200 });
    }
    const bad = new TextEncoder().encode('synthetic-fingerprint-bank-v2');
    return new Response(bad, { status: 200 });
  }) as typeof fetch;

  await assert.rejects(
    () => loadVerifiedReferenceAsset({ assetId: 'dubias-shared', fetcher: tamperedFetch }),
    /SHA-256 mismatch/,
  );

  // Path traversal rejected
  assert.throws(
    () => validateReferenceManifest({
      ...manifest,
      assets: [{ ...manifest.assets[0], path: '/model-detector/../secret.bin' }],
    }),
    RangeError,
  );
});
