// What the build puts in the page. This file is not sent to the browser.

import { formatNumber } from "../../strings.en.js";
import { createGame } from "./game.js";
import { exact, MOST, swapped } from "./sim.js";
import { words } from "./strings.en.js";
import { chart, envelopes } from "./view.js";

/** The figure before a round, the first round and the 1,000 rounds of seed 1, and the answers. */
export function staticParts() {
  const game = createGame(1);
  const { state } = game;
  const first = { status: words.status(state), letters: envelopes(state), chart: chart(state) };
  game.open();
  game.choose("swap");
  const last = { letters: envelopes(state) };
  game.queue();
  while (!game.isDone()) game.step();
  Object.assign(last, { chart: chart(state), kept: formatNumber(state.kept), swapped: formatNumber(swapped(state)) });
  const answer = (limit) => words.tile(exact(limit), words.average);
  return { first, last, answers: { main: answer(MOST), changed: answer(32) } };
}
