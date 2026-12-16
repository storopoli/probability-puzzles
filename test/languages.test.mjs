import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { after, before, describe, it } from "node:test";

import { build, renderMath, splitParts } from "../scripts/build.mjs";
import { DRAWN, listFiles, missingFrom, moduleGraph, PORTUGUESE, TRANSLATION } from "../scripts/languages.mjs";
import { translateParts, translatePuzzle, translateRefs } from "../scripts/validate.mjs";
import { start as startNotFound } from "../site/not-found.js";
import { strings as english } from "../site/strings.en.js";
import { strings as portuguese } from "../site/strings.pt.js";
import { attributes } from "./markup.mjs";
import { readCharacters, readTables } from "./woff2.mjs";

const ROOT = new URL("../", import.meta.url).pathname;
const SITE = join(ROOT, "site");
const readText = (...path) => readFileSync(join(...path), "utf8");
const readJson = (...path) => JSON.parse(readText(...path));

const FOLDERS = readdirSync(join(SITE, "puzzles"));
const PUBLISHED = readJson(ROOT, "puzzles.json").filter(
  (slug) => FOLDERS.includes(slug) && readJson(SITE, "puzzles", slug, "puzzle.json").published,
);
const missing = (slug) => missingFrom(join(SITE, "puzzles", slug));
const TRANSLATED = PUBLISHED.filter((slug) => !missing(slug).length);

/**
 * Words that are right in both languages, beside the names of people. Add one
 * here only when a Portuguese reader would write it the same way.
 */
const SAME_WORDS = new Set([
  // Names.
  "monty", "hall", "alice", "carol", "dave", "bayes", "smith", "pascal", "huygens", "walter",
  "penney", "conway", "odlyzko", "martin", "gardner", "johannes", "kepler", "ferguson", "höhle",
  "held", "maurice", "kraitchik", "barry", "nalebuff", "chalmers", "pólya", "nicolas", "daniel",
  "bernoulli", "feller", "cramer",
  // Words that both languages have, and words of a title in English.
  "chance", "editor", "github", "link", "total", "problem", "ante", "chances", "serve", "define",
  "some", "zero", "capture", "compare", "envelopes", "envelope", "site", "decide", "beta",
  "binomial",
  // The owner's choice: Brazilians who program say "seed", and not "semente".
  "seed",
]);

/** The shared texts whose English word the Portuguese one keeps: "Seed aleatória". */
const KEPT_TEXTS = new Set(["seed"]);

/**
 * Numbers that only one language writes in digits, by the place they are in,
 * such as "birthday/answer": ["23"]. Keep it empty if you can.
 */
const NUMBER_EXCEPTIONS = {
  // The number of a section, which is 5.1 in both languages.
  "penneys-game/refs/10.1007/978-3-642-82456-2_14": ["5.1", "5,1"],
};

/** Letters that stand for a word in a formula: boy and girl are menino and menina, M and F. */
const LETTERS = { "boy-or-girl": { B: "M", G: "F" } };

let dist;
let files;
const read = (file) => readText(dist, file);

before(async () => {
  dist = await build(mkdtempSync(join(tmpdir(), "probability-puzzles-")));
  files = listFiles(dist);
});
after(() => rmSync(dist, { recursive: true, force: true }));

const decode = (text) =>
  text.replaceAll("&nbsp;", " ").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
/** What can be read in markup, with the names that a screen reader says. */
const textOf = (markup) =>
  decode([markup.replace(/<[^>]*>/g, " "), ...attributes(markup, "aria-label")].join(" "));
const bodyOf = (html) => html.slice(html.indexOf("<body"));
const withoutMath = (markup) => markup.replace(/<math[\s\S]*?<\/math>/g, " ");
const withoutSign = (html) => html.replace(/<nav class="languages"[\s\S]*?<\/nav>/, "");
const detailsOf = (html, id) => html.match(new RegExp(`<details id="${id}">[\\s\\S]*?</details>`))[0];

