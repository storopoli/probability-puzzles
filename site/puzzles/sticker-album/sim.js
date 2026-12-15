// The coupon collector's problem: how long an album takes, worked out.

const choose = (n, k) => (k ? (choose(n - 1, k - 1) * n) / k : 1);

/**
 * The packets still to buy, on average, by the number of slots already full:
 * the recursion that the derivation ends with. An album has `n` slots and a
 * packet has `size` different stickers, all equally likely.
 */
export function waits(n, size) {
  const wait = Array(n + 1).fill(0);
  for (let k = n - 1; k >= 0; k -= 1) {
    const chance = (j) => (choose(n - k, j) * choose(k, size - j)) / choose(n, size);
    let packets = 1;
    for (let j = 1; j <= Math.min(size, n - k); j += 1) packets += chance(j) * wait[k + j];
    wait[k] = packets / (1 - chance(0));
  }
  return wait;
}

/** The packets an empty album takes, on average. */
export const exact = (n, size) => waits(n, size)[0];
