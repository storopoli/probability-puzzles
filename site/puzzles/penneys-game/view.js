// The figure: both patterns, the last flips, and a bulb for every game. Pure
// functions from the state to markup, for the live page and the build.

import { dotField } from "../../lib/charts.js";
import { progress, winner } from "./sim.js";
import { words } from "./strings.en.js";

const SLOTS = 8;

/** The three coins of a pattern. Those that the last flips fit are lit. */
export const coins = (flips, pattern) =>
  [...pattern].map(
    (side, i) =>
      `<svg${i < progress(flips, pattern) ? ' class="lit"' : ""} viewBox="-18.5 -18.5 37 37" role="img" aria-label="${words.sides[side]}"><use href="#${side}"/></svg>`,
  );

/** The last eight flips, with a frame around the three that count. */
export function strip(state) {
  const shown = state.flips.slice(-SLOTS);
  const who = winner(state);
  const size = Math.min(3, shown.length);
  const left = 45 * (shown.length - size);
  let inside = size ? `<rect class="three ${who ?? ""}" x="${left + 1.5}" y="1.5" width="${45 * size - 3}" height="43" rx="21.5"/>` : "";
  for (let i = 0; i < SLOTS; i += 1) {
    inside += `<use href="#${shown[i] ?? "slot"}" x="${45 * i + 22.5}" y="23"${i === shown.length - 1 ? ' class="new"' : ""}/>`;
  }
  if (who) inside += `<text x="${left + 67.5}" y="63">${words.wins[who]}</text>`;
  return `<svg class="strip" viewBox="0 0 360 68" aria-hidden="true">${inside}</svg>`;
}

/** The score, with a lit bulb for each game of yours and then Bob's. */
export function panel(state) {
  const { won, games, goal, unlocked } = state;
  if (!unlocked && !goal) return "";
  const field = { hits: won.you, also: won.bob, trials: games, tone: "pink", marks: [1 / 3, 1 / 2, 2 / 3] };
  return `<p>${words.tally(state)}</p>${dotField({ ...field, room: Math.max(goal, games) })}`;
}
