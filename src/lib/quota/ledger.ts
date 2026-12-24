import fs from 'node:fs';
import path from 'node:path';
import type {
  BatchMeasurementV2,
  CacheWriteBasis,
  CapStatus,
  ListPricesV2,
  QuantizationMode,
  WindowKind,
} from './engine';

export type LedgerBatchRecord = BatchMeasurementV2 & {
  schemaVersion: 2;
  batchId: string;
  requestedModel?: string;
  measuredAt: string;
  independentRunId: string;
  officialPriceSnapshot: ListPricesV2 & {
    verifiedAt: string;
    sourceUrl: string;
  };
  conditions: {
    scenarioId: string;
    contextTier?: string;
    peakStatus?: 'peak' | 'off_peak' | 'unknown';
    isolatedFromPool: boolean;
  };
  evidenceUrls: string[];
  ledgerRef?: string;
  notes?: string;
};

export type PlanWindowsEntry = {
  activeWindows: WindowKind[];
  effectiveFrom: string;
  sourceUrl: string;
  notes?: string;
};

export type SharedPoolEntry = {
  poolId: string;
  planSlug: string;
  models: string[];
  sourceUrl: string;
  notes?: string;
};

export type PriceOverrideEntry = {
  providerSlug: string;
  modelSlug: string;
  cacheWrite: number;
  cacheWriteBasis: Exclude<CacheWriteBasis, 'unknown'>;
  verifiedAt: string;
  sourceUrl: string;
};

export type QuotaLedgerBundle = {
  batches: LedgerBatchRecord[];
  planWindows: Record<string, PlanWindowsEntry>;
  sharedPools: SharedPoolEntry[];
  priceOverrides: PriceOverrideEntry[];
};

const VALID_WINDOWS = new Set<WindowKind>(['5h', 'daily', 'weekly', 'monthly']);
const VALID_QUANTIZATIONS = new Set<QuantizationMode>(['round', 'floor', 'ceil', 'exact']);
const VALID_CAP_STATUSES = new Set<CapStatus>(['confirmed_capped', 'confirmed_not_capped', 'unknown_at_cap']);
const VALID_CACHE_WRITE_BASES = new Set<CacheWriteBasis>(['5m_ttl', '1h_ttl', 'official_equals_input', 'unknown']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${field} must be a non-empty string`);
  }
  return value;
}

function assertFiniteNonNeg(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${field} must be a finite nonnegative number`);
  }
  return value;
}

