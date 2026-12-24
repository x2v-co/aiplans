const HEX64_RE = /^[a-f0-9]{64}$/;

export function isValidHexSeed(seed: string): boolean {
  return HEX64_RE.test(seed);
}

export function assertValidHexSeed(seed: string): string {
  if (!isValidHexSeed(seed)) {
    throw new RangeError('seed must be a 64-character lowercase hex string (256-bit)');
  }
  return seed;
}

export function fnv1a32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export type DeterministicRng = {
  nextU32(): number;
  nextFloat(): number;
  nextInt(maxExclusive: number): number;
  shuffle<T>(items: readonly T[]): T[];
};

/**
 * Deterministic sfc32 PRNG seeded from a 256-bit hex seed + domain salt.
 * Zero dependencies; runs identically in Browser, Node.js, and Workers.
 */
export function createDeterministicRng(seedHex: string, salt = ''): DeterministicRng {
  assertValidHexSeed(seedHex);
  let a = fnv1a32(`${seedHex}:${salt}:0`);
  let b = fnv1a32(`${seedHex}:${salt}:1`);
  let c = fnv1a32(`${seedHex}:${salt}:2`);
  let d = fnv1a32(`${seedHex}:${salt}:3`);

  function nextU32(): number {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return t >>> 0;
  }

  for (let i = 0; i < 12; i++) nextU32();

  function nextFloat(): number {
    return nextU32() / 4294967296;
  }

  function nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
      throw new RangeError('maxExclusive must be a positive integer');
    }
    return Math.floor(nextFloat() * maxExclusive);
  }

  function shuffle<T>(items: readonly T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = nextInt(i + 1);
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  return { nextU32, nextFloat, nextInt, shuffle };
}
