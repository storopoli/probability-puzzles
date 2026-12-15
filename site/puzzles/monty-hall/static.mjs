// What the build puts in the page. This file is not sent to the browser.

import { createGame } from "./game.js";
import { exact } from "./sim.js";
import { doorSvg, tallies } from "./view.js";

const figure = ({ round, ...state }, tag) => ({
  doors: [0, 1, 2]
    .map((door) => `<${tag} class="door">${doorSvg(round, door)}</${tag.split(" ")[0]}>`)
    .join(""),
  tallies: tallies(state),
});

/**
 * The figure before a run, the last frame of the seed-1 run (1,000 rounds
 * staying, then 1,000 switching), and the exact answers to both questions.
 */
export function staticParts() {
  const game = createGame(1, "knows");
  const first = figure(game.state, 'button type="button"');
  for (const strategy of ["stay", "switch"]) {
    game.state.auto = strategy;
    game.queueRounds();
    while (game.canPlayNext()) game.playNext();
  }
  return {
    first,
    last: figure(game.state, "div"),
    answers: { main: exact("knows").switch, changed: exact("guesses").switch },
  };
}
