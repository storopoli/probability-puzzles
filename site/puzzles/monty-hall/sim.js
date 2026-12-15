// Monty Hall: one round, and the exact answers. Doors count from 0 here and
// from 1 on the page.

/**
 * Deal a round and let the host open every door but two: the one picked and
 * one other. A host who knows never opens the car. A host who guesses leaves
 * a random door closed, and opening the car by accident makes the round void.
 *
 * Every round draws the same three numbers whatever the reader and the host
 * do, so a seed always hides the same cars.
 */
export function dealRound(rng, { host, pick, doors = 3 }) {
  const car = rng.int(doors);
  const randomPick = rng.int(doors);
  const spare = rng.int(doors - 1);
  pick ??= randomPick;
  const others = [...Array(doors).keys()].filter((door) => door !== pick);
  const closed = host === "knows" && car !== pick ? car : others[spare];
  const opened = others.filter((door) => door !== closed);
  return { car, pick, closed, opened, outcome: opened.includes(car) ? "void" : null };
}

/** End a round: "stay" with the door picked or "switch" to the other one. */
export function finishRound(round, strategy) {
  const final = strategy === "switch" ? round.closed : round.pick;
  return { ...round, strategy, final, outcome: final === round.car ? "won" : "lost" };
}

/**
 * The exact answers the derivation ends with: the chance that switching wins
 * a round that counts, and the share of rounds that are void.
 */
export function exact(host, doors = 3) {
  return host === "knows"
    ? { switch: { num: doors - 1, den: doors }, void: { num: 0, den: doors } }
    : { switch: { num: 1, den: 2 }, void: { num: doors - 2, den: doors } };
}
