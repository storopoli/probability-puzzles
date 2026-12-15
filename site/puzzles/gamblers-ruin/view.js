// The figure: the coins on both sides, and the path of yours between two lines.
// Pure functions from the game's state to markup, used live by main.js and by
// the build for readers without JavaScript.

import { formatNumber } from "../../strings.en.js";
import { ALL } from "./sim.js";
import { words } from "./strings.en.js";

/** Where so many coins after so many flips are drawn. */
const spot = (flips, coins, end) => `${(14 + 332 * Math.sqrt(flips / end)).toFixed(1)} ${230 - 2 * coins}`;

/**
 * A path as a line, from its start to the flip `upTo`. The flips are squeezed
 * towards the right, by their square root, since that is how fast a path
 * spreads. A long path keeps one point in every `1 / points` of the width.
 */
function trace(path, upTo, end, points) {
  const line = [];
  for (let i = 0, last = -1; last < upTo; i += 1) {
    const flip = Math.min(upTo, Math.floor(end * (i / points) ** 2));
    if (flip > last) line.push(spot(flip, path[flip], end));
    last = flip;
  }
  return `M${line.join("L")}`;
}

/** A thin path for every other gambler so far, and yours over them. */
export function chart({ path, flips, crowd, queued }) {
  const longest = Math.max(flips, ...crowd.map((other) => other.length - 1));
  let k = 1;
  while (100 * k * k < longest) k += k > 1 ? 2 : 1;
  const end = 100 * k * k; // 100, 400, 1,600, 3,600…
  const others = crowd
    .slice(0, crowd.length - queued)
    .map((other) => `<path class="${other.at(-1) ? "won" : "lost"}" d="${trace(other, other.length - 1, end, 80)}"/>`);
  return [
    '<svg class="curve" viewBox="0 0 360 260" aria-hidden="true"><use href="#ends"/>',
    ...others,
    `<path class="line" d="${trace(path, flips, end, 240)}"/>`,
    `<use href="#${path[flips] ? "you" : "sad"}" transform="translate(${spot(flips, path[flips], end)})"/>`,
    `<text x="180" y="256" text-anchor="middle">${formatNumber(end / 4)}</text>`,
    `<text x="346" y="256" text-anchor="end">${words.flips(end)}</text></svg>`,
  ].join("");
}

/** Your coins, the coin in the air, and the coins of the house. */
export function table({ path, flips, isByHand, crowd, games, broke }) {
  const coins = path[flips];
  // While the flips fly by, the coin keeps still.
  const isTails = !coins || (isByHand && coins < path[flips - 1]);
  const side = (n, label) => `<p><b>${n}</b> ${label}</p>`;
  const [left, right] = crowd.length
    ? [side(broke, words.wentBroke), side(games - broke, words.wonAll)]
    : [side(coins, words.yours), side(ALL - coins, words.theirs)];
  // The number of the flip makes the markup new, so the coin is tossed again.
  return `${left}<svg class="coin${isByHand ? " tossed" : ""}" data-flip="${isByHand && flips}" viewBox="-32 -32 64 64" aria-hidden="true"><use href="#${isTails ? "tails" : "heads"}"/></svg>${right}`;
}
