// The two envelopes: how Bob fills them, and what swapping wins.

/** What you can hold. The other envelope never has double the last. */
export const AMOUNTS = [1, 2, 4, 8, 16, 32, 64];
export const MOST = 64;

/** A round: the coins in your envelope, and those in the other. */
export function deal(rng) {
  const small = AMOUNTS[rng.int(6)];
  return rng.int(2) ? [2 * small, small] : [small, 2 * small];
}

/** What you win by swapping at `limit` coins or less. */
export const swapped = ({ kept, gains, limit }) =>
  gains.reduce((sum, gain, i) => sum + (AMOUNTS[i] > limit ? 0 : gain), kept);

/** How much more that is than by keeping, as a share. */
export const lead = (state) => swapped(state) / state.kept - 1;

/** The same on average, by the formula the derivation ends with. */
export const exact = (limit) => (limit < MOST ? limit / 189 : 0);
