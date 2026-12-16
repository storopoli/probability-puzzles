// What the build puts in the page. This file is not sent to the browser.

import { formatNumber } from "../../strings.en.js";
import { createGame } from "./game.js";
import { answer } from "./sim.js";
import { words } from "./strings.en.js";
import { chart, strip } from "./view.js";

const figure = (state) => ({
  status: words.status(state),
  strip: strip(state),
  games: formatNumber(state.me.games),
  average: state.me.games && words.tenth(state.me.average),
  chart: chart(state),
});

/** The figure before a flip, 20 players after the million games of seed 1, and the answers. */
export function staticParts() {
  const game = createGame(1);
  const first = figure(game.state);
  for (let run = 0; run < 3; run += 1) {
    game.queue();
    while (!game.isDone()) game.step();
  }
  return {
    first,
    last: figure(game.state),
    answers: { main: answer(Infinity), changed: answer(1024) },
  };
}
