// Seeded random numbers: xoshiro128** 1.1 by Blackman and Vigna
// (https://prng.di.unimi.it/xoshiro128starstar.c, public domain).
// Only 32-bit integer operations, so every browser deals the same run.

const rotl = (x, k) => (x << k) | (x >>> (32 - k));

/** The raw generator. `state` is four 32-bit words, not all zero. */
export function xoshiro128(state) {
  let [a, b, c, d] = state;
  return function next() {
    const result = Math.imul(rotl(Math.imul(b, 5), 7), 9) >>> 0;
    const t = b << 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = rotl(d, 11);
    return result;
  };
}

/** A one-to-one scrambling of 32-bit words, in the style of SplitMix. */
function mix(word) {
  let z = word;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  return (z ^ (z >>> 15)) >>> 0;
}

/**
 * A generator for one seed and one named stream. Each puzzle passes its slug
 * as the stream, so seed 42 deals unrelated runs on two pages.
 */
export function createRng(seed, stream = "") {
  let word = seed >>> 0;
  for (const letter of stream) word = mix(word ^ letter.codePointAt(0));
  // Four different inputs to a one-to-one function: never all zero.
  const next = xoshiro128([1, 2, 3, 4].map((i) => mix(word + i * 0x9e3779b9)));

  /** A whole number from 0 to n - 1. Rejection sampling keeps it unbiased. */
  function int(n) {
    const limit = 2 ** 32 - (2 ** 32 % n);
    let draw = next();
    while (draw >= limit) draw = next();
    return draw % n;
  }

  /** A number in [0, 1) with 53 random bits. */
  function float() {
    return ((next() >>> 5) * 2 ** 26 + (next() >>> 6)) / 2 ** 53;
  }

  /** A shuffled copy of a list (Fisher and Yates). */
  function shuffle(list) {
    const items = [...list];
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = int(i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  return { next, int, float, shuffle };
}

/** A seed nobody chose, for a page opened without one. */
export function freshSeed(crypto = globalThis.crypto) {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
