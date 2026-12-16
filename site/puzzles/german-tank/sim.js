// The German tank problem: an army, a raid on it, and three rules to guess by.

import { words } from "./strings.en.js";

export const ARMY = 74;
const TANKS = Array.from({ length: ARMY }, (_, i) => i + 1);

/** The numbers on the tanks of a raid, in order of capture. */
export const raid = (rng, caught) => rng.shuffle(TANKS).slice(0, caught);

/** The formula the derivation ends with: the largest of k numbers plus their average gap. */
export const exact = (m, k) => m + m / k - 1;

/**
 * The rule each ticket stands for. All three are straight lines in m, so the
 * guess from an average largest number is the average of the guesses.
 */
export const RULES = { 60: (m) => m, 74: exact, 120: (m) => 2 * m };
export const BEST = "74";

/** The last ticket. */
export const answer = { num: ARMY, get unit() { return words.tanks; } };