/** The tags of markup in order, with every attribute that is not text. */
const skeleton = (markup) =>
  [...markup.matchAll(/<\/?[a-z][^>]*>/g)].map(([tag]) =>
    tag.replace(/ (aria-label|title|alt)="[^"]*"/g, " $1").replace(/ (href|src)="(?:\.\.?\/)+(?:pt\/)?/g, ' $1="'),
  );

/** The numbers in digits, sorted, each once: 0,493 in Portuguese is 0.493. */
function numbersIn(text, language) {
  const numbers = text.match(/\d+(?:[.,]\d+)*/g) ?? [];
  const inEnglish = numbers.map((number) => (language === "pt" ? PORTUGUESE.number(number) : number));
  return [...new Set(inEnglish.map((number) => number.replace(/(?<=\d),(?=\d{3}\b)/g, "")))].sort();
}

function assertSameNumbers(where, en, pt) {
  const allowed = NUMBER_EXCEPTIONS[where] ?? [];
  const keep = (numbers) => numbers.filter((number) => !allowed.includes(number));
  assert.deepEqual(keep(numbersIn(pt, "pt")), keep(numbersIn(en, "en")), `${where}: the numbers differ`);
}

/** Every text and function in an object, by its path: [["guess.prompt", …]] */
const leaves = (value, path = "") =>
  value !== null && typeof value === "object"
    ? Object.entries(value).flatMap(([key, inner]) => leaves(inner, path ? `${path}.${key}` : key))
    : [[path, value]];
const shapeOf = (value) =>
  leaves(value)
    .map(([path, leaf]) => `${path}: ${typeof leaf}${typeof leaf === "function" ? ` of ${leaf.length}` : ""}`)
    .sort();

describe("the words of both languages", () => {
  /** The words of play, and those of drawings that only the build makes. */
  const importWords = async (slug, code) => {
    const load = (name) => import(`../site/puzzles/${slug}/${name}`);
    const hasDrawn = existsSync(join(SITE, "puzzles", slug, DRAWN.en));
    return { ...(await load(`strings.${code}.js`)), ...(hasDrawn && (await load(DRAWN[code]))) };
  };

  it("are the same texts and functions, in the shared file and in each puzzle", async () => {
    assert.deepEqual(shapeOf(portuguese), shapeOf(english));
    for (const slug of TRANSLATED) {
      const [en, pt] = [await importWords(slug, "en"), await importWords(slug, "pt")];
      assert.deepEqual(shapeOf(pt), shapeOf(en), slug);
    }
  });

  it("are translated: no text is the same in both", async () => {
    const same = (en, pt) => {
      const theirs = Object.fromEntries(leaves(pt));
      return leaves(en).filter(([path, text]) => typeof text === "string" && text === theirs[path]);
    };
    assert.deepEqual(same(english, portuguese), []);
    for (const slug of TRANSLATED) {
      const [en, pt] = [await importWords(slug, "en"), await importWords(slug, "pt")];
      assert.deepEqual(same(en, pt), [], slug);
    }
  });
});

