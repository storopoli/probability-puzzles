// The figure: the urn, and the share of pink in it as a path. Pure functions
// from the game's state to markup, for the live page and for the build.

import { trace } from "../../lib/charts.js";
import { GOAL } from "./sim.js";

/** How many of these urns reached the goal. */
export const hitsIn = (ends) => ends.filter((path) => path.at(-1) >= GOAL).length;

/** Where a number of pink balls after so many draws is drawn, as a share. */
const spot = (draws, pink, end) =>
  `${(14 + 222 * Math.sqrt(draws / end)).toFixed(1)} ${(220 - (200 * pink) / (100 - end + draws)).toFixed(1)}`;

/** The urn between two counts. The balls get smaller as there are more of them. */
export function urn({ start, balls, path, draws, isByHand }) {
  const n = 2 * start + draws;
  const across = Math.max(4, Math.ceil(Math.sqrt(n)));
  const use = (id, i, name = "") =>
    `<use href="#${id}" x="${20 * (i % across) + 10}" y="${-20 * Math.floor(i / across) - 10}"${name}/>`;
  const ball = ({ isPink }, i) => use(isPink ? "pink" : "yellow", i, isByHand && i === n - 1 ? ' class="new"' : "");
  return `<p><b>${path[draws]}</b> pink</p><svg class="urn" viewBox="0 0 120 124" aria-hidden="true"><use href="#jar"/><g transform="translate(14 117)scale(${4.6 / across})">${balls.slice(0, n).map(ball).join("")}${isByHand ? use("ring", balls[n - 1].from) : ""}</g></svg><p><b>${n - path[draws]}</b> yellow</p>`;
}

/** A thin path for every other urn, with how many ended in each quarter, and yours over them. */
export function chart({ path, draws, isCrowd, ends }) {
  const end = path.length - 1;
  const crowd = isCrowd ? ends : [];
  const tone = (isGoal) => (isGoal ? "goal" : "rest");
  const bar = (i) => {
    const count = crowd.filter((other) => Math.floor(other.at(-1) / 25) === 3 - i).length;
    return `<path class="${tone(!i)}" d="M250 ${45 + 50 * i}h${0.6 * count}v16H250Z"/><text x="${255 + 0.6 * count}" y="${58 + 50 * i}">${count}</text>`;
  };
  return [
    '<svg class="curve" viewBox="0 0 360 244" aria-hidden="true"><use href="#levels"/>',
    ...crowd.map((other) => `<path class="thin ${tone(other.at(-1) >= GOAL)}" d="${trace(other, end, end, 60, spot)}"/>`),
    ...(isCrowd ? [0, 1, 2, 3].map(bar) : []),
    `<path class="line" d="${trace(path, draws, end, 222, spot)}"/>`,
    `<use href="#tip" transform="translate(${spot(draws, path[draws], end)})"/></svg>`,
  ].join("");
}
