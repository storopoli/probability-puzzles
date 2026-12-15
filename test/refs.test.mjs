import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { compare } from "../scripts/check-refs.mjs";

describe("check-refs", () => {
  const ref = { title: "Monty Hall, Monty Fall, Monty Crawl", year: 2008 };
  const record = (title, year) => ({ title: [title], issued: { "date-parts": [[year, 9]] } });

  it("accepts the same title in other punctuation", () => {
    assert.deepEqual(compare(ref, record("Monty Hall, <i>Monty Fall</i>: Monty Crawl", 2008)), []);
    assert.deepEqual(compare({ ...ref, crossrefTitle: "Letters to the Editor" }, record("Letters to the Editor", 2008)), []);
  });

  it("reports another title or year", () => {
    assert.deepEqual(compare(ref, record("Something else", 2005)), ['title is "Something else"', "year is 2005"]);
    assert.deepEqual(compare(ref, {}), ['title is "undefined"', "year is undefined"]);
  });
});
