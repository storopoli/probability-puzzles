// What the build puts in the page. This file is not sent to the browser.

import { createGame } from "./game.js";
import { answer, BEST } from "./sim.js";
import { words } from "./strings.en.js";
import { chart, tanks } from "./view.js";

/** The average raid: 15, 30, 45 and 60, with 14 tanks before, between and after them. */
function gaps() {
  const at = (n) => Number((6 + 4.64 * n).toFixed(1));
  const groups = [0, 15, 30, 45, 60].map((from) => {
    const isAbove = from === 60;
    return `<path class="others${isAbove ? " above" : ""}" d="M${at(from + 1)} 34H${at(from + 14) + 0.5}"/><text${isAbove ? ' class="above"' : ""} x="${at(from + 7.5)}" y="20">${isAbove ? "+ 14" : "14"}</text>`;
  });
  const captured = [15, 30, 45, 60].map(
    (n) => `<circle class="${n === 60 ? "lemon" : "teal"}" cx="${at(n)}" cy="34" r="6.5"/><text x="${at(n)}" y="59">${n}</text>`,
  );
  return `<svg class="gaps" viewBox="0 0 360 64" role="img" aria-label="The numbers 15, 30, 45 and 60 on a line, with 14 tanks before each of them and 14 more after 60, up to 74.">${groups.join("")}${captured.join("")}<text x="${at(74) - 4}" y="59">74</text></svg>`;
}

/** The figure before a tank is captured, the first raid and the 1,000 raids of seed 1, and the answers. */
export function staticParts() {
  const game = createGame(1);
  const { state } = game;
  const first = { status: words.status(state), tanks: tanks(state), chart: chart(state, BEST) };
  while (!game.isOver()) game.act();
  const last = { tanks: tanks(state) };
  game.queue();
  while (!game.isDone()) game.step();
  last.chart = chart(state, BEST);
  return { first, last, gaps: gaps(), answers: { main: answer, changed: answer } };
}
