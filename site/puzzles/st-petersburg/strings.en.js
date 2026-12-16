// The words of this page that change as it is played.

import { formatNumber } from "../../strings.en.js";
import { MILLION, prize } from "./sim.js";

const tenth = (x) => formatNumber(Number(x.toFixed(1)));

export const words = {
  tenth,
  guessed: (guess) => `your guess: ${formatNumber(guess)}`,
  exactly: (mean) => `exact: ${mean}`,
  biggest: (tails, isAll) => `${isAll ? "all the bank has" : "the biggest prize"}, after ${tails} tails in a row`,

  coins: "coins",
  average: "coins on average",
  noLimit: { words: "No limit", unit: "to the average" },
  offer: ({ me: { games } }) =>
    games < 1000 ? "Play 1,000 games" : games < MILLION ? "Play a million games" : "Send in 20 more players",
  playing: ({ crowd, goal }) =>
    crowd[0] ? "20 more players, with a million games each." : `Playing on to ${formatNumber(goal)} games.`,

  /** How the last flip fell, or what the games have come to. */
  status({ length, flips, isByHand, me, crowd, bank }, guess) {
    if (crowd[0]) {
      const [low, high] = [Math.min, Math.max].map((pick) => tenth(pick(...crowd.map(({ average }) => average))));
      return `Each thin line is a player. Their averages: ${low} to ${high} coins.`;
    }
    const pays = (flip) => `${formatNumber(prize(flip, bank))} coins`;
    if (isByHand) {
      if (!flips) return "Heads pays 2 coins. Flip the coin.";
      return flips < length
        ? `Tails! Heads now pays ${pays(flips + 1)}.`
        : `Heads! You win ${pays(flips)}. Flip to play again.`;
    }
    if (!guess) return `You won ${formatNumber(me.total)} coins in ${formatNumber(me.games)} games.`;
    const gain = me.total - guess * me.games;
    return `At ${formatNumber(guess)} coins a game, you would be ${formatNumber(Math.abs(gain))} coins ${gain < 0 ? "behind" : "ahead"}.`;
  },
};
