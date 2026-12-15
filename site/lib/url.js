// The address of a run: ?seed=2847561093&host=guesses
//
// A puzzle lists the parameters it accepts:
//   { host: { values: ["knows", "guesses"], initial: "knows" },
//     size: { min: 2, max: 80, initial: 23 } }
// Anything else in the address is ignored, so every value that comes out of
// here is one the puzzle listed.

const SEED = { min: 0, max: 2 ** 32 - 1, initial: null };

function read(text, spec) {
  if (spec.values) return spec.values.includes(text) ? text : spec.initial;
  if (text === null || !/^-?\d+$/.test(text)) return spec.initial;
  return Math.min(spec.max, Math.max(spec.min, Number(text)));
}

/** The seed (null when absent or unreadable) and one value per parameter. */
export function readAddress(search, params) {
  const query = new URLSearchParams(search);
  const values = Object.fromEntries(
    Object.entries(params).map(([name, spec]) => [
      name,
      read(query.get(name), spec),
    ]),
  );
  return { seed: read(query.get("seed"), SEED), values };
}

/** The query string that brings back the same run. */
export function writeAddress(seed, values) {
  return `?${new URLSearchParams({ seed, ...values })}`;
}

/** The guess carried over from the landing page, if it is an option. */
export function readGuess(search, options) {
  const guess = new URLSearchParams(search).get("guess");
  return options.find((option) => option === guess);
}
