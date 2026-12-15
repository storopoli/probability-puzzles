import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { drawForDay } from "../site/home.js";

const SITE = new URL("../site/", import.meta.url).pathname;
const modules = readdirSync(SITE, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".js") && entry.name !== "sw.js")
  .map((entry) => join(entry.parentPath, entry.name));

describe("browser modules", () => {
  it("import in Node: none needs a document to load", async () => {
    assert.ok(modules.length >= 14);
    assert.equal(typeof document, "undefined");
    for (const path of modules) await import(pathToFileURL(path).href);
  });

  it("leave the document to the function each page calls", () => {
    for (const path of modules.filter((name) => !name.endsWith("/boot.js"))) {
      const code = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      assert.doesNotMatch(code, /^(?:const|let|var) [^\n]*\b(?:document|window)\b/m, path);
    }
  });

  it("take nothing from outside the site, and no chance from Math.random", () => {
    for (const path of modules) {
      const code = readFileSync(path, "utf8");
      for (const [, from] of code.matchAll(/ from "([^"]+)"/g)) assert.match(from, /^\.\.?\//, path);
      assert.doesNotMatch(code, /Math\.random|\beval\(|new Function/, path);
    }
  });
});

describe("today's question", () => {
  it("is the same all day, and reaches every puzzle over a season", () => {
    const at = (day, hour) => drawForDay(new Date(2026, 11, day, hour), 12);
    assert.equal(at(21, 0), at(21, 23));
    const drawn = new Set(Array.from({ length: 120 }, (_, i) => at(i + 1, 12)));
    assert.equal(drawn.size, 12);
    assert.equal(drawForDay(new Date(), 1), 0);
  });
});
