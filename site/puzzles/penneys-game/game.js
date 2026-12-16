// Your games against Bob: a state, and the moves that change it. Every game
// takes its flips from one stream, so they are the same however you play.

import { createRng } from "../../lib/rng.js";
import { bestReply, winner } from "./sim.js";

export const RUN = 1000;
export const BOBS = "THH"; // what Bob names when he goes first

export function createGame(seed, you = "HTT", first = "you") {
  const guesses = {}; // a guess belongs to who names first
  const state = { seed, you, first, unlocked: false, revealed: false };
  let rng;

  /** Start over, with another seed, another pattern, or the other one first. */
  function restart(changes) {
    if (changes?.first) state.revealed = false; // a new question
    Object.assign(state, changes, { flips: "", won: { you: 0, bob: 0 }, games: 0, goal: 0, isRun: false });
    state.bob = state.first === "you" ? bestReply(state.you) : BOBS;
    rng = createRng(state.seed, "penneys-game");
  }

  const isDone = () => state.games >= state.goal;
  const canPlay = () => state.you !== state.bob;

  function flip() {
    if (winner(state)) state.flips = "";
    state.flips += "HT"[rng.int(2)];
    const who = winner(state);
    if (!who) return;
    state.won[who] += 1;
    state.games += 1;
  }

  restart();
  return {
    state,
    restart,
    isDone,
    canPlay,

    /** Turn over one of your coins. The games of another pattern do not count. */
    turn(i) {
      const coins = [...state.you];
      coins[i] = coins[i] === "H" ? "T" : "H";
      restart({ you: coins.join("") });
    },
    act() {
      if (!canPlay()) return;
      flip();
      state.unlocked = true;
      state.isRun = false;
    },

    /** Flip to the end of a game. The last of a run brings the answer. */
    step() {
      do flip();
      while (!winner(state));
      state.isRun = true;
      state.revealed ||= isDone();
    },
    /** Play on to the next 1,000 games. */
    queue() {
      if (canPlay()) state.goal = state.games - (state.games % RUN) + RUN;
    },

    guess(value) {
      guesses[state.first] = value;
    },
    currentGuess: () => guesses[state.first],
    reveal() {
      state.revealed = true;
    },
  };
}
