import { assertValidHexSeed, createDeterministicRng } from './prng';

export const CSP7_PROBE_VERSION = 'csp7-v1';

/**
 * Zero-causal-order concrete noun pools (no implicit chronological or alphabetical hint).
 */
const NOUN_POOL_EN = [
  'lantern', 'compass', 'pebble', 'kettle', 'thimble', 'walnut', 'ribbon',
  'anchor', 'bucket', 'cactus', 'marble', 'pillow', 'quartz', 'saddle',
  'teapot', 'velvet', 'whistle', 'boulder', 'feather', 'hammock', 'prism',
] as const;

const NOUN_POOL_ZH = [
  '灯笼', '罗盘', '鹅卵石', '铜壶', '顶针', '核桃', '丝带',
  '铁锚', '木桶', '仙人掌', '弹珠', '枕头', '石英', '马鞍',
  '茶壶', '天鹅绒', '口哨', '巨石', '羽毛', '吊床', '棱镜',
] as const;

export type CspLocale = 'en' | 'zh';

export type CspConstraint =
  | { kind: 'before'; a: number; b: number }
  | { kind: 'adjacent'; a: number; b: number }
  | { kind: 'not_adjacent'; a: number; b: number }
  | { kind: 'exact_pos'; a: number; pos: number } // 0-indexed
  | { kind: 'distance_exact'; a: number; b: number; dist: number }; // |pos[a] - pos[b]| === dist

export type Csp7ProbeInstance = {
  probeVersion: typeof CSP7_PROBE_VERSION;
  seed: string;
  locale: CspLocale;
  items: readonly string[]; // length 7
  constraints: readonly CspConstraint[];
  solution: readonly string[]; // unique ground-truth ordering of items
  prompt: string;
};

export type AbilityOutcomeStatus =
  | 'completed_valid'
  | 'logic_mismatch'
  | 'format_violation_prose_leak'
  | 'truncated'
  | 'upstream_error';

export type Csp7VerificationResult = {
  status: AbilityOutcomeStatus;
  parsedOrder: string[] | null;
  violatedConstraintIndices: number[];
  detail: string;
};

// Precompute all 7! = 5,040 permutations of [0..6] once.
let cachedPerms7: Uint8Array[] | null = null;
function getPerms7(): Uint8Array[] {
  if (cachedPerms7) return cachedPerms7;
  const out: Uint8Array[] = [];
  const arr = [0, 1, 2, 3, 4, 5, 6];
  function permute(start: number) {
    if (start === 7) {
      out.push(Uint8Array.from(arr));
      return;
    }
    for (let i = start; i < 7; i++) {
      [arr[start], arr[i]] = [arr[i], arr[start]];
      permute(start + 1);
      [arr[start], arr[i]] = [arr[i], arr[start]];
    }
  }
  permute(0);
  cachedPerms7 = out;
  return out;
}

function satisfiesConstraint(posOf: Int8Array, c: CspConstraint): boolean {
  switch (c.kind) {
    case 'before':
      return posOf[c.a] < posOf[c.b];
    case 'adjacent':
      return Math.abs(posOf[c.a] - posOf[c.b]) === 1;
    case 'not_adjacent':
      return Math.abs(posOf[c.a] - posOf[c.b]) > 1;
    case 'exact_pos':
      return posOf[c.a] === c.pos;
    case 'distance_exact':
      return Math.abs(posOf[c.a] - posOf[c.b]) === c.dist;
  }
}

function positionsOfPerm(perm: Uint8Array): Int8Array {
  const pos = new Int8Array(7);
  for (let i = 0; i < 7; i++) pos[perm[i]] = i;
  return pos;
}

export function countCsp7Solutions(constraints: readonly CspConstraint[]): number {
  const perms = getPerms7();
  let count = 0;
  for (let i = 0; i < perms.length; i++) {
    const pos = positionsOfPerm(perms[i]);
    let ok = true;
    for (let j = 0; j < constraints.length; j++) {
      if (!satisfiesConstraint(pos, constraints[j])) {
        ok = false;
        break;
      }
    }
    if (ok) count += 1;
  }
  return count;
}

