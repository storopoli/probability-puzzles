// The families a reader meets: a state, and the moves that change it.

import { createRng } from "../../lib/rng.js";
import { daysFor, fits, sexOf } from "./sim.js";

export const RUN = 1000; // families in a long run

export function createGame(seed, clue = "any") {
  const guesses = {}; // a guess belongs to the clue it was made for
  const state = { seed, clue, unlocked: false };
  let rng;

  /** Nobody met yet, and `queued` families on their way. */
  const clear = (queued = 0) =>
    Object.assign(state, { families: [], kept: 0, both: 0, queued, isMany: queued > 0 });

  function meet() {
    const family = [0, 1].map(() => rng.int(2 * daysFor(state.clue)));
    state.families.push(family);
    if (!fits(state.clue, family)) return;
    state.kept += 1;
    if (family.every((child) => sexOf(child, state.clue) === "boy")) state.both += 1;
  }

  /** Start over, with another seed or clue. */
  function restart(changes) {
    if (changes?.clue) state.revealed = false; // a new question
    Object.assign(state, changes);
    rng = createRng(state.seed, "boy-or-girl");
    clear();
  }

  restart();
  return {
    state,
    restart,
    isDone: () => !state.queued,

    /** One family by hand. After a long run, the count goes on. */
    act() {
      Object.assign(state, { queued: 0, isMany: false, unlocked: true });
      meet();
    },
    /** 1,000 families, counted from zero. */
    queue: () => clear(RUN),
    step() {
      meet();
      state.queued -= 1;
      state.revealed ||= !state.queued;
    },

    guess(value) {
      guesses[state.clue] = value;
    },
    currentGuess: () => guesses[state.clue],
    reveal() {
      state.revealed = true;
    },
  };
}
