'use client';

import { useMemo, useState } from 'react';
import {
  generateCsp7Probe,
  verifyCsp7Response,
  type Csp7VerificationResult,
  type CspLocale,
} from '@/lib/model-detector/csp-probe';
import {
  executeDirectProbe,
  validateTargetEndpoint,
  type DetectorProtocol,
} from '@/lib/model-detector/direct-client';
import {
  buildLocalCurlCommand,
  compareCrossExitOutcomes,
  unpackLocalCurlOutput,
  type ShellPlatform,
} from '@/lib/model-detector/local-curl';
import {
  buildWhitelistedReportExport,
  type DetectorExecutionMode,
} from '@/lib/model-detector/report-export';

function randomHex256(): string {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const DEFAULT_SEED = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

export function ModelDetectorWorkbench() {
  const [lang, setLang] = useState<CspLocale>('zh');
  const zh = lang === 'zh';
  const [mode, setMode] = useState<DetectorExecutionMode>('local_curl');
  const [protocol, setProtocol] = useState<DetectorProtocol>('openai_chat');
  const [shellPlatform, setShellPlatform] = useState<ShellPlatform>('posix');
  const [seed, setSeed] = useState<string>(DEFAULT_SEED);

  // Kept strictly in React memory state — NEVER persisted to localStorage, URL, or logs.
  const [endpoint, setEndpoint] = useState<string>('https://api.openai.com/v1');
  const [apiKey, setApiKey] = useState<string>('');
  const [claimedModel, setClaimedModel] = useState<string>('gpt-6.3-astra');

  const [manualReply, setManualReply] = useState<string>('');
  const [curlOutputA, setCurlOutputA] = useState<string>('');
  const [curlOutputB, setCurlOutputB] = useState<string>('');

  const [running, setRunning] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [resultA, setResultA] = useState<Csp7VerificationResult | null>(null);
  const [resultB, setResultB] = useState<Csp7VerificationResult | null>(null);

  const probe = useMemo(() => generateCsp7Probe(seed, lang), [seed, lang]);

  const targetOriginPreview = useMemo(() => {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      return { ok: true as const, origin: validateTargetEndpoint(endpoint, origin).origin };
    } catch (err) {
      return { ok: false as const, message: err instanceof Error ? err.message : 'Invalid endpoint' };
    }
  }, [endpoint]);

  const localCurlCommand = useMemo(() => {
    if (!targetOriginPreview.ok) return null;
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      return buildLocalCurlCommand({
        platform: shellPlatform,
        protocol,
        endpoint,
        model: claimedModel,
        prompt: probe.prompt,
        currentOrigin: origin,
      });
    } catch {
      return null;
    }
  }, [claimedModel, endpoint, probe.prompt, protocol, shellPlatform, targetOriginPreview.ok]);

  async function handleRunDirect() {
    setRunning(true);
    setDirectError(null);
    setResultA(null);
    setResultB(null);
    const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
    const res = await executeDirectProbe({
      protocol,
      endpoint,
      apiKey,
      model: claimedModel,
      prompt: probe.prompt,
      currentOrigin: origin,
    });
    setRunning(false);
    setLatencyMs(res.latencyMs);
    if (!res.ok) {
      setHttpStatus(res.httpStatus ?? null);
      setDirectError(
        res.kind === 'network_or_cors'
          ? (zh
            ? '浏览器直连失败（可能为 CORS 限制或网络不可达）。请点击下方按钮无损切换至本地 curl 模式。'
            : 'Direct browser request failed (CORS or network error). Switch to local curl mode below.')
          : res.message,
      );
      setResultA(verifyCsp7Response(probe, '', { upstreamError: true }));
      return;
    }
    setHttpStatus(res.httpStatus);
    setResultA(verifyCsp7Response(probe, res.text, { finishReason: res.finishReason }));
  }

  function handleVerifyLocalCurl() {
    setDirectError(null);
    const unpackedA = unpackLocalCurlOutput(curlOutputA, protocol);
    setHttpStatus(unpackedA.httpStatus);
    setLatencyMs(null);
    if (!unpackedA.ok) {
      setResultA(verifyCsp7Response(probe, '', { upstreamError: true }));
    } else {
      setResultA(verifyCsp7Response(probe, unpackedA.text, { finishReason: unpackedA.finishReason }));
    }
    if (curlOutputB.trim()) {
      const unpackedB = unpackLocalCurlOutput(curlOutputB, protocol);
      if (!unpackedB.ok) {
        setResultB(verifyCsp7Response(probe, '', { upstreamError: true }));
      } else {
        setResultB(verifyCsp7Response(probe, unpackedB.text, { finishReason: unpackedB.finishReason }));
      }
    } else {
      setResultB(null);
    }
  }

  function handleVerifyManual() {
    setDirectError(null);
    setHttpStatus(null);
    setLatencyMs(null);
    setResultB(null);
    setResultA(verifyCsp7Response(probe, manualReply));
  }

  function handleExportReport() {
    if (!resultA) return;
    const payload = buildWhitelistedReportExport({
      mode,
      claimedModel,
      seed,
      csp7Status: resultA.status,
      latencyMs,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aiplans-detector-report-${seed.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const crossExit = resultA && resultB ? compareCrossExitOutcomes(resultA.status, resultB.status) : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <a href={zh ? '/zh' : '/en'} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
              ← aiplans.dev
            </a>
            <span>·</span>
            <span>{zh ? '零 Relay 隔离文档（无 GA / 无第三方脚本）' : 'Zero-Relay Isolated Document (No GA / No 3rd-party scripts)'}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {zh ? '模型指纹与能力检测器' : 'Model Fingerprint & Capability Detector'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang(zh ? 'en' : 'zh')}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
          >
            {zh ? 'English' : '中文'}
          </button>
          <button
            type="button"
            onClick={() => {
              setSeed(randomHex256());
              setResultA(null);
              setResultB(null);
            }}
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
          >
            {zh ? '换随机 Seed' : 'New Random Seed'}
          </button>
        </div>
      </header>

      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-5 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
        <strong>{zh ? '隐私与放行边界声明：' : 'Privacy & Release Gate Notice: '}</strong>
        {zh
          ? '本页不提供服务端转发代理，不挂载 Google Analytics，API Key 仅存于浏览器内存，不会上传至 aiplans 服务器。身份指纹定性判定处于「观测门控」阶段，需待独立盲测达到放行阈值后启用；单次推理校验未通过不代表已降智，建议换 Seed 复测。'
          : 'Zero server relay, zero analytics scripts. API keys stay in memory only and never touch aiplans servers. Identity match/mismatch verdicts remain gated pending blind evaluation; a single failed CSP-7 check is not proof of degradation.'}
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {([
          ['local_curl', zh ? '1. 本地 curl 模式（推荐·零 Key 进网页）' : '1. Local curl (Recommended · Key stays local)'],
          ['direct', zh ? '2. 浏览器直连（需 CORS）' : '2. Direct browser fetch (CORS)'],
          ['manual_paste', zh ? '3. 手动对话粘贴（可离线）' : '3. Manual paste (Offline-capable)'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
              mode === id
                ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                : 'border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="mt-5 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
        {mode !== 'manual_paste' && (
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium">{zh ? '协议格式' : 'Protocol'}</label>
              <select
                value={protocol}
                onChange={(e) => setProtocol(e.target.value as DetectorProtocol)}
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="openai_chat">OpenAI Chat Completions</option>
                <option value="anthropic_messages">Anthropic Messages</option>
                <option value="gemini_generate">Gemini GenerateContent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">{zh ? '目标 Base URL' : 'Target Base URL'}</label>
              <input
                type="url"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">{zh ? '标称模型名' : 'Claimed Model'}</label>
              <input
                type="text"
                value={claimedModel}
                onChange={(e) => setClaimedModel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
          </div>
        )}

        {mode === 'direct' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium">{zh ? 'API Key（仅存当前内存，刷新即销毁）' : 'API Key (memory-only, never persisted)'}</label>
              <input
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
            <div className="rounded-lg bg-zinc-100 px-3 py-2 text-xs dark:bg-zinc-800/80">
              {targetOriginPreview.ok ? (
                <span>
                  {zh ? '凭据将仅直接发送至目标域名（禁止重定向）：' : 'Credentials will be sent directly to origin (redirects disabled): '}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">{targetOriginPreview.origin}</strong>
                </span>
              ) : (
                <span className="text-red-600 dark:text-red-400">{targetOriginPreview.message}</span>
              )}
            </div>
            <button
              type="button"
              disabled={running || !targetOriginPreview.ok || !apiKey.trim()}
              onClick={handleRunDirect}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              {running ? (zh ? '检测中...' : 'Running...') : (zh ? '开始浏览器直连检测' : 'Run Direct Browser Probe')}
            </button>
            {directError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                <p>{directError}</p>
                <button
                  type="button"
                  onClick={() => setMode('local_curl')}
                  className="mt-2 rounded bg-zinc-900 px-2.5 py-1 text-white dark:bg-zinc-100 dark:text-zinc-950"
                >
                  {zh ? '一键切换至本地 curl 模式 →' : 'Switch to local curl mode →'}
                </button>
              </div>
            )}
          </div>
        )}

        {mode === 'local_curl' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs">
              <span>{zh ? '终端环境：' : 'Shell:'}</span>
              <button
                type="button"
                onClick={() => setShellPlatform('posix')}
                className={`rounded px-2 py-1 ${shellPlatform === 'posix' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950' : 'border border-zinc-300 dark:border-zinc-700'}`}
              >
                macOS / Linux (bash/zsh)
              </button>
              <button
                type="button"
                onClick={() => setShellPlatform('powershell')}
                className={`rounded px-2 py-1 ${shellPlatform === 'powershell' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950' : 'border border-zinc-300 dark:border-zinc-700'}`}
              >
                Windows (PowerShell)
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-zinc-950 p-3 text-[11px] leading-5 text-zinc-100">
              {localCurlCommand ?? (zh ? '请输入合法目标 URL 与模型名' : 'Enter a valid target URL and model name')}
            </pre>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium">{zh ? '粘贴终端输出（出口 A）' : 'Paste terminal output (Exit A)'}</label>
                <textarea
                  rows={4}
                  value={curlOutputA}
                  onChange={(e) => setCurlOutputA(e.target.value)}
                  placeholder="__B64__:...\n__HTTP_STATUS__:200"
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white p-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">{zh ? '可选：粘贴另一代理出口输出（出口 B 跨出口对照）' : 'Optional: Exit B output (Cross-Exit Diff)'}</label>
                <textarea
                  rows={4}
                  value={curlOutputB}
                  onChange={(e) => setCurlOutputB(e.target.value)}
                  placeholder="__B64__:...\n__HTTP_STATUS__:200"
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white p-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleVerifyLocalCurl}
              disabled={!curlOutputA.trim()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              {zh ? '本地解码并校验' : 'Decode & Verify Locally'}
            </button>
          </div>
        )}

        {mode === 'manual_paste' && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {zh
                ? '适用于 Claude Code / Codex CLI / ChatGPT Web 等无 API Key 场景。提示：客户端长系统提示词会偏移随机数指纹分布，本模式资源就绪后可完全离线运行。'
                : 'For Claude Code / Codex CLI / ChatGPT Web. Note: long client system prompts shift random-number fingerprints. Runs fully offline once loaded.'}
            </p>
            <pre className="whitespace-pre-wrap rounded-lg bg-zinc-100 p-3 text-xs leading-5 dark:bg-zinc-950">
              {probe.prompt}
            </pre>
            <textarea
              rows={4}
              value={manualReply}
              onChange={(e) => setManualReply(e.target.value)}
              placeholder={zh ? '粘贴模型原始回复...' : 'Paste raw model reply...'}
              className="w-full rounded-lg border border-zinc-300 bg-white p-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
            />
            <button
              type="button"
              onClick={handleVerifyManual}
              disabled={!manualReply.trim()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              {zh ? '本地校验回复' : 'Verify Reply Locally'}
            </button>
          </div>
        )}
      </section>

      {resultA && (
        <section className="mt-6 grid gap-4 sm:grid-cols-3" data-testid="detector-three-column-report">
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {zh ? '1. 身份指纹观测' : '1. Identity Observation'}
            </h2>
            <p className="mt-2 text-sm font-medium">
              {zh ? '观测态（未放行定性结论）' : 'Observation-only (gated)'}
            </p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {zh
                ? '待独立盲测达成 FPR ≤ 2%（Wilson 95% 上界）与库外拒判率 ≥ 90% 后开放。'
                : 'Qualitative match/mismatch remains gated pending blind evaluation.'}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {zh ? '2. 指定题集校验（CSP-7）' : '2. Deterministic Probe (CSP-7)'}
            </h2>
            <p className="mt-2 font-mono text-sm font-semibold">{resultA.status}</p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {resultA.status === 'logic_mismatch'
                ? (zh ? '单次推理校验未通过，建议换 Seed 复测（单次失败不证明降智）。' : 'Single reasoning check failed; retry with a new seed (not proof of degradation).')
                : resultA.detail}
            </p>
            {crossExit && (
              <p className="mt-2 rounded bg-zinc-100 p-2 text-[11px] dark:bg-zinc-800">
                {zh ? '跨出口对照：' : 'Cross-Exit: '}
                {crossExit.summary}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {zh ? '3. 服务质量观测' : '3. Service Quality'}
            </h2>
            <ul className="mt-2 space-y-1 text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
              <li>HTTP: {httpStatus ?? '—'}</li>
              <li>Latency: {latencyMs !== null ? `${Math.round(latencyMs)} ms` : '—'}</li>
              <li>Seed: {seed.slice(0, 12)}…</li>
            </ul>
            <button
              type="button"
              onClick={handleExportReport}
              className="mt-3 rounded border border-zinc-300 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              {zh ? '导出白名单脱敏 JSON' : 'Export Whitelisted JSON'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
