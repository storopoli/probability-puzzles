import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { compare, lookUp } from "../scripts/check-refs.mjs";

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

  describe("lookUp", () => {
    // Gives each answer in turn, and keeps the waits instead of waiting.
    const crossref = (...answers) => {
      const waits = [];
      const get = async () => {
        const answer = answers.shift();
        if (answer instanceof Error) throw answer;
        return new Response(JSON.stringify({ message: { title: ["A paper"] } }), { status: answer });
      };
      return { waits, answers, options: { get, wait: async (ms) => waits.push(ms) } };
    };

    it("stays under Crossref's 5 lookups a second", async () => {
      const { waits, options } = crossref(200);
      assert.deepEqual(await lookUp("10.1/a", options), { record: { title: ["A paper"] } });
      assert.equal(waits.length, 1);
      assert.ok(waits[0] > 1000 / 5);
    });

    it("asks again after a 429, a 5xx or a network error", async () => {
      const { waits, options } = crossref(429, 503, new TypeError("fetch failed"), 200);
      assert.deepEqual(await lookUp("10.1/a", options), { record: { title: ["A paper"] } });
      assert.deepEqual(waits.filter((ms) => ms >= 1000), [2000, 4000, 8000]);
    });

    it("says that a reference could not be checked, once it gives up", async () => {
      const { answers, options } = crossref(429, 429, 429, 429, 200);
      assert.deepEqual(await lookUp("10.1/a", options), { problem: "could not be checked: Crossref answered 429" });
      assert.deepEqual(answers, [200]);
    });

    it("does not ask again about a DOI that Crossref does not know", async () => {
      const { answers, options } = crossref(404, 200);
      assert.deepEqual(await lookUp("10.1/a", options), { problem: "Crossref does not know this DOI" });
      assert.deepEqual(answers, [200]);
    });
  });
});
