// What the build puts in the page. This file is not sent to the browser.

import { createGame } from "./game.js";
import { answer } from "./sim.js";
import { words } from "./strings.en.js";
import { closeUp, grid, panel } from "./view.js";

const figure = (state) => ({ status: words.status(state), closeUp: closeUp(state), grid: grid(state), panel: panel(state) });

const playOut = (game) => {
  while (!game.isDone()) game.step();
};

/**
 * The figure before a run, the first prison of seed 1 with its loops, the
 * 1,000 after it, and the answers.
 */
export function staticParts() {
  const game = createGame(1);
  const first = figure(game.state);
  game.act();
  playOut(game);
  game.queue();
  playOut(game);
  const prison = figure(game.state);
  game.queue();
  playOut(game);
  return {
    first,
    last: { ...prison, tally: panel(game.state) },
    answers: { main: answer(100, "follow"), changed: answer(10, "random") },
  };
}
