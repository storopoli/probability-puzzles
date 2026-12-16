// The St. Petersburg game: one game, many games, and the exact answers.

import { words } from "./strings.en.js";

export const MILLION = 1e6;

/**
 * A coin to play with: each call is one game, and gives the flips until heads.
 * A draw is 29 flips, for speed: the bits of a number, under a 1 at their end.
 */
export function createCoin(rng) {
  let bits = 1;
  return () => {
    let tails = 0;
    for (;;) {
      const zeros = 31 - Math.clz32(bits & -bits);
      tails += zeros;
      bits >>= zeros;
      if (bits > 1) break;
      bits = 2 ** 29 | (rng.next() >>> 3);
    }
    bits >>= 1;
    return tails + 1;
  };
}

/** Heads on this flip pays 2, 4, 8… coins, or all that the bank has. */
export const prize = (flips, bank) => Math.min(2 ** flips, bank);

/** counts: how many games took so many flips. path: the average at every step. */
export const newPlayer = () => ({ games: 0, counts: Array(99).fill(0), path: [] });

/** The games after so many steps, a million after 1,000: every step adds 1.4%. */
export const gamesAt = (step) => Math.floor(10 ** (step * 0.006));

/** Play one more game, or all the games up to a number. */
export function play(player, bank, playGame, until = player.games + 1) {
  const { counts, path } = player;
  for (let i = player.games; i < until; i += 1) counts[playGame()] += 1;
  player.games = until;
  player.total = counts.reduce((sum, n, flips) => sum + n * prize(flips, bank));
  player.average = player.total / player.games;
  while (gamesAt(path.length) <= player.games) path.push(player.average);
}

/** The average prize, by the formula that the derivation ends with. */
export const exact = (bank) => Math.log2(bank) + 1;

/** The last ticket. */
export const answer = (bank) =>
  bank < Infinity ? { num: exact(bank), unit: words.average } : words.noLimit;
