// What the build puts in the page. This file is not sent to the browser.

import { strings } from "../../strings.en.js";
import { createGame } from "./game.js";
import { answer, bestReply, exact } from "./sim.js";
import { drawn } from "./static.en.mjs";
import { words } from "./strings.en.js";
import { coins, panel, strip } from "./view.js";

// Where each pattern stands: the loop of four in the middle, and over or under
// each of them one more pattern that it beats.
const PLACES = {
  HHH: [84, 24], THT: [276, 24],
  THH: [84, 104], TTH: [276, 104],
  HHT: [84, 204], HTT: [276, 204],
  HTH: [84, 284], TTT: [276, 284],
};
const LOOP = ["THH", "TTH", "HTT", "HHT"];

/** An arrow from every pattern to its best reply, with how often that wins. */
function loop() {
  const arrow = (from) => {
    const to = bestReply(from);
    const [[x1, y1], [x2, y2]] = [PLACES[from], PLACES[to]];
    const [dx, dy] = [Math.sign(x2 - x1), Math.sign(y2 - y1)];
    const room = dx ? 42 : 24; // from the middle of a pattern to just over its edge
    const [x, y] = [x2 - room * dx, y2 - room * dy];
    const head = `M${x} ${y}L${x - 10 * dx - 6 * dy} ${y - 10 * dy - 6 * dx}L${x - 10 * dx + 6 * dy} ${y - 10 * dy + 6 * dx}Z`;
    const { num, den } = exact(to, from);
    const label = dx
      ? `x="180" y="${y1 - 12}" text-anchor="middle"`
      : `x="${x1 < 180 ? x1 - 12 : x1 + 12}" y="${(y1 + y2) / 2 + 5}" text-anchor="${x1 < 180 ? "end" : "start"}"`;
    return `<g data-from="${from}" data-to="${to}"><path class="shaft" d="M${x1 + 36 * dx} ${y1 + 18 * dy}L${x - 8 * dx} ${y - 8 * dy}"/><path d="${head}"/><text ${label}>${strings.ratio(num, den)}</text></g>`;
  };
  const sign = ([pattern, [x, y]]) =>
    `<g class="${LOOP.includes(pattern) ? "lemon" : "side"}"><rect x="${x - 36}" y="${y - 18}" width="72" height="36" rx="18"/><text x="${x}" y="${y + 7}">${drawn.name(pattern)}</text></g>`;
  const label = Object.keys(PLACES).map((from) => {
    const { num, den } = exact(bestReply(from), from);
    return drawn.loses(drawn.name(from), drawn.name(bestReply(from)), num, den);
  });
  return `<svg class="loop" viewBox="0 0 360 308" role="img" aria-label="${label.join(", ")}.">${Object.keys(PLACES).map(arrow).join("")}${Object.entries(PLACES).map(sign).join("")}</svg>`;
}

const figure = (state) => ({
  status: words.status(state),
  bob: coins(state.flips, state.bob).join(""),
  strip: strip(state),
  panel: panel(state),
});

/** The figure before a flip, the last of the 1,000 games of seed 1, and the answers. */
export function staticParts() {
  const game = createGame(1);
  const { state } = game;
  const first = {
    ...figure(state),
    you: coins("", state.you).map((coin) => `<button type="button">${coin}</button>`).join(""),
  };
  game.queue();
  while (!game.isDone()) game.step();
  return {
    first,
    last: { ...figure(state), you: coins(state.flips, state.you).join("") },
    loop: loop(),
    answers: {
      main: { ...answer("you"), unit: words.best },
      changed: { ...answer("bob"), unit: words.best },
    },
  };
}
