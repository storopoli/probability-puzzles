import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { inflateSync } from "node:zlib";

import { encodePng, rasterise, readMark } from "../scripts/render-icons.mjs";

const load = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url));
const mark = readMark(load("icon.svg").toString());
const GROUND = [0x35, 0x09, 0x2f];

/** The size and the pixels of a PNG written by render-icons.mjs. */
function decode(png) {
  const width = png.readUInt32BE(16);
  const start = png.indexOf("IDAT");
  const rows = inflateSync(png.subarray(start + 4, start + 4 + png.readUInt32BE(start - 4)));
  const pixel = (x, y) => [...rows.subarray(y * (width * 3 + 1) + 1 + x * 3).subarray(0, 3)];
  return { width, height: png.readUInt32BE(20), pixel };
}

describe("icons", () => {
  const sizes = {
    "favicon-32x32.png": 32,
    "apple-touch-icon.png": 180,
    "icon-192.png": 192,
    "icon-512.png": 512,
    "icon-512-maskable.png": 512,
  };

  it("have their sizes, with the wheel of three colours on its dark ground", () => {
    for (const [name, size] of Object.entries(sizes)) {
      const { width, height, pixel } = decode(load(name));
      assert.deepEqual([width, height], [size, size], name);
      // Half way out from the hub, clockwise from the top, in the middle of each wedge.
      const wedge = (i) => {
        const angle = (Math.PI * (2 * i + 1)) / 6;
        const at = (f) => Math.floor(size / 2 + size * 0.2 * f(angle));
        return pixel(at(Math.sin), Math.floor(size / 2 - size * 0.2 * Math.cos(angle)));
      };
      const [pink, lemon, teal] = [[0xff, 0x6a, 0xa8], [0xff, 0xd1, 0x29], [0x1c, 0xc4, 0xb2]];
      assert.deepEqual([0, 1, 2, 3, 4, 5].map(wedge), [pink, lemon, teal, pink, lemon, teal], name);
      assert.deepEqual(pixel(size / 2, size / 2), GROUND, name);
      assert.deepEqual(pixel(0, 0), GROUND, name);
    }
  });

  it("are what the script draws from icon.svg today", () => {
    for (const [name, size, scale] of [["favicon-32x32.png", 32, 1.04], ["icon-192.png", 192, 1]]) {
      const drawn = encodePng(rasterise(mark, size, scale), size);
      assert.deepEqual(inflateSync(drawn.subarray(41, -16)), inflateSync(load(name).subarray(41, -16)), name);
    }
  });

  it("keep the maskable mark inside the circle that is never cut", () => {
    const { pixel } = decode(load("icon-512-maskable.png"));
    for (let angle = 0; angle < 360; angle += 1) {
      const [x, y] = [Math.cos, Math.sin].map((f) => Math.round(256 + 206 * f((angle * Math.PI) / 180)));
      assert.deepEqual(pixel(x, y), GROUND, `${angle} degrees`);
    }
  });
});
