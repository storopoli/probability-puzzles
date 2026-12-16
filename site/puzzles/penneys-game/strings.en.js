// The words of this page that change as it is played.

import { formatNumber } from "../../strings.en.js";
import { exact, progress, winner } from "./sim.js";

const sides = { H: "Heads", T: "Tails" };
const wins = { you: "you win", bob: "Bob wins" };

export const words = {
  sides,
  wins,
  offer: ({ games }) => (games < 1000 ? "Play 1,000 games" : "Play 1,000 more"),
  playing: ({ goal }) => `Playing on to ${formatNumber(goal)} games.`,
  toGo: (fit) => (fit < 3 ? `${3 - fit} to go` : "wins!"),

  /** What was named, how the last flip fell, or who won. */
  status(state) {
    const { you, bob, first, flips, isRun } = state;
    if (you === bob) return `Bob has already named ${bob}. Tap one of your coins.`;
    if (!flips) {
      const named = first === "you" ? `You name ${you}. Bob answers ${bob}.` : `Bob names ${bob}. You answer ${you}.`;
      return `${named} Tap your coins to change them.`;
    }
    const who = winner(state);
    if (who) {
      return `${isRun ? "Last game: " : ""}${state[who]} came up after ${flips.length} flips, so ${wins[who]}${who === "you" ? "!" : "."}`;
    }
    const next = Object.keys(wins)
      .filter((one) => progress(flips, state[one]) === 2)
      .map((one) => `, and if ${sides[state[one][2]].toLowerCase()} is next, ${wins[one]}`);
    return `${sides[flips.at(-1)]}${next.join("") || ". Nobody is one flip away"}.`;
  },

  /** The score, and once the answer is out the exact chance of these two patterns. */
  tally({ won, you, bob, revealed }) {
    const { num, den } = exact(you, bob);
    const score = `Games won: you ${formatNumber(won.you)}, Bob ${formatNumber(won.bob)}.`;
    return revealed && you !== bob ? `${score} Exact: with ${you} against ${bob}, you win ${num} in ${den}.` : score;
  },
  best: "at best",
  percent: (share) => `≈ ${Math.round(100 * share)}%`,
};
