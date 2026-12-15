// Asks Crossref about every DOI in the puzzles' refs.json and compares the
// title and the year. Run weekly by links.yml: publishers often refuse link
// checkers, and a link that answers may still be the wrong paper.

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { validateRefs } from "./validate.mjs";

const ROOT = resolve(import.meta.dirname, "..");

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

async function main() {
  let failures = 0;
  for (const slug of JSON.parse(readFileSync(resolve(ROOT, "puzzles.json"), "utf8"))) {
    const path = resolve(ROOT, "site/puzzles", slug, "refs.json");
    if (!existsSync(path)) continue;
    for (const ref of validateRefs(JSON.parse(readFileSync(path, "utf8")), slug)) {
      if (!ref.doi) continue;
      const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(ref.doi)}`);
      const problems = response.ok
        ? compare(ref, (await response.json()).message)
        : [`Crossref answered ${response.status}`];
      if (problems.length) failures += 1;
      console.log(`${problems.length ? "FAIL" : "ok  "} ${slug}: ${ref.doi} ${problems.join("; ")}`);
    }
  }
  if (failures) process.exitCode = 1;
}

if (process.argv[1] === import.meta.filename) await main();
