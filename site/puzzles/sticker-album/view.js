// The figure: a packet, the album it goes into, and the curve of slots filled.
// Pure functions from the game's state to markup, used live by main.js and by
// the build for readers without JavaScript.

import { cellGrid, cellLabels } from "../../lib/charts.js";
import { formatNumber } from "../../strings.en.js";
import { words } from "./strings.en.js";

const COLOURS = ["teal", "lemon", "tangerine", "violet"];
const round = (x) => Number(x.toFixed(1));

/** Pages five slots wide: 49 small ones, or 2 with room for pictures. */
function layout(n) {
  const hasPictures = n === 50;
  const [perPage, across, gap, radius] = hasPictures ? [25, 2, 4, 3] : [20, 7, 1.6, 1.5];
  const pageOf = (i) => Math.floor(i / perPage);
  const place = (i) => [
    (pageOf(i) % across) * 5.4 + (i % 5),
    Math.floor(pageOf(i) / across) * (perPage / 5 + 0.4) + Math.floor((i % perPage) / 5),
  ];
  const [right, bottom] = place(n - 1);
  return {
    hasPictures,
    place,
    grid: { width: 344 / (right + 1), height: 284 / (bottom + 1), gap, radius, left: 8, top: 8 },
    colourOf: (i) => COLOURS[(hasPictures ? i : pageOf(i)) % 4],
  };
}

/** A sticker with its picture, from page.html. A new one has a star. */
const sticker = (i, colour, x, y, scale, name) =>
  `<g transform="translate(${round(x)} ${round(y)})scale(${scale})"><g class="${colour} ${name}"><use href="#sticker"/><text y="20">${i + 1}</text>${name === "new" ? '<use href="#star"/>' : ""}</g></g>`;

/** The packet: closed, or the stickers that were in it. */
export function packet({ n, packet, fresh }) {
  const { colourOf } = layout(n);
  const left = 205 - 25 * packet.length;
  const stickers = packet.map((i, at) =>
    sticker(i, colourOf(i), left + 50 * at, 38, 1.35, fresh.includes(i) ? "new" : "again"),
  );
  return `<svg class="packet" viewBox="0 0 360 78" aria-hidden="true">${stickers.join("") || '<use href="#pack"/>'}</svg>`;
}

/** The album. Until it is full, what the last packet brought is white. */
export function album({ n, album, fresh }) {
  const { hasPictures, place, grid, colourOf } = layout(n);
  const layers = {};
  const labels = [];
  let pictures = "";
  for (let i = 0; i < n; i += 1) {
    const at = place(i);
    const isNew = fresh.includes(i) && album.size < n;
    if (hasPictures && album.has(i)) {
      const x = 8 + (at[0] + 0.5) * grid.width;
      pictures += sticker(i, colourOf(i), x, 8 + (at[1] + 0.5) * grid.height, 0.98, isNew ? "fresh" : "");
      continue;
    }
    const layer = !album.has(i) ? "slot" : isNew ? "cloth new" : colourOf(i);
    (layers[layer] ??= []).push(at);
    if (hasPictures) labels.push({ place: at, text: i + 1 });
  }
  return `<svg class="album" viewBox="0 0 360 300" aria-hidden="true"><rect class="cover" width="360" height="300" rx="12"/>${cellGrid({ ...grid, layers })}${cellLabels({ ...grid, labels })}${pictures}</svg>`;
}

/**
 * The slots filled, packet by packet, with the last ten on a yellow ground.
 * When there are more albums, bars on top show how many packets they took.
 */
function curve({ n, album, packets, reached, albums, average }) {
  const end = Math.max(1.3 * average, packets, ...albums);
  const x = (bought) => round(40 + (bought / end) * 320);
  const y = (filled) => round(150 - (120 * filled) / n);
  // Every slot near the end has a point, and one in ten before that.
  const line = reached
    .map((bought, i) => [bought, i + 1])
    .filter(([, filled]) => filled % 10 === 0 || filled > n - 50)
    .concat([[packets, album.size]])
    .map(([bought, filled]) => `L${x(bought)} ${y(filled)}`);
  const last = reached[n - 11]; // from here on, ten slots to go
  const bars = [];
  for (const bought of albums) {
    const bar = Math.floor(x(bought) / 4);
    bars[bar] = 1 + (bars[bar] ?? 0);
  }
  const most = Math.max(...Object.values(bars));
  return [
    '<svg class="curve" viewBox="0 0 360 170" aria-hidden="true">',
    last ? `<path class="lemon" d="M${x(last)} 30H${x(packets)}V150H${x(last)}Z"/>` : "",
    `<path class="guide" d="M40 30H360M40 90H360M40 150H360"/><path class="line" d="M40 150${line.join("")}"/>`,
    albums.length > 1
      ? `<path class="bars" d="${bars.map((count, bar) => `M${4 * bar + 2} 26v-${round((25 * count) / most)}`).join("")}"/>`
      : "",
    `<text y="35">${words.full}</text><text y="95">${words.half}</text>`,
    `<text x="${Math.min(Math.max(x(packets), 75), 315)}" y="167" text-anchor="middle">${words.packets(packets)}</text></svg>`,
  ].join("");
}

/** The counts and the curve under them. Nothing before the first packet. */
export function progress(state) {
  if (!state.packets) return "";
  const counts = words.counts(state).map(([n, label]) => `<p><b>${formatNumber(n)}</b> ${label}</p>`);
  return `<div class="counts">${counts.join("")}</div>${curve(state)}`;
}
