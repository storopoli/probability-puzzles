import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cellGrid, cellLabels, dotField, dotRow, fraction, isTally, trace } from "../site/lib/charts.js";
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

  it("puts trials of a second kind between the lit bulbs and the unlit", () => {
    const three = (trials, hits, also) => countDots(dotField({ hits, also, trials, tone: "lemon", marks: [1 / 5] }));
    assert.deepEqual(three(1000, 384, 266), { lemon: 384, fog: 266, ring: 350, gap: 350 });
    assert.deepEqual(three(2000, 768, 532), { lemon: 384, fog: 266, ring: 350, gap: 350 });
    assert.deepEqual(three(5, 2, 3), { lemon: 2, fog: 3, slot: 5 });
    const plain = { hits: 3, trials: 20, tone: "pink", marks: [1 / 2] };
    assert.equal(dotField({ ...plain, also: 0 }), dotField(plain));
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

describe("cellGrid", () => {
  const size = { width: 12, height: 22, gap: 2, radius: 3, left: 5, top: 1 };

  it("draws the cells of a layer as one path, and skips an empty layer", () => {
    const layers = { gap: [[0, 0], [2, 1]], pink: [], "frame lemon": [[2, 1]] };
    const shape = "h4q3 0 3 3v14q0 3-3 3h-4q-3 0-3-3v-14q0-3 3-3z";
    assert.equal(
      cellGrid({ ...size, layers }),
      `<path class="gap" d="M9 2${shape}M33 24${shape}"/><path class="frame lemon" d="M33 24${shape}"/>`,
    );
  });

  it("stays small for an album of 980", () => {
    const gap = Array.from({ length: 980 }, (_, i) => [i % 35, Math.floor(i / 35)]);
    const svg = cellGrid({ layers: { gap }, width: 10.2, height: 10.2, gap: 1.5, radius: 2.5 });
    assertWellFormed(svg);
    assert.equal(countElements(svg), 1);
    assert.doesNotMatch(svg, /\.\d{3}/);
  });

  it("has labels in the middle of their cells, on the colour of each", () => {
    const labels = [{ place: [0, 0], text: 1 }, { place: [2, 1], text: 2, tone: "pink" }];
    const svg = cellLabels({ ...size, labels });
    assertWellFormed(svg);
    assert.match(svg, /<g class="gap"><text x="11" y="12"[^>]*>1</);
    assert.match(svg, /<g class="pink"><text x="35" y="34"[^>]*>2</);
  });
});

describe("a field that a run is filling", () => {
  const box = (svg) => svg.match(/viewBox="([^"]+)"/)[1];
  const filling = (trials, room) =>
    dotField({ hits: trials, trials, tone: "pink", marks: [1 / 3, 1 / 2], room });

  it("is as tall from the first trial as at the last, so the page keeps still", () => {
    const full = box(draw(1000, 1000));
    for (const trials of [1, 2, 10, 11, 50, 99, 100, 400, 1000]) {
      assert.equal(box(filling(trials, 1000)), full, `${trials} of 1,000`);
    }
    assert.notEqual(box(draw(1, 1)), full);
  });

  it("still draws one bulb per trial, inside its box", () => {
    for (const trials of [1, 5, 10, 11, 60]) {
      const svg = filling(trials, 1000);
      assert.deepEqual(countDots(svg), { pink: trials });
      const [, , width, height] = box(svg).split(" ").map(Number);
      const radius = Number(svg.match(/class="pink rim".*?stroke-width="([\d.]+)"/)[1]) / 2;
      for (const [, x, y, end] of svg.matchAll(/M([\d.]+) ([\d.]+)V([\d.]+)/g)) {
        assert.ok(Number(x) + radius <= width + 0.01 && Number(end) <= height, `${trials}: ${x} ${y} ${end}`);
      }
      assertWellFormed(svg);
    }
  });
});

describe("the marks of a field", () => {
  it("are named under it once it is more than a tally", () => {
    const labels = (svg) => [...svg.matchAll(/<text x="([\d.]+)"[^>]*>([^<]+)/g)].map(([, x, text]) => [Number(x), text]);
    assert.deepEqual(labels(draw(4, 10)), []);
    assert.deepEqual(labels(draw(4, 11)), [
      [120, "1 in 3"],
      [180, "1 in 2"],
    ]);
    const quarters = dotField({ hits: 1, trials: 50, tone: "lemon", marks: [1 / 4, 3 / 4] });
    assert.deepEqual(labels(quarters), [
      [90, "1 in 4"],
      [270, "3 in 4"],
    ]);
  });
});

describe("trace", () => {
  const spot = (step, value, end) => `${step}/${end} ${value}`;
  const points = (...args) => trace(...args, spot).slice(1).split("L");

  it("draws every step of a short path, as far as it has come", () => {
    assert.deepEqual(points([5, 6, 7, 6], 3, 4, 80), ["0/4 5", "1/4 6", "2/4 7", "3/4 6"]);
    assert.deepEqual(points([5, 6, 7, 6], 1, 4, 80), ["0/4 5", "1/4 6"]);
    assert.deepEqual(points([5, 6], 0, 4, 80), ["0/4 5"]);
  });

  it("thins a long path towards its end, and keeps the first and the last step", () => {
    const path = Array.from({ length: 10001 }, (_, i) => i);
    const steps = points(path, 10000, 10000, 100).map((point) => Number(point.split(" ")[1]));
    assert.deepEqual(steps.slice(0, 4), [0, 1, 4, 9]);
    assert.equal(steps.length, 101);
    assert.equal(steps.at(-1), 10000);
  });
});

describe("dotRow", () => {
  it("is a caption and a field, and nothing before the first trial", () => {
    const field = { hits: 1, trials: 2, tone: "pink", marks: [1 / 2] };
    assert.equal(dotRow("Twice, won 1.", field), `<p>Twice, won 1.</p>${dotField(field)}`);
    assert.equal(dotRow("Never.", { ...field, trials: 0 }), "");
  });
});

describe("fraction", () => {
  it("is stacked for the eye and read out in words", () => {
    const html = fraction({ num: 657, den: 1006 }, (n) => n.toLocaleString("en"));
    assertWellFormed(html);
    assert.match(html, /aria-label="657 in 1,006"/);
    assert.match(html, /<span>657<\/span><span>1,006<\/span>/);
  });

  it("can have a unit under it", () => {
    const plain = fraction({ num: 1, den: 3 });
    assert.equal(fraction({ num: 1, den: 3, unit: "at best" }), `${plain} <span class="about">at best</span>`);
  });

  it("is a plain number with its unit when it has no denominator", () => {
    const format = (n) => n.toLocaleString("en");
    assert.equal(fraction({ num: 1042 }, format), '<span class="fraction">1,042</span>');
    assert.equal(
      fraction({ num: 1042, unit: "on average" }, format),
      '<span class="fraction">1,042</span> <span class="about">on average</span>',
    );
  });

  it("can be words, for an answer that is no number", () => {
    const never = () => assert.fail("there is no number to write");
    assert.equal(
      fraction({ words: "No limit", unit: "to the average" }, never),
      '<span class="fraction">No limit</span> <span class="about">to the average</span>',
    );
  });
});
