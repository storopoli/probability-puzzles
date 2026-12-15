// What the build puts in the page. This file is not sent to the browser.

import { cellGrid, cellLabels } from "../../lib/charts.js";
import { createGame } from "./game.js";
import { answer, daysFor, fits, sexOf } from "./sim.js";
import { words } from "./strings.en.js";
import { closeUp, layout, square } from "./view.js";

const CLUES = ["any", "older", "tuesday"];
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/** Every kind of family, as [older, younger]. */
export function kindsFor(clue) {
  const children = [...Array(2 * daysFor(clue)).keys()];
  return children.flatMap((older) => children.map((younger) => [older, younger]));
}

/** A label for each half of the square, along its top and up its left side. */
function sides(clue) {
  const { left, top, width, height } = layout(clue);
  const half = daysFor(clue);
  const middle = (start, size, i) => start + size * half * (i + 0.5);
  return ["boy", "girl"]
    .map(
      (child, i) =>
        `<text x="${middle(left, width, i)}" y="14">Older ${child}</text><text transform="translate(8 ${middle(top, height, i)})rotate(-90)">Younger ${child}</text>`,
    )
    .join("");
}

/** Two boys are a layer of their own, which gets its colour after the first family. */
const tiles = (clue, size) => {
  const kept = kindsFor(clue).filter((kind) => fits(clue, kind));
  const areBoys = (kind) => kind.every((child) => sexOf(child, clue) === "boy");
  return cellGrid({
    ...size,
    layers: { lemon: kept.filter((kind) => !areBoys(kind)), both: kept.filter(areBoys) },
  });
};

/** Four quarters with the two children in each. Those ruled out are struck out. */
function quarters(clue) {
  const { left, top, width, height } = layout(clue);
  const size = { left, top, width, height, gap: 6, radius: 12 };
  const kinds = kindsFor(clue);
  const quarter = (kind) => {
    const isKept = fits(clue, kind);
    const [older, younger] = kind.map((child) => sexOf(child, clue));
    return `<g transform="translate(${left + width * (kind[0] + 0.5)} ${top + height * kind[1]})" class="${isKept ? "fits" : "struck"}"><use href="#${older}" x="-18" y="53"/><use href="#${younger}" transform="translate(26 61)scale(.7)"/>${isKept ? "" : '<path class="cross" d="M-46 31L48 77M48 31L-46 77"/>'}<text y="22">${isKept ? "the clue fits" : "ruled out"}</text></g>`;
  };
  const out = cellGrid({ ...size, layers: { gone: kinds.filter((kind) => !fits(clue, kind)) } });
  return out + tiles(clue, size) + kinds.map(quarter).join("");
}

/**
 * The 196 kinds with a weekday for each child: a tile with its number where the
 * clue fits, first down the column and then along the row, and a speck where it
 * does not. The tile in both the column and the row has a frame.
 */
function weekdays(clue) {
  const { left, top, width, height } = layout(clue);
  const size = { left, top, width, height };
  const kinds = kindsFor(clue);
  const day = (child) => DAYS[child % 7];
  const along = [...Array(14).keys()];
  const kept = kinds.filter((kind) => fits(clue, kind)).sort(([a], [b]) => (b === 1) - (a === 1));
  const tone = (child) => (child === 1 ? "day tuesday" : "day");
  return [
    cellGrid({ ...size, gap: 15, radius: 3, layers: { speck: kinds.filter((kind) => !fits(clue, kind)) } }),
    tiles(clue, { ...size, gap: 1.5, radius: 4 }),
    cellGrid({ ...size, gap: 0, radius: 5, layers: { shared: [[1, 1]] } }),
    `<path class="halves" d="M${left + 7 * width} ${top}V${top + 14 * height}M${left} ${top + 7 * height}H${left + 14 * width}"/>`,
    cellLabels({ ...size, labels: along.map((child) => ({ place: [child, -0.75], text: day(child), tone: tone(child) })) }),
    cellLabels({ ...size, labels: along.map((child) => ({ place: [-1.2, child], text: day(child), tone: tone(child) })) }),
    `<g class="numbers">${cellLabels({ ...size, labels: kept.map((place, i) => ({ place, text: i + 1, tone: "nth" })) })}</g>`,
  ].join("");
}

const board = (clue) =>
  `<g class="board" id="kinds-${clue}">${sides(clue)}${daysFor(clue) > 1 ? weekdays(clue) : quarters(clue)}</g>`;

const figure = (state) => ({ status: words.status(state), closeUp: closeUp(state), square: square(state) });

/**
 * The squares behind the dots, the figure before a run, the 1,000 families of
 * seed 1 that follow the first, the square of weekdays, and the answers.
 */
export function staticParts() {
  const game = createGame(1);
  const first = figure(game.state);
  game.act();
  game.queue();
  while (!game.isDone()) game.step();
  return {
    boards: CLUES.map(board).join("\n  "),
    first,
    last: figure(game.state),
    weekdays: square({ ...createGame(1, "tuesday").state, unlocked: true }),
    answers: { main: answer("any"), changed: answer("tuesday") },
  };
}
