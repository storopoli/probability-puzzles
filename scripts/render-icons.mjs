/**
 * Draw the PNG icons from the prize wheel in site/icon.svg, with no image library:
 * each pixel averages a grid of samples, and node:zlib packs the PNG.
 *
 * Usage: node scripts/render-icons.mjs
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { crc32, deflateSync } from "node:zlib";

const SITE_DIR = resolve(import.meta.dirname, "../site");
const SAMPLES = 8; // per side of a pixel

// Maskable icons are cut to a circle of 80% of the width, so the mark shrinks
// until it fits inside.
const OUTPUTS = [
  { file: "favicon-32x32.png", size: 32, scale: 1.04 },
  { file: "apple-touch-icon.png", size: 180, scale: 0.9 },
  { file: "icon-192.png", size: 192, scale: 1 },
  { file: "icon-512.png", size: 512, scale: 1 },
  { file: "icon-512-maskable.png", size: 512, scale: 0.8 },
];

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

const numbers = (text) => text.match(/[\d.]+/g).map(Number);

/**
 * The ground and the shapes of the SVG, in the order they are painted. It
 * knows the two kinds of shape in there: a circle, and a path from one corner
 * to two more, whose far side is straight or an arc around the first corner.
 */
export function readMark(svg) {
  const ground = rgb(svg.match(/<rect [^>]*fill="(#\w{6})"/)[1]);
  const shapes = [...svg.matchAll(/<(circle|path) ([^>]*)fill="(#\w{6})"/g)].map(([, kind, rest, fill]) => {
    const values = numbers(rest);
    if (kind === "circle") {
      const [cx, cy, r] = values;
      return { fill: rgb(fill), holds: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r };
    }
    const [ax, ay, bx, by] = values;
    const [cx, cy] = values.slice(-2);
    const r = rest.includes("A") ? values[4] : null;
    const side = (px, py, qx, qy, x, y) => (qx - px) * (y - py) - (qy - py) * (x - px) >= 0;
    return {
      fill: rgb(fill),
      holds: (x, y) =>
        side(ax, ay, bx, by, x, y) &&
        side(cx, cy, ax, ay, x, y) &&
        (r ? (x - ax) ** 2 + (y - ay) ** 2 <= r * r : side(bx, by, cx, cy, x, y)),
    };
  });
  return { ground, shapes };
}

/** RGB bytes of the mark on its ground, `scale` times its size in the SVG. */
export function rasterise({ ground, shapes }, size, scale) {
  const colourAt = (x, y) => shapes.findLast(({ holds }) => holds(x, y))?.fill ?? ground;
  const toMark = (pixel) => ((pixel / size - 0.5) / scale + 0.5) * 512;
  const pixels = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i += 1) {
    const sum = [0, 0, 0];
    for (let s = 0; s < SAMPLES * SAMPLES; s += 1) {
      const x = (i % size) + ((s % SAMPLES) + 0.5) / SAMPLES;
      const y = Math.floor(i / size) + (Math.floor(s / SAMPLES) + 0.5) / SAMPLES;
      colourAt(toMark(x), toMark(y)).forEach((value, channel) => {
        sum[channel] += value;
      });
    }
    sum.forEach((total, channel) => {
      pixels[i * 3 + channel] = Math.round(total / SAMPLES ** 2);
    });
  }
  return pixels;
}

/** Pack RGB bytes as a PNG file. */
export function encodePng(pixels, size) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const framed = Buffer.alloc(body.length + 8);
    framed.writeUInt32BE(data.length, 0);
    body.copy(framed, 4);
    framed.writeUInt32BE(crc32(body), body.length + 4);
    return framed;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits a channel, RGB, no interlacing
  const rows = Array.from({ length: size }, (_, y) =>
    Buffer.concat([Buffer.from([0]), pixels.subarray(y * size * 3, (y + 1) * size * 3)]),
  );
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const mark = readMark(readFileSync(resolve(SITE_DIR, "icon.svg"), "utf8"));
  for (const { file, size, scale } of OUTPUTS) {
    writeFileSync(resolve(SITE_DIR, file), encodePng(rasterise(mark, size, scale), size));
    console.log(`Rendered site/${file} (${size}x${size})`);
  }
}
