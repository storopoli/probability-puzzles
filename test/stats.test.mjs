import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { nearestFraction } from "../site/lib/stats.js";

describe("nearestFraction", () => {
  it("says a long run roughly", () => {
    assert.deepEqual(nearestFraction(1700 / 2532), { num: 2, den: 3 });
    assert.deepEqual(nearestFraction(499 / 1000), { num: 1, den: 2 });
    assert.deepEqual(nearestFraction(687 / 1000), { num: 2, den: 3 });
    assert.deepEqual(nearestFraction(0.31), { num: 1, den: 3 });
    assert.deepEqual(nearestFraction(0.9, 10), { num: 9, den: 10 });
  });

  it("prefers the smaller denominator when two fractions are equally near", () => {
    assert.deepEqual(nearestFraction(2 / 3), { num: 2, den: 3 });
    assert.deepEqual(nearestFraction(0.5), { num: 1, den: 2 });
    assert.deepEqual(nearestFraction(1), { num: 1, den: 1 });
    assert.deepEqual(nearestFraction(0), { num: 0, den: 1 });
  });

  it("is never further off than half a step of the largest denominator", () => {
    for (let i = 0; i <= 1000; i += 1) {
      const { num, den } = nearestFraction(i / 1000);
      assert.ok(den >= 1 && den <= 6 && num >= 0 && num <= den);
      assert.ok(Math.abs(num / den - i / 1000) <= 1 / 12 + 1e-9, `${i}/1000 as ${num}/${den}`);
    }
  });

  it("keeps to the limit it is given", () => {
    assert.deepEqual(nearestFraction(0.4, 3), { num: 1, den: 3 });
  });
});
