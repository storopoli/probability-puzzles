import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { inflateSync } from "node:zlib";

import { encodePng, rasterise, readMark } from "../scripts/render-icons.mjs";

const load = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url));
const mark = readMark(load("icon.svg").toString());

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

  it("have their sizes, with blue, yellow and the overlap where they belong", () => {
    for (const [name, size] of Object.entries(sizes)) {
      const { width, height, pixel } = decode(load(name));
      assert.deepEqual([width, height], [size, size], name);
      const middle = size / 2;
      assert.deepEqual(pixel(middle, middle), [0x16, 0x52, 0x1a], name);
      assert.deepEqual(pixel(Math.floor(size * 0.25), middle), [0x16, 0x63, 0xd6], name);
      assert.deepEqual(pixel(Math.floor(size * 0.75), middle), [0xff, 0xd2, 0x1f], name);
      assert.deepEqual(pixel(0, 0), [255, 255, 255], name);
    }
  });

  it("are what the script draws from icon.svg today", () => {
    assert.deepEqual(decode(encodePng(rasterise(mark, 32, 1.04), 32)).pixel(9, 4), decode(load("favicon-32x32.png")).pixel(9, 4));
    const drawn = encodePng(rasterise(mark, 192, 1), 192);
    assert.deepEqual(inflateSync(drawn.subarray(41, -16)), inflateSync(load("icon-192.png").subarray(41, -16)));
  });

  it("keep the maskable mark inside the circle that is never cut", () => {
    const { pixel } = decode(load("icon-512-maskable.png"));
    for (let angle = 0; angle < 360; angle += 1) {
      const [x, y] = [Math.cos, Math.sin].map((f) => Math.round(256 + 206 * f((angle * Math.PI) / 180)));
      assert.deepEqual(pixel(x, y), [255, 255, 255], `${angle} degrees`);
    }
  });
});
