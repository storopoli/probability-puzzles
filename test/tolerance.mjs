// The tolerance policy for simulations: with a fixed seed, an estimate must
// be within 4 standard errors of the exact value, and the number of trials
// must make 4 standard errors less than half the distance to the nearest
// tempting wrong answer.

import { standardError } from "../site/lib/stats.js";

const LIMIT = 4;

export function agrees(estimate, p, n) {
  return Math.abs(estimate - p) <= LIMIT * standardError(p, n);
}

export function tellsApart(p, wrong, n) {
  return LIMIT * standardError(p, n) < Math.abs(p - wrong) / 2;
}
