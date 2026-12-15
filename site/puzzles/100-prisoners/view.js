// The figure: a box close up, all the boxes, and the same boxes as a bar for
// each loop. Pure functions from the game's state to markup, for the live page
// and for the build.

import { cellGrid, cellLabels, dotRow } from "../../lib/charts.js";
import { words } from "./strings.en.js";

const COLOURS = ["lemon", "teal", "violet", "tangerine"];

/** With no loops, a box stands for its prisoner once several have been in. */
const isByPrisoner = ({ plan, isCount }) => isCount && plan === "random";

/** The boxes lit so far, in groups by colour. Pink is for those who failed. */
function groupsOf(state) {
  const { plan, loops, lit, fates, path, tries } = state;
  if (isByPrisoner(state)) {
    const who = (fate) => [...fates.keys()].filter((i) => fates[i] === fate);
    return [["teal", who(true)], ["pink", who(false)]];
  }
  if (plan === "random") return [["lemon", path.slice(0, tries)]];
  return loops.map((loop, at) => [
    loop.some((i) => fates[i] === false) ? "pink" : COLOURS[at % 4],
    loop.filter((box) => lit.has(box)),
  ]);
}

/** All the boxes. Ten are large enough to show what is in them. */
export function grid(state) {
  const { n, plan, boxes, fates, path, tries, prisoner, isCount } = state;
  const isFew = n === 10;
  const across = isFew ? 5 : 10;
  const size = isFew
    ? { width: 72, height: 125, gap: 8, radius: 7, top: 25 }
    : { width: 36, height: 30, gap: 3, radius: 4 };
  const place = (i) => [i % across, Math.floor(i / across)];
  const tones = Array(n).fill("gap");
  for (const [tone, members] of groupsOf(state)) for (const i of members) tones[i] = tone;

  const layers = {};
  tones.forEach((tone, i) => (layers[tone] ??= []).push(place(i)));
  // A frame on the box to open next or, at random, on the last one opened.
  const framed = plan === "follow" || isCount ? (path[tries] ?? prisoner + 1) : path[tries - 1];
  layers.frame = framed >= 0 && fates.length < n ? [place(framed)] : [];
  const slip = (holds, i) =>
    tones[i] === "gap"
      ? ""
      : `<g transform="translate(${72 * (i % 5) + 36} ${i < 5 ? 87 : 212})"><use href="#paper"/><text y="34">${holds + 1}</text></g>`;
  return [
    `<svg class="boxes${isFew ? " few" : ""}" viewBox="0 0 360 300" aria-hidden="true">`,
    cellGrid({ ...size, layers }),
    cellLabels({ ...size, top: isFew ? -1 : 0, labels: tones.map((tone, i) => ({ place: place(i), text: i + 1, tone })) }),
    ...(isFew && !isByPrisoner(state) ? boxes.map(slip) : []),
    "</svg>",
  ].join("");
}

/** The last box opened and the number in it, or a face, between two numbers. */
export function closeUp(state) {
  const { plan, boxes, fates, path, tries, prisoner, isCount } = state;
  const [left, right] = Object.entries(words.sides(state)).map(([label, n]) => `<p>${label} <b>${n}</b></p>`);
  const box = path[Math.max(0, tries - 1)];
  const id = isCount ? (fates.includes(false) ? "sad" : "glad") : tries ? "open" : "shut";
  const numbers = `${tries ? `<text class="popup" y="-13">${boxes[box] + 1}</text>` : ""}<text y="25">${tries || plan === "follow" ? box + 1 : "?"}</text>`;
  // The number of the try makes the markup new, so the slip pops up again.
  return `${left}<svg class="crate" data-try="${prisoner}/${tries}" viewBox="-36 -36 72 72" aria-hidden="true"><use href="#${id}"/>${isCount ? "" : numbers}</svg>${right}`;
}

/** A bar for each group, against the tries or the whole prison. */
function bars(state) {
  const { n } = state;
  const isAll = isByPrisoner(state);
  const groups = groupsOf(state);
  const pitch = Math.min(28, Math.floor(144 / groups.length));
  const x = (count) => 40 + (300 / n) * count;
  const mark = x(isAll ? n : n / 2);
  const bar = ([tone, { length }], row) =>
    length
      ? `<path class="${tone}" d="M40 ${row * pitch + 2}H${x(length)}v${Math.ceil(0.8 * pitch)}H40Z"/><text x="20" y="${row * pitch + Math.round(0.4 * pitch) + 7}">${length}</text>`
      : "";
  return `<svg class="loops" viewBox="0 0 360 168" aria-hidden="true">${groups.map(bar).join("")}<path class="limit" d="M${mark} 0V148"/><text x="${mark}" y="164">${words.mark(n, isAll)}</text></svg>`;
}

/** Under the boxes: the bars or, after a long run, a bulb for every prison. */
export function panel(state) {
  const { prisons, freed, queued, isMany, unlocked } = state;
  if (!unlocked) return "";
  if (!isMany) return `<p>${words.bars(state)}</p>${bars(state)}`;
  const field = { hits: freed, trials: prisons, tone: "lemon", marks: [1 / 3, 2 / 3], room: prisons + queued };
  return dotRow(words.tally(state), field);
}
