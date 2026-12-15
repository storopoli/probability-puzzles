// The words of this page that change as it is played.

import { formatNumber } from "../../strings.en.js";

const count = (n, noun) => `${formatNumber(n)} ${noun}${n === 1 ? "" : "s"}`;
const flips = (n) => count(n, "flip");

export const words = {
  offer: "Play to the end for me",
  offerCrowd: "Send in 200 gamblers",

  playing: ({ queued, coins }) =>
    queued ? `200 gamblers, with ${coins} coins each.` : "Flipping until one side has nothing.",

  /** How the last flip fell, or how it all ended. */
  status({ path, flips: n, isByHand, crowd, games, broke }) {
    if (crowd.length) return `Every thin line is a gambler. ${broke} of the ${games} went broke.`;
    const coins = path[n];
    if (!n) return `You have ${coins} coins. Flip the coin.`;
    if (!coins) return `You are broke after ${flips(n)}. Flip to play again.`;
    if (n === path.length - 1) return `The house is broke after ${flips(n)}! Flip to play again.`;
    if (!isByHand) return `You have ${count(coins, "coin")} after ${flips(n)}.`;
    return coins > path[n - 1] ? "Heads. You win a coin." : "Tails. The house wins a coin.";
  },

  yours: "yours",
  theirs: "the house’s",
  wentBroke: "went broke",
  wonAll: "won it all",
  flips,
  percent: (share) => `≈ ${Math.round(100 * share)}%`,
};
