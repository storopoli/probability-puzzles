// The figure: three doors, and a dot for every round. Pure functions from the
// game's state to markup, used live by main.js and by the build for readers
// without JavaScript. Pink is a win by switching, lemon a win by staying.

import { dotRow } from "../../lib/charts.js";
import { words } from "./strings.en.js";

const TONES = { switch: "pink", stay: "lemon" };
const MARKS = [1 / 3, 1 / 2, 2 / 3];
/**
 * One door, drawn with the symbols in page.html: closed, or open on a goat or
 * the car. The stylesheet colours it by its state: yours has a lit frame and
 * a rosette, and a car you won, or one shown by accident, gets a burst.
 */
export function doorSvg(round, door) {
  const { car, pick, opened, final = pick, strategy, outcome } = round ?? {};
  const isYours = door === final;
  const isOpen = outcome || opened?.includes(door);
  const content = isOpen && (door === car ? "car" : "goat");
  const state = content || (isYours ? "picked" : "closed");
  const tone = content === "car" && { won: TONES[strategy], void: "fog" }[outcome];
  return `<svg viewBox="0 0 100 150" role="img" aria-label="${words.door(door, content, isYours)}"><g class="${state}${tone ? ` ${tone}` : ""}${isYours ? " yours" : ""}"><use href="#${content || "closed"}"/><text x="50" y="36" text-anchor="middle">${door + 1}</text></g></svg>`;
}

/**
 * The readout and a row of dots for what has been played. A row that the
 * 1,000 rounds are filling has room for them all from the start.
 */
export function tallies({ rounds, voided, stay, switch: switched, queued = 0, auto }) {
  const row = (caption, { won, played }, tone, filledBy) => {
    const room = played + (auto === filledBy ? queued : 0);
    return dotRow(caption, { hits: won, trials: played, tone, marks: MARKS, room });
  };
  return [
    row(words.tally(words.switched, switched), switched, "pink", "switch"),
    row(words.tally(words.stayed, stay), stay, "lemon", "stay"),
    // Either strategy can meet a host who shows the car.
    row(words.voided(voided), { won: voided, played: voided && rounds }, "fog", auto),
  ].join("");
}
