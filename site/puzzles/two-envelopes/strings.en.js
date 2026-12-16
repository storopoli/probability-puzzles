// The words of this page that change in play.

import { formatNumber } from "../../strings.en.js";
import { lead, MOST } from "./sim.js";

const coins = (n) => (n > 1 ? `${n} coins` : "1 coin");
const rounds = (n) => (n > 1 ? `${formatNumber(n)} rounds` : "1 round");

/** A share in whole percent, and which way it goes. */
function percent(share, [more, less]) {
  const n = Math.round(100 * share);
  return [`${Math.abs(n)}%`, n < 0 ? less : more];
}

export const words = {
  offer: (state) => (state.rounds < 1000 ? "Play 1,000 rounds" : "Play 1,000 more"),
  playing: ({ goal }) => `Playing on to ${rounds(goal)}.`,

  /** How much more swapping wins, and over what. */
  tile(share, over = "") {
    const [amount, way] = percent(share, ["more", "less"]);
    return { words: amount, unit: way + over };
  },
  over: (n) => ` in ${rounds(n)}`,
  average: " on average",
  whose: ["yours", "the other"],

  /** What the envelopes hold, or what the rounds have come to. */
  status(state) {
    if (state.hand) {
      const [mine, other] = state.hand;
      if (!state.move) return `You hold ${coins(mine)}. Keep or swap?`;
      return state.move === "swap"
        ? `You swapped ${coins(mine)} for the ${other} in the other envelope.`
        : `You kept ${coins(mine)} and left ${other} in the other envelope.`;
    }
    if (!state.rounds) return "Both envelopes are shut. Open one.";
    const rule = state.limit < MOST ? `swapping at ${state.limit} or less` : "always swapping";
    return `After ${rounds(state.rounds)}, ${rule} is ${percent(lead(state), ["ahead of", "behind"]).join(" ")} keeping.`;
  },
  gain: (n) => (n < 0 ? "−" : "+") + formatNumber(Math.abs(n)),
};
