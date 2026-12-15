// What the build puts in the page. This file is not sent to the browser.

import { createGame, EVEN_ROOMS } from "./game.js";
import { exact, rounded } from "./sim.js";
import { words } from "./strings.en.js";
import { calendar, circleOfPeople, tally } from "./view.js";

const figure = (state) => ({
  status: words.status(state),
  calendar: calendar(state),
  people: circleOfPeople(state),
  tally: tally(state),
});

/**
 * The figure before a run, the last frame of the seed-1 run (1,000 rooms of
 * 23 people), and the exact answers for the room each rule starts with.
 */
export function staticParts() {
  const game = createGame(1);
  const first = figure(game.state);
  game.queueRooms();
  while (game.state.queued) game.fillNext();
  const result = (days) => words.result({ n: EVEN_ROOMS[days], days });
  const answer = (days) => rounded(exact(EVEN_ROOMS[days], days));
  return {
    first,
    last: figure(game.state),
    answers: { main: answer(365), changed: answer(30) },
    results: { year: result(365), month: result(30), week: result(7) },
  };
}
