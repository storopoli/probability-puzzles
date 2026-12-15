// The words of this page that change as it is played.

import { formatNumber } from "../../strings.en.js";
import { exact, findMatches, pairCount } from "./sim.js";

const noun = (n, one, many = `${one}s`) => (n === 1 ? one : many);
const count = (n, one) => `${formatNumber(n)} ${noun(n, one)}`;
const pairsAmong = (n) => count(pairCount(n), "pair");

/** A day in words, from 2018: 365 days, of which the first is a Monday. */
const inDate = (locale, options) => {
  const format = new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
  return (day) => format.format(Date.UTC(2018, 0, day + 1));
};
const weekday = inDate("en", { weekday: "long" });

/** How a birthday is said under each rule, by its number of days. */
const BORN = {
  365: inDate("en-GB", { day: "numeric", month: "long" }),
  30: (day) => `day ${day + 1}`,
  7: (day) => `a ${weekday(day)}`,
};

export const words = {
  offer: "Fill the room",
  offerMany: "Fill 1,000 rooms",
  playing: "Filling 1,000 rooms.",

  /** Who came in last, or how the room ended. */
  status({ room, n, days, isAutomatic }) {
    if (!room.length) return "An empty room. Let people in.";
    const born = (person) => `born on ${BORN[days](room[person])}`;
    const both = ([a, b]) => `People ${a + 1} and ${b + 1} were both ${born(a)}.`;
    const matches = findMatches(room);
    if (room.length === n) {
      const opening = isAutomatic ? "Here is the last room." : "The room is full.";
      return `${opening} ${matches.length ? both(matches[0]) : `No match in ${pairsAmong(n)}.`}`;
    }
    const last = room.length - 1;
    const newest = matches.find(([, later]) => later === last);
    return newest ? `A match! ${both(newest)}` : `Person ${last + 1} was ${born(last)}.`;
  },

  people: (n) => noun(n, "person", "people"),
  pairs: (n) => noun(n, "pair"),
  month: inDate("en", { month: "short" }),
  /** What is written in a cell that is large enough. */
  cell: (day, days) => (days === 7 ? weekday(day).slice(0, 3) : day + 1),

  roomsToGo: (n) =>
    `${n === 1 ? "One more room" : `${n} more rooms`}, then the page can fill 1,000.`,
  tally: ({ rooms, matched }) =>
    `${count(rooms, "room")} filled, ${formatNumber(matched)} with a match.`,

  /** The end of the answer, for the room on show. */
  result({ n, days }) {
    const p = exact(n, days);
    const percent = p < 0.9995 ? `about ${(p * 100).toFixed(1)}%` : "more than 99.9%";
    const chance = p === 1 ? "A match is certain" : `The chance of a match is ${percent}`;
    return `${n} people make ${pairsAmong(n)}. ${chance}.`;
  },
};
