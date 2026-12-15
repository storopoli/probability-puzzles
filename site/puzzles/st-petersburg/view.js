// The figure: the flips of the last game, and the average prize as a path.
// Pure functions from the state to markup, for the live page and the build.

import { formatNumber } from "../../strings.en.js";
import { exact, prize } from "./sim.js";
import { words } from "./strings.en.js";

/** Where an average is drawn. Above 1,024 it stays just over the top line. */
const height = (average) => (226 - 20 * Math.log2(Math.min(average, 1500))).toFixed(1);
const spot = (average, step) => `${(52 + 0.3 * step).toFixed(1)} ${height(average)}`;

/** The coins of the last game over what heads pays there, or the biggest prize of a run. */
export function strip({ length, flips, isByHand, me, bank }) {
  let inside = "";
  if (isByHand) {
    const now = flips < length || !flips ? flips + 1 : flips; // the flip that pays
    for (let i = 0; i < 8; i += 1) {
      const flip = Math.max(1, now - 7) + i;
      const side = flip > flips ? "slot" : flip < length ? "tails" : "heads";
      inside += `<g${flip === now ? ' class="now"' : ""} transform="translate(${22.5 + 45 * i} 20)"><use href="#pays"/><use href="#${side}"${flip === flips ? ' class="new"' : ""}/><text y="41">${formatNumber(prize(flip, bank))}</text></g>`;
    }
  } else {
    const most = me.counts.findLastIndex(Boolean);
    inside = `<text class="most" x="180" y="34">${formatNumber(prize(most, bank))}</text><text x="180" y="59">${words.biggest(most - 1, 2 ** most > bank)}</text>`;
  }
  return `<svg class="strip" viewBox="0 0 360 66" aria-hidden="true">${inside}</svg>`;
}

/** Your average as a path, over those of the others. */
export function chart({ me: { path }, crowd, bank, revealed }, guess) {
  const line = (name, averages, every) =>
    `<path class="${name}" d="M${averages.filter((_, step) => step % every === 0).map((average, i) => spot(average, i * every)).join("L")}"/>`;
  const level = (name, value, x, label) =>
    `<path class="${name}" d="M52 ${height(value)}H352"/><text class="${name}" x="${x}" y="${height(value) - 5}">${label}</text>`;
  const mean = exact(bank);
  return [
    '<svg class="curve" viewBox="0 0 360 232" aria-hidden="true"><use href="#levels"/>',
    ...crowd.map((other) => line("thin rest", other.path, 4)),
    path[0] ? line("line", path, 1) : "",
    guess ? level("guessed", guess, 110, words.guessed(guess)) : "",
    revealed && mean < Infinity ? level("exactly", mean, 340, words.exactly(mean)) : "",
    path[0] ? `<use href="#tip" transform="translate(${spot(path.at(-1), path.length - 1)})"/>` : "",
    "</svg>",
  ].join("");
}
