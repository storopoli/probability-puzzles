// The figure: three doors, and a dot for every round. Pure functions from the
// game's state to markup, used live by main.js and by the build for readers
// without JavaScript. Blue is a win by switching, yellow a win by staying.

import { dotField, isTally } from "../../lib/charts.js";
import { words } from "./strings.en.js";

const TONES = { switch: "blue", stay: "yellow" };
const MARKS = [1 / 3, 1 / 2, 2 / 3];
const AXIS =
  '<ul class="axis" aria-hidden="true"><li class="third">1 in 3</li><li class="half">1 in 2</li><li class="two-thirds">2 in 3</li></ul>';

/**
 * One door, drawn with the symbols in page.html: closed, picked, or open on a
 * goat or the car. Your door has a heavy frame, and a car you won, or one the
 * host showed by accident, floods its doorway with colour.
 */
export function doorSvg(round, door) {
  const { car, pick, opened, final = pick, strategy, outcome } = round ?? {};
  const isYours = door === final;
  const isOpen = outcome || opened?.includes(door);
  const content = isOpen && (door === car ? "car" : "goat");
  const symbol = content || (isYours ? "picked" : "closed");
  const tone = content === "car" && { won: TONES[strategy], void: "fog" }[outcome];
  return `<svg viewBox="0 0 100 140" role="img" aria-label="${words.door(door, content, isYours)}"><g class="${tone || "gap"}${isYours ? " yours" : ""}"><use href="#${symbol}"/><text class="${symbol === "picked" ? "gap" : "ink"}" x="54" y="60" text-anchor="middle">${door + 1}</text></g></svg>`;
}

/** The readout and the rows of dots, with marks to read long runs against. */
export function tallies({ host, rounds, voided, stay, switch: switched }) {
  const row = (text, hits, trials, tone) =>
    `<p>${text}</p>${dotField({ hits, trials, tone, marks: MARKS })}${isTally(trials) ? "" : AXIS}`;
  return [
    row(words.tally("Switched", switched), switched.won, switched.played, "blue"),
    row(words.tally("Stayed", stay), stay.won, stay.played, "yellow"),
    host === "guesses" ? row(words.voided(voided), voided, rounds, "fog") : "",
  ].join("");
}
