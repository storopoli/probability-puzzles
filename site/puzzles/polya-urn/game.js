// The urns a reader fills: a state, and the moves that change it. An urn is
// filled when it is dealt, and then shown draw by draw.

import { createRng } from "../../lib/rng.js";
import { fillUrn } from "./sim.js";

export const CROWD = 200;

export function createGame(seed, start = 1, pool = "all") {
  // A guess belongs to the rules it was made for, and so does an answer.
  const guesses = {};
  const seen = {};
  const state = { seed, start, pool, unlocked: false };
  let rng;
  let steps = 0;

  const deal = () => fillUrn(rng, state.start, state.pool);
  const isFull = () => state.draws === state.path.length - 1;
  const newUrn = () => Object.assign(state, deal(), { draws: 0, queued: 0, isCrowd: false });

  /** Start over, with another seed or other rules. */
  function restart(changes) {
    Object.assign(state, changes, { ends: [], isByHand: false }); // ends: the paths of full urns
    state.rule = `${state.start}/${state.pool}`;
    state.revealed = seen[state.rule];
    rng = createRng(state.seed, "polya-urn");
    newUrn();
  }

  const reveal = () => {
    state.revealed = seen[state.rule] = true;
  };

  function advance() {
    state.draws += 1;
    state.unlocked = true;
    if (isFull()) state.ends.push(state.path);
  }

  restart();
  return {
    state,
    restart,
    isFull,
    reveal,

    /** One draw. After a full urn, it is the first from a new one. */
    act() {
      if (isFull()) newUrn();
      advance();
      state.isByHand = true;
    },

    /** A step of the run: part of the wait for a draw, or for an urn. */
    step() {
      state.isByHand = false;
      steps += 1;
      if (steps % (state.queued ? 5 : 10)) return;
      if (!state.queued) return advance();
      state.ends.push(deal().path);
      state.queued -= 1;
      if (!state.queued) reveal();
    },
    isDone: () => isFull() && !state.queued,

    /** 200 other urns, counted from zero. */
    queueCrowd: () => Object.assign(state, { ends: [], queued: CROWD, isCrowd: true }),

    guess(value) {
      guesses[state.rule] = value;
    },
    currentGuess: () => guesses[state.rule],
  };
}
