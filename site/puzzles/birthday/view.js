// The figure: the days as a calendar, the people as a circle with a line for
// every pair, and a dot for every room. Pure functions from the game's state
// to markup, used live by main.js and by the build for readers without
// JavaScript. Blue is a day one person holds, yellow a day that is shared.

import { cellGrid, cellLabels, dotField, isTally } from "../../lib/charts.js";
import { formatNumber } from "../../strings.en.js";
import { findMatches, pairCount, pairsOf } from "./sim.js";
import { words } from "./strings.en.js";

const MARKS = [1 / 4, 1 / 2, 3 / 4];
const AXIS =
  '<ul class="axis" aria-hidden="true"><li class="quarter">1 in 4</li><li class="half">1 in 2</li><li class="three-quarters">3 in 4</li></ul>';

const upTo = (n) => [...Array(n).keys()];

/** A year has a row for each month; fewer days are one page, a row a week. */
function layout(days) {
  if (days < 365) {
    const places = upTo(days).map((day) => [day % 7, Math.floor(day / 7)]);
    return { places, left: 1, width: 51, height: 38 };
  }
  const places = upTo(days).map((day) => {
    const date = new Date(Date.UTC(2018, 0, day + 1));
    return [date.getUTCDate() - 1, date.getUTCMonth()];
  });
  return { places, left: 27, width: 10.7, height: 16 };
}

function calendar({ room, n, days }, matches) {
  const { places, left, width, height } = layout(days);
  const shared = matches.map(([person]) => room[person]);
  const at = (chosen) => chosen.map((day) => places[day]);
  const size = { left, top: 1, width, height };
  const cells = cellGrid({
    ...size,
    layers: {
      blue: at(room),
      cell: places,
      // Whoever just came in, until the room is full.
      "frame blue": at(room.length < n ? room.slice(-1) : []),
      "frame yellow": at(shared),
    },
  });

  const months = () =>
    upTo(12)
      .map((row) => `<text class="ink" y="${row * height + 14}">${words.month(row * 31)}</text>`)
      .join("");
  const numbers = () =>
    cellLabels({
      ...size,
      labels: places.map((place, day) => ({
        place,
        text: words.cell(day, days),
        tone: shared.includes(day) ? "yellow" : room.includes(day) ? "blue" : "gap",
      })),
    });
  const rows = places.at(-1)[1] + 1;
  return `<svg class="calendar" viewBox="0 0 360 ${rows * height + 2}" aria-hidden="true">${cells}${days < 365 ? numbers() : months()}</svg>`;
}

function circle({ room, n }, matches) {
  const spot = (person) => {
    const angle = (2 * Math.PI * person) / n;
    return [120 + 110 * Math.sin(angle), 120 - 110 * Math.cos(angle)].map((x) => x.toFixed(1)).join(" ");
  };
  const path = (name, width, d) => `<path class="${name}" stroke-width="${width.toFixed(2)}" d="${d.join("")}"/>`;
  const lines = (name, width, pairs) =>
    path(name, width, pairs.map(([a, b]) => `M${spot(a)}L${spot(b)}`));
  const dots = (name, width, people) => path(name, width, people.map((person) => `M${spot(person)}h.01`));

  const people = upTo(room.length);
  const pairs = pairsOf(room.length);
  const size = Math.min(16, 520 / n);
  return [
    '<svg class="field" viewBox="0 0 240 240" stroke-linecap="round" aria-hidden="true">',
    lines("slot", Math.min(1.2, 14 / n), pairs),
    // The pairs that whoever just came in has brought, until the room is full.
    lines("ring", Math.min(1.2, 36 / n), room.length < n ? pairs.slice(pairCount(room.length - 1)) : []),
    lines("ring", 6, matches),
    lines("yellow", 3, matches),
    dots("slot", size / 3, upTo(n).slice(room.length)),
    dots("ring", size, people),
    dots("blue", 0.7 * size, people),
    dots("yellow", 0.7 * size, matches.flat()),
    "</svg>",
  ].join("");
}

/** The room as it stands, and how many people and pairs are in it. */
export function roomFigure(state) {
  const matches = findMatches(state.room);
  const people = state.room.length;
  const pairs = pairCount(people);
  return `${calendar(state, matches)}${circle(state, matches)}<div class="counts"><p><b>${people}</b> ${words.people(people)}</p><p><b>${formatNumber(pairs)}</b> ${words.pairs(pairs)}</p></div>`;
}

/** The readout and a dot for every room, filled when two people matched. */
export function tally(state) {
  const { rooms, matched } = state;
  const field = dotField({ hits: matched, trials: rooms, tone: "yellow", marks: MARKS });
  return `<p>${words.tally(state)}</p>${field}${isTally(rooms) ? "" : AXIS}`;
}
