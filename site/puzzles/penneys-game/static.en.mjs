// The words in the loop of patterns, which only the build draws.

export const drawn = {
  name: (pattern) => pattern,
  loses: (pattern, reply, num, den) => `${pattern} loses to ${reply} ${num} times in ${den}`,
};
