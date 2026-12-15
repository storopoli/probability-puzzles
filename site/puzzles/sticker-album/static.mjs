// What the build puts in the page. This file is not sent to the browser.

import { formatNumber } from "../../strings.en.js";
import { createGame } from "./game.js";
import { exact, waits } from "./sim.js";
import { words } from "./strings.en.js";
import { album, packet, progress } from "./view.js";

const figure = (state) => ({
  status: words.status(state),
  packet: packet(state),
  album: album(state),
  progress: progress(state),
});

/** The end of an answer: where the packets go, on average. */
function result(n, size) {
  const wait = waits(n, size);
  const packets = (x) => formatNumber(Math.round(x));
  const share = Math.round((100 * wait[n - 10]) / wait[0]);
  return `On average the first half of the album takes ${packets(wait[0] - wait[n / 2])} packets. The last 10 slots take ${packets(wait[n - 10])}, or ${share}% of all you buy.`;
}

/** The figure before a run, the album that seed 1 fills, and the answers. */
export function staticParts() {
  const game = createGame(1);
  const first = figure(game.state);
  while (!game.isFull()) game.openPacket();
  const answer = (n, size) => ({ num: Math.round(exact(n, size)), unit: `packets ${words.average}` });
  return {
    first,
    last: { ...figure(game.state), tally: words.tally(game.state) },
    answers: { main: answer(980, 7), changed: answer(50, 7) },
    averages: {
      small: formatNumber(answer(50, 7).num),
      singles: formatNumber(answer(980, 1).num),
      both: formatNumber(answer(50, 1).num),
    },
    results: { main: result(980, 7), small: result(50, 7), singles: result(980, 1), both: result(50, 1) },
  };
}