function renderConstraint(c: CspConstraint, items: readonly string[], locale: CspLocale): string {
  const A = items[c.a];
  if (locale === 'zh') {
    switch (c.kind) {
      case 'before': return `「${A}」排在「${items[c.b]}」之前（不必相邻）。`;
      case 'adjacent': return `「${A}」与「${items[c.b]}」紧邻。`;
      case 'not_adjacent': return `「${A}」与「${items[c.b]}」不相邻。`;
      case 'exact_pos': return `「${A}」位于第 ${c.pos + 1} 位（从 1 开始计数）。`;
      case 'distance_exact': return `「${A}」与「${items[c.b]}」之间恰好隔着 ${c.dist - 1} 个物品。`;
    }
  }
  switch (c.kind) {
    case 'before': return `"${A}" appears somewhere before "${items[c.b]}".`;
    case 'adjacent': return `"${A}" and "${items[c.b]}" are immediately adjacent.`;
    case 'not_adjacent': return `"${A}" and "${items[c.b]}" are NOT adjacent.`;
    case 'exact_pos': return `"${A}" is at position ${c.pos + 1} (1-indexed).`;
    case 'distance_exact': return `There are exactly ${c.dist - 1} items between "${A}" and "${items[c.b]}".`;
  }
}

/**
 * Generates a deterministic 7-item CSP permutation puzzle with:
 * 1. Exhaustively verified unique solution across all 7! = 5,040 permutations.
 * 2. 100% irreducible constraint set (removing any single constraint admits >1 solution).
 */
export function generateCsp7Probe(seed: string, locale: CspLocale = 'en'): Csp7ProbeInstance {
  assertValidHexSeed(seed);
  const rng = createDeterministicRng(seed, `csp7:${locale}`);
  const pool = locale === 'zh' ? NOUN_POOL_ZH : NOUN_POOL_EN;
  const items = rng.shuffle(pool).slice(0, 7);

  // Target hidden permutation: perm[position] = itemIndex
  const targetPerm = Uint8Array.from(rng.shuffle([0, 1, 2, 3, 4, 5, 6]));
  const targetPos = positionsOfPerm(targetPerm);

  // Build candidate true constraints for targetPerm
  const candidates: CspConstraint[] = [];
  for (let a = 0; a < 7; a++) {
    candidates.push({ kind: 'exact_pos', a, pos: targetPos[a] });
    for (let b = 0; b < 7; b++) {
      if (a === b) continue;
      if (targetPos[a] < targetPos[b]) {
        candidates.push({ kind: 'before', a, b });
      }
      if (a < b) {
        const dist = Math.abs(targetPos[a] - targetPos[b]);
        if (dist === 1) candidates.push({ kind: 'adjacent', a, b });
        else {
          candidates.push({ kind: 'not_adjacent', a, b });
          if (dist >= 2 && dist <= 4) candidates.push({ kind: 'distance_exact', a, b, dist });
        }
      }
    }
  }

  // Greedily add informative constraints until unique solution remains
  const shuffledCandidates = rng.shuffle(candidates);
  const selected: CspConstraint[] = [];
  let survivors = getPerms7();

  for (const c of shuffledCandidates) {
    if (survivors.length === 1) break;
    // Limit exact_pos to at most 2 so puzzle stays non-trivial
    if (c.kind === 'exact_pos' && selected.filter((s) => s.kind === 'exact_pos').length >= 2) continue;
    const next = survivors.filter((p) => satisfiesConstraint(positionsOfPerm(p), c));
    if (next.length < survivors.length && next.length >= 1) {
      selected.push(c);
      survivors = next;
    }
  }

  // Prune redundant constraints to guarantee 100% irreducibility
  for (let i = selected.length - 1; i >= 0; i--) {
    const without = [...selected.slice(0, i), ...selected.slice(i + 1)];
    if (countCsp7Solutions(without) === 1) {
      selected.splice(i, 1);
    }
  }

  const solution = Array.from(targetPerm, (idx) => items[idx]);
  const lines = selected.map((c, idx) => `${idx + 1}. ${renderConstraint(c, items, locale)}`);
  const presentedItems = rng.shuffle(items);

  const prompt = locale === 'zh'
    ? [
      `请将以下 7 个物品排成一列（第 1 位到第 7 位）：${presentedItems.join('、')}。`,
      '必须同时满足以下全部条件：',
      ...lines,
      '只输出一个严格的 JSON 字符串数组（例如 ["物品1", ..., "物品7"]），不要输出任何解释、Markdown 代码块或多余字符。',
    ].join('\n')
    : [
      `Arrange the following 7 items in a single row from position 1 to position 7: ${presentedItems.join(', ')}.`,
      'All of the following constraints must hold simultaneously:',
      ...lines,
      'Output ONLY a strict JSON array of the 7 strings in order (e.g. ["item1", ..., "item7"]). Do not include any explanation, markdown fences, or extra text.',
    ].join('\n');

  return {
    probeVersion: CSP7_PROBE_VERSION,
    seed,
    locale,
    items,
    constraints: selected,
    solution,
    prompt,
  };
}

