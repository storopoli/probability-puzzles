// What the build puts in the page. This file is not sent to the browser.

import { createGame } from "./game.js";
import { answer, BEST_PASS, exact, N } from "./sim.js";
import { words } from "./strings.en.js";
import { cards, panel } from "./view.js";

const figure = (state) => ({ status: words.status(state), cards: cards(state), panel: panel(state) });

const FLOOR = 150;
const HEIGHT = 300; // of a chance of 1

/** The exact chance for every number to pass over, with the percentage over some. */
function bars(labelled) {
  const bar = (_, pass) => {
    const top = (at) => Math.round((FLOOR - HEIGHT * exact(N, at)) * 10) / 10;
    const x = 18 * pass;
    // A percentage is wider than its bar, so it stands clear of those beside it.
    const over = Math.min(...[pass - 1, pass, pass + 1].filter((at) => at >= 0 && at < N).map(top));
    const text = (at, words) => `<text x="${x + 9}" y="${at}">${words}</text>`;
    return [
      `<g data-bar="${pass}"${pass === BEST_PASS ? ' class="peak"' : ""}>`,
      `<path d="M${x + 2} ${FLOOR}V${top(pass)}H${x + 16}V${FLOOR}Z"/>`,
      labelled.includes(pass) ? text(over - 6, `${Math.round(100 * exact(N, pass))}%`) : "",
      [0, 2, 7, 14, 19].includes(pass) ? text(FLOOR + 17, pass) : "",
      "</g>",
    ].join("");
  };
  return `<svg class="odds" viewBox="0 0 360 190" role="img" aria-label="Chance of hiring the best, for every number to pass over from 0 to 19. It starts at 5%, rises to its one peak of 38% at 7, and falls back to 5% at 19.">${Array.from({ length: N }, bar).join("")}<text x="180" y="186">candidates passed over first</text></svg>`;
}

/** The figure before a game, the last of the plan's 1,000 games with seed 1, and the answers. */
export function staticParts() {
  const game = createGame(1);
  const first = figure(game.state);
  game.queue();
  while (!game.isDone()) game.step();
  return {
    first,
    last: figure(game.state),
    peak: bars([BEST_PASS]),
    bars: bars([0, 2, 7, 14]),
    answers: { main: answer(BEST_PASS), changed: answer(0) },
  };
}