export function validateLedgerBatch(raw: unknown, sourceLabel = 'batch'): LedgerBatchRecord {
  if (!isRecord(raw)) throw new TypeError(`${sourceLabel}: expected JSON object`);
  if (raw.schemaVersion !== 2) throw new TypeError(`${sourceLabel}: schemaVersion must be 2`);

  const batchId = assertNonEmptyString(raw.batchId, `${sourceLabel}.batchId`);
  const planSlug = assertNonEmptyString(raw.planSlug, `${sourceLabel}.planSlug`);
  const servedModel = assertNonEmptyString(raw.servedModel, `${sourceLabel}.servedModel`);
  const windowKind = assertNonEmptyString(raw.windowKind, `${sourceLabel}.windowKind`) as WindowKind;
  if (!VALID_WINDOWS.has(windowKind)) throw new RangeError(`${sourceLabel}.windowKind invalid`);

  const measuredAt = assertNonEmptyString(raw.measuredAt, `${sourceLabel}.measuredAt`);
  if (Number.isNaN(Date.parse(measuredAt))) throw new RangeError(`${sourceLabel}.measuredAt must be valid ISO date`);
  const independentRunId = assertNonEmptyString(raw.independentRunId, `${sourceLabel}.independentRunId`);

  if (!isRecord(raw.meter)) throw new TypeError(`${sourceLabel}.meter must be an object`);
  const before = assertFiniteNonNeg(raw.meter.before, `${sourceLabel}.meter.before`);
  const after = assertFiniteNonNeg(raw.meter.after, `${sourceLabel}.meter.after`);
  if (before > 100 || after > 100) throw new RangeError(`${sourceLabel}.meter readings must be <= 100`);
  const step = assertFiniteNonNeg(raw.meter.step, `${sourceLabel}.meter.step`);
  const quantization = assertNonEmptyString(raw.meter.quantization, `${sourceLabel}.meter.quantization`) as QuantizationMode;
  if (!VALID_QUANTIZATIONS.has(quantization)) throw new RangeError(`${sourceLabel}.meter.quantization invalid`);
  if (quantization !== 'exact' && step <= 0) throw new RangeError(`${sourceLabel}.meter.step must be positive`);

  if (!isRecord(raw.censoring)) throw new TypeError(`${sourceLabel}.censoring must be an object`);
  const capStatus = assertNonEmptyString(raw.censoring.capStatus, `${sourceLabel}.censoring.capStatus`) as CapStatus;
  if (!VALID_CAP_STATUSES.has(capStatus)) throw new RangeError(`${sourceLabel}.censoring.capStatus invalid`);
  if (typeof raw.censoring.ledgerComplete !== 'boolean') {
    throw new TypeError(`${sourceLabel}.censoring.ledgerComplete must be boolean`);
  }

  if (!isRecord(raw.tokensConsumed)) throw new TypeError(`${sourceLabel}.tokensConsumed must be an object`);
  const tokensConsumed = {
    input: assertFiniteNonNeg(raw.tokensConsumed.input, `${sourceLabel}.tokensConsumed.input`),
    cacheRead: assertFiniteNonNeg(raw.tokensConsumed.cacheRead, `${sourceLabel}.tokensConsumed.cacheRead`),
    cacheWrite: assertFiniteNonNeg(raw.tokensConsumed.cacheWrite, `${sourceLabel}.tokensConsumed.cacheWrite`),
    output: assertFiniteNonNeg(raw.tokensConsumed.output, `${sourceLabel}.tokensConsumed.output`),
  };
  if (tokensConsumed.input + tokensConsumed.cacheRead + tokensConsumed.cacheWrite + tokensConsumed.output <= 0) {
    throw new RangeError(`${sourceLabel}.tokensConsumed total must be positive`);
  }

  if (!isRecord(raw.officialPriceSnapshot)) throw new TypeError(`${sourceLabel}.officialPriceSnapshot must be an object`);
  const snap = raw.officialPriceSnapshot;
  const cacheWrite = snap.cacheWrite === undefined ? undefined : assertFiniteNonNeg(snap.cacheWrite, `${sourceLabel}.officialPriceSnapshot.cacheWrite`);
  const cacheWriteBasis = snap.cacheWriteBasis === undefined
    ? undefined
    : (assertNonEmptyString(snap.cacheWriteBasis, `${sourceLabel}.officialPriceSnapshot.cacheWriteBasis`) as CacheWriteBasis);
  if (cacheWriteBasis !== undefined && !VALID_CACHE_WRITE_BASES.has(cacheWriteBasis)) {
    throw new RangeError(`${sourceLabel}.officialPriceSnapshot.cacheWriteBasis invalid`);
  }
  const officialPriceSnapshot = {
    input: assertFiniteNonNeg(snap.input, `${sourceLabel}.officialPriceSnapshot.input`),
    cacheRead: assertFiniteNonNeg(snap.cacheRead, `${sourceLabel}.officialPriceSnapshot.cacheRead`),
    ...(cacheWrite !== undefined ? { cacheWrite } : {}),
    ...(cacheWriteBasis !== undefined ? { cacheWriteBasis } : {}),
    output: assertFiniteNonNeg(snap.output, `${sourceLabel}.officialPriceSnapshot.output`),
    verifiedAt: assertNonEmptyString(snap.verifiedAt, `${sourceLabel}.officialPriceSnapshot.verifiedAt`),
    sourceUrl: assertNonEmptyString(snap.sourceUrl, `${sourceLabel}.officialPriceSnapshot.sourceUrl`),
  };

  if (!isRecord(raw.conditions)) throw new TypeError(`${sourceLabel}.conditions must be an object`);
  const scenarioId = assertNonEmptyString(raw.conditions.scenarioId, `${sourceLabel}.conditions.scenarioId`);
  if (typeof raw.conditions.isolatedFromPool !== 'boolean') {
    throw new TypeError(`${sourceLabel}.conditions.isolatedFromPool must be boolean`);
  }

  if (!Array.isArray(raw.evidenceUrls) || raw.evidenceUrls.length === 0) {
    throw new TypeError(`${sourceLabel}.evidenceUrls must be a non-empty array`);
  }
  const evidenceUrls = raw.evidenceUrls.map((u, idx) => assertNonEmptyString(u, `${sourceLabel}.evidenceUrls[${idx}]`));

  return {
    schemaVersion: 2,
    batchId,
    planSlug,
    servedModel,
    ...(typeof raw.requestedModel === 'string' ? { requestedModel: raw.requestedModel } : {}),
    windowKind,
    scenarioId,
    measuredAt,
    independentRunId,
    meter: {
      before,
      after,
      step,
      quantization,
      ...(typeof raw.meter.beforeIsExactZero === 'boolean' ? { beforeIsExactZero: raw.meter.beforeIsExactZero } : {}),
      ...(typeof raw.meter.meterCapsAt100 === 'boolean' ? { meterCapsAt100: raw.meter.meterCapsAt100 } : {}),
    },
    censoring: {
      capStatus,
      ledgerComplete: raw.censoring.ledgerComplete,
    },
    tokensConsumed,
    officialPriceSnapshot,
    conditions: {
      scenarioId,
      ...(typeof raw.conditions.contextTier === 'string' ? { contextTier: raw.conditions.contextTier } : {}),
      ...(raw.conditions.peakStatus === 'peak' || raw.conditions.peakStatus === 'off_peak' || raw.conditions.peakStatus === 'unknown'
        ? { peakStatus: raw.conditions.peakStatus }
        : {}),
      isolatedFromPool: raw.conditions.isolatedFromPool,
    },
    evidenceUrls,
    ...(typeof raw.ledgerRef === 'string' ? { ledgerRef: raw.ledgerRef } : {}),
    ...(typeof raw.notes === 'string' ? { notes: raw.notes } : {}),
  };
}

