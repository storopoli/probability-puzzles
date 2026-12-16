// The figure: two envelopes, and what swapping won or lost at each amount you
// can hold. Pure functions from the state to markup, for page and build.

import { AMOUNTS } from "./sim.js";
import { words } from "./strings.en.js";

/** Yours and the other: shut, or open with a coin more for every doubling. */
export function envelopes({ hand, move }) {
  const envelope = (i) => {
    const amount = hand && (!i || move) && hand[i];
    const last = Math.log2(amount);
    const coin = (_, n) => `<use href="#coin" x="${13 * n - 6.5 * last}" y="-34"/>`;
    const letter = amount
      ? `<use href="#flap"/>${Array.from({ length: last + 1 }, coin).join("")}<use href="#front"/><text y="22">${amount}</text>`
      : '<use href="#front"/><use href="#shut"/>';
    const isNew = amount && i === Number(move !== "");
    const isWon = amount && move === ["keep", "swap"][i];
    return `<g transform="translate(${92 + 176 * i} 66)"><g${isNew ? ' class="new"' : ""}>${letter}${isWon ? '<use href="#won"/>' : ""}</g>${hand ? `<text class="whose" y="72">${["yours", "the other"][i]}</text>` : ""}</g>`;
  };
  return `<svg class="letters" viewBox="0 0 360 144" aria-hidden="true">${[0, 1].map(envelope).join("")}</svg>`;
}

/** A coin for each amount, with a gain as a bar over it and a loss as one under it. */
export function chart({ hand, rounds, gains, goal, limit }) {
  // From its start, a run has room for its end.
  const scale = 96 / Math.max(50, 3.2 * goal, -Math.min(...gains), 1.6 * Math.max(...gains));
  const column = (amount, i) => {
    const x = 26 + 51 * i;
    const gain = amount > limit ? 0 : gains[i];
    const size = Math.max(2, Math.round(Math.abs(gain) * scale));
    const [name, top, label] = gain < 0 ? ["pink", 130, 145 + size] : ["teal", 96 - size, 90 - size];
    const bar = `<path class="${name}" d="M${x - 17} ${top}h34v${size}h-34Z"/><text x="${x}" y="${label}">${words.gain(gain)}</text>`;
    const look = `${amount > limit ? " unseen" : ""}${amount === hand?.[0] ? " held" : ""}`;
    return `${gain ? bar : ""}<g class="amount${look}" transform="translate(${x} 113)"><use href="#coin"/><text y="5">${amount}</text></g>`;
  };
  return `<svg class="curve gains" viewBox="0 0 360 244" aria-hidden="true">${rounds ? '<use href="#sides"/>' : ""}${AMOUNTS.map(column).join("")}</svg>`;
}
