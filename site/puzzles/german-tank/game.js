// The raids a reader makes: a state, and the moves that change it. They come
// from one stream, so they are the same however many are made by hand.

import { createRng } from "../../lib/rng.js";
import { ARMY, exact, raid } from "./sim.js";

export const RUN = 1000;

export function createGame(seed, caught = 4) {
  const state = { seed, caught, unlocked: false, revealed: false };
  let rng;

  /** Start over, with another seed or another number of tanks. */
  function restart(changes) {
    state.revealed &&= !changes?.caught; // a new question
    // Of the tanks of this raid, `shown` are captured so far. counts: the
    // raids with each largest number, and sum: the total of those numbers.
    Object.assign(state, changes, { tanks: [], shown: 0, counts: [], sum: 0, raids: 0, goal: 0 });
    rng = createRng(state.seed, "german-tank");
  }

  const isOver = () => state.shown === state.caught;

  /** Capture one more tank, or the first of a new raid. */
  function capture() {
    if (!state.shown || isOver()) Object.assign(state, { tanks: raid(rng, state.caught), shown: 0 });
    state.shown += 1;
    if (!isOver()) return;
    const largest = Math.max(...state.tanks);
    state.counts[largest] = (state.counts[largest] ?? 0) + 1;
    state.sum += largest;
    state.raids += 1;
    if (state.raids === state.goal) state.revealed = true;
  }

  restart();
  return {
    state,
    restart,
    isOver,
    act() {
      capture();
      state.unlocked = true;
    },
    /** A raid to its last tank, after which the stall is empty. */
    step() {
      do capture();
      while (!isOver());
      state.shown = 0;
    },
    isDone: () => state.raids >= state.goal,
    /** Raid on to the next 1,000. */
    queue() {
      state.goal = state.raids - (state.raids % RUN) + RUN;
    },
    /** Whether the best rule came within 5 tanks in this raid. */
    isClose: () => isOver() && Math.abs(exact(Math.max(...state.tanks), state.caught) - ARMY) <= 5,
    reveal() {
      state.revealed = true;
    },
  };
}
