// The game a reader plays: a state, and the moves that change it. A game is
// played to its end when it is dealt, and then shown flip by flip, so that any
// game can be shown in four seconds.

import { createRng } from "../../lib/rng.js";
import { playGame } from "./sim.js";

export const CROWD = 200;
export const STEPS = 1000; // to show one game, or the crowd

export function createGame(seed, coins = 10, percent = 50) {
  // A guess belongs to the rules it was made for, and so does an answer.
  const guesses = {};
  const seen = new Set();
  const state = { seed, coins, percent, unlocked: false };
  let rng;
  let due; // flips or gamblers, with the fraction left over

  const deal = () => playGame(rng, state.coins, state.percent);
  const isOver = () => state.flips === state.path.length - 1;

  function newGame() {
    Object.assign(state, { path: deal(), flips: 0, crowd: [], queued: 0 });
    due = 0;
  }

  /** Start over, with another seed, stake or coin. */
  function restart(changes) {
    Object.assign(state, changes, { games: 0, broke: 0, isByHand: false });
    state.rule = `${state.coins}/${state.percent}`;
    state.revealed = seen.has(state.rule);
    rng = createRng(state.seed, "gamblers-ruin");
    newGame();
  }

  function reveal() {
    seen.add(state.rule);
    state.revealed = true;
  }

  function count(path) {
    state.games += 1;
    if (!path.at(-1)) state.broke += 1;
  }

  function advance() {
    state.flips += 1;
    state.unlocked = true;
    if (isOver()) count(state.path);
  }

  restart();
  return {
    state,
    restart,
    isOver,
    reveal,

    /** One flip. After the end of a game, it is the first of the next. */
    flip() {
      if (isOver()) newGame();
      advance();
      state.isByHand = true;
    },

    /** A step of the run: a piece of this game, or of the crowd. */
    step() {
      state.isByHand = false;
      const { path, crowd, queued } = state;
      for (due += (queued ? CROWD : path.length) / STEPS; due >= 1; due -= 1) {
        if (state.queued) {
          count(crowd[CROWD - state.queued]);
          state.queued -= 1;
          if (!state.queued) reveal();
        } else if (!isOver()) advance();
      }
    },
    isDone: () => isOver() && !state.queued,

    /** 200 others with the same stake, counted from zero. */
    queueCrowd() {
      Object.assign(state, { crowd: Array.from({ length: CROWD }, deal), queued: CROWD, games: 0, broke: 0 });
      due = 0;
    },

    guess(value) {
      guesses[state.rule] = value;
    },
    currentGuess: () => guesses[state.rule],
  };
}
