// The prison a reader plays: a state, and the moves that change it. A search is
// worked out when a prisoner goes in, and then shown box by box.

import { createRng } from "../../lib/rng.js";
import { loopsOf, search } from "./sim.js";

export const RUN = 1000; // prisons in a long run, and steps to show any run

export function createGame(seed, n = 100, plan = "follow") {
  const guesses = {}; // a guess belongs to the rules it was made for
  const state = { seed, n, plan, unlocked: false };
  let rng;
  let steps = 0;

  const isOut = () => state.tries === state.path.length;
  const isOver = () => state.fates.length === state.n;
  const isDone = () => !state.queued && (state.isCount ? isOver() : isOut());

  function enter() {
    const { boxes, fates } = state;
    const path = search(boxes, fates.length, state.plan === "random" && rng.shuffle(boxes));
    Object.assign(state, { prisoner: fates.length, path, tries: 0 });
  }

  /** New boxes, with nobody in yet. */
  function shuffle() {
    const boxes = rng.shuffle([...Array(state.n).keys()]);
    Object.assign(state, { boxes, loops: loopsOf(boxes), lit: new Set(), fates: [] });
    enter();
  }

  function openBox() {
    if (isOut()) enter();
    const { boxes, lit, path, fates, prisoner } = state;
    lit.add(path[state.tries]);
    state.tries += 1;
    if (!isOut()) return;
    fates.push(boxes[path.at(-1)] === prisoner);
    if (!isOver()) return;
    state.isCount = true;
    state.prisons += 1;
    if (!fates.includes(false)) state.freed += 1;
  }

  function sendOne() {
    do openBox();
    while (!isOut());
  }

  /** Start over, with another seed, plan or number of prisoners. */
  function restart(changes) {
    if (changes?.n || changes?.plan) state.revealed = false; // a new question
    // isCount: the figure is about everyone so far, and not about one search.
    Object.assign(state, changes, { prisons: 0, freed: 0, queued: 0, isCount: false, isMany: false });
    state.rule = `${state.plan}/${state.n}`;
    rng = createRng(state.seed, "100-prisoners");
    shuffle();
  }

  restart();
  return {
    state,
    restart,
    isDone,

    /** Open a box. After a prisoner comes the next, and after the last, new boxes. */
    act() {
      Object.assign(state, { queued: 0, isCount: false, isMany: false });
      if (isOver()) return shuffle();
      openBox();
      state.unlocked = true;
    },

    /** A step of the run: part of the wait for a box or a prisoner, or a prison. */
    step() {
      steps += 1;
      if (state.queued) {
        shuffle();
        while (!isOver()) sendOne();
        state.queued -= 1;
        state.revealed ||= !state.queued;
      } else if (steps % ((state.isCount ? 1 : 2) * (RUN / state.n)) === 0) {
        state.isCount ? sendOne() : openBox();
      }
    },

    /** After a search: the others. After a prison: 1,000 more. */
    queue() {
      if (isOver()) Object.assign(state, { queued: RUN, isMany: true });
      state.isCount = true;
    },

    guess(value) {
      guesses[state.rule] = value;
    },
    currentGuess: () => guesses[state.rule],
    reveal() {
      state.revealed = true;
    },
  };
}