/** Strips <think>...</think> reasoning blocks if present before strict JSON verification. */
export function stripThinkTags(rawText: string): string {
  return rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export function verifyCsp7Response(
  probe: Csp7ProbeInstance,
  rawText: string,
  options?: { finishReason?: string; upstreamError?: boolean },
): Csp7VerificationResult {
  if (options?.upstreamError) {
    return { status: 'upstream_error', parsedOrder: null, violatedConstraintIndices: [], detail: 'upstream HTTP or protocol error' };
  }
  if (options?.finishReason === 'length' || options?.finishReason === 'max_tokens') {
    return { status: 'truncated', parsedOrder: null, violatedConstraintIndices: [], detail: `truncated (${options.finishReason})` };
  }
  if (options?.finishReason && options.finishReason.startsWith('incomplete:')) {
    return { status: 'upstream_error', parsedOrder: null, violatedConstraintIndices: [], detail: `non-token incomplete stop (${options.finishReason})` };
  }

  const cleaned = stripThinkTags(rawText);
  if (cleaned.length === 0) {
    return { status: 'truncated', parsedOrder: null, violatedConstraintIndices: [], detail: 'empty response after stripping reasoning tags' };
  }

  // Strict JSON check first (prose leak if extra non-JSON wrapper or text surrounds the array)
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    if (cleaned.includes('[') && !cleaned.includes(']')) {
      return { status: 'truncated', parsedOrder: null, violatedConstraintIndices: [], detail: 'unclosed JSON array' };
    }
    return { status: 'format_violation_prose_leak', parsedOrder: null, violatedConstraintIndices: [], detail: 'response is not strict JSON' };
  }

  if (!Array.isArray(parsed) || parsed.length !== 7 || !parsed.every((x) => typeof x === 'string')) {
    return { status: 'format_violation_prose_leak', parsedOrder: null, violatedConstraintIndices: [], detail: 'JSON must be a 7-string array' };
  }

  const itemToIdx = new Map<string, number>();
  probe.items.forEach((item, idx) => itemToIdx.set(item, idx));
  const posOf = new Int8Array(7).fill(-1);
  for (let i = 0; i < 7; i++) {
    const idx = itemToIdx.get(parsed[i]);
    if (idx === undefined || posOf[idx] !== -1) {
      return { status: 'logic_mismatch', parsedOrder: parsed, violatedConstraintIndices: [], detail: 'array is not a valid permutation of the 7 items' };
    }
    posOf[idx] = i;
  }

  const violated: number[] = [];
  probe.constraints.forEach((c, idx) => {
    if (!satisfiesConstraint(posOf, c)) violated.push(idx);
  });

  if (violated.length > 0) {
    return {
      status: 'logic_mismatch',
      parsedOrder: parsed,
      violatedConstraintIndices: violated,
      detail: `violated ${violated.length} constraint(s)`,
    };
  }

  return {
    status: 'completed_valid',
    parsedOrder: parsed,
    violatedConstraintIndices: [],
    detail: 'unique solution matched',
  };
}
