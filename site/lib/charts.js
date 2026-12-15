// Chart helpers: pure functions from numbers to markup. The build runs them
// in Node for readers without JavaScript; the page runs the same code live.
// Colours come from the stylesheet through the class names.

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
 * @param {number[]} field.marks shares to mark, between 0 and 1
 * @param {number} [field.room] the trials there will be when a run under way
 *   has ended. The field is that tall from the start, so the page below it
 *   keeps still while the run plays.
 */
export function dotField({ hits, trials, tone, marks, room = trials }) {
  const isShort = isTally(room);
  const dots = Math.min(trials, DOT_LIMIT);
  const height = ROW * (isShort ? 1 : room < 100 ? 2 : 4);
  const filled = trials > dots ? Math.round((hits / trials) * dots) : hits;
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
    return `<text x="${round(m * WIDTH)}" y="${height + 17}" text-anchor="middle">${num} in ${den}</text>`;
  };

  return [
    `<svg class="field" viewBox="0 0 ${WIDTH} ${height + (isShort ? 0 : LABELS)}" aria-hidden="true">`,
    isShort
      ? path("slot", 5, columns(trials, SLOTS))
      : `<path class="mark" d="${marks.map((m) => `M${round(m * WIDTH)} 0V${height}`).join("")}"/>${marks.map(label).join("")}`,
    path(`${tone} rim`, size, columns(0, filled)),
    path(tone, size - 2 * outline, columns(0, filled)),
    path("ring", size, columns(filled, dots)),
    path("gap", size - 2 * outline, columns(filled, dots)),
    "</svg>",
  ].join("");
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

/** A stacked fraction, such as 2 over 3, that is read out as "2 in 3". */
export function fraction({ num, den }, format = String) {
  const [top, bottom] = [format(num), format(den)];
  return `<span class="fraction" role="img" aria-label="${top} in ${bottom}"><span>${top}</span><span>${bottom}</span></span>`;
}
