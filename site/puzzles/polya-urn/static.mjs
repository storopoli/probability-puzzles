// What the build puts in the page. This file is not sent to the browser.

import { strings } from "../../strings.en.js";
import { createGame } from "./game.js";
import { answer } from "./sim.js";
import { drawn } from "./static.en.mjs";
import { words } from "./strings.en.js";
import { chart, hitsIn, urn } from "./view.js";

const figure = (state) => ({ status: words.status(state, hitsIn(state.ends)), urn: urn(state), chart: chart(state) });

/** The same six draws in two orders: 1 is pink, 0 is yellow. */
export const ORDERS = [
  [1, 1, 0, 1, 0, 0],
  [0, 1, 0, 1, 1, 0],
];

/** The chance of each draw in a row of them, from one ball of each colour. */
export function chancesOf(draws) {
  const balls = [1, 1]; // yellow, pink
  return draws.map((colour, i) => {
    balls[colour] += 1;
    return [balls[colour] - 1, i + 2];
  });
}

/** A row of balls, with the chance of drawing each under it. */
function drawOrder(draws) {
  const label = chancesOf(draws).map(([num, den]) => strings.ratio(num, den)).join(", ");
  const colours = draws.map((colour) => (colour ? "pink" : "yellow"));
  const cells = chancesOf(draws).map(([num, den], i) => {
    const x = 24 + 48 * i;
    const times = i ? `<text x="${x - 24}" y="57">×</text>` : "";
    return `${times}<use href="#${colours[i]}" transform="translate(${x} 16)scale(1.4)"/><text x="${x}" y="48">${num}</text><path class="over" d="M${x - 8} 53H${x + 8}"/><text x="${x}" y="68">${den}</text>`;
  });
  return `<svg class="order" viewBox="0 0 360 74" role="img" aria-label="${draws.map((colour) => drawn.colours[colour]).join(", ")}: ${label}. ${drawn.together}">${cells.join("")}<text x="325" y="57">= 1/140</text></svg>`;
}

/** The figure before a draw, the crowd of seed 1 after its urn, and the answers. */
export function staticParts() {
  const game = createGame(1);
  const first = figure(game.state);
  while (!game.isFull()) game.act();
  game.queueCrowd();
  while (!game.isDone()) game.step();
  return {
    first,
    last: figure(game.state),
    orders: ORDERS.map(drawOrder).join(""),
    answers: { main: answer(1, "all"), changed: answer(10, "all") },
  };
}
