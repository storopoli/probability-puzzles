// The figure: the days as a calendar, the people as a circle with a line for
// every pair, and a bulb for every room. Pure functions from the game's state
// to markup, used live by main.js and by the build for readers without
// JavaScript. Pink is a day one person holds, lemon a day that is shared.

import { cellGrid, cellLabels, dotRow } from "../../lib/charts.js";
import { formatNumber } from "../../strings.en.js";
import { findMatches, pairCount, pairsOf } from "./sim.js";
import { words } from "./strings.en.js";

const MARKS = [1 / 4, 1 / 2, 3 / 4];
const MONTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const upTo = (n) => [...Array(n).keys()];
const round = (x) => Number(x.toFixed(1));

/** A year has a row for each month; fewer days are one page, a row a week. */
function layout(days) {
  if (days < 365) {
    const places = upTo(days).map((day) => [day % 7, Math.floor(day / 7)]);
    return { places, left: -1, width: 51.7, height: 42, gap: 5, radius: 9 };
  }
  const places = MONTHS.flatMap((length, row) => upTo(length).map((day) => [day, row]));
  return { places, left: 31, width: 10.6, height: 16, gap: 1.8, radius: 2.5 };
}

/** The days, with a pink light on each one held and a lemon one on a match. */
export function calendar({ room, n, days }) {
  const { places, ...size } = layout(days);
  const { height, gap } = size;
  const head = days < 365 ? 0 : 12; // a year has the days of the month on top
  size.top = head + 1.5 - gap / 2; // and room for the outline of a match
  const shared = findMatches(room).map(([person]) => room[person]);
  const isNews = room.length === n || shared.includes(room.at(-1));
  const at = (chosen) => chosen.map((day) => places[day]);
  const cells = cellGrid({
    ...size,
    layers: {
      gap: places,
      pink: at(room.slice(0, -1)),
      "pink new": at(room.slice(-1)),
      [`frame lemon${isNews ? " pop" : ""}`]: at(shared),
    },
  });

  const months = () =>
    MONTHS.map((_, row) => `<text y="${head + row * height + 13.5}">${words.month(row * 31)}</text>`).join("") +
    cellLabels({
      ...size,
      labels: [0, 4, 9, 14, 19, 24, 29].map((day) => ({ place: [day, -1], text: day + 1, tone: "day" })),
    });
  const toneOf = (day) => (shared.includes(day) ? "lemon" : room.includes(day) ? "pink" : "gap");
  const numbers = () =>
    cellLabels({
      ...size,
      labels: places.map((place, day) => ({ place, text: words.cell(day, days), tone: toneOf(day) })),
    });
  const rows = places.at(-1)[1] + 1;
  return `<svg class="calendar" viewBox="0 0 360 ${round(head + rows * height - gap + 3)}" aria-hidden="true">${cells}${days < 365 ? numbers() : months()}</svg>`;
}

function circle({ room, n }) {
  const spot = (person) => {
    const angle = (2 * Math.PI * person) / n;
    return [120 + 102 * Math.sin(angle), 130 - 102 * Math.cos(angle)].map(round).join(" ");
  };
  const path = (name, width, d) =>
    d.length ? `<path class="${name}" stroke-width="${round(width)}" d="${d.join("")}"/>` : "";
  const lines = (name, width, pairs) =>
    path(name, width, pairs.map(([a, b]) => `M${spot(a)}L${spot(b)}`));
  const dots = (name, width, people) => path(name, width, people.map((person) => `M${spot(person)}h.01`));

  const people = upTo(room.length);
  const pairs = pairsOf(room.length);
  const matches = findMatches(room);
  const size = Math.min(24, 560 / n);
  const thin = Math.min(1.2, 36 / n);
  const thick = Math.max(3.6, size / 3);
  return [
    '<svg class="field" viewBox="0 0 240 246" stroke-linecap="round" aria-hidden="true">',
    lines("pair", thin, pairs),
    // The pairs the last person brought, until the room is full.
    lines("slot", thin, room.length < n ? pairs.slice(pairCount(room.length - 1)) : []),
    lines("lemon rim", thick, matches),
    lines("lemon", 0.55 * thick, matches),
    dots("slot", size / 4, upTo(n).slice(room.length)),
    dots("pink rim", size, people),
    dots("pink", 0.8 * size, people),
    dots("lemon rim", size, matches.flat()),
    dots("lemon", 0.8 * size, matches.flat()),
    // A face and a hat, from page.html.
    ...people.map((i) => `<use href="#guest" transform="translate(${spot(i)})scale(${round(size / 17)})"/>`),
    "</svg>",
  ].join("");
}

/**
 * The people and their pairs. There is nothing to see before the first pair;
 * once the room can change its size, the circle stays and shows its places.
 */
export function circleOfPeople(state) {
  const people = state.room.length;
  if (people < 2 && !state.canResize) return "";
  const pairs = pairCount(people);
  const count = (n, noun) => `<p><b>${formatNumber(n)}</b> ${noun}</p>`;
  return `${circle(state)}<div class="counts">${count(people, words.people(people))}${count(pairs, words.pairs(pairs))}</div>`;
}

/**
 * A bulb for every room filled, lit when two people matched. The field has
 * room for the 1,000 rooms from the moment they are lined up.
 */
export function tally(state) {
  const { rooms, matched, queued = 0 } = state;
  const field = { hits: matched, trials: rooms, tone: "lemon", marks: MARKS, room: rooms + queued };
  return dotRow(words.tally(state), field);
}
