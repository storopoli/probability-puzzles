// The game a reader plays: a state, and the moves that change it.

import { createRng } from "../../lib/rng.js";
import { dealRound, finishRound } from "./sim.js";

export const HAND_ROUNDS = 1; // played by hand before 1,000 more are offered
const AUTO_ROUNDS = 1000;

export function createGame(seed, host) {
  const guesses = {}; // a guess belongs to the host it was made for
  const seen = {}; // and so does an answer
  const state = { seed, host, auto: "switch", unlocked: false, revealed: false }; // auto: how the 1,000 play
  let rng;

  /** Start the run over, with another seed or host if one is given. */
  function restart(changes) {
    if (changes?.host) {
      seen[state.host] = state.revealed;
      state.revealed = seen[changes.host] ?? false; // a new question, unless answered
    }
    Object.assign(state, changes, {
      round: null,
      queued: 0,
      rounds: 0,
      voided: 0,
      stay: { won: 0, played: 0 },
      switch: { won: 0, played: 0 },
    });
    rng = createRng(state.seed, "monty-hall");
  }

  const isUndecided = () => state.round?.outcome === null;
  const canPlayNext = () => state.queued > 0 && !isUndecided();

  function show(round) {
    state.round = round;
    if (isUndecided()) return;
    state.rounds += 1;
    if (state.rounds >= HAND_ROUNDS) state.unlocked = true;
    if (round.outcome === "void") {
      state.voided += 1;
    } else {
      state[round.strategy].played += 1;
      if (round.outcome === "won") state[round.strategy].won += 1;
    }
  }

  const deal = (pick) => show(dealRound(rng, { host: state.host, pick }));
  const decide = (strategy) => {
    if (isUndecided()) show(finishRound(state.round, strategy));
  };

  restart();
  return {
    state,
    restart,
    isUndecided,
    canPlayNext,
    decide,

    /** Tap a door: pick it, keep it, or switch to it. */
    tapDoor(door) {
      if (!isUndecided()) deal(door);
      else if (door === state.round.pick) decide("stay");
      else if (door === state.round.closed) decide("switch");
    },

    /** Line up 1,000 rounds; the last of them brings the answer with it. */
    queueRounds() {
      if (!isUndecided()) state.queued = AUTO_ROUNDS;
    },
    playNext() {
      deal();
      decide(state.auto);
      state.round.isAutomatic = true;
      state.queued -= 1;
      if (state.queued === 0) state.revealed = true;
    },

    guess(value) {
      guesses[state.host] = value;
    },
    currentGuess: () => guesses[state.host],
    reveal() {
      state.revealed = state.unlocked = true;
    },
  };
}
