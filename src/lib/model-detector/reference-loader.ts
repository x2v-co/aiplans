export type ReferenceAssetDescriptor = {
  id: string;
  /** Relative path under /model-detector/, using content-hashed filename for immutable caching. */
  path: string;
  sha256: string;
  bytes: number;
};

export type ReferenceManifestV1 = {
  schemaVersion: 1;
  generatedAt: string;
  pinnedUpstreamCommits: {
    dubias: string;
    modeltrace: string;
  };
  indexedModels: string[];
  assets: ReferenceAssetDescriptor[];
};

const HEX64_RE = /^[a-f0-9]{64}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function validateReferenceManifest(raw: unknown): ReferenceManifestV1 {
  if (!isRecord(raw)) throw new TypeError('manifest must be a JSON object');
  if (raw.schemaVersion !== 1) throw new TypeError('manifest.schemaVersion must be 1');
  if (typeof raw.generatedAt !== 'string' || !raw.generatedAt.trim()) {
    throw new TypeError('manifest.generatedAt must be a non-empty string');
  }
  if (!isRecord(raw.pinnedUpstreamCommits)
    || typeof raw.pinnedUpstreamCommits.dubias !== 'string'
    || typeof raw.pinnedUpstreamCommits.modeltrace !== 'string') {
    throw new TypeError('manifest.pinnedUpstreamCommits must include dubias and modeltrace');
  }
  if (!Array.isArray(raw.indexedModels) || !raw.indexedModels.every((m) => typeof m === 'string' && m.trim().length > 0)) {
    throw new TypeError('manifest.indexedModels must be an array of non-empty strings');
  }
  if (!Array.isArray(raw.assets)) {
    throw new TypeError('manifest.assets must be an array');
  }

  const assets: ReferenceAssetDescriptor[] = raw.assets.map((item, idx) => {
    if (!isRecord(item)) throw new TypeError(`manifest.assets[${idx}] must be an object`);
    if (typeof item.id !== 'string' || !item.id.trim()) throw new TypeError(`manifest.assets[${idx}].id invalid`);
    if (typeof item.path !== 'string' || !item.path.startsWith('/model-detector/') || item.path.includes('..')) {
      throw new RangeError(`manifest.assets[${idx}].path must be a clean /model-detector/ path`);
    }
    if (typeof item.sha256 !== 'string' || !HEX64_RE.test(item.sha256)) {
      throw new RangeError(`manifest.assets[${idx}].sha256 must be 64-char lowercase hex`);
    }
    if (typeof item.bytes !== 'number' || !Number.isSafeInteger(item.bytes) || item.bytes <= 0) {
      throw new RangeError(`manifest.assets[${idx}].bytes must be a positive safe integer`);
    }
    return { id: item.id, path: item.path, sha256: item.sha256, bytes: item.bytes };
  });

  return {
    schemaVersion: 1,
    generatedAt: raw.generatedAt,
    pinnedUpstreamCommits: {
      dubias: raw.pinnedUpstreamCommits.dubias,
      modeltrace: raw.pinnedUpstreamCommits.modeltrace,
    },
    indexedModels: [...raw.indexedModels],
    assets,
  };
}

/**
 * Lazy-loads the manifest and a specific fingerprint reference asset on demand,
 * strictly verifying byte length and SHA-256 digest before returning.
 * Uses redirect: 'error' so locale middleware redirects fail loudly instead of silently loading HTML.
 */
export async function loadVerifiedReferenceAsset(params: {
  manifestUrl?: string;
  assetId: string;
  fetcher?: typeof fetch;
}): Promise<{ manifest: ReferenceManifestV1; asset: ReferenceAssetDescriptor; bytes: Uint8Array }> {
  const fn = params.fetcher ?? fetch;
  const manifestUrl = params.manifestUrl ?? '/model-detector/manifest.json';

  const manifestResp = await fn(manifestUrl, {
    method: 'GET',
    credentials: 'omit',
    redirect: 'error',
  });
  if (!manifestResp.ok) {
    throw new Error(`Failed to fetch manifest (${manifestResp.status})`);
  }
  const manifest = validateReferenceManifest((await manifestResp.json()) as unknown);
  const asset = manifest.assets.find((a) => a.id === params.assetId);
  if (!asset) {
    throw new RangeError(`Asset "${params.assetId}" not found in manifest`);
  }

  const assetResp = await fn(asset.path, {
    method: 'GET',
    credentials: 'omit',
    redirect: 'error',
  });
  if (!assetResp.ok) {
    throw new Error(`Failed to fetch asset "${asset.id}" (${assetResp.status})`);
  }
  const bytes = new Uint8Array(await assetResp.arrayBuffer());
  if (bytes.byteLength !== asset.bytes) {
    throw new Error(`Asset "${asset.id}" byte length mismatch: expected ${asset.bytes}, got ${bytes.byteLength}`);
  }
  const actualHash = await sha256Hex(bytes);
  if (actualHash !== asset.sha256) {
    throw new Error(`Asset "${asset.id}" SHA-256 mismatch: expected ${asset.sha256}, got ${actualHash}`);
  }
  return { manifest, asset, bytes };
}
