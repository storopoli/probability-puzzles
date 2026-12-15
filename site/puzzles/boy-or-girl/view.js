// The figure: the last family, and a dot for every family on a square of all
// the kinds there are. The build draws the square itself: see static.mjs.

import { formatNumber } from "../../strings.en.js";
import { fits, sexOf } from "./sim.js";
import { words } from "./strings.en.js";

/** The square, its cells, the dots that fill a cell from below, and where the newest lands. */
export const layout = (clue) =>
  clue === "tuesday"
    ? { left: 42, top: 36, width: 22.7, height: 22, across: 4, pitch: 4.6, room: 16, rise: 11 }
    : { left: 22, top: 22, width: 169, height: 162, across: 25, pitch: 6, room: 325, rise: 45 };

/** The last family between two counts or, in a long run, how many there were. */
export function closeUp({ clue, families, kept, both, isMany, unlocked }) {
  const count = (label, n) => `<p>${unlocked ? `${label} <b>${formatNumber(n)}</b>` : ""}</p>`;
  const [older, younger] = families.at(-1)?.map((child) => sexOf(child, clue)) ?? ["who", "who"];
  const kids = `<svg class="kids" viewBox="-44 -38 88 72" aria-hidden="true"><g class="popup"><use href="#${older}" x="-17"/><use href="#${younger}" transform="translate(24 9)scale(.7)"/></g></svg>`;
  return count(words.kept, kept) + (isMany ? count(words.met, families.length) : kids) + count(words.both, both);
}

/** The square, with every family as a dot where its kind is. */
export function square({ clue, families, isMany, unlocked }) {
  const { left, top, width, height, across, pitch, room, rise } = layout(clue);
  const seen = {};
  const lines = { in: "", out: "" };
  const newest = !isMany && families.at(-1);
  let last = "";
  for (const family of families) {
    const n = (seen[family] = (seen[family] ?? -1) + 1) % room;
    const x = left + (family[0] + 0.5) * width;
    const y = top + (family[1] + 1) * height;
    const dot = [x + ((n % across) - (across - 1) / 2) * pitch, y - (0.6 + across / 20 + Math.floor(n / across)) * pitch];
    last = `<g transform="translate(${x} ${y - rise})"><circle class="last" r="8"/></g>`;
    if (family === newest) break;
    lines[fits(clue, family) ? "in" : "out"] += `M${dot.map((at) => at.toFixed(1)).join(" ")}h0`;
  }
  return `<svg class="kinds${unlocked ? " counting" : ""}${families.length > 9 ? " many" : ""}" viewBox="0 0 360 348" aria-hidden="true"><use href="#kinds-${clue}"/><path class="out" d="${lines.out}"/><path class="in" d="${lines.in}"/>${isMany ? "" : last}</svg>`;
}
