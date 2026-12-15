// Reading markup in tests, without a parser as a dependency.

import assert from "node:assert/strict";

const VOID = new Set(["meta", "link", "input", "br", "img", "!doctype"]);
const TAG = /<(\/?)([!\w]+)((?:\s+[\w:-]+(?:="[^"<]*")?)*)\s*(\/?)>/g;

/** Every tag is closed in order, and no stray < is left in the text. */
export function assertWellFormed(markup) {
  const source = markup.replace(/<!--[\s\S]*?-->/g, "");
  const open = [];
  for (const [, isEnd, name, , isEmpty] of source.matchAll(TAG)) {
    if (isEnd) assert.equal(open.pop(), name, `</${name}> closes the wrong tag`);
    else if (!isEmpty && !VOID.has(name)) open.push(name);
  }
  assert.deepEqual(open, [], "tags left open");
  assert.doesNotMatch(source.replace(TAG, ""), /</, "a tag this reader cannot parse");
}

export const countElements = (markup) => [...markup.matchAll(/<\w/g)].length;

/**
 * Bulbs in a field by class: each dashed line has one bulb per dash. A lit
 * bulb is drawn twice, and its rim ("pink rim") is not counted.
 */
export function countDots(svg) {
  const counts = {};
  for (const [, name, d, gap] of svg.matchAll(
    /<path class="(\w+)" d="([^"]+)" fill="none".*?stroke-dasharray="0.01 ([\d.]+)"/g,
  )) {
    for (const [, from, to] of d.matchAll(/M[\d.]+ ([\d.]+)V([\d.]+)/g)) {
      counts[name] = (counts[name] ?? 0) + Math.floor((to - from) / (Number(gap) + 0.01)) + 1;
    }
  }
  return counts;
}

/** The values of an attribute, wherever it appears. */
export const attributes = (markup, name) =>
  [...markup.matchAll(new RegExp(`\\s${name}="([^"]*)"`, "g"))].map(([, value]) => value);
