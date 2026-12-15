// Statistics helpers.

/** Standard error of the share of successes in n trials of probability p. */
export function standardError(p, n) {
  return Math.sqrt((p * (1 - p)) / n);
}
