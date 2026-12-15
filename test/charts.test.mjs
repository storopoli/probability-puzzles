import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { dotField, fraction, isTally } from "../site/lib/charts.js";
import { assertWellFormed, countDots, countElements } from "./markup.mjs";

const draw = (hits, trials) =>
  dotField({ hits, trials, tone: "pink", marks: [1 / 3, 1 / 2], });

describe("dotField", () => {
  it("draws one bulb per trial up to a thousand", () => {
    for (const trials of [0, 1, 7, 10, 11, 19, 20, 45, 99, 250, 777, 1000]) {
      const hits = Math.round(trials * 0.6);
      const dots = countDots(draw(hits, trials));
      assert.equal(dots.pink ?? 0, hits, `${trials} trials`);
      assert.equal(dots.ring ?? 0, trials - hits);
      assert.equal(dots.gap ?? 0, trials - hits);
      assert.equal(dots.slot ?? 0, Math.max(0, 10 - trials));
    }
  });

  it("keeps a thousand bulbs and the same share past a thousand trials", () => {
    assert.deepEqual(countDots(draw(3335, 5000)), { pink: 667, ring: 333, gap: 333 });
  });

  it("stays inside its box and fills the width", () => {
    for (let trials = 1; trials <= 1000; trials += 1) {
      const svg = draw(trials, trials);
      const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
      const radius = Number(svg.match(/class="pink rim".*?stroke-width="([\d.]+)"/)[1]) / 2;
      const pitch = Number(svg.match(/class="pink rim".*?stroke-dasharray="0.01 ([\d.]+)"/)[1]);
      const columns = [...svg.match(/class="pink rim" d="([^"]+)"/)[1].matchAll(/M([\d.]+) [\d.]+V([\d.]+)/g)];
      const right = Math.max(...columns.map(([, x]) => Number(x)));
      const bottom = Math.max(...columns.map(([, , y]) => Number(y))) - pitch / 4;
      assert.ok(right + radius <= width + 0.1, `${trials}: ${right} + ${radius}`);
      assert.ok(bottom + radius <= height + 0.1, `${trials}: ${bottom} + ${radius}`);
      if (!isTally(trials)) assert.ok(right > width - pitch, `${trials} fills the width`);
    }
  });

  it("gives a lit bulb a rim, and leaves the glass of an unlit one empty", () => {
    const svg = draw(3, 5);
    const [rim, lit, ring, gap] = [...svg.matchAll(/<path class="([\w ]+)".*?stroke-width="([\d.]+)"/g)]
      .slice(1)
      .map(([, name, width]) => [name, Number(width)]);
    assert.deepEqual([rim[0], lit[0], ring[0], gap[0]], ["pink rim", "pink", "ring", "gap"]);
    assert.ok(rim[1] === ring[1] && lit[1] === gap[1] && lit[1] < rim[1]);
  });

  it("is well-formed and small however long the run", () => {
    for (const trials of [0, 5, 1000, 1e6]) {
      const svg = draw(Math.floor(trials / 2), trials);
      assertWellFormed(svg);
      assert.ok(countElements(svg) < 10);
      assert.ok(svg.length < 6000, `${svg.length} characters`);
    }
  });
});

describe("fraction", () => {
  it("is stacked for the eye and read out in words", () => {
    const html = fraction({ num: 657, den: 1006 }, (n) => n.toLocaleString("en"));
    assertWellFormed(html);
    assert.match(html, /aria-label="657 in 1,006"/);
    assert.match(html, /<span>657<\/span><span>1,006<\/span>/);
  });
});
