import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cellGrid, cellLabels, dotField, fraction, isTally } from "../site/lib/charts.js";
import { assertWellFormed, countDots, countElements } from "./markup.mjs";

const draw = (hits, trials) =>
  dotField({ hits, trials, tone: "blue", marks: [1 / 3, 1 / 2], });

describe("dotField", () => {
  it("draws one dot per trial up to a thousand", () => {
    for (const trials of [0, 1, 7, 10, 11, 19, 20, 45, 99, 250, 777, 1000]) {
      const hits = Math.round(trials * 0.6);
      const dots = countDots(draw(hits, trials));
      assert.equal(dots.ring ?? 0, trials, `${trials} trials`);
      assert.equal(dots.blue ?? 0, hits);
      assert.equal(dots.gap ?? 0, trials - hits);
      assert.equal(dots.slot ?? 0, Math.max(0, 10 - trials));
    }
  });

  it("keeps a thousand dots and the same share past a thousand trials", () => {
    assert.deepEqual(countDots(draw(3335, 5000)), { ring: 1000, blue: 667, gap: 333 });
  });

  it("stays inside its box and fills the width", () => {
    for (let trials = 1; trials <= 1000; trials += 1) {
      const svg = draw(trials, trials);
      const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
      const radius = Number(svg.match(/class="ring".*?stroke-width="([\d.]+)"/)[1]) / 2;
      const pitch = Number(svg.match(/class="ring".*?stroke-dasharray="0.01 ([\d.]+)"/)[1]);
      const columns = [...svg.match(/class="ring" d="([^"]+)"/)[1].matchAll(/M([\d.]+) [\d.]+V([\d.]+)/g)];
      const right = Math.max(...columns.map(([, x]) => Number(x)));
      const bottom = Math.max(...columns.map(([, , y]) => Number(y))) - pitch / 4;
      assert.ok(right + radius <= width + 0.1, `${trials}: ${right} + ${radius}`);
      assert.ok(bottom + radius <= height + 0.1, `${trials}: ${bottom} + ${radius}`);
      if (!isTally(trials)) assert.ok(right > width - pitch, `${trials} fills the width`);
    }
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

describe("cellGrid", () => {
  const size = { width: 10, height: 20, left: 5, top: 1 };

  it("draws the cells of a layer as one path, and skips an empty layer", () => {
    const layers = { cell: [[0, 0], [2, 1]], blue: [], "frame yellow": [[2, 1]] };
    assert.equal(
      cellGrid({ ...size, layers }),
      '<path class="cell" d="M5 1h10v20h-10zM25 21h10v20h-10z"/><path class="frame yellow" d="M25 21h10v20h-10z"/>',
    );
  });

  it("stays small for an album of 980", () => {
    const cell = Array.from({ length: 980 }, (_, i) => [i % 35, Math.floor(i / 35)]);
    const svg = cellGrid({ layers: { cell }, width: 10.2, height: 10.2 });
    assertWellFormed(svg);
    assert.equal(countElements(svg), 1);
    assert.doesNotMatch(svg, /\.\d{3}/);
  });

  it("has labels in the middle of their cells, on the colour of each", () => {
    const labels = [{ place: [0, 0], text: 1 }, { place: [2, 1], text: 2, tone: "blue" }];
    const svg = cellLabels({ ...size, labels });
    assertWellFormed(svg);
    assert.match(svg, /<g class="gap"><text class="ink" x="10" y="11"[^>]*>1</);
    assert.match(svg, /<g class="blue"><text class="ink" x="30" y="31"[^>]*>2</);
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
