// Reading WOFF2 files in tests, without a font library as a dependency.

import assert from "node:assert/strict";
import { brotliDecompressSync } from "node:zlib";

// The tables a WOFF2 file may name by number, up to the last one needed here.
const KNOWN_TABLES =
  "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar".split(" ");

/** The tables of a WOFF2 file: names to bytes (https://www.w3.org/TR/WOFF2/). */
export function readTables(file) {
  assert.equal(file.toString("latin1", 0, 4), "wOF2");
  let at = 48;
  const readLength = () => {
    for (let value = 0; ; ) {
      const byte = file[at++];
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
  };
  const tables = [];
  for (let i = 0; i < file.readUInt16BE(12); i += 1) {
    const flags = file[at++];
    let name = KNOWN_TABLES[flags & 63];
    if ((flags & 63) === 63) name = file.toString("latin1", at, (at += 4));
    const isGlyphs = name === "glyf" || name === "loca";
    const isTransformed = isGlyphs ? flags >> 6 !== 3 : flags >> 6 !== 0;
    const original = readLength();
    tables.push([name, isTransformed ? readLength() : original]);
  }
  const data = brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20)));
  let offset = 0;
  return Object.fromEntries(
    tables.map(([name, length]) => [name, data.subarray(offset, (offset += length))]),
  );
}

/** The axes of a variable font: { wght: [100, 900] } */
export function readAxes({ fvar }) {
  const [start, count, size] = [4, 8, 10].map((at) => fvar.readUInt16BE(at));
  return Object.fromEntries(
    Array.from({ length: count }, (_, i) => {
      const axis = fvar.subarray(start + i * size);
      return [axis.toString("latin1", 0, 4), [4, 12].map((at) => axis.readInt32BE(at) / 65536)];
    }),
  );
}

/** The characters a font has a glyph for, from its Unicode tables. */
export function readCharacters({ cmap }) {
  const found = new Set();
  const add = (first, last) => {
    for (let code = first; code <= last && code !== 0xffff; code += 1) found.add(String.fromCodePoint(code));
  };
  for (let i = 0; i < cmap.readUInt16BE(2); i += 1) {
    const table = cmap.subarray(cmap.readUInt32BE(8 + 8 * i));
    const format = table.readUInt16BE(0);
    if (format === 4) {
      const size = table.readUInt16BE(6);
      for (let at = 0; at < size; at += 2) add(table.readUInt16BE(16 + size + at), table.readUInt16BE(14 + at));
    }
    if (format === 12) {
      for (let at = 16; at < 16 + 12 * table.readUInt32BE(12); at += 12) {
        add(table.readUInt32BE(at), table.readUInt32BE(at + 4));
      }
    }
  }
  return found;
}
