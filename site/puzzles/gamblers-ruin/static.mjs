// What the build puts in the page. This file is not sent to the browser.

import { createGame } from "./game.js";
import { answer } from "./sim.js";
import { words } from "./strings.en.js";
import { chart, table } from "./view.js";

const figure = (state) => ({ status: words.status(state), table: table(state), chart: chart(state) });

/** The figure before a run, the crowd of seed 1 after its game, and the answers. */
export function staticParts() {
  const game = createGame(1);
  const first = figure(game.state);
  while (!game.isOver()) game.flip();
  game.queueCrowd();
  while (!game.isDone()) game.step();
  return {
    first,
    last: figure(game.state),
    answers: { main: answer(10, 50), changed: answer(50, 49) },
  };
}
