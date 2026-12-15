// Statistics helpers.

/** Standard error of the share of successes in n trials of probability p. */
export function standardError(p, n) {
  return Math.sqrt((p * (1 - p)) / n);
}

/**
 * The simplest fraction nearest to x, with a denominator up to `limit`:
 * 1,700 in 2,532 is about 2 in 3. The limit is low on purpose. A run of
 * 1,000 is only good to a few parts in a hundred, and tenths would claim more.
 */
export function nearestFraction(x, limit = 6) {
  let best = { num: Math.round(x), den: 1 };
  for (let den = 2; den <= limit; den += 1) {
    const num = Math.round(x * den);
    const isNearer = Math.abs(num / den - x) < Math.abs(best.num / best.den - x) - 1e-9;
    if (isNearer) best = { num, den };
  }
  return best;
}
