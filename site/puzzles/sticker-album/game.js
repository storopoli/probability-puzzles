// The run a reader plays: a state, and the moves that change it. A seed
// always opens the same packets, whoever opens them.

import { createRng } from "../../lib/rng.js";
import { exact } from "./sim.js";

const AUTO_ALBUMS = 1000;
export const STEPS = 1000; // an average album takes this many under every rule
// The guesses on offer, by slots and stickers in a packet. The first would do
// if there were no duplicates.
export const TICKETS = {
  "980/7": [140, 300, 1000],
  "980/1": [980, 2000, 7000],
  "50/7": [8, 15, 30],
  "50/1": [50, 100, 250],
};

export function createGame(seed, n = 980, size = 7) {
  const guesses = {}; // a guess belongs to the rules it was made for
  const state = { seed, n, size, unlocked: false, revealed: false };
  let rng;
  let due; // packets, with the fraction left over

  const emptyAlbum = () =>
    Object.assign(state, { packets: 0, packet: [], fresh: [], album: new Set(), reached: [] });

  /** Start the run over, with another seed, album or packet. */
  function restart(changes) {
    if (changes?.n || changes?.size) state.revealed = false; // a new question
    Object.assign(state, changes, { albums: [], queued: 0 });
    state.rule = `${state.n}/${state.size}`;
    state.average = exact(state.n, state.size);
    emptyAlbum();
    due = 0;
    rng = createRng(state.seed, "sticker-album");
  }

  const isFull = () => state.album.size === state.n;

  /** One packet. After a full album, it is the first of the next. */
  function openPacket() {
    if (isFull()) emptyAlbum();
    const { album, reached } = state;
    const packet = [];
    while (packet.length < state.size) {
      const sticker = rng.int(state.n);
      if (!packet.includes(sticker)) packet.push(sticker);
    }
    state.packets += 1;
    state.packet = packet;
    state.fresh = packet.filter((sticker) => !album.has(sticker));
    for (const sticker of state.fresh) {
      album.add(sticker);
      reached.push(state.packets); // when each slot was filled
    }
    state.unlocked = true;
    if (!isFull()) return;
    state.albums.push(state.packets);
    state.half = reached[state.n / 2 - 1];
    state.tail = state.packets - reached[state.n - 11]; // from 10 slots to none
    state.revealed = true;
  }

  restart();
  return {
    state,
    restart,
    isFull,
    openPacket,

    /** A step of the run: a piece of this album, or one of the 1,000. */
    step() {
      if (state.queued) {
        do openPacket();
        while (!isFull());
        state.queued -= 1;
        return;
      }
      for (due += state.average / STEPS; due >= 1 && !isFull(); due -= 1) openPacket();
    },
    isDone: () => isFull() && !state.queued,
    queueAlbums() {
      state.queued = AUTO_ALBUMS;
    },

    guess(value) {
      guesses[state.rule] = value;
    },
    currentGuess: () => guesses[state.rule],
    reveal() {
      state.revealed = state.unlocked = true;
    },
  };
}
