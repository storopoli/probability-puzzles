import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createRng, freshSeed, xoshiro128 } from "../site/lib/rng.js";

const take = (n, next) => Array.from({ length: n }, next);

describe("xoshiro128**", () => {
  // Printed by a C program that includes the reference implementation,
  // https://prng.di.unimi.it/xoshiro128starstar.c (version 1.1).
  it("matches the reference for the state 1, 2, 3, 4", () => {
    assert.deepEqual(take(10, xoshiro128([1, 2, 3, 4])), [
      11520, 0, 5927040, 70819200, 2031721883, 1637235492, 1287239034,
      3734860849, 3729100597, 4258142804,
    ]);
  });

  it("matches the reference for a state with high bits, near and far", () => {
    const next = xoshiro128([0xdeadbeef, 0x12345678, 0x9abcdef0, 0x80000001]);
    assert.deepEqual(take(10, next), [
      2576977301, 1162350735, 493873983, 999399018, 2603858729, 219261521,
      472468821, 3372676938, 3781613579, 2089080916,
    ]);
    for (let i = 0; i < 999980; i += 1) next();
    assert.deepEqual(take(3, next), [178519994, 905603305, 3099453567]);
  });
});

describe("createRng", () => {
  it("repeats a run for the same seed and stream, and only then", () => {
    const run = (seed, stream) => take(5, createRng(seed, stream).next).join();
    assert.equal(run(42, "monty-hall"), run(42, "monty-hall"));
    assert.notEqual(run(42, "monty-hall"), run(43, "monty-hall"));
    assert.notEqual(run(42, "monty-hall"), run(42, "birthday"));
  });

  it("works for the smallest and the largest seed", () => {
    for (const seed of [0, 2 ** 32 - 1]) {
      assert.ok(new Set(take(20, createRng(seed).next)).size > 15);
    }
  });

  // Chi-squared with k - 1 degrees of freedom: the limits are the 99.99%
  // points, and the seeds are fixed, so these never flake.
  const chiSquared = (counts, expected) =>
    counts.reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);

  it("draws whole numbers evenly", () => {
    const { int } = createRng(1, "int");
    for (const [n, limit] of [[3, 18.4], [7, 27.9], [10, 33.7]]) {
      const counts = Array(n).fill(0);
      for (let i = 0; i < 70000; i += 1) counts[int(n)] += 1;
      assert.ok(chiSquared(counts, 70000 / n) < limit, `int(${n}): ${counts}`);
    }
  });

  it("has no modulo bias where a plain remainder would show it", () => {
    // With n = 3 * 2^30, a remainder would pick the lowest third half the time.
    const { int } = createRng(1, "bias");
    let low = 0;
    for (let i = 0; i < 20000; i += 1) if (int(3 * 2 ** 30) < 2 ** 30) low += 1;
    assert.ok(Math.abs(low / 20000 - 1 / 3) < 4 * Math.sqrt(2 / 9 / 20000));
  });

  it("draws fractions in [0, 1) with the right mean", () => {
    const { float } = createRng(1, "float");
    const draws = take(20000, float);
    assert.ok(draws.every((x) => x >= 0 && x < 1));
    const mean = draws.reduce((a, b) => a + b) / draws.length;
    assert.ok(Math.abs(mean - 0.5) < 4 * Math.sqrt(1 / 12 / 20000));
  });

  it("shuffles into every order equally often, and leaves the list alone", () => {
    const { shuffle } = createRng(1, "shuffle");
    const list = ["a", "b", "c"];
    const counts = {};
    for (let i = 0; i < 60000; i += 1) {
      const order = shuffle(list).join("");
      counts[order] = (counts[order] ?? 0) + 1;
    }
    assert.deepEqual(list, ["a", "b", "c"]);
    assert.equal(Object.keys(counts).length, 6);
    assert.ok(chiSquared(Object.values(counts), 10000) < 25.7);
  });
});

describe("freshSeed", () => {
  it("is a 32-bit whole number", () => {
    const seed = freshSeed();
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32);
  });
});
