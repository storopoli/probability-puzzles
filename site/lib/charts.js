// Chart helpers: pure functions from numbers to markup. The build runs them
// in Node for readers without JavaScript; the page runs the same code live.
// Colours come from the stylesheet through the class names.

import { strings } from "../strings.en.js";
import { nearestFraction } from "./stats.js";

const WIDTH = 360;
const ROW = 36; // the largest space a dot may take
const SLOTS = WIDTH / ROW;
const DOT_LIMIT = 1000;
const LABELS = 24; // the height of the line of labels under the marks

const round = (x) => Number(x.toFixed(2));

/** Whether a run is short enough to show as a tally of large dots. */
export const isTally = (trials) => trials <= SLOTS;

/** How many rows fit, so that dots fill the width and stay within `height`. */
function rowsFor(count, height) {
  const byHeight = Math.sqrt((count * height) / WIDTH);
  return Math.max(1, Math.floor(Math.min(byHeight, count / SLOTS)));
}

/**
 * One bulb per trial: the lit ones, successes, from the left, then the unlit.
 *
 * Up to ten trials are a tally with room for ten. From there on the dots
 * shrink to fill the width, so the place where the filled dots end is the
 * share of successes, to be read against the marks. Past a thousand trials
 * the field keeps a thousand dots and each stands for several.
 *
 * The sentence above a field says the same in words, so it is hidden from
 * screen readers. A column of dots is one dashed line: dashes of no length with round caps.
 *
 * @param {object} field
 * @param {number} field.hits successes
 * @param {number} field.trials trials
 * @param {string} field.tone the colour of a success: pink, lemon or fog
 * @param {number} [field.also] trials of a second kind, in plain fog after the lit ones
 * @param {number[]} field.marks shares to mark, between 0 and 1
 * @param {number} [field.room] the trials there will be when a run under way
 *   has ended. The field is that tall from the start, so the page below it
 *   keeps still while the run plays.
 */
export function dotField({ hits, also = 0, trials, tone, marks, room = trials }) {
  const isShort = isTally(room);
  const dots = Math.min(trials, DOT_LIMIT);
  const height = ROW * (isShort ? 1 : room < 100 ? 2 : 4);
  const dotsFor = (n) => (trials > dots ? Math.round((n / trials) * dots) : n);
  const filled = dotsFor(hits);
  const unlit = dotsFor(hits + also);
  const rows = isShort ? 1 : rowsFor(dots, height);
  const pitch = Math.min(ROW, WIDTH / Math.ceil(dots / rows));
  const size = 0.8 * pitch;
  const outline = 0.2 + 0.05 * pitch;

  // Dots `from` to `to` - 1, counted down the columns from the left.
  const columns = (from, to, spacing = pitch, perColumn = rows) => {
    let d = "";
    for (let i = from; i < to; ) {
      const column = Math.floor(i / perColumn);
      const end = Math.min(to, (column + 1) * perColumn);
      const y = (dot) => ((dot % perColumn) + 0.5) * spacing;
      // The line runs a little past the last dot, so rounding cannot lose it.
      d += `M${round((column + 0.5) * spacing)} ${round(y(i))}V${round(y(end - 1) + spacing / 4)}`;
      i = end;
    }
    return d;
  };
  const path = (name, width, d, spacing = pitch) =>
    d &&
    `<path class="${name}" d="${d}" fill="none" stroke-linecap="round" stroke-width="${round(width)}" stroke-dasharray="0.01 ${round(spacing - 0.01)}"/>`;

  // Under each mark, the share it stands for: "1 in 3".
  const label = (m) => {
    const { num, den } = nearestFraction(m);
    return `<text x="${round(m * WIDTH)}" y="${height + 17}" text-anchor="middle">${strings.ratio(num, den)}</text>`;
  };

  return [
    `<svg class="field" viewBox="0 0 ${WIDTH} ${height + (isShort ? 0 : LABELS)}" aria-hidden="true">`,
    isShort
      ? path("slot", 5, columns(trials, SLOTS))
      : `<path class="mark" d="${marks.map((m) => `M${round(m * WIDTH)} 0V${height}`).join("")}"/>${marks.map(label).join("")}`,
    path(`${tone} rim`, size, columns(0, filled)),
    path(tone, size - 2 * outline, columns(0, filled)),
    path("fog", size, columns(filled, unlit)),
    path("ring", size, columns(unlit, dots)),
    path("gap", size - 2 * outline, columns(unlit, dots)),
    "</svg>",
  ].join("");
}

