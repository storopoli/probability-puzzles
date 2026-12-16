// The words of this page that change as it is played.

import { formatNumber } from "../../strings.en.js";
import { N, rankSoFar } from "./sim.js";

const ordinal = (n) => `${n}${(n < 11 || n > 13) && ["st", "nd", "rd"][(n % 10) - 1] || "th"}`;
const best = (rank) => (rank > 1 ? `${ordinal(rank)} best` : "best");

export const words = {
  act({ seen, hired, isPlan }) {
    if (hired !== null) return isPlan ? "Play by hand" : "Play again";
    if (!seen) return "Turn the first card";
    return seen < N ? "Next" : "Pass";
  },
  offer: ({ plans }) => (plans.some(Boolean) ? "Play 1,000 more" : "Play 1,000 games"),
  playing: "The plan plays 1,000 games.",

  /** Who is on the last card, or how the game ended. */
  status({ order, seen, hired, isPlan, pass }) {
    if (hired !== null) {
      const top = order.indexOf(1);
      const who = isPlan ? "Last game: the plan" : "You";
      if (hired === top) return `${who} hired the best of all ${N}!`;
      if (isPlan && hired < 0) return `Last game: nobody hired. The best was one of the first ${pass}.`;
      const whom = hired < 0 ? "nobody" : `the ${best(order[hired])}`;
      return `${who} hired ${whom}. The best ${isPlan ? "came later" : `was candidate ${top + 1}`}.`;
    }
    if (!seen) return `${N} candidates, in the order they come.`;
    if (seen === 1) return "Candidate 1 is the best so far, as the first always is.";
    const rank = rankSoFar(order, seen - 1);
    const next = seen < N ? `${N - seen} to come.` : "Pass, and you hire nobody.";
    return `Candidate ${seen} is the ${best(rank)} so far${rank > 1 ? "." : "!"} ${next}`;
  },

  rank: (rank) => (rank > 1 ? ordinal(rank) : "best"),
  so: ["so far", "of all"],
  kinds: ["The best", "Another", "Nobody"],
  yours: "Hired in your games",
  plans(...counts) {
    const [games, top, other, nobody] = counts.map(formatNumber);
    return `Hired in ${games} games by the plan: the best ${top}, another ${other}, nobody ${nobody}.`;
  },
  percent: (share) => `≈ ${Math.round(100 * share)}%`,
};
