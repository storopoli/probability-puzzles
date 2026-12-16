// The words of this page that change in play.

import { formatNumber } from "../../strings.en.js";
import { exact } from "./sim.js";

const tenth = (x) => formatNumber(Number(x.toFixed(1)));

export const words = {
  tenth,
  act: ({ shown, caught }) => (shown === caught ? "Raid again" : "Capture a tank"),
  offer: ({ raids }) => (raids < 1000 ? "Raid 1,000 times" : "Raid 1,000 more times"),
  playing: ({ goal }) => `Raiding on to ${formatNumber(goal)} raids.`,

  /** The last number and what it tells, or what the raids have come to. */
  status({ tanks, shown, caught, raids, sum }) {
    if (!shown) {
      if (!raids) return "No numbers yet. Capture a tank.";
      return `Raids so far: ${formatNumber(raids)}. On average, the best rule guesses ${tenth(exact(sum / raids, caught))} tanks.`;
    }
    const number = `Number ${tanks[shown - 1]}`;
    if (shown === 1) return `${number}. The army has at least that many tanks.`;
    const largest = Math.max(...tanks.slice(0, shown));
    return `${number}${largest > tanks[shown - 1] ? `. The largest is ${largest}` : " is the largest"}, so the best guess is ${Math.round(exact(largest, shown))} tanks.`;
  },

  /** What a rule guesses, in this raid or on average. */
  guess: (guess, isAverage) => (isAverage ? `${tenth(guess)} on average` : Math.round(guess)),
  unit: (raids) => (raids > 1 ? "tanks on average" : "tanks, in one raid"),
};
