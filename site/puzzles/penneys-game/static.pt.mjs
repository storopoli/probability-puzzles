// The words in the loop of patterns, which only the build draws, in Portuguese.

export const drawn = {
  /** C is cara, for heads, and K is coroa, for tails. */
  name: (pattern) => pattern.replaceAll("H", "C").replaceAll("T", "K"),
  loses: (pattern, reply, num, den) => `${pattern} perde para ${reply} ${num} vezes em ${den}`,
};
