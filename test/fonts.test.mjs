import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { readAxes, readTables } from "./woff2.mjs";

const FONTS = new URL("../site/fonts/", import.meta.url);
const load = (name) => readFileSync(new URL(name, FONTS));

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
