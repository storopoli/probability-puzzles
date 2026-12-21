import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { after, before, describe, it } from "node:test";

import { build, fill, precacheList, renderMath, renderReference, splitParts } from "../scripts/build.mjs";
import { validateOrder, validatePuzzle, validateRefs } from "../scripts/validate.mjs";
import { assertWellFormed, attributes } from "./markup.mjs";

const SITE = new URL("../site/", import.meta.url).pathname;
const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const ORDER = readJson("../puzzles.json");
const PUBLISHED = ORDER.filter((slug) =>
  readdirSync(join(SITE, "puzzles")).includes(slug),
).filter((slug) => readJson(`../site/puzzles/${slug}/puzzle.json`).published);

let dist;
let files;
const read = (file) => readFileSync(join(dist, file), "utf8");
const pages = () => files.filter((file) => file.endsWith(".html"));

before(async () => {
  dist = await build(mkdtempSync(join(tmpdir(), "probability-puzzles-")));
  files = readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => posix.relative(dist, join(entry.parentPath, entry.name)));
});
after(() => rmSync(dist, { recursive: true, force: true }));

/** What a reader without JavaScript gets: no scripts, and <noscript> opened. */
const withoutScript = (html) =>
  html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<\/?noscript>/g, "");

describe("every page", () => {
  it("is well-formed, with one main heading and unique ids", () => {
    for (const page of pages()) {
      const html = read(page);
      assertWellFormed(html);
      assert.equal(html.match(/<h1[ >]/g).length, 1, page);
      const ids = attributes(html, "id");
      assert.equal(new Set(ids).size, ids.length, `${page} repeats an id`);
      assert.doesNotMatch(html, /\{\{|undefined|NaN|\[object/, page);
    }
  });

  it("has a content policy of its own origin, and nothing inline", () => {
    for (const page of pages()) {
      const html = read(page);
      assert.match(html, /http-equiv="Content-Security-Policy" content="default-src 'self';/);
      assert.doesNotMatch(html, /\sstyle=|<style|\son\w+=|javascript:/, page);
      for (const [, attrs, body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
        assert.match(attrs, /src=/, page);
        assert.equal(body, "", page);
      }
    }
  });

  it("asks no other site for anything", () => {
    for (const page of pages()) {
      const html = read(page);
      const requests = html.match(/<(?:link|script|img|iframe|source|use)\b[^>]*>/g).join("\n");
      assert.doesNotMatch(requests, /https?:|"\/\//, page);
      const links = attributes(html.replace(/<ul class="proof">[\s\S]*?<\/ul>/, ""), "href")
        .filter((href) => /^https?:/.test(href))
        .filter((href) => href !== "https://github.com/storopoli/probability-puzzles");
      assert.deepEqual(links, [], `${page} links out from outside its references`);
    }
    const namespaces = /http:\/\/www\.w3\.org\/\S+/g;
    for (const file of files.filter((name) => /\.(css|js|json|svg)$/.test(name))) {
      const source = read(file).replace(/^\s*(\/\/|\*|\/\*).*$/gm, "").replace(namespaces, "");
      assert.doesNotMatch(source, /https?:\/\//, file);
    }
  });
});

describe("addresses", () => {
  /** Every address a file uses, as [file it is in, folder it is relative to, address]. */
  const addresses = () =>
    files.flatMap((file) => {
      const folder = posix.dirname(file);
      if (file.endsWith(".html")) {
        const html = read(file);
        // data-entry is relative to lib/boot.js, which reads it.
        const entries = attributes(html, "data-entry").map((url) => [file, "lib", url]);
        return ["href", "src"]
          .flatMap((name) => attributes(html, name))
          .filter((url) => !url.startsWith("https:"))
          .map((url) => [file, folder, url])
          .concat(entries);
      }
      const source = /\.(css|js|json)$/.test(file) ? read(file) : "";
      const patterns = {
        ".css": /url\("([^"]+)"\)/g,
        ".js": /(?:from |new URL\()"([^"]+)"|^\s+"(\.\/[^"]*)",?$/gm,
        ".json": /"(?:src|start_url|id|scope)": "([^"]+)"/g,
      };
      const pattern = patterns[posix.extname(file)];
      return pattern
        ? [...source.matchAll(pattern)].map(([, a, b]) => [file, folder, a ?? b])
        : [];
    });

  it("are all relative, so the site works at any depth of any domain", () => {
    assert.ok(addresses().length > 80);
    for (const [file, , url] of addresses()) assert.match(url, /^(\.\.?\/|#)/, `${file}: ${url}`);
    for (const file of files.filter((name) => /\.(html|css|js|json|svg)$/.test(name))) {
      assert.doesNotMatch(read(file), /storopoli\.(com|github\.io)/, file);
      assert.doesNotMatch(read(file), /(?:href|src|from|url\(|import\(|register\()[=( ]*["'`]?\/(?![/*])/, file);
    }
  });

  it("all lead to a file or to an id on the page", () => {
    for (const [file, folder, url] of addresses()) {
      const [path, id] = url.split(/[?#]/);
      if (url.startsWith("#")) {
        assert.ok(attributes(read(file), "id").includes(id), `${file}: ${url}`);
        continue;
      }
      const target = posix.join(folder, path);
      // 404.html asks for its files one folder up as well; see build.mjs.
      if (file === "404.html" && target.startsWith("../")) continue;
      const name = target.endsWith("/") ? `${target}index.html` : target;
      assert.ok(files.includes(posix.normalize(name)), `${file}: ${url}`);
    }
  });
});

describe("puzzle pages", () => {
  it("have every part of the pattern", () => {
    for (const slug of PUBLISHED) {
      const html = read(`${slug}/index.html`);
      for (const id of [
        "guess", "stage", "show-answer", "answer", "guess-fraction", "run-fraction",
        "exact-fraction", "math", "reading", "seed", "copy-link",
      ]) {
        assert.ok(attributes(html, "id").includes(id), `${slug} has no #${id}`);
      }
      assert.match(html, /<h2>Change the rules<\/h2>/);
      assert.match(html, /name="guess" value=/);
    }
  });

  it("are a whole article without JavaScript", () => {
    for (const slug of PUBLISHED) {
      const html = withoutScript(read(`${slug}/index.html`));
      const article = html.slice(html.indexOf("<main>"));
      assert.match(article, /<figure>[\s\S]*<svg[\s\S]*<figcaption>/);
      assert.match(article, /<details>\s*<summary>The answer<\/summary>\s*<p><span class="fraction"/);
      assert.match(article, /<details id="math">[\s\S]*<math[\s\S]*<\/details>/);
      assert.match(article, /<details id="reading">[\s\S]*wikipedia\.org[\s\S]*doi\.org/);
      assert.doesNotMatch(article, /<details[^>]*\sopen/);
      assert.match(html, /<link rel="stylesheet" href="\.\.\/noscript\.css">/);
    }
  });

  it("hide whatever needs JavaScript from a reader without it", () => {
    for (const slug of PUBLISHED) {
      // Walk the tags, keeping count of the .live elements around each one.
      const html = withoutScript(read(`${slug}/index.html`));
      const stack = [];
      for (const [, isEnd, name, rest] of html.matchAll(/<(\/?)(\w+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>/g)) {
        if (isEnd) {
          while (stack.length && stack.pop().name !== name);
          continue;
        }
        const isLive = / class="[^"]*\blive\b/.test(rest) || stack.at(-1)?.isLive;
        if (/^(button|input|select)$/.test(name)) assert.ok(isLive, `${slug}: <${name}${rest}>`);
        if (!/^(input|meta|link|path|rect|circle|use)$/.test(name)) stack.push({ name, isLive });
      }
    }
  });

  it("keep the answers off the edge of their boxes without JavaScript, as far as the proof", () => {
    const css = (file) => readFileSync(join(SITE, file), "utf8");
    const [, side] = css("styles.css").match(/\n\.proof \{\s*padding: \S+ (\S+) /);
    assert.ok(css("noscript.css").includes(`details > :not(summary, .proof) {\n  margin-inline: ${side};`));
    // The rule reaches what stands directly in a box, so no text may be loose in one.
    for (const slug of PUBLISHED) {
      for (const [, body] of withoutScript(read(`${slug}/index.html`)).matchAll(/<\/summary>([\s\S]*?)<\/details>/g)) {
        assert.match(body, /^\s*<(p|div|ul)[ >]/, slug);
      }
    }
  });

  it("preload every module they use, and no font of the proof", () => {
    for (const slug of PUBLISHED) {
      const html = read(`${slug}/index.html`);
      assert.match(html, new RegExp(`modulepreload" href="../puzzles/${slug}/main.js"`));
      assert.match(html, /modulepreload" href="\.\.\/lib\/player\.js"/);
      assert.doesNotMatch(html, /stix/i);
    }
  });
});

describe("guesses", () => {
  const tickets = (html) =>
    [...html.matchAll(/name="guess" value="([^"]+)"><span class="option">([^<]+)</g)].map((match) => match.slice(1));

  it("are fractions or counts, with a comma in a long number", () => {
    assert.deepEqual(tickets(read("monty-hall/index.html")), [["1-3", "1 in 3"], ["1-2", "1 in 2"], ["2-3", "2 in 3"]]);
    assert.deepEqual(tickets(read("sticker-album/index.html")), [["140", "140"], ["300", "300"], ["1000", "1,000"]]);
    assert.match(read("index.html"), /href="\.\/sticker-album\/\?guess=1000">1,000</);
  });

  it("keep a heading over the tickets when the answer comes before a guess", () => {
    for (const slug of PUBLISHED) {
      const [, legend] = read(`${slug}/index.html`).match(/<legend>(.*?)<\/legend>/s);
      assert.deepEqual(
        [...legend.matchAll(/<span class="(\w+)">/g)].map((match) => match[1]),
        ["call", "called", "passed"],
      );
    }
    const css = readFileSync(new URL("../site/styles.css", import.meta.url), "utf8");
    assert.match(css, /\.booth:has\(:disabled\):not\(:has\(:checked\)\) \.passed \{\s*display: block;/);
  });
});

describe("landing page", () => {
  it("lists the published puzzles, each with its question and a live guess", () => {
    const html = read("index.html");
    const listed = [...html.matchAll(/<a href="\.\/([\w-]+)\/">/g)].map(([, slug]) => slug);
    assert.deepEqual(listed, PUBLISHED);
    assert.equal(html.match(/data-today/g).length, PUBLISHED.length);
    assert.equal(html.match(/data-today hidden/g)?.length ?? 0, PUBLISHED.length - 1);
    for (const slug of PUBLISHED) {
      assert.match(html, new RegExp(`href="./${slug}/\\?guess=`));
    }
  });
});

describe("size budgets, in bytes as written", () => {
  const KB = 1024;

  /**
   * The size of a folder's scripts for a reader of one language: the copies
   * under pt/ stand in for the modules they were made from, and the rest of
   * the folder is the same file for both.
   */
  const sizeOf = (folder, language) => {
    const scripts = (path) => files.filter((file) => posix.dirname(file) === path && file.endsWith(".js"));
    const original = (copy) => copy.slice("pt/".length).replace("strings.pt.js", "strings.en.js");
    const copies = language === "pt" ? scripts(`pt/${folder}`) : [];
    const shared = scripts(folder).filter((file) => !copies.map(original).includes(file));
    return [...shared, ...copies].reduce((sum, file) => sum + statSync(join(dist, file)).size, 0);
  };
  const hasPage = (slug, language) => files.includes(`${language === "pt" ? "pt/" : ""}${slug}/index.html`);

  // Puzzles allowed over the budget, with the limit each was given.
  // Birthday has a figure in two parts, three kinds of day and two players,
  // and since the owner asked for them, the days of the month over its year.
  // The sticker album has an album of 980 slots and one of 50 with pictures, a
  // curve with the spread of 1,000 albums on it, and guesses for each rule.
  // Gambler's ruin has a game played by hand and to its end, and the paths of
  // 200 others over it.
  // The 100 prisoners have three kinds of run in one player, two plans, each
  // with a figure of its own, and a prison of 10 that shows what is in a box.
  // Pólya's urn has an urn that shows every ball in it, and under it the paths
  // of 200 others with a tally of where they ended.
  // The St. Petersburg paradox has a game played flip by flip, runs of 1,000
  // and of a million games, and the paths of 20 other players with the levels
  // of a guess and of the exact average.
  // The secretary problem has a game played card by card, with the ranks so far
  // and then the true ones, and a plan that plays 1,000 games in four versions.
  // Penney's game has a game played flip by flip with a pattern to choose, the
  // same game with Bob first, runs of 1,000, and the exact chance of every pair.
  // The German tank problem has a raid made tank by tank, its numbers and gaps
  // on a line, and under it the guesses of three rules from 1,000 raids in piles.
  // The two envelopes have a game of keeping and swapping played by hand, and
  // the rounds of a run by what you held, under three rules for when to swap.
  const EXCEPTIONS = {
    "monty-hall": 10.5 * KB,
    birthday: 14.5 * KB,
    "sticker-album": 13.25 * KB,
    "gamblers-ruin": 9.75 * KB,
    "penneys-game": 10 * KB,
    "100-prisoners": 14.5 * KB,
    "polya-urn": 9.5 * KB,
    "st-petersburg": 11 * KB,
    secretary: 10.5 * KB,
    "german-tank": 10 * KB,
    "two-envelopes": 9.75 * KB,
  };

  // The limit of a puzzle in Portuguese, where it does not fit in the same one.
  // Its words run longer, and its copies name the modules of both languages by
  // a longer path, which takes some 100 bytes of a puzzle.
  const IN_PORTUGUESE = {
    birthday: 14.75 * KB,
    "boy-or-girl": 8.25 * KB,
    "sticker-album": 13.5 * KB,
    "gamblers-ruin": 10 * KB,
    "penneys-game": 10.5 * KB,
    "100-prisoners": 14.5 * KB,
    secretary: 10.75 * KB,
    "two-envelopes": 10 * KB,
    "polya-urn": 9.75 * KB,
  };

  it("shared code is at most 24 KB in each language", () => {
    for (const language of ["en", "pt"]) {
      const size = sizeOf("lib", language);
      assert.ok(size > 0 && size <= 24 * KB, `lib is ${size} bytes in ${language}`);
    }
  });

  it("a puzzle keeps to its budget, 8 KB unless listed, in each language", () => {
    for (const language of ["en", "pt"]) {
      for (const slug of PUBLISHED.filter((name) => hasPage(name, language))) {
        const size = sizeOf(`puzzles/${slug}`, language);
        const limit = (language === "pt" && IN_PORTUGUESE[slug]) || (EXCEPTIONS[slug] ?? 8 * KB);
        assert.ok(size > 0 && size <= limit, `${slug} is ${size} bytes in ${language}`);
      }
    }
  });
});

describe("build helpers", () => {
  it("fill in a template, and stop at a name nobody knows", () => {
    assert.equal(fill("{{a}} {{b.c}}", { a: 1, b: { c: "$&" } }), "1 $&");
    assert.throws(() => fill("{{nope}}", {}), /Nothing to put in \{\{nope\}\}/);
  });

  it("split a page into its parts", () => {
    assert.deepEqual(splitParts("<!-- one -->\n<p>1</p>\n\n<!-- two-b -->\n2\n"), {
      one: "<p>1</p>",
      "two-b": "2",
    });
  });

  it("turn LaTeX into bare MathML, and stop at a mistake", () => {
    const html = renderMath("<p>$x$</p> $$\\begin{cases} \\frac{1}{2} & a \\\\ 1 & b \\end{cases}$$");
    assertWellFormed(html);
    assert.match(html, /^<p><math><mi>x<\/mi><\/math><\/p> <div class="math-block"><math display="block">/);
    assert.doesNotMatch(html, /style=|class="(?!math-block)/);
    assert.throws(() => renderMath("$\\frac{1$"));
  });

  it("keep a formula on one line with the bracket or the comma that touches it", () => {
    const html = renderMath("<p>from $1$ to $m - 1$, whatever ($k$) and $N$ is</p>");
    assertWellFormed(html);
    assert.equal(html.match(/<span class="unbroken">/g).length, 2);
    assert.match(html, /<span class="unbroken"><math>.*?<\/math>,<\/span> whatever/);
    assert.match(html, /<span class="unbroken">\(<math><mi>k<\/mi><\/math>\)<\/span> and <math>/);
    assert.match(html, /^<p>from <math><mn>1<\/mn><\/math> to /);
  });

  it("list pages for offline reading by their address", () => {
    assert.deepEqual(
      precacheList(["index.html", "a/index.html", "sw.js", "noscript.css", "CNAME", "fonts/stix-two-math.woff2", "fonts/chango.woff2"]),
      ["./", "./a/", "./fonts/chango.woff2"],
    );
  });
});

describe("validation", () => {
  const puzzle = readJson("../site/puzzles/monty-hall/puzzle.json");
  const refs = readJson("../site/puzzles/monty-hall/refs.json");
  const broken = (changes) => () => validatePuzzle({ ...puzzle, ...changes }, "monty-hall");

  it("accepts the order of twelve and what is there", () => {
    assert.equal(validateOrder(ORDER).length, 12);
    assert.throws(() => validateOrder(["a", "a"]), /repeats/);
    assert.throws(() => validateOrder(["A b"]), /not a slug/);
  });

  it("names what is wrong with a puzzle", () => {
    assert.throws(broken({ slug: "other" }), /slug must match/);
    assert.throws(broken({ question: "word ".repeat(41).trim() }), /over 40 words/);
    assert.throws(broken({ summary: " x" }), /summary/);
    assert.throws(broken({ guess: { prompt: "x", options: [{ num: 3, den: 2 }, { num: 1, den: 2 }] } }), /fraction/);
    assert.throws(broken({ guess: { prompt: "x", options: [{ num: 140 }, { num: 1, den: 2 }] } }), /all be counts/);
    assert.throws(broken({ guess: { prompt: "x", options: [{ num: 140 }, { num: 0 }] } }), /all be counts/);
    broken({ guess: { prompt: "x", options: [{ num: 140 }, { num: 1000 }] } })();
    broken({ guess: { prompt: "x", options: [{ num: 0, label: "0%" }, { num: 25, label: "25%" }] } })();
    assert.throws(broken({ guess: { prompt: "x", options: [{ num: 0, label: "" }, { num: 25 }] } }), /all be counts/);
    assert.throws(broken({ params: { host: { values: ["a"], initial: "b" } } }), /params\.host/);
    assert.throws(broken({ params: { size: { min: 5, max: 9, initial: 4 } } }), /params\.size/);
    assert.throws(broken({ params: { seed: { values: ["a"], initial: "a" } } }), /reserved/);
  });

  it("wants a Wikipedia article and a primary source that can be found", () => {
    assert.throws(() => validateRefs(refs.slice(0, 1), "x"), /no primary/);
    assert.throws(() => validateRefs(refs.slice(1), "x"), /no wikipedia/);
    assert.throws(() => validateRefs([refs[0], { ...refs[1], doi: "nope" }], "x"), /DOI or an https URL/);
  });

  it("takes a source that is only in print, beside one that can be found", () => {
    const { doi, ...printed } = { ...refs[1], online: false, locator: "2, 241" };
    assert.ok(doi);
    validateRefs([...refs, printed], "x");
    assert.throws(() => validateRefs([refs[0], printed], "x"), /no primary/);
    assert.throws(() => validateRefs([...refs, { ...printed, online: true }], "x"), /DOI or an https URL/);
    assert.throws(() => validateRefs([...refs, { ...printed, locator: undefined }], "x"), /DOI or an https URL/);
    assert.throws(() => validateRefs([...refs, { ...printed, doi: "nope" }], "x"), /DOI or an https URL/);
    assert.doesNotMatch(renderReference(printed), /<a /);
    assert.match(renderReference(refs[1]), /<a href="https:\/\/doi\.org\//);
  });
});
