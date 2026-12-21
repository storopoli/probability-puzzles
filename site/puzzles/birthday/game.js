// The run a reader plays: a state, and the moves that change it. One stream
// of people is cut into rooms of `n`, so a seed always fills the same rooms.

import { createRng } from "../../lib/rng.js";

export const HAND_ROOMS = 1; // filled by hand before 1,000 more are offered
const AUTO_ROOMS = 1000;
// By the number of days: the smallest room where a match is likelier than not.
export const EVEN_ROOMS = { 365: 23, 30: 7, 7: 4 };

export function createGame(seed, n = 23, days = 365) {
  const guesses = {}; // a guess belongs to the room it was made for
  const seen = {}; // an answer, by days
  const state = { seed, n, days, unlocked: false, revealed: false };
  // The room is 23 people until one is full. A link may begin with another.
  state.canResize = n !== 23 || days !== 365;
  let rng;

  /** Start the run over, with another seed, room size or number of days. */
  function restart(changes) {
    if (changes?.days) {
      seen[state.days] = state.revealed;
      state.revealed = seen[changes.days] ?? false; // new, unless answered
      state.n = EVEN_ROOMS[changes.days];
    }
    Object.assign(state, changes, { room: [], rooms: 0, matched: 0, queued: 0 });
    rng = createRng(state.seed, "birthday");
  }

  const isFull = () => state.room.length === state.n;
  const emptyRoom = () => {
    state.room = [];
  };

  /** One person comes in. After a full room, they are the first of the next. */
  function addPerson() {
    if (isFull()) emptyRoom();
    state.room.push(rng.int(state.days));
    state.isAutomatic = false;
    if (!isFull()) return;
    state.rooms += 1;
    state.canResize = true;
    if (new Set(state.room).size < state.n) state.matched += 1;
    if (state.rooms >= HAND_ROOMS) state.unlocked = true;
  }

  const room = () => `${state.n}/${state.days}`;

  restart();
  return {
    state,
    restart,
    isFull,
    addPerson,
    emptyRoom,

    /** Line up 1,000 rooms; the last of them brings the answer with it. */
    queueRooms() {
      state.queued = AUTO_ROOMS;
    },
    fillNext() {
      do addPerson();
      while (!isFull());
      state.isAutomatic = true;
      state.queued -= 1;
      if (state.queued === 0) state.revealed = true;
    },

    guess(value) {
      guesses[room()] = value;
    },
    currentGuess: () => guesses[room()],
    reveal() {
      state.revealed = state.unlocked = state.canResize = true;
    },
  };
}