describe("a translation", () => {
  it("is whole or not there at all", () => {
    for (const slug of FOLDERS) {
      const lacking = missing(slug);
      assert.ok(
        !lacking.length || TRANSLATION.every((name) => lacking.includes(name)),
        `${slug} still needs ${lacking.join(", ")} before it has a page in Portuguese`,
      );
    }
  });

  it("is there for every published puzzle", () => {
    assert.deepEqual(PUBLISHED.filter((slug) => !TRANSLATED.includes(slug)), []);
  });

  it("has the same elements, ids, classes, data and drawings in every part", () => {
    for (const slug of TRANSLATED) {
      const folder = join(SITE, "puzzles", slug);
      const [en, pt] = ["page.html", "page.pt.html"].map((file) => splitParts(readText(folder, file)));
      for (const name of Object.keys(pt)) assert.deepEqual(skeleton(pt[name]), skeleton(en[name]), `${slug}/${name}`);
      const [math, matematica] = ["math.html", "math.pt.html"].map((file) => skeleton(readText(folder, file)));
      assert.deepEqual(matematica, math, `${slug}/math`);
    }
  });

  it("has the same numbers in every part", () => {
    for (const slug of TRANSLATED) {
      const folder = join(SITE, "puzzles", slug);
      const [en, pt] = ["page.html", "page.pt.html"].map((file) => splitParts(readText(folder, file)));
      for (const name of Object.keys(pt)) assertSameNumbers(`${slug}/${name}`, textOf(en[name]), textOf(pt[name]));

      const texts = ({ question, summary, guess }) => ({ question, summary, prompt: guess.prompt });
      const [puzzle, enigma] = ["puzzle.json", "puzzle.pt.json"].map((file) => texts(readJson(folder, file)));
      for (const name of Object.keys(puzzle)) assertSameNumbers(`${slug}/${name}`, puzzle[name], enigma[name]);

      const { notes } = readJson(folder, "refs.pt.json");
      for (const ref of readJson(folder, "refs.json").filter(({ comment, kind }) => comment && kind === "primary")) {
        const name = ref.doi ?? ref.url ?? ref.title;
        assertSameNumbers(`${slug}/refs/${name}`, ref.comment, notes[name]);
      }
    }
  });

  it("has the same derivation, paragraph by paragraph and formula by formula", () => {
    const FORMULA = /\$\$[^$]+\$\$|\$[^$]+\$/g;
    const blocks = (source) => source.trim().split(/\n\n+/);
    const formulas = (block) => (block.match(FORMULA) ?? []).map((one) => one.replace(/\\text\{[^}]*\}/g, "\\text{}")).sort();
    for (const slug of TRANSLATED) {
      const letters = LETTERS[slug] ?? {};
      const translated = (formula) => formula.replace(/\b[A-Z]+\b/g, (name) => name.replace(/./g, (letter) => letters[letter] ?? letter));
      const [en, pt] = ["math.html", "math.pt.html"].map((file) => blocks(readText(SITE, "puzzles", slug, file)));
      assert.equal(pt.length, en.length, `${slug}: the derivation has other paragraphs`);
      en.forEach((block, i) => {
        const where = `${slug}/math/${i + 1}`;
        assert.deepEqual(formulas(pt[i]), formulas(block).map(translated).sort(), where);
        assertSameNumbers(where, block.replace(FORMULA, " "), pt[i].replace(FORMULA, " "));
      });
    }
  });
});

