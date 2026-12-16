// Your games and those of the plan: a state, and the moves that change it.

import { createRng } from "../../lib/rng.js";
import { BEST_PASS, follow, N } from "./sim.js";

export const RUN = 1000;
const RANKS = Array.from({ length: N }, (_, i) => i + 1);

export function createGame(seed, pass = BEST_PASS) {
  const guesses = {}; // a guess belongs to the plan it was made for
  const state = { seed, pass, unlocked: false, revealed: false };
  let rngs; // yours and the plan's, so its games are the same however you play

  const isOver = () => state.hired !== null;

  /** Cards face down, with nobody seen or hired yet. */
  const clear = (isPlan, queued = 0) => Object.assign(state, { isPlan, queued, seen: 0, hired: null });

  function deal() {
    state.order = rngs[Number(state.isPlan)].shuffle(RANKS);
  }

  /** End a game. A tally counts the best, another and nobody hired. */
  function end(hired, tally) {
    state.hired = hired;
    tally[hired < 0 ? 2 : Number(state.order[hired] > 1)] += 1;
  }

  /** Start over, with another seed, or a plan that goes on the board at once. */
  function restart(changes) {
    const isNew = changes?.pass !== undefined;
    if (isNew) state.revealed = false; // a new question
    Object.assign(state, changes, { yours: [0, 0, 0], plans: [0, 0, 0] });
    rngs = ["", "/plan"].map((name) => createRng(state.seed, `secretary${name}`));
    clear(isNew);
  }

  restart();
  return {
    state,
    restart,
    isOver,

    /** Turn the next card. After the last one, nobody is hired. */
    act() {
      if (isOver() || state.isPlan) clear(false);
      if (!state.seen) deal();
      if (state.seen === N) end(-1, state.yours);
      else state.seen += 1;
      state.unlocked = true;
    },
    hire() {
      if (state.seen && !isOver()) end(state.seen - 1, state.yours);
    },

    /** One game by the plan. The last of a run brings the answer. */
    step() {
      deal();
      end(follow(state.order, state.pass), state.plans);
      state.queued -= 1;
      state.revealed ||= !state.queued;
    },
    isDone: () => !state.queued,
    queue: () => clear(true, RUN),

    guess(value) {
      guesses[state.pass] = value;
    },
    currentGuess: () => guesses[state.pass],
    reveal() {
      state.revealed = true;
    },
  };
}
