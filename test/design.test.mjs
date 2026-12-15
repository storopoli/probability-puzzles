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

  it("are the palette of the plan", () => {
    assert.deepEqual(light, {
      paper: "#ffffff",
      ink: "#000000",
      blue: "#1663d6",
      yellow: "#ffd21f",
      both: "#16521a",
      fog: "#6b7280",
      "on-colour": "#000000",
    });
    assert.deepEqual(dark, {
      paper: "#0e1a3a",
      ink: "#eef1f8",
      blue: "#7aa5ff",
      yellow: "#ffd21f",
      both: "#8fe0a0",
      fog: "#9aa3b5",
      "on-colour": "#0e1a3a",
    });
  });

  it("overlap as two inks do: both is the product of blue and yellow", () => {
    const [blue, yellow] = [rgb(light.blue), rgb(light.yellow)];
    const product = blue.map((value, i) => Math.round((value * yellow[i]) / 255));
    assert.deepEqual(rgb(light.both), product);
  });

  it("keep the contrast the plan measured", () => {
    const near = (a, b, ratio) => assert.ok(Math.abs(contrast(a, b) - ratio) < 0.06, `${contrast(a, b)}`);
    near(light.blue, light.paper, 5.5);
    near(light.both, light.paper, 9.3);
    near(light.yellow, light.paper, 1.45);
    for (const name of ["ink", "blue", "yellow", "both"]) {
      assert.ok(contrast(dark[name], dark.paper) >= 7, name);
    }
  });

  it("are readable as text, and as shapes on a flooded doorway", () => {
    for (const scheme of [light, dark]) {
      assert.ok(contrast(scheme.ink, scheme.paper) >= 7);
      assert.ok(contrast(scheme.fog, scheme.paper) >= 4.5);
      for (const name of ["blue", "yellow", "fog"]) {
        assert.ok(contrast(scheme["on-colour"], scheme[name]) >= 3, name);
      }
    }
  });

  it("appear only where they mean an outcome", () => {
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/var\(--(blue|yellow|both)\)/.test(body)) continue;
      assert.match(selector.trim(), /\.(blue|yellow|both)$/, selector);
      assert.doesNotMatch(body, /(^|\s)(color|background|border[\w-]*):/, selector);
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

  it("uses every custom property, except the overlap kept for later puzzles", () => {
    const unused = [...css.matchAll(/^\s*(--[\w-]+):/gm)]
      .map(([, name]) => name)
      .filter((name) => !css.includes(`var(${name})`));
    assert.deepEqual([...new Set(unused)], ["--both"]);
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