function readJsonFile(filePath: string): unknown {
  const text = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(text) as unknown;
}

export function loadQuotaLedgerBundle(dataDir = path.join(process.cwd(), 'data', 'quota')): QuotaLedgerBundle {
  const planWindowsPath = path.join(dataDir, 'plan-windows.json');
  const sharedPoolsPath = path.join(dataDir, 'shared-pools.json');
  const priceOverridesPath = path.join(dataDir, 'price-overrides.json');
  const measurementsDir = path.join(dataDir, 'measurements');

  const planWindowsRaw = fs.existsSync(planWindowsPath) ? readJsonFile(planWindowsPath) : { plans: {} };
  const sharedPoolsRaw = fs.existsSync(sharedPoolsPath) ? readJsonFile(sharedPoolsPath) : { pools: [] };
  const priceOverridesRaw = fs.existsSync(priceOverridesPath) ? readJsonFile(priceOverridesPath) : { overrides: [] };

  const planWindows: Record<string, PlanWindowsEntry> = {};
  if (isRecord(planWindowsRaw) && isRecord(planWindowsRaw.plans)) {
    for (const [slug, entry] of Object.entries(planWindowsRaw.plans)) {
      if (!isRecord(entry) || !Array.isArray(entry.activeWindows)) {
        throw new TypeError(`plan-windows.json: invalid entry for ${slug}`);
      }
      const activeWindows = entry.activeWindows.map((w) => {
        if (typeof w !== 'string' || !VALID_WINDOWS.has(w as WindowKind)) {
          throw new RangeError(`plan-windows.json: invalid window "${String(w)}" for ${slug}`);
        }
        return w as WindowKind;
      });
      planWindows[slug] = {
        activeWindows,
        effectiveFrom: assertNonEmptyString(entry.effectiveFrom, `plan-windows.${slug}.effectiveFrom`),
        sourceUrl: assertNonEmptyString(entry.sourceUrl, `plan-windows.${slug}.sourceUrl`),
        ...(typeof entry.notes === 'string' ? { notes: entry.notes } : {}),
      };
    }
  }

  const sharedPools: SharedPoolEntry[] = [];
  if (isRecord(sharedPoolsRaw) && Array.isArray(sharedPoolsRaw.pools)) {
    for (const [idx, entry] of sharedPoolsRaw.pools.entries()) {
      if (!isRecord(entry) || !Array.isArray(entry.models) || entry.models.length < 2) {
        throw new TypeError(`shared-pools.json: pools[${idx}] must have >= 2 models`);
      }
      sharedPools.push({
        poolId: assertNonEmptyString(entry.poolId, `shared-pools[${idx}].poolId`),
        planSlug: assertNonEmptyString(entry.planSlug, `shared-pools[${idx}].planSlug`),
        models: entry.models.map((m, mIdx) => assertNonEmptyString(m, `shared-pools[${idx}].models[${mIdx}]`)),
        sourceUrl: assertNonEmptyString(entry.sourceUrl, `shared-pools[${idx}].sourceUrl`),
        ...(typeof entry.notes === 'string' ? { notes: entry.notes } : {}),
      });
    }
  }

  const priceOverrides: PriceOverrideEntry[] = [];
  if (isRecord(priceOverridesRaw) && Array.isArray(priceOverridesRaw.overrides)) {
    for (const [idx, entry] of priceOverridesRaw.overrides.entries()) {
      if (!isRecord(entry)) throw new TypeError(`price-overrides.json: overrides[${idx}] must be an object`);
      const basis = assertNonEmptyString(entry.cacheWriteBasis, `price-overrides[${idx}].cacheWriteBasis`) as CacheWriteBasis;
      if (basis === 'unknown' || !VALID_CACHE_WRITE_BASES.has(basis)) {
        throw new RangeError(`price-overrides[${idx}].cacheWriteBasis must be explicit (not unknown)`);
      }
      priceOverrides.push({
        providerSlug: assertNonEmptyString(entry.providerSlug, `price-overrides[${idx}].providerSlug`),
        modelSlug: assertNonEmptyString(entry.modelSlug, `price-overrides[${idx}].modelSlug`),
        cacheWrite: assertFiniteNonNeg(entry.cacheWrite, `price-overrides[${idx}].cacheWrite`),
        cacheWriteBasis: basis,
        verifiedAt: assertNonEmptyString(entry.verifiedAt, `price-overrides[${idx}].verifiedAt`),
        sourceUrl: assertNonEmptyString(entry.sourceUrl, `price-overrides[${idx}].sourceUrl`),
      });
    }
  }

  const batches: LedgerBatchRecord[] = [];
  if (fs.existsSync(measurementsDir)) {
    const files = fs.readdirSync(measurementsDir).filter((f) => f.endsWith('.json')).sort();
    for (const file of files) {
      const fullPath = path.join(measurementsDir, file);
      const parsed = readJsonFile(fullPath);
      if (Array.isArray(parsed)) {
        for (const [idx, item] of parsed.entries()) {
          batches.push(validateLedgerBatch(item, `${file}[${idx}]`));
        }
      } else {
        batches.push(validateLedgerBatch(parsed, file));
      }
    }
  }

  return { batches, planWindows, sharedPools, priceOverrides };
}
