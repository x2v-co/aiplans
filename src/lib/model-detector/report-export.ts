import type { AbilityOutcomeStatus } from './csp-probe';

export type DetectorExecutionMode = 'direct' | 'local_curl' | 'manual_paste';

/**
 * Strict field-whitelist export schema.
 * NEVER includes API keys, endpoint URLs, headers, or raw model reply text.
 */
export type WhitelistedDetectorExport = {
  schemaVersion: 1;
  exportedAt: string;
  mode: DetectorExecutionMode;
  claimedModel: string;
  seed: string;
  identityGateStatus: 'observation_only_pending_blind_eval';
  csp7Status: AbilityOutcomeStatus;
  latencyMs: number | null;
};

export function buildWhitelistedReportExport(input: {
  mode: DetectorExecutionMode;
  claimedModel: string;
  seed: string;
  csp7Status: AbilityOutcomeStatus;
  latencyMs: number | null;
  exportedAt?: string;
}): WhitelistedDetectorExport {
  return {
    schemaVersion: 1,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    mode: input.mode,
    claimedModel: input.claimedModel.trim(),
    seed: input.seed,
    identityGateStatus: 'observation_only_pending_blind_eval',
    csp7Status: input.csp7Status,
    latencyMs: input.latencyMs !== null && Number.isFinite(input.latencyMs) ? Math.round(input.latencyMs) : null,
  };
}
