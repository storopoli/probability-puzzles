// The figure: the tanks of a raid, their numbers on a line, and the guesses of
// three rules. Pure functions from the state to markup, for page and build.

import { ARMY, exact, RULES } from "./sim.js";
import { words } from "./strings.en.js";

const BIN = 6; // tanks in a column of a pile, with the army at an edge
const round = (x) => Number(x.toFixed(1));
const x = (n) => round(10 + (340 * n) / 150);

/** The captured tanks with their numbers, a flag on the largest, and those to come. */
export function tanks({ tanks, shown, caught }) {
  const largest = Math.max(...tanks.slice(0, shown));
  const [wide, scale] = caught > 4 ? [72, 0.8] : [90, 1];
  const tank = (_, i) => {
    const n = i < shown && tanks[i];
    const look = !n ? "violet unseen" : n === largest ? "lemon" : "teal";
    const place = `${180 + wide * ((i % 5) - Math.min(4, caught - 1) / 2)} ${caught > 4 ? 29 + 54 * Math.floor(i / 5) : 56}`;
    return `<g transform="translate(${place})scale(${scale})"><g class="${look}${i === shown - 1 ? " new" : ""}"><use href="#tank"/><text y="8">${n || "?"}</text>${n === largest ? '<use href="#flag"/>' : ""}</g></g>`;
  };
  return `<svg class="tanks" viewBox="0 0 360 108" aria-hidden="true">${Array.from({ length: caught }, tank).join("")}</svg>`;
}

/** The numbers on their line. A hop from each to the next, and one more of average length. */
function line(numbers) {
  const largest = numbers.at(-1);
  const hop = (from, to, name = "") =>
    `<path class="hop${name}" d="M${x(from)} 42Q${x((from + to) / 2)} ${42 - Math.min(44, 2 * Math.round(to - from))} ${x(to)} 42"/>`;
  return [
    ...numbers.map((n, i) => hop(numbers[i - 1] ?? 0, n)),
    hop(largest, exact(largest, numbers.length), " more"),
    ...numbers.map((n) => `<circle class="${n === largest ? "lemon" : "teal"}" cx="${x(n)}" cy="42" r="${n === largest ? 7 : 4.5}"/>`),
  ].join("");
}

/** A lane for each rule: its guesses in a pile, and a ball on this one or on their average. */
export function chart({ tanks, shown, caught, counts, sum, raids, revealed }, mine) {
  const numbers = tanks.slice(0, shown).sort((a, b) => a - b);
  const rules = Object.entries(RULES);
  const piles = rules.map(([, rule]) => {
    const pile = {};
    counts.forEach((count, m) => {
      const bin = Math.ceil((rule(m, caught) - ARMY) / BIN);
      pile[bin] = (pile[bin] ?? 0) + count;
    });
    return Object.entries(pile);
  });
  const most = Math.max(4, ...piles.flat().map(([, count]) => count));
  const lane = ([ticket, rule], i) => {
    const base = 130 + 68 * i;
    const guess = shown ? rule(numbers.at(-1), shown) : rule(sum / raids, caught);
    const column = ([bin, count]) =>
      `M${round(x(ARMY + BIN * (bin - 1)) + 1)} ${base}v-${round((34 * count) / most)}h11.6V${base}Z`;
    return `<path class="${ticket === mine ? "goal" : "rest"}" d="${piles[i].map(column).join("")}"/><use href="#tip" x="${x(guess)}" y="${base}"/><text class="guess" x="308" y="${base - 40}">${words.guess(guess, !shown)}</text>`;
  };
  return [
    '<svg class="curve" viewBox="0 0 360 276" aria-hidden="true"><use href="#scale"/>',
    revealed ? '<use href="#truth"/>' : "",
    shown ? line(numbers) : "",
    shown || raids ? `<use href="#lanes"/>${rules.map(lane).join("")}` : "",
    "</svg>",
  ].join("");
}
