import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { celebrate, flights } from "../site/lib/confetti.js";

/** Just enough of a document and a window to throw confetti in. */
function stage({ prefersLess = false } = {}) {
  const timers = [];
  const makeElement = () => {
    const element = { children: [], attributes: {}, style: { setProperty: (name, value) => (element.style[name] = value) } };
    element.append = (child) => element.children.push(Object.assign(child, { parent: element }));
    element.setAttribute = (name, value) => (element.attributes[name] = value);
    element.remove = () => element.parent.children.splice(element.parent.children.indexOf(element), 1);
    return element;
  };
  const document = { body: makeElement(), createElement: makeElement };
  const window = {
    performance: { now: () => 1234.5 },
    matchMedia: (query) => ({ matches: prefersLess && query.includes("reduced-motion: reduce") }),
    setTimeout: (run, ms) => timers.push([run, ms]),
  };
  const target = { getBoundingClientRect: () => ({ left: 100, top: 200, width: 80, height: 60 }) };
  return { document, window, target, timers };
}

describe("celebrate", () => {
  it("throws confetti from the middle of its target, hidden from screen readers", () => {
    const { document, window, target } = stage();
    celebrate(document, window, target);
    const [sky] = document.body.children;
    assert.equal(sky.className, "confetti");
    assert.equal(sky.attributes["aria-hidden"], "true");
    assert.ok(sky.children.length >= 50 && sky.children.length <= 120);
    for (const { style } of sky.children) {
      assert.deepEqual([style.left, style.top], ["140px", "230px"]);
    }
  });

  it("leaves nothing behind, also when one follows another", () => {
    const { document, window, target, timers } = stage();
    celebrate(document, window, target);
    celebrate(document, window, target);
    assert.equal(document.body.children.length, 2);
    for (const [run, ms] of timers) {
      assert.ok(ms <= 3000);
      run();
    }
    assert.equal(document.body.children.length, 0);
  });

  it("does nothing for a reader who prefers less motion", () => {
    const { document, window, target, timers } = stage({ prefersLess: true });
    celebrate(document, window, target);
    assert.deepEqual([document.body.children.length, timers.length], [0, 0]);
  });
});

describe("flights", () => {
  it("send every piece up and then down, the same way for the same seed", () => {
    const pieces = flights(7, 200);
    assert.deepEqual(pieces, flights(7, 200));
    assert.notDeepEqual(pieces, flights(8, 200));
    for (const piece of pieces) {
      assert.ok(Number.parseInt(piece["--up"], 10) < 0 && Number.parseInt(piece["--down"], 10) > 0);
      assert.ok(Math.abs(Number.parseInt(piece["--x"], 10)) <= 190);
      for (const value of Object.values(piece)) assert.match(value, /^-?\d+(px|deg|ms)$/);
    }
    const left = pieces.filter((piece) => piece["--x"].startsWith("-")).length;
    assert.ok(left > 60 && left < 140, "to both sides");
  });
});
