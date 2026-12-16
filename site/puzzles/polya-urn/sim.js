// How an urn fills up, and the exact answers.

import { nearestFraction } from "../../lib/stats.js";
import { words } from "./strings.en.js";

const FULL = 100;
export const GOAL = 75; // pink balls

/**
 * Fill an urn from `start` balls of each colour: every new ball has the colour
 * of the ball drawn, `from`, which is any so far or one of the first.
 * `path` counts the pink balls after every draw.
 */
export function fillUrn(rng, start, pool) {
  const balls = Array.from({ length: 2 * start }, (_, i) => ({ isPink: i % 2 === 0 }));
  const path = [start];
  while (balls.length < FULL) {
    const from = rng.int(pool === "all" ? balls.length : 2 * start);
    const { isPink } = balls[from];
    balls.push({ isPink, from });
    path.push(path.at(-1) + isPink);
  }
  return { balls, path };
}

/**
 * The formula of the derivation: the chance of k pink draws out of n,
 * for every k, from `a` pink balls and `b` yellow ones. `added` is 0 when the
 * new balls are never drawn.
 */
export function exact(n, a, b, added = 1) {
  let p = 1;
  for (let i = 0; i < n; i += 1) p *= (b + i * added) / (a + b + i * added);
  const chances = [p];
  for (let k = 0; k < n; k += 1) {
    p *= ((n - k) * (a + k * added)) / ((k + 1) * (b + (n - k - 1) * added));
    chances.push(p);
  }
  return chances;
}

/** The chance of reaching the goal. */
export function answer(start, pool) {
  const chances = exact(FULL - 2 * start, start, start, Number(pool === "all"));
  const p = chances.slice(GOAL - start).reduce((sum, chance) => sum + chance);
  return p < 1e-6 ? { num: 1, unit: words.millions(Math.round(1e-6 / p)) } : nearestFraction(p, 250);
}
