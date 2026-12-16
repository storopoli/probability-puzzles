// The secretary problem: ranks, the plan, and the exact answer. Candidates
// count from 0 here and from 1 on the page. `order` lists their true ranks as
// they come, and 1 is the best.

export const N = 20;
export const BEST_PASS = 7;

/** How a candidate ranks among those who have come so far. */
export const rankSoFar = (order, i) => order.slice(0, i + 1).filter((rank) => rank <= order[i]).length;

/** The plan: pass over some, then hire the first who beats them all. Nobody is -1. */
export function follow(order, pass) {
  const mark = Math.min(...order.slice(0, pass)); // Infinity when none are passed
  return order.findIndex((rank, i) => i >= pass && rank < mark);
}

/** The formula the derivation ends with: the chance that the plan hires the best. */
export function exact(n, pass) {
  if (!pass) return 1 / n;
  let sum = 0;
  for (let k = pass; k < n; k += 1) sum += 1 / k;
  return (pass / n) * sum;
}

/** That chance in hundredths, or as 1 in 20. */
export const answer = (pass) =>
  pass ? { num: Math.round(100 * exact(N, pass)), den: 100 } : { num: 1, den: N };