/**
 * A grid of equal cells with soft corners, one for each equally likely case.
 * Each layer is drawn over the one before, as a single path.
 *
 * @param {object} grid
 * @param {Record<string, [number, number][]>} grid.layers the cells of each
 *   layer as [column, row], by class name, such as "gap" or "frame lemon"
 * @param {number} grid.width from one cell to the next
 * @param {number} grid.height
 * @param {number} grid.gap the space between two cells
 * @param {number} grid.radius of a corner
 * @param {number} [grid.left] where the grid starts
 * @param {number} [grid.top]
 */
export function cellGrid({ layers, width, height, gap, radius: r, left = 0, top = 0 }) {
  const [across, down] = [width, height].map((size) => round(size - gap - 2 * r));
  const shape = `h${across}q${r} 0 ${r} ${r}v${down}q0 ${r}-${r} ${r}h-${across}q-${r} 0-${r}-${r}v-${down}q0-${r} ${r}-${r}z`;
  const cell = ([column, row]) =>
    `M${round(left + column * width + gap / 2 + r)} ${round(top + row * height + gap / 2)}${shape}`;
  return Object.entries(layers)
    .filter(([, places]) => places.length)
    .map(([name, places]) => `<path class="${name}" d="${places.map(cell).join("")}"/>`)
    .join("");
}

/** What is written in the cells of a cellGrid(), each on its cell's colour. */
export function cellLabels({ labels, width, height, left = 0, top = 0 }) {
  return labels
    .map(({ place: [column, row], text, tone = "gap" }) => {
      const x = round(left + (column + 0.5) * width);
      const y = round(top + (row + 0.5) * height);
      return `<g class="${tone}"><text x="${x}" y="${y}" dy=".36em" text-anchor="middle">${text}</text></g>`;
    })
    .join("");
}

/**
 * A path as a line, from its start to the step `upTo`. The steps are squeezed
 * towards the right, by their square root, so that the first ones show. A long
 * path keeps one point in every `1 / points` of the width.
 *
 * @param {(step: number, value: number, end: number) => string} spot where a
 *   value is drawn, on a scale of `end` steps
 */
export function trace(path, upTo, end, points, spot) {
  const line = [];
  for (let i = 0, last = -1; last < upTo; i += 1) {
    const step = Math.min(upTo, Math.floor(end * (i / points) ** 2));
    if (step > last) line.push(spot(step, path[step], end));
    last = step;
  }
  return `M${line.join("L")}`;
}

/**
 * A caption and its field of dots. Nothing at all before the first trial.
 *
 * @param {string} caption the readout, in words
 * @param {object} field as for dotField()
 */
export function dotRow(caption, field) {
  return field.trials ? `<p>${caption}</p>${dotField(field)}` : "";
}

/**
 * A stacked fraction, such as 2 over 3, that is read out as "2 in 3". One
 * without a denominator is a count, such as 1,042. Either can have a unit
 * under it. An answer that is no number is given in words.
 */
export function fraction({ num, den, unit, words }, format = String) {
  const under = unit ? ` <span class="about">${unit}</span>` : "";
  if (!den) return `<span class="fraction">${words ?? format(num)}</span>${under}`;
  const [top, bottom] = [format(num), format(den)];
  return `<span class="fraction" role="img" aria-label="${strings.ratio(top, bottom)}"><span>${top}</span><span>${bottom}</span></span>${under}`;
}
