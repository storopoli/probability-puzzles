// Gambler's ruin: one game, and the exact answers. There are always 100 coins
// on the table, so the house has what you have not.

import { nearestFraction } from "../../lib/stats.js";

export const ALL = 100;

/**
 * The coins you have after every flip, until one side has them all. The coin
 * lands your way `percent` times in 100.
 */
export function playGame(rng, coins, percent) {
  const path = [coins];
  while (coins > 0 && coins < ALL) {
    coins += rng.int(100) < percent ? 1 : -1;
    path.push(coins);
  }
  return path;
}

/**
 * The formulas the derivation ends with: the chance that `a` coins are lost
 * before `b` are won, and the flips that takes on average. A flip is won with
 * probability `p`.
 */
export function exact(a, b, p) {
  if (p === 0.5) return { ruin: b / (a + b), flips: a * b };
  const r = (1 - p) / p;
  const win = (1 - r ** a) / (1 - r ** (a + b));
  return { ruin: 1 - win, flips: (a - (a + b) * win) / (1 - 2 * p) };
}

/** The chance of ruin as a fraction: in full for a fair coin, or in 100. */
export function answer(coins, percent) {
  const { ruin } = exact(coins, ALL - coins, percent / 100);
  return percent === 50 ? nearestFraction(ruin, 10) : { num: Math.round(100 * ruin), den: 100 };
}
