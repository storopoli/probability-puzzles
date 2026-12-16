// The rounds a reader plays: a state, and the moves that change it. Every round
// counts for keeping and for swapping, so your choices do not change them.

import { createRng } from "../../lib/rng.js";
import { AMOUNTS, deal, MOST } from "./sim.js";

export const RUN = 1000;

export function createGame(seed, limit = MOST) {
  const guesses = {}; // a guess belongs to the rule it was made for
  const state = { seed, limit, unlocked: false, revealed: false };
  let rng;

  /** Start over, with another seed or another limit. */
  function restart(changes) {
    state.revealed &&= !changes?.limit; // a new question
    // hand: your coins and the other's. kept: what keeping has won so far.
    // gains: what swapping has added to it, for each amount you can hold.
    Object.assign(state, changes, { hand: null, move: "", rounds: 0, kept: 0, gains: AMOUNTS.map(() => 0), goal: 0 });
    rng = createRng(state.seed, "two-envelopes");
  }

  const isOpen = () => Boolean(state.hand) && !state.move;
  const open = () => Object.assign(state, { hand: deal(rng), move: "" });

  /** End a round: "keep" or "swap" opens the other envelope. */
  function choose(move) {
    const [mine, other] = state.hand;
    state.move = move;
    state.rounds += 1;
    state.kept += mine;
    state.gains[Math.log2(mine)] += other - mine;
    state.unlocked = true;
    if (state.rounds === state.goal) state.revealed = true;
  }

  restart();
  return {
    state,
    restart,
    isOpen,
    open,
    choose,
    /** A round, or the rest of one. Then both envelopes are shut again. */
    step() {
      if (!isOpen()) open();
      choose("keep");
      state.hand = null;
    },
    isDone: () => state.rounds >= state.goal,
    /** Play on to the next 1,000. */
    queue() {
      state.goal = state.rounds - (state.rounds % RUN) + RUN;
    },
    guess(value) {
      guesses[state.limit] = value;
    },
    currentGuess: () => guesses[state.limit],
    reveal() {
      state.revealed = true;
    },
  };
}
