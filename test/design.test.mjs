import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const SITE = new URL("../site/", import.meta.url).pathname;
const css = readFileSync(join(SITE, "styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** The colours that change: { light: { sky: "#…" }, dark: { … } }. */
const schemes = { light: {}, dark: {} };
for (const [, name, light, dark] of css.matchAll(/--([\w-]+): light-dark\((#\w{6,8}), (#\w{6,8})\);/g)) {
  schemes.light[name] = light;
  schemes.dark[name] = dark;
}
/** The colours that are the same by day and by night. */
const toys = Object.fromEntries([...css.matchAll(/--([\w-]+): (#\w{6});/g)].map(([, name, hex]) => [name, hex]));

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

  it("are the palette of the fair, by day and by night", () => {
    assert.deepEqual(light, {
      sky: "#c9f4ee",
      ink: "#35092f",
      stall: "#fff4f9",
      sign: "#960940",
      "sign-shade": "#ffd129",
      pink: "#d6145f",
      "pink-edge": "#8e0a3d",
      "on-pink": "#ffffff",
      "lemon-rim": "#c57b00",
      rim: "#f0a3c6",
      fog: "#8b6a86",
      alcove: "#6a1c5d",
      floor: "#8f3580",
      boards: "#fbcfe1",
      glow: "#ffb80000",
    });
    assert.deepEqual(dark, {
      sky: "#35092f",
      ink: "#fff0f7",
      stall: "#561a4c",
      sign: "#ffd129",
      "sign-shade": "#e8246f",
      pink: "#ff6aa8",
      "pink-edge": "#b92d6c",
      "on-pink": "#35092f",
      "lemon-rim": "#ffd129",
      rim: "#96428a",
      fog: "#b897b1",
      alcove: "#22051e",
      floor: "#451040",
      boards: "#400f38",
      glow: "#ffd12999",
    });
  });

  it("of the toys stay the same when the sky changes", () => {
    assert.deepEqual(toys, {
      coal: "#35092f",
      white: "#ffffff",
      cherry: "#e8246f",
      lemon: "#ffd129",
      "lemon-edge": "#c57b00",
      teal: "#1cc4b2",
      "teal-edge": "#0b7d72",
      tangerine: "#ff8f3f",
      "tangerine-edge": "#c65712",
      violet: "#ad82f7",
      "violet-edge": "#7446c9",
    });
  });

  it("write by day in the colour of the night", () => {
    assert.equal(light.ink, dark.sky);
    assert.equal(toys.coal, dark.sky);
  });

  it("have no blue ground: at night red leads, and blue stays behind it", () => {
    for (const ground of [dark.sky, dark.stall, dark.alcove, dark.boards]) {
      const [red, green, blue] = rgb(ground);
      assert.ok(red > blue && red - green > 25, ground);
    }
  });

  it("are readable as text and as signs, on the page and in a stall", () => {
    for (const scheme of [light, dark]) {
      for (const ground of [scheme.sky, scheme.stall]) {
        assert.ok(contrast(scheme.ink, ground) >= 7);
        assert.ok(contrast(scheme.sign, ground) >= 7);
      }
    }
  });

  it("are readable on every ticket and candy", () => {
    for (const scheme of [light, dark]) assert.ok(contrast(scheme["on-pink"], scheme.pink) >= 4.5);
    for (const ground of [toys.lemon, toys.teal]) assert.ok(contrast(toys.coal, ground) >= 7);
    // The number of a door is on a white plate.
    assert.ok(contrast(toys.coal, toys.white) >= 7);
  });

  it("tell a lit bulb, an unlit one and the wall apart", () => {
    for (const scheme of [light, dark]) {
      for (const edge of ["pink", "lemon-rim", "fog"]) {
        assert.ok(contrast(scheme[edge], scheme.stall) >= 3, edge);
      }
    }
  });

  it("are the ones the browser's own bars get", () => {
    const build = readFileSync(join(SITE, "../scripts/build.mjs"), "utf8");
    const themes = [...build.matchAll(/prefers-color-scheme: (\w+)\)" content="(#\w{6})"/g)];
    assert.deepEqual(themes.map(([, name, hex]) => [name, hex]), [["light", light.sky], ["dark", dark.sky]]);
    const { theme_color: theme, background_color: ground } = JSON.parse(readFileSync(join(SITE, "manifest.json"), "utf8"));
    assert.deepEqual([theme, ground], [dark.sky, dark.sky]);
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
      .filter((name) => !new RegExp(`var\\(${name}[),]`).test(css));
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
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, "");
    // A keyframe may say how it eases; that does nothing without an animation.
    const still = outside.replace(/@keyframes [\w-]+ \{[\s\S]*?\n\}/g, "");
    assert.match(outside, /\.confetti \{[^}]*display: none;/);
    assert.doesNotMatch(still, /animation|transition|scroll-behavior/);
  });

  it("ends every movement, and lets no light blink more than three times a second", () => {
    assert.doesNotMatch(css, /infinite/);
    for (const [, name, ms] of css.matchAll(/animation: (run|twinkle|shine) ([\d.]+m?s)/g)) {
      const length = ms.endsWith("ms") ? Number.parseFloat(ms) : 1000 * Number.parseFloat(ms);
      // There and back is one blink.
      assert.ok(2 * length >= 1000 / 3, `${name} ${ms}`);
    }
  });

  it("keeps confetti out of the way of taps", () => {
    assert.match(css, /\.confetti \{[^}]*position: fixed;[^}]*overflow: hidden;[^}]*pointer-events: none;/);
  });

  it("gives what can be tapped at least 2.75rem", () => {
    for (const rule of ["button,\\s*\\.key", "\\.option", "\\.home", "\\.skip", "\\.neighbours a", "\\.languages", "summary"]) {
      const [, height] = css.match(new RegExp(`(?:^|\\n)${rule} \\{[^}]*min-height: ([\\d.]+)rem`)) ?? [];
      assert.ok(Number(height) >= 2.75, rule);
    }
  });
});