describe("the two editions", () => {
  const both = (slug) => [read(`${slug}/index.html`), read(`pt/${slug}/index.html`)];
  const portuguesePages = () => files.filter((file) => file.startsWith("pt/") && file.endsWith(".html"));

  it("have a landing page and a page for each translated puzzle, in their language", () => {
    const expected = ["pt/index.html", ...TRANSLATED.map((slug) => `pt/${slug}/index.html`)];
    assert.deepEqual(portuguesePages(), expected.sort());
    for (const page of files.filter((file) => file.endsWith(".html"))) {
      const tag = page.startsWith("pt/") ? "pt-BR" : "en";
      assert.match(read(page), new RegExp(`^<!doctype html>\\s*<html lang="${tag}"[ >]`, "i"), page);
    }
    const listed = [...read("pt/index.html").matchAll(/<a href="\.\/([\w-]+)\/">/g)].map(([, slug]) => slug);
    assert.deepEqual(listed, TRANSLATED);
  });

  it("draw the same page around other words, with the same run in the figure", () => {
    // The derivation is compared above, and the references of one language are
    // not those of the other. The neighbours differ until all are translated.
    const page = (html) =>
      skeleton(
        withoutMath(withoutSign(bodyOf(html)))
          .replace(/<details id="(math|reading)">[\s\S]*?<\/details>/g, "")
          .replace(/<nav class="neighbours">[\s\S]*?<\/nav>/, ""),
      );
    for (const slug of TRANSLATED) {
      const [en, pt] = both(slug);
      assert.deepEqual(page(pt), page(en), slug);
      const numbers = (html) => textOf(withoutMath(withoutSign(html.slice(html.indexOf("<main>"), html.indexOf('<details id="math">')))));
      assertSameNumbers(slug, numbers(en), numbers(pt));
    }
  });

  it("write the numbers in formulas with the marks of the language", () => {
    assert.match(renderMath("$0.493$"), /<mn>0\.493<\/mn>/);
    assert.match(renderMath("$0.493$", PORTUGUESE.number), /<mn>0,493<\/mn>/);
    for (const slug of TRANSLATED) {
      const numbers = (html) => [...html.matchAll(/<mn>([^<]+)<\/mn>/g)].map(([, number]) => number);
      const [en, pt] = both(slug).map(numbers);
      assert.deepEqual([...pt].map(PORTUGUESE.number).sort(), [...en].sort(), slug);
    }
  });

  it("link to each other, in the head and from the button in the header", () => {
    const pairs = [["index.html", "pt/index.html"], ...TRANSLATED.map((slug) => [`${slug}/index.html`, `pt/${slug}/index.html`])];
    for (const [en, pt] of [...pairs, ...pairs.map(([a, b]) => [b, a])]) {
      const html = read(en);
      const tag = pt.startsWith("pt/") ? "pt-BR" : "en";
      const leadsTo = (href) => posix.normalize(posix.join(posix.dirname(en), href, "index.html"));
      const [, ...alternates] = html.split('<link rel="alternate" ').map((rest) => rest.slice(0, rest.indexOf(">")));
      assert.equal(alternates.length, 1, en);
      const [, hreflang, href] = alternates[0].match(/^hreflang="([^"]+)" href="([^"]+)"$/);
      assert.deepEqual([hreflang, leadsTo(href)], [tag, pt], en);
      const sign = html.match(/<nav class="languages"[\s\S]*?<\/nav>/)[0];
      assert.deepEqual(attributes(sign, "href").map(leadsTo), [pt], en);
      assert.deepEqual(attributes(sign, "hreflang"), [tag], en);
      assert.equal(sign.includes('id="twin"'), en !== "index.html" && en !== "pt/index.html", en);
    }
  });

  it("name both languages on every page, with the page's own marked", () => {
    for (const page of files.filter((file) => file.endsWith(".html"))) {
      const header = read(page).match(/<header[\s\S]*?<\/header>/)[0];
      const isPortuguese = page.startsWith("pt/");
      const [mine, theirs] = isPortuguese ? ["Português", "English"] : ["English", "Português"];
      assert.match(header, new RegExp(`<span lang="[^"]+" aria-current="true">${mine}</span>`), page);
      assert.match(header, new RegExp(`<a [^>]*lang="[^"]+"[^>]*>${theirs}</a>`), page);
      assert.ok(header.indexOf("English") < header.indexOf("Português"), page);
    }
  });

  it("draw both flags on the one button, with the tick on the flag of the page's own language", () => {
    for (const page of files.filter((file) => file.endsWith(".html"))) {
      const sign = read(page).match(/<nav class="languages"[\s\S]*?<\/nav>/)[0];
      // The drawing comes after the two names, and says nothing to a screen reader.
      assert.match(sign, /<\/(?:a|span)><svg class="flags"[^>]*aria-hidden="true">/, page);
      for (const part of ["us", "br", "tick us-tick", "tick br-tick"]) assert.equal(sign.split(`class="${part}"`).length, 2, page);
    }
    // English is the first name, so its place says which flag is the page's own.
    const css = readText(SITE, "styles.css");
    assert.match(css, /\.languages > \[aria-current\]:first-child ~ \.flags \.br,\n\.languages > a:first-child ~ \.flags \.us \{\s*opacity: 0\.\d+;/);
    assert.match(css, /\.languages > \[aria-current\]:first-child ~ \.flags \.br-tick,\n\.languages > a:first-child ~ \.flags \.us-tick \{\s*display: none;/);
  });

  it("send a puzzle without a translation to the Portuguese landing page", () => {
    for (const slug of PUBLISHED.filter((name) => !TRANSLATED.includes(name))) {
      const html = read(`${slug}/index.html`);
      assert.doesNotMatch(html, /rel="alternate"|id="twin"/, slug);
      assert.match(html, /<nav class="languages"[^>]*>.*<a href="\.\.\/pt\/" lang="pt-BR"/, slug);
    }
  });

  it("leave no English on a Portuguese page", () => {
    const wordsOf = (markup) => new Set(textOf(markup).toLowerCase().match(/\p{L}{4,}/gu));
    const sources = (html) =>
      html.includes('<details id="reading">')
        ? html.replace(/<a href="https:\/\/[^>]*>[\s\S]*?<\/a>|<i>[\s\S]*?<\/i>/g, " ").replace(/<li>[^<]*\(\d{4}\)/g, "<li>")
        : html;
    for (const page of portuguesePages()) {
      assert.deepEqual(attributes(read(page), "lang"), ["pt-BR", "en", "pt-BR"], `${page}: the page, the link, and its own name`);
      const [pt, en] = [page, page.slice("pt/".length)].map((file) => sources(withoutSign(read(file))));
      const head = (html) => [html.match(/<title>(.*?)<\/title>/)[1], ...attributes(html, "content").slice(2)].join(" ");
      const text = textOf(bodyOf(pt));
      for (const [name, sentence] of leaves(english).filter(([, one]) => typeof one === "string")) {
        if (KEPT_TEXTS.has(name)) continue;
        assert.ok(!text.includes(sentence), `${page} says "${sentence}" (${name})`);
      }
      const mine = wordsOf(bodyOf(en));
      const left = [...wordsOf(bodyOf(pt))].filter((word) => mine.has(word) && !SAME_WORDS.has(word));
      assert.deepEqual(left, [], `${page} has words of the English page`);
      const heads = [...wordsOf(head(pt))].filter((word) => wordsOf(head(en)).has(word) && !SAME_WORDS.has(word));
      assert.deepEqual(heads, ["website"], `${page} has English in its <head>`);
    }
  });

  it("have a glyph for every character, in each font it is set in", () => {
    const font = (name) => readCharacters(readTables(readFileSync(join(SITE, "fonts", `${name}.woff2`))));
    const lacks = (name, text) => [...new Set(text)].filter((character) => character.trim() && !font(name).has(character));
    const alphabet = "áàâãéêíóôõúç".normalize("NFC");
    const letters = `${alphabet}${alphabet.toUpperCase()}ªº“”`;
    const played = ["strings.pt.js", ...TRANSLATED.map((slug) => `puzzles/${slug}/strings.pt.js`)]
      .map((file) => readText(SITE, file).replace(/^\s*(\/\/|\/?\*).*$/gm, ""))
      .join("");
    const pages = portuguesePages().map(read);
    // The references are in the fonts of the proof.
    const withoutSources = (html) => html.replace(/<ul class="proof">[\s\S]*?<\/ul>/, "");
    const talk = letters + played + pages.map((html) => textOf(withoutSources(withoutMath(html)))).join("");
    // No Latin file has ≈, which comes from the reader's own fonts in English too.
    for (const name of ["chango", "figtree"]) assert.deepEqual(lacks(name, talk), ["≈"], name);

    const proofs = TRANSLATED.map((slug) => detailsOf(read(`pt/${slug}/index.html`), "math"));
    const sources = TRANSLATED.map((slug) => detailsOf(read(`pt/${slug}/index.html`), "reading"));
    const prose = letters + [...proofs, ...sources].map((html) => textOf(withoutMath(html))).join("");
    // Nor has one the ő of Erdős, in the references of both languages.
    for (const name of ["stix-two-text", "stix-two-text-italic"]) assert.deepEqual(lacks(name, prose), ["ő"], name);
    const formulas = proofs.flatMap((html) => html.match(/<math[\s\S]*?<\/math>/g)).map(textOf).join("");
    assert.deepEqual(lacks("stix-two-math", letters + formulas), []);
  });
});

describe("the scripts of both languages", () => {
  const isWords = (file) => /(^|\/)strings\.\w+\.js$/.test(file);
  const entries = (page) => [...attributes(read(page), "data-entry"), ...attributes(read(page), "modulepreload")];

  it("bring a reader the words of one language only", () => {
    for (const page of files.filter((file) => file.endsWith(".html") && file !== "404.html")) {
      const code = page.startsWith("pt/") ? "pt" : "en";
      const preloaded = [...read(page).matchAll(/modulepreload" href="([^"]+)"/g)].map(([, href]) => posix.join(posix.dirname(page), href));
      const loaded = entries(page).flatMap((entry) => [...moduleGraph(dist, posix.join("lib", entry))]);
      const words = [...new Set([...preloaded, ...loaded])].filter(isWords);
      assert.ok(words.every((file) => file.endsWith(`strings.${code}.js`)), `${page} loads ${words}`);
      if (page.split("/").length > (code === "pt" ? 2 : 1)) {
        assert.equal(words.length, 2, page);
        assert.deepEqual(new Set(preloaded), new Set(loaded), page);
      }
    }
  });

  it("are the same code: a copy differs in its imports and nothing else", () => {
    const copies = files.filter((file) => /^pt\/.*\.js$/.test(file) && !isWords(file));
    assert.ok(copies.length >= 2 + 2 * TRANSLATED.length);
    const withoutImports = (source) => source.replace(/ from "[^"]+";$/gm, "");
    for (const file of copies) {
      assert.equal(withoutImports(read(file)), withoutImports(read(file.slice("pt/".length))), file);
      assert.ok([...moduleGraph(dist, file)].some(isWords), `${file} has no words, and needs no copy`);
    }
  });

  it("are all kept for reading offline, with the pages", () => {
    const list = JSON.parse(read("sw.js").match(/const PRECACHE = (\[[\s\S]*?\]);/)[1]);
    for (const file of files.filter((name) => name.startsWith("pt/"))) {
      assert.ok(list.includes(`./${file.replace(/index\.html$/, "")}`), file);
    }
    for (const slug of PUBLISHED) assert.ok(list.includes(`./${slug}/`), slug);
  });

  it("do not bring the glossary or the sources of a translation to the site", () => {
    assert.ok(existsSync(join(SITE, "GLOSSARY.pt.md")));
    for (const file of files) assert.doesNotMatch(file, /\.(md|mjs)$|\.pt\.(html|json)$|^(?!pt\/).*strings\.pt\.js$/);
  });
});

describe("the page for an address that is missing", () => {
  const HOME = new URL("../site/", import.meta.url).href;

  /** Just enough of a document for not-found.js. */
  function open(path) {
    const element = (text, more) => ({ textContent: text, dataset: {}, ...more });
    const current = element("English", { lang: "en" });
    const other = element("Português", { lang: "pt-BR", hreflang: "pt-BR" });
    const children = [current, other];
    other.parentElement = { prepend: (child) => children.sort((a) => (a === child ? -1 : 1)) };
    const heading = element(english.notFoundTitle, { dataset: { pt: portuguese.notFoundTitle } });
    const home = element(english.notFoundLink, { dataset: { pt: portuguese.notFoundLink } });
    const document = {
      documentElement: { lang: "en" },
      title: english.notFoundTitle,
      getElementById: () => home,
      querySelector: (selector) => (selector === "h1" ? heading : { children }),
      querySelectorAll: () => [heading, home],
    };
    startNotFound(document, { location: { href: new URL(path, HOME).href } });
    const sign = children.map(({ textContent, lang }) => `${textContent} ${lang}`);
    return { lang: document.documentElement.lang, title: document.title, home: home.href, label: home.textContent, sign, other };
  }

  it("speaks English anywhere but under pt/", () => {
    for (const path of ["typo", "typo/", "a/b/", "ptolemy"]) {
      const page = open(path);
      assert.deepEqual([page.lang, page.title, page.home, page.label], ["en", "Page not found", HOME, english.notFoundLink]);
      assert.equal(page.other.href, `${HOME}pt/`);
    }
  });

  it("speaks Portuguese under pt/, with English still the first name on the button", () => {
    for (const path of ["pt/typo", "pt/typo/"]) {
      const page = open(path);
      assert.deepEqual([page.lang, page.title, page.home], ["pt-BR", portuguese.notFoundTitle, `${HOME}pt/`]);
      assert.equal(page.label, portuguese.notFoundLink);
      assert.deepEqual(page.sign, ["English en", "Português pt-BR"]);
      assert.deepEqual([page.other.href, page.other.hreflang], [HOME, "en"]);
    }
  });

  it("has every text in both languages", () => {
    const html = read("404.html");
    for (const name of ["notFoundTitle", "notFound", "notFoundLink"]) {
      assert.ok(html.includes(`data-pt="${portuguese[name]}">${english[name]}<`), name);
    }
    assert.match(html, /<noscript><p lang="pt-BR">/);
  });
});

describe("validation of a translation", () => {
  const folder = join(SITE, "puzzles/monty-hall");
  const puzzle = readJson(folder, "puzzle.json");
  const words = readJson(folder, "puzzle.pt.json");

  it("keeps the numbers of a puzzle and takes only its words", () => {
    const translated = translatePuzzle(puzzle, words);
    assert.equal(translated.question, words.question);
    assert.deepEqual([translated.slug, translated.params], [puzzle.slug, puzzle.params]);
    assert.deepEqual(translated.guess.options, puzzle.guess.options);
    assert.throws(() => translatePuzzle(puzzle, { ...words, params: {} }), /params is no text/);
    assert.throws(() => translatePuzzle(puzzle, { ...words, title: undefined }), /puzzle\.pt\.json: title/);
  });

  it("wants the words on a ticket translated, and lets a number be", () => {
    const option = (label) => ({ ...puzzle, guess: { ...puzzle.guess, options: [{ num: 0, label }, { num: 1, label: "25%" }] } });
    assert.throws(() => translatePuzzle(option("never"), words), /guess\.labels needs "never"/);
    const labels = { never: "nunca" };
    const { guess } = translatePuzzle(option("never"), { ...words, guess: { ...words.guess, labels } });
    assert.deepEqual(guess.options.map(({ label }) => label), ["nunca", "25%"]);
  });

  it("stops at a part with words that is not translated, and at one without", () => {
    const parts = { art: '<svg><path d="M0 0"/></svg>', answer: "<p>Yes.</p>" };
    assert.deepEqual(translateParts(parts, { answer: "<p>Sim.</p>" }, "x"), { ...parts, answer: "<p>Sim.</p>" });
    assert.throws(() => translateParts(parts, {}, "x"), /"answer" has words to translate/);
    assert.throws(() => translateParts(parts, { answer: "<p>Sim.</p>", art: "<svg></svg>" }, "x"), /"art" has no words/);
    assert.throws(() => translateParts(parts, { answer: "<p>Sim.</p>", ansver: "" }, "x"), /no part "ansver"/);
  });

  it("wants a note for each source that has one, and for no other", () => {
    const refs = readJson(folder, "refs.json");
    const { wikipedia, notes } = readJson(folder, "refs.pt.json");
    const translated = translateRefs(refs, { wikipedia, notes }, "x");
    assert.equal(translated[0].title, wikipedia.title);
    assert.deepEqual(translated.slice(1).map(({ title }) => title), refs.slice(1).map(({ title }) => title));
    const [first, ...others] = Object.entries(notes);
    assert.throws(() => translateRefs(refs, { wikipedia, notes: Object.fromEntries(others) }, "x"), new RegExp(`needs "${first[0]}"`));
    assert.throws(() => translateRefs(refs, { wikipedia, notes: { ...notes, other: "x" } }, "x"), /no note for "other"/);
    assert.throws(() => translateRefs(refs, { wikipedia: { title: "x", url: "https://example.test/" }, notes }, "x"), /must be an article/);
  });
});
