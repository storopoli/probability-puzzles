// The words of this page that change as it is played.

import { fits, sexOf } from "./sim.js";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "boy", or "Tuesday boy" when the days count. */
const describe = (child, clue) => (clue === "tuesday" ? `${DAYS[child % 7]} ` : "") + sexOf(child, clue);

export const words = {
  offer: "Meet 1,000 families",

  /** Who came last and what the clue says, or how a long run ended. */
  status({ clue, families, kept, both, queued, isMany }) {
    if (queued) return "Meeting 1,000 families.";
    if (isMany) return `The clue fits ${kept} of 1,000. In ${both} of those, both are boys.`;
    const last = families.at(-1);
    if (!last) return `${clue === "tuesday" ? "196" : "Four"} kinds of family, all equally likely.`;
    const [older, younger] = last.map((child) => describe(child, clue));
    return `Older: ${older}. Younger: ${younger}. ${fits(clue, last) ? "The clue fits." : "Ruled out."}`;
  },

  met: "Families",
  kept: "Clue fits",
  both: "Two boys",
  percent: (share) => `≈ ${Math.round(100 * share)}%`,
};
