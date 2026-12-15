import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const SITE = new URL("../site/", import.meta.url).pathname;
const css = readFileSync(join(SITE, "styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** The colours of :root as { light: { paper: "#…" }, dark: { … } }. */
const schemes = { light: {}, dark: {} };
for (const [, name, light, dark] of css.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\);/g)) {
  schemes.light[name] = light;
  schemes.dark[name] = dark;
}

function luminance(hex) {
  const [r, g, b] = rgb(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

describe("colours", () => {
  const { light, dark } = schemes;
  const coal = css.match(/--coal: (#\w{6});/)[1];

  it("are the palette of the design", () => {
    assert.deepEqual(light, {
      paper: "#ffffff",
      ink: "#1b1b1f",
      blue: "#1663d6",
      yellow: "#ffd21f",
      both: "#16521a",
      fog: "#6b7280",
      board: "#edf3fe",
      line: "#c9d5f2",
      shade: "#0d4296",
      "on-blue": "#ffffff",
    });
    assert.deepEqual(dark, {
      paper: "#1b1b1f",
      ink: "#f2f2f4",
      blue: "#7aa5ff",
      yellow: "#ffd21f",
      both: "#8fe0a0",
      fog: "#a3a3ad",
      board: "#27272c",
      line: "#46464f",
      shade: "#4a7be0",
      "on-blue": "#1b1b1f",
    });
  });

  it("swap ink and paper between the schemes", () => {
    assert.equal(light.ink, dark.paper);
    assert.equal(coal, dark.paper);
  });

  it("overlap as two inks do: both is the product of blue and yellow", () => {
    const [blue, yellow] = [rgb(light.blue), rgb(light.yellow)];
    const product = blue.map((value, i) => Math.round((value * yellow[i]) / 255));
    assert.deepEqual(rgb(light.both), product);
  });

  it("are readable as text on the page and on the board", () => {
    for (const scheme of [light, dark]) {
      for (const ground of [scheme.paper, scheme.board]) {
        assert.ok(contrast(scheme.ink, ground) >= 7);
        assert.ok(contrast(scheme.fog, ground) >= 4);
      }
    }
  });

  it("are readable on a blue key, a yellow tile and a flooded doorway", () => {
    for (const scheme of [light, dark]) {
      assert.ok(contrast(scheme["on-blue"], scheme.blue) >= 4.5);
      assert.ok(contrast(scheme["on-blue"], scheme.fog) >= 4.5);
      assert.ok(contrast(coal, scheme.yellow) >= 7);
    }
  });
});

describe("stylesheet", () => {
  const sources = readdirSync(SITE, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(html|js|mjs)$/.test(entry.name))
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
    .concat(readFileSync(join(SITE, "../scripts/build.mjs"), "utf8"))
    .join("\n");

  it("has no class that nothing uses", () => {
    const classes = new Set([...css.matchAll(/\.([a-z][\w-]*)(?=[^{}]*\{)/g)].map(([, name]) => name));
    for (const name of classes) {
      assert.match(sources, new RegExp(`["'\`\\s}]${name}["'\`\\s]`), `.${name} is not used`);
    }
  });

  it("uses every custom property", () => {
    const unused = [...css.matchAll(/^\s*(--[\w-]+):/gm)]
      .map(([, name]) => name)
      .filter((name) => !css.includes(`var(${name})`));
    assert.deepEqual([...new Set(unused)], []);
  });

  it("names the proof's fonts only inside an open <details>", () => {
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    for (const [, selector, body] of rules) {
      if (/@font-face|:root/.test(selector)) continue;
      if (/STIX|var\(--proof\)/.test(body)) assert.match(selector, /^\s*details\[open\] /);
    }
  });

  it("moves only for readers who have not asked for less motion", () => {
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, "");
    assert.doesNotMatch(outside, /animation|transition|scroll-behavior/);
  });

  it("gives what can be tapped at least 2.75rem", () => {
    assert.match(css, /button,\s*select,\s*\.option \{\s*min-height: 2\.75rem;/);
    for (const name of ["home", "skip", "neighbours a"]) {
      assert.match(css, new RegExp(`\\.${name} \\{[^}]*min-height: 2\\.75rem`));
    }
  });
});
