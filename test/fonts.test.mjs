import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { brotliDecompressSync } from "node:zlib";

const FONTS = new URL("../site/fonts/", import.meta.url);
const load = (name) => readFileSync(new URL(name, FONTS));

// The tables a WOFF2 file may name by number, up to the last one needed here.
const KNOWN_TABLES =
  "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar".split(" ");

/** The tables of a WOFF2 file: names to bytes (https://www.w3.org/TR/WOFF2/). */
function readTables(file) {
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
function readAxes({ fvar }) {
  const [start, count, size] = [4, 8, 10].map((at) => fvar.readUInt16BE(at));
  return Object.fromEntries(
    Array.from({ length: count }, (_, i) => {
      const axis = fvar.subarray(start + i * size);
      return [axis.toString("latin1", 0, 4), [4, 12].map((at) => axis.readInt32BE(at) / 65536)];
    }),
  );
}

describe("fonts", () => {
  it("are the files that fonts/README.md records", () => {
    const listed = [...load("README.md").toString().matchAll(/^([0-9a-f]{64}) {2}(\S+)$/gm)];
    assert.equal(listed.length, 5);
    for (const [, hash, name] of listed) {
      assert.equal(createHash("sha256").update(load(name)).digest("hex"), hash, name);
    }
  });

  it("have the axes the stylesheet uses", () => {
    assert.deepEqual(readAxes(readTables(load("figtree.woff2"))), { wght: [300, 900] });
    assert.equal(readTables(load("chango.woff2")).fvar, undefined, "Chango has one weight");
    for (const name of ["stix-two-text.woff2", "stix-two-text-italic.woff2"]) {
      assert.deepEqual(readAxes(readTables(load(name))), { wght: [400, 700] });
    }
  });

  it("include the math layout table", () => {
    assert.ok(readTables(load("stix-two-math.woff2")).MATH.length > 1000);
  });

  it("come with their licence", () => {
    const licence = load("OFL.txt").toString();
    for (const text of ["Reserved Font Name \"Chango\"", "Figtree Project Authors", "STIX Fonts Project Authors", "SIL OPEN FONT LICENSE Version 1.1"]) {
      assert.ok(licence.includes(text), text);
    }
  });
});
