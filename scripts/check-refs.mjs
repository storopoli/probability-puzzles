// Asks Crossref about every DOI in the puzzles' refs.json and compares the
// title and the year. Run weekly by links.yml: publishers often refuse link
// checkers, and a link that answers may still be the wrong paper.

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { validateRefs } from "./validate.mjs";

const ROOT = resolve(import.meta.dirname, "..");

// Crossref allows 5 lookups a second, one at a time, and answers 429 above that.
const PAUSE = 250;
const RETRY_WAITS = [2000, 4000, 8000];

const plain = (text) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** What differs between a reference and its Crossref record, in words. */
export function compare(ref, record) {
  const problems = [];
  const expected = plain(ref.crossrefTitle ?? ref.title);
  const actual = plain(record.title?.[0] ?? "");
  if (!actual.startsWith(expected) && !expected.startsWith(actual || "?")) {
    problems.push(`title is "${record.title?.[0]}"`);
  }
  const years = ["issued", "published-print", "published-online"].map(
    (field) => record[field]?.["date-parts"]?.[0]?.[0],
  );
  if (!years.includes(ref.year)) problems.push(`year is ${years[0]}`);
  return problems;
}

/**
 * The Crossref record of a DOI, or the problem in words. An answer that says
 * nothing about the reference (429, 5xx, no connection) is asked for again.
 */
export async function lookUp(doi, { get = fetch, wait = sleep } = {}) {
  const url = `https://api.crossref.org/works/${encodeURIComponent(doi)}`;
  for (let attempt = 0; ; attempt += 1) {
    await wait(PAUSE);
    let trouble;
    let retry = true;
    try {
      const response = await get(url, { signal: AbortSignal.timeout(10_000) });
      if (response.ok) return { record: (await response.json()).message };
      if (response.status === 404) return { problem: "Crossref does not know this DOI" };
      trouble = `Crossref answered ${response.status}`;
      retry = response.status === 429 || response.status >= 500;
    } catch (error) {
      trouble = error.cause?.message ?? error.message;
    }
    if (!retry || attempt === RETRY_WAITS.length) return { problem: `could not be checked: ${trouble}` };
    await wait(RETRY_WAITS[attempt]);
  }
}

async function main() {
  let failures = 0;
  for (const slug of JSON.parse(readFileSync(resolve(ROOT, "puzzles.json"), "utf8"))) {
    const path = resolve(ROOT, "site/puzzles", slug, "refs.json");
    if (!existsSync(path)) continue;
    for (const ref of validateRefs(JSON.parse(readFileSync(path, "utf8")), slug)) {
      if (!ref.doi) continue;
      const { record, problem } = await lookUp(ref.doi);
      const problems = record ? compare(ref, record) : [problem];
      if (problems.length) failures += 1;
      console.log(`${problems.length ? "FAIL" : "ok  "} ${slug}: ${ref.doi} ${problems.join("; ")}`);
    }
  }
  if (failures) process.exitCode = 1;
}

if (process.argv[1] === import.meta.filename) await main();
