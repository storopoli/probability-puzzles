// Penney's game: who wins, Bob's best reply, and the exact answers. A pattern
// is three letters, such as "HHT" for heads, heads, tails, and so are the flips.

/** The reply that wins most often: the opposite of the second flip, then the first two. */
export const bestReply = (pattern) => (pattern[1] === "H" ? "T" : "H") + pattern.slice(0, 2);

/** How many of the last flips are the start of a pattern. At 3 it has come up. */
export const progress = (flips, pattern) => [3, 2, 1, 0].find((k) => flips.endsWith(pattern.slice(0, k)));

/** Whose pattern has come up, if any has. */
export const winner = (game) => ["you", "bob"].find((who) => game.flips.endsWith(game[who]));

/** Conway's leading number: how far the end of one pattern is the start of another. */
export const leading = (a, b) => [1, 2, 3].reduce((sum, k) => sum + (a.endsWith(b.slice(0, k)) && 2 ** (k - 1)), 0);

/** The formula the derivation ends with: the chance that pattern a comes before b. */
export function exact(a, b) {
  const num = leading(b, b) - leading(b, a);
  const den = num + leading(a, a) - leading(a, b);
  const shared = [7, 6, 5, 4, 3, 2, 1].find((k) => num % k === 0 && den % k === 0);
  return { num: num / shared, den: den / shared };
}

/** The last ticket, for whoever names first. */
export const answer = (first) => ({ num: first === "you" ? 1 : 2, den: 3, unit: "at best" });
