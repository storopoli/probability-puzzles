// The words of this page that change as it is played.

import { formatNumber } from "../../strings.en.js";
import { exact, findMatches, pairCount, rounded } from "./sim.js";

const count = (n, noun) => `${formatNumber(n)} ${noun}${n === 1 ? "" : "s"}`;
const pairsAmong = (n) => count(pairCount(n), "pair");

/** A day in words, from 2018: 365 days, of which the first is a Monday. */
const inDate = (locale, options) => {
  const format = new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
  return (day) => format.format(Date.UTC(2018, 0, day + 1));
};
const weekday = inDate("en", { weekday: "long" });
const ordinals = new Intl.PluralRules("en", { type: "ordinal" });
const ENDINGS = { one: "st", two: "nd", few: "rd", other: "th" };

/** The words of each rule, by its number of days. */
const RULES = {
  365: {
    born: inDate("en-GB", { day: "numeric", month: "long" }),
    shared: "birthday",
  },
  30: {
    born: (day) => `the ${day + 1}${ENDINGS[ordinals.select(day + 1)]}`,
    shared: "day",
  },
  7: {
    born: (day) => `a ${weekday(day)}`,
    shared: "weekday",
  },
};

/** A chance in per cent, and how it compares with the toss of a coin. */
function chance(p) {
  if (p >= 0.9995) return "more than 99.9%, all but certain";
  const isClose = Math.abs(p - 0.5) < 0.05;
  return `${(rounded(p).num / 10).toFixed(1)}% when rounded, ${isClose ? "a little " : ""}${p > 0.5 ? "better" : "worse"} than even`;
}

export const words = {
  offer: "Fill the room",
  offerMany: "Fill 1,000 rooms",
  playing: "Filling 1,000 rooms.",

  /** Who came in last, or how the room ended. */
  status({ room, n, days, isAutomatic }) {
    if (!room.length) return "The room is empty. Add a person, or fill it.";
    const born = (person) => `born on ${RULES[days].born(room[person])}`;
    const both = ([a, b]) => `People ${a + 1} and ${b + 1} were both ${born(a)}`;
    const pairs = pairsAmong(room.length);
    const matches = findMatches(room);
    if (room.length === n) {
      const opening = isAutomatic ? "Here is the last room." : "The room is full.";
      return `${opening} ${matches.length ? both(matches[0]) : `No match in ${pairs}`}.`;
    }
    const last = room.length - 1;
    const newest = matches.find(([, later]) => later === last);
    if (newest) return `${both(newest)}: a match in ${pairs}.`;
    const found = matches.length ? `Matches so far: ${matches.length}` : `No match in ${pairs}`;
    return `Person ${last + 1} was ${born(last)}. ${last ? found : "One person makes no pair"}.`;
  },

  people: (n) => (n === 1 ? "person" : "people"),
  pairs: (n) => (n === 1 ? "pair" : "pairs"),
  month: inDate("en", { month: "short" }),
  /** What is written in a cell that is large enough. */
  cell: (day, days) => (days === 7 ? weekday(day).slice(0, 3) : day + 1),

  roomsToGo: (n) =>
    `Fill ${n === 1 ? "one more room" : `${n} rooms`}, then let the page fill 1,000.`,
  tally: ({ rooms, matched, n, days }) =>
    rooms
      ? `Of ${count(rooms, "room")} of ${n} people, ${formatNumber(matched)} had a shared ${RULES[days].shared}.`
      : "No full rooms yet.",

  /** The end of the answer, for the room on show. */
  result({ n, days }) {
    const p = exact(n, days);
    const share = p === 1 ? "a match is certain" : `the chance of a match is ${chance(p)}`;
    return `${n} people make ${pairsAmong(n)}, and ${share}.`;
  },
};
