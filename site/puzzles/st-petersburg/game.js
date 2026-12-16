// The games a reader plays: a state, and the moves that change it. A game is
// played when it is dealt, and then shown flip by flip.

import { createRng } from "../../lib/rng.js";
import { createCoin, gamesAt, MILLION, newPlayer, play } from "./sim.js";

export const CROWD = 20;

export function createGame(seed, bank = Infinity) {
  const guesses = {}; // a guess belongs to the bank it was made for
  const state = { seed, bank, unlocked: false, revealed: false };
  let coin;

  const isOver = () => state.flips === state.length;
  const sitDown = () =>
    Object.assign(state, { me: newPlayer(), crowd: [], goal: 0, length: 0, flips: 0, isByHand: true });

  /** Start over, with another seed or another bank. */
  function restart(changes) {
    if (changes?.bank) state.revealed = false; // a new question
    Object.assign(state, changes);
    coin = createCoin(createRng(state.seed, "st-petersburg"));
    sitDown();
  }

  /** Show the next flip, or all that are left. */
  function show(flips) {
    state.flips = flips;
    if (isOver()) play(state.me, state.bank, () => flips);
  }

  restart();
  return {
    state,
    restart,
    isOver,

    /** One flip. After heads, it is the first of the next game. */
    flip() {
      if (state.me.games >= MILLION) sitDown();
      if (isOver()) Object.assign(state, { length: coin(), flips: 0 });
      show(state.flips + 1);
      state.unlocked = state.isByHand = true;
    },

    /** A step of the run: more games for you, or for the others. */
    step() {
      const { me, crowd, bank } = state;
      state.isByHand = false;
      if (!isOver()) show(state.length);
      for (const player of crowd[0] ? crowd : [me]) play(player, bank, coin, gamesAt(player.path.length));
      state.revealed ||= me.games === MILLION;
    },
    isDone: () => (state.crowd[0] ?? state.me).games >= state.goal,

    /** The next run: to 1,000 games, to a million, and then 20 others. */
    queue() {
      const { games } = state.me;
      if (games === MILLION) state.crowd = Array.from({ length: CROWD }, newPlayer);
      state.goal = games < 1000 ? 1000 : MILLION;
    },

    reveal() {
      state.revealed = true;
    },
    guess(value) {
      guesses[state.bank] = value;
    },
    currentGuess: () => guesses[state.bank],
  };
}
