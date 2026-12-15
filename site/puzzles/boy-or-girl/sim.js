// The families a clue fits, and the exact answers. A child is a number: boys
// come before girls, and within each the days that the clue tells apart.

export const daysFor = (clue) => (clue === "tuesday" ? 7 : 1);

export const sexOf = (child, clue) => (child < daysFor(clue) ? "boy" : "girl");

/** Whether the clue is true. Monday is day 0, so a Tuesday boy is child 1. */
export function fits(clue, [older, younger]) {
  const meant = clue === "tuesday" ? 1 : 0;
  return older === meant || (clue !== "older" && younger === meant);
}

/** The formula the derivation ends with, (2 - p) / (4 - p), for p = 1 / rarity. */
export const exact = (rarity) => ({ num: 2 * rarity - 1, den: 4 * rarity - 1 });

/** How likely two boys are in a family that the clue fits. */
export const answer = (clue) => (clue === "older" ? { num: 1, den: 2 } : exact(daysFor(clue)));
