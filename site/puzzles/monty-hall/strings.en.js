// The words of this page that change as it is played.

import { formatNumber } from "../../strings.en.js";

const times = (n) => (n === 1 ? "once" : `${formatNumber(n)} times`);

export const words = {
  playing: "Playing 1,000 rounds.",
  offer: "Play 1,000 more",

  /** What just happened at the doors, and what to do next. */
  prompt(round) {
    if (!round) return "Pick a door.";
    if (round.isAutomatic) {
      return "Here is the last round played. Pick a door to play again.";
    }
    const { pick, closed, opened, strategy, final, outcome } = round;
    const shown = `The host opens door ${opened[0] + 1}`;
    if (!outcome) {
      return `${shown}: a goat. Stay with door ${pick + 1} or switch to door ${closed + 1}?`;
    }
    if (outcome === "void") {
      return `${shown}: the car. This round is void. Pick a door to play again.`;
    }
    const move = strategy === "switch" ? "switched to" : "stayed with";
    const prize = outcome === "won" ? "won the car" : "got a goat";
    return `You ${move} door ${final + 1} and ${prize}. Pick a door to play again.`;
  },

  roundsToGo: (n) =>
    n === 1
      ? "Play one more round, then 1,000 more can be played for you."
      : `Play ${n} rounds, then 1,000 more can be played for you.`,

  /** The readout: one sentence above each row of dots. */
  tally: (name, { won, played }) =>
    played
      ? `${name} ${times(played)}, won ${formatNumber(won)}.`
      : `${name}: no rounds yet.`,
  voided: (n) =>
    n ? `The host showed the car ${times(n)}.` : "The host has not shown the car.",

  door: (door, content, isYours) =>
    `Door ${door + 1}, ${content ? `open: ${content}` : "closed"}${isYours ? ", yours" : ""}`,
};
