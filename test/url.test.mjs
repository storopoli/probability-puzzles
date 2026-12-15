import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readAddress, readGuess, writeAddress } from "../site/lib/url.js";

const PARAMS = {
  host: { values: ["knows", "guesses"], initial: "knows" },
  size: { min: 2, max: 80, initial: 23 },
};
const read = (search) => readAddress(search, PARAMS);

describe("readAddress", () => {
  it("reads a shared link", () => {
    assert.deepEqual(read("?seed=2847561093&host=guesses&size=40"), {
      seed: 2847561093,
      values: { host: "guesses", size: 40 },
    });
  });

  it("falls back to the initial values and to no seed", () => {
    const initial = { seed: null, values: { host: "knows", size: 23 } };
    assert.deepEqual(read(""), initial);
    assert.deepEqual(read("?seed=&host=&size="), initial);
    assert.deepEqual(read("?seed=abc&host=HOST&size=1e3"), initial);
    assert.deepEqual(read("?seed=1.5&size=0x10&other=1"), initial);
  });

  it("clamps numbers to their range", () => {
    assert.equal(read("?size=1").values.size, 2);
    assert.equal(read("?size=999999999999999999999").values.size, 80);
    assert.equal(read("?seed=-5").seed, 0);
    assert.equal(read("?seed=99999999999").seed, 2 ** 32 - 1);
    assert.equal(read("?seed=0").seed, 0);
  });

  it("never lets text from the address through", () => {
    const { values } = read("?host=<img src=x onerror=alert(1)>");
    assert.equal(values.host, "knows");
  });
});

describe("writeAddress", () => {
  it("is read back as the same run", () => {
    const run = { seed: 42, values: { host: "guesses", size: 7 } };
    const search = writeAddress(run.seed, run.values);
    assert.equal(search, "?seed=42&host=guesses&size=7");
    assert.deepEqual(read(search), run);
  });
});

describe("readGuess", () => {
  it("accepts only an option of the puzzle", () => {
    const options = ["1-3", "1-2", "2-3"];
    assert.equal(readGuess("?guess=2-3", options), "2-3");
    assert.equal(readGuess("?guess=9-9", options), undefined);
    assert.equal(readGuess("", options), undefined);
  });
});
