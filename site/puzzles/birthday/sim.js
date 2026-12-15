// The birthday problem: who matches whom in a room, and the exact answer. A
// room is a list with each person's day, in the order they came in. People
// and days count from 0 here and from 1 on the page.

/** How many pairs `n` people make. */
export const pairCount = (n) => (n ? (n * (n - 1)) / 2 : 0);

/** Every pair of `n` people as [earlier, later], in the order they form. */
export const pairsOf = (n) =>
  Array.from({ length: n }, (_, later) =>
    Array.from({ length: later }, (_, earlier) => [earlier, later]),
  ).flat();

/** Every pair of people with the same day, the first match first. */
export const findMatches = (room) =>
  pairsOf(room.length).filter(([earlier, later]) => room[earlier] === room[later]);

/**
 * The exact answer the derivation ends with: the chance that at least two of
 * `n` people share one of `days` equally likely days.
 */
export function exact(n, days) {
  let allDiffer = 1;
  for (let k = 1; k < n; k += 1) allDiffer *= 1 - k / days;
  return 1 - allDiffer;
}

/** A chance in thousandths. Only a certain one is written as 1 in 1. */
export const rounded = (p) =>
  p === 1 ? { num: 1, den: 1 } : { num: Math.min(999, Math.round(p * 1000)), den: 1000 };
