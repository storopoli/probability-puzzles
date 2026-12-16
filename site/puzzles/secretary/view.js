// The figure: a card for every candidate, and a bulb for every game. Pure
// functions from the state to markup, for the page and the build.

import { dotField, dotRow } from "../../lib/charts.js";
import { N, rankSoFar } from "./sim.js";
import { words } from "./strings.en.js";

export const total = (tally) => tally.reduce((sum, n) => sum + n);

/** The cards in the order they come. At the end they show the true ranks. */
export function cards({ order, seen, hired }, isPlaying) {
  const isEnd = hired !== null && !isPlaying;
  const last = !isEnd ? seen - 1 : hired < 0 ? N - 1 : hired;
  const card = (_, i) => {
    const place = `<g transform="translate(${72 * (i % 5) + 36} ${62 * Math.floor(i / 5) + 31})"`;
    if (!isEnd && i >= seen) return `${place} class="back"><use href="#card"/><text y="8">${i + 1}</text></g>`;
    const rank = isEnd ? order[i] : rankSoFar(order, i);
    const isTop = rank === 1 && (isEnd || i === last);
    const isLate = isEnd && i > last;
    const look = isTop ? "top" : isLate ? "late" : "face";
    const text = `<text y="3">${words.rank(rank)}</text><text class="so" y="20">${isEnd ? "of all" : "so far"}</text>`;
    const marks = `${isTop ? '<use href="#top"/>' : ""}${isEnd && i === hired ? '<use href="#tick"/>' : ""}`;
    return `${place} class="${look}${i === last && hired !== -1 ? " framed" : ""}"><g${i >= last ? ' class="popup"' : ""}><use href="#card"/>${text}${marks}</g></g>`;
  };
  return `<svg class="cards" viewBox="0 0 360 248" aria-hidden="true">${Array.from({ length: N }, card).join("")}</svg>`;
}

/** Your games in three rows, or the plan's in one field. */
export function panel({ yours, plans, queued, isPlan, unlocked }) {
  const games = total(plans);
  if (isPlan && games) {
    const field = { hits: plans[0], also: plans[1], trials: games, tone: "lemon", marks: [1 / 5, 2 / 5], room: games + queued };
    return dotRow(words.plans(games, ...plans), field);
  }
  if (!unlocked) return "";
  const row = (n, i) => `<p>${words.kinds[i]} <b>${n}</b></p>${dotField({ hits: i ? 0 : n, also: i % 2 && n, trials: n, tone: "lemon", marks: [], room: 1 })}`;
  return `<p>${words.yours}</p><div class="score">${yours.map(row).join("")}</div>`;
}
