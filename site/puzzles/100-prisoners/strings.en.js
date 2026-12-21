// The words of this page that change as it is played.

import { formatNumber } from "../../strings.en.js";

const failed = (fates) => fates.filter((isFound) => !isFound).length;

export const words = {
  act({ n, plan, fates, path, tries, prisoner }) {
    if (fates.length === n) return "Shuffle the boxes";
    return plan === "random" ? "Open a random box" : `Open box ${(path[tries] ?? prisoner + 1) + 1}`;
  },
  offer({ n, plan, fates, prisoner }) {
    if (fates.length === n) return "Run 1,000 more prisons";
    if (fates.length > prisoner) return "Send in all the others";
    return plan === "random" ? "Open the boxes for me" : "Follow the numbers for me";
  },
  playing: ({ queued, isCount }) =>
    queued ? "Running 1,000 prisons." : isCount ? "The others go in, one by one." : "Opening box after box.",

  /** What was in the last box, or how the prison ended. */
  status({ n, plan, boxes, fates, path, tries, prisoner, isCount, isMany }) {
    const missed = failed(fates);
    const who = prisoner + 1;
    if (isCount) {
      if (fates.length < n) return `${fates.length} of the ${n} have been in.`;
      if (isMany) return `The last prison: ${missed ? `${missed} of the ${n} failed` : `all ${n} went free`}.`;
      if (!missed) return `All ${n} found their number. They go free!`;
      if (plan === "random") return `${missed} of the ${n} failed. Nobody goes free.`;
      return `One loop has ${missed} boxes. All ${missed} prisoners on it failed.`;
    }
    if (!tries) return `Prisoner ${who} looks for number ${who}.`;
    const holds = boxes[path[tries - 1]] + 1;
    const found = `Box ${path[tries - 1] + 1} holds ${holds}`;
    if (holds === who) return `${found}! Prisoner ${who} needed ${tries} of ${n / 2} tries.`;
    if (tries === n / 2) return `${found}. That was the last try. Prisoner ${who} failed.`;
    return plan === "random" ? `${found}, not ${who}.` : `${found}. So box ${holds} is next.`;
  },

  /** Beside the box: the numbers of this search, or of everyone. */
  sides: ({ n, fates, tries, prisoner, isCount }) =>
    isCount
      ? { "Found it": fates.length - failed(fates), Failed: failed(fates) }
      : { Prisoner: prisoner + 1, "Tries left": n / 2 - tries },

  bars: ({ plan, isCount }) =>
    plan === "follow" ? "The same boxes, loop by loop" : isCount ? "Each square is now a prisoner" : "No loops now, only luck",
  mark: (n, isAll) => (isAll ? `all ${n}` : `${n / 2} tries`),
  tally: ({ prisons, freed }) => `${formatNumber(prisons)} prisons, ${formatNumber(freed)} went free.`,
  percent: (share) => (share ? `≈ ${Math.round(100 * share) || Math.max(100 * share, 0.1).toFixed(1)}%` : "never"),
  zero: "or nearly",
};
