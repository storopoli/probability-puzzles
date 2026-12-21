// Builds dist/ from site/: fills in the templates in each language, turns
// LaTeX into MathML, and lists every file for the service worker. Scripts,
// styles and fonts are copied as they were written; languages.mjs says how
// the scripts get their Portuguese words.

import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import temml from "temml";

import { strings as english } from "../site/strings.en.js";
import { ENGLISH, listFiles, missingFrom, moduleGraph, PORTUGUESE, stagePortuguese } from "./languages.mjs";
import { translateParts, translatePuzzle, translateRefs, validateOrder, validatePuzzle, validateRefs } from "./validate.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const SITE = join(ROOT, "site");

const CSP =
  "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

// Sources that the browser never asks for. The Portuguese words are sources
// too: what the browser gets is their copy under pt/.
const NOT_COPIED = /\.(html|json|mjs|md|pt\.js)$/;
const COPIED_ANYWAY = new Set(["manifest.json"]);

// Left out of the list for offline reading: the worker itself, the stylesheet
// for readers without JavaScript (who have no worker), the fonts of the proof
// (kept on first use), the font licence, and CNAME, which only tells GitHub
// Pages the site's domain.
const NOT_PRECACHED = /^(sw\.js|noscript\.css|fonts\/stix-.*|fonts\/OFL\.txt|CNAME)$/;

const read = (...path) => readFileSync(join(...path), "utf8");
const readJson = (...path) => JSON.parse(read(...path));

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Replace every {{name}}, where a name may be a path such as t.answer. */
export function fill(template, values) {
  return template.replace(/\{\{([\w.-]+)\}\}/g, (_, name) => {
    const value = name.split(".").reduce((object, key) => object?.[key], values);
    if (value === undefined) throw new Error(`Nothing to put in {{${name}}}`);
    return value;
  });
}

/** Split a file into the parts that start with a comment: <!-- name --> */
export function splitParts(source) {
  const [, ...pieces] = source.split(/^<!-- ([\w-]+) -->$/m);
  const parts = {};
  for (let i = 0; i < pieces.length; i += 2) parts[pieces[i]] = pieces[i + 1].trim();
  return parts;
}

/**
 * LaTeX between $…$ and $$…$$ becomes MathML; a mistake throws. Formulas are
 * written with the marks of English, 0.493, in every language: `number` turns
 * them into those of the page.
 */
export function renderMath(source, number = ENGLISH.number) {
  const toMathml = (latex, displayMode) =>
    temml
      .renderToString(latex.trim(), { displayMode, throwOnError: true })
      .replace(/ (?:style|class)="[^"]*"/g, "")
      .replace(/(?<=<mn>)[^<]+/g, number);
  return source
    .replace(/\$\$([^$]+)\$\$/g, (_, latex) => `<div class="math-block">${toMathml(latex, true)}</div>`)
    .replace(/(\(?)\$([^$]+)\$([,.;:)]*)/g, (_, open, latex, marks) => {
      const math = toMathml(latex, false);
      // A bracket or a comma next to a formula stays on its line.
      return open || marks ? `<span class="unbroken">${open}${math}${marks}</span>` : math;
    });
}

export function renderReference(ref, strings = english) {
  const url = ref.doi ? `https://doi.org/${ref.doi}` : ref.url;
  const title = escapeHtml(ref.title);
  const link = url ? `<a href="${escapeHtml(url)}">${title}</a>` : title;
  const comment = ref.comment ? ` (${escapeHtml(ref.comment)})` : "";
  if (ref.kind === "wikipedia") return `<li>${strings.wikipedia}: ${link}${comment}.</li>`;
  const locator = ref.locator ? ` ${escapeHtml(ref.locator)}` : "";
  return `<li>${escapeHtml(ref.authors)} (${ref.year}). ${link}${comment}. <i>${escapeHtml(ref.source)}</i>${locator}.</li>`;
}

// A guess is a fraction, or a count when it has no denominator. A count can
// have a label for its ticket, such as "25%".
const optionValue = ({ num, den }) => (den ? `${num}-${den}` : `${num}`);
const optionLabel = ({ num, den, label }, { strings, formatNumber }) =>
  label ?? (den ? strings.ratio(num, den) : formatNumber(num));

const round = (x) => Number(x.toFixed(1));

/**
 * A prize wheel around (0, 0): wedges in three colours, a rim with a peg at
 * every join, and a hub. The small one is the site's mark, and the one on the
 * landing page has a wedge for each of the twelve puzzles.
 */
function renderWheel(wedges) {
  const at = (i, r) => {
    const angle = (2 * Math.PI * i) / wedges;
    return `${round(r * Math.sin(angle))} ${round(-r * Math.cos(angle))}`;
  };
  const each = (draw) => Array.from({ length: wedges }, (_, i) => draw(i)).join("");
  const colours = ["pink", "lemon", "teal"];
  return `<g class="wheel"><circle class="rim" r="50"/>${each(
    (i) => `<path class="${colours[i % 3]}" d="M0 0L${at(i, 42)}A42 42 0 0 1 ${at(i + 1, 42)}Z"/>`,
  )}${each((i) => {
    const [cx, cy] = at(i, 46).split(" ");
    return `<circle class="bulb" cx="${cx}" cy="${cy}" r="${wedges > 6 ? 1.6 : 3}"/>`;
  })}<circle class="rim" r="11"/><circle class="lemon" r="6"/></g>`;
}

/** What the wheel stops at. */
const POINTER = '<path class="pointer" d="M-9-56H9L0-37Z"/>';

const MARK = `<svg class="mark" viewBox="-52 -58 104 110" aria-hidden="true">${renderWheel(6)}${POINTER}</svg>`;

/** Only its upper half shows, behind the first stall of the landing page. */
const WHEEL = `<svg class="big-wheel" viewBox="-54 -58 108 62" aria-hidden="true">${renderWheel(12)}${POINTER}</svg>`;

/** Stars with four points, as [x, y, size, colour]. */
const STARS = `<svg class="stars" viewBox="0 0 104 60" aria-hidden="true">${[
  [84, 20, 15, "lemon"],
  [56, 12, 7, "pink"],
  [64, 40, 9, "teal"],
  [96, 48, 6, "violet"],
  [34, 26, 5, "lemon"],
  [12, 14, 4, "tangerine"],
]
  .map(([x, y, r, colour]) => {
    const q = round(r / 6);
    return `<path class="${colour}" d="M${x} ${y - r}Q${x + q} ${y - q} ${x + r} ${y}Q${x + q} ${y + q} ${x} ${y + r}Q${x - q} ${y + q} ${x - r} ${y}Q${x - q} ${y - q} ${x} ${y - r}Z"/>`;
  })
  .join("")}</svg>`;

/** The striped roof of a stall, with a bulb where two scallops meet. */
function renderAwning(stripes = 11) {
  const width = 32;
  const colour = (i) => (i % 2 ? "cloth" : "cherry");
  const each = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join("");
  return `<svg class="awning" viewBox="0 0 ${stripes * width} 50" aria-hidden="true">${each(
    stripes,
    (i) => {
      const x = i * width;
      // The roof narrows a little towards the top, as a canopy does.
      const top = (edge) => round(16 + (edge * (stripes * width - 32)) / (stripes * width));
      return `<path class="${colour(i)}" d="M${top(x)} 0H${top(x + width)}L${x + width} 26V32A16 16 0 0 1 ${x} 32V26Z"/>`;
    },
  )}<path class="fold" d="M0 26H${stripes * width}V30H0Z"/>${each(
    stripes + 1,
    (i) => `<circle class="bulb" cx="${Math.min(Math.max(i * width, 5), stripes * width - 5)}" cy="33" r="4"/>`,
  )}</svg>`;
}

const AWNING = renderAwning();

function renderPlayer(strings) {
  return `<div class="controls">
    <button type="button" class="pink-key" data-action="play"></button>
    <button type="button" class="quiet" data-action="skip">${strings.skipToResult}</button>
    <button type="button" class="quiet" data-action="reset">${strings.reset}</button>
  </div>`;
}

/**
 * The flags of the two languages, cut along the diagonal of one button: the
 * United States above the cut, with its stars in their corner, and Brazil
 * below it, on a ground that hides the stripes when Brazil is pale. Each flag has a tick, and styles.css shows the tick of the page's
 * own language and makes the other flag pale.
 */
const FLAGS = `<svg class="flags" viewBox="0 0 26 18" aria-hidden="true"><clipPath id="flags-frame"><rect width="26" height="18" rx="3"/></clipPath><clipPath id="flags-cut"><path d="M26 0V18H0Z"/></clipPath><g clip-path="url(#flags-frame)"><g class="us"><path class="snow" d="M0 0H26V18H0Z"/><path class="red" d="M0 0H26V2.57H0ZM0 5.14H26V7.71H0ZM0 10.29H26V12.86H0ZM0 15.43H26V18H0Z"/><path class="navy" d="M0 0H11V10.29H0Z"/><path class="dots" d="${[
  [2.7, 2.6],
  [5.6, 2.6],
  [8.5, 2.6],
  [4.15, 5.2],
  [7.05, 5.2],
  [2.7, 7.8],
  [5.6, 7.8],
  [8.5, 7.8],
]
  .map(([x, y]) => `M${x} ${y}h.01`)
  .join("")}"/></g><g clip-path="url(#flags-cut)"><path class="ground" d="M0 0H26V18H0Z"/><g class="br"><path class="green" d="M0 0H26V18H0Z"/><path class="gold" d="M2.2 9L13 1.5L23.8 9L13 16.5Z"/><circle class="globe" cx="13" cy="9" r="4.1"/><path class="band" d="M8.96 8.29A8 8 0 0 1 16.72 10.73"/></g></g><path class="cut" d="M0 18L26 0"/></g>${[
  ["us-tick", -0.6, -0.6],
  ["br-tick", 26.6, 18.6],
]
  .map(
    ([flag, x, y]) =>
      `<g class="tick ${flag}" transform="translate(${x} ${y})"><circle r="3"/><path d="M-1.4 .1L-.4 1.1L1.4-1"/></g>`,
  )
  .join("")}</svg>`;

/**
 * One button for both languages. Their names are there for a screen reader,
 * English first, with the page's own marked and the other as the link, which
 * covers the button. What shows is the two flags, with the code of each
 * language on its side: a flag names a country, and the code names the words.
 *
 * @param {object} edition the language of the page
 * @param {string} href the same page in the other language
 * @param {boolean} [isTwin] whether that page is the same puzzle, so that
 *   page.js gives the link the seed, the rules and the guess
 */
function renderLanguages({ strings, tag }, href, isTwin = false) {
  const names = [ENGLISH, PORTUGUESE].map((language) =>
    language.tag === tag
      ? `<span lang="${tag}" aria-current="true">${language.name}</span>`
      : `<a${isTwin ? ' id="twin"' : ""} href="${href}" lang="${language.tag}" hreflang="${language.tag}">${language.name}</a>`,
  );
  const [en, pt] = [ENGLISH, PORTUGUESE].map(({ code }) => `<span class="code ${code}" aria-hidden="true">${code.toUpperCase()}</span>`);
  return `<nav class="languages" aria-label="${strings.language}">${names.join("")}${en}${FLAGS}${pt}</nav>`;
}

/**
 * The <head> of a page that sits `up` from the root: "./" or "../".
 *
 * @param {Iterable<string>} page.modules what its script loads
 * @param {{ tag: string, href: string }} [page.other] the page in the other language
 */
function renderHead({ title, description, up, modules, other }) {
  return `<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#c9f4ee">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#35092f">
<link rel="preload" href="${up}fonts/chango.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${up}fonts/figtree.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}styles.css">
<noscript><link rel="stylesheet" href="${up}noscript.css"></noscript>
<link rel="icon" type="image/svg+xml" href="${up}icon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="${up}favicon-32x32.png">
<link rel="apple-touch-icon" sizes="180x180" href="${up}apple-touch-icon.png">
<link rel="manifest" href="${up}manifest.json">${
    other ? `\n<link rel="alternate" hreflang="${other.tag}" href="${other.href}">` : ""
  }
<script type="module" src="${up}lib/boot.js"></script>
${[...modules].map((path) => `<link rel="modulepreload" href="${up}${path}">`).join("\n")}`;
}

/**
 * A language with its words, and the helpers that use them. They are imported
 * from `root`: the sources for English, the staged copies for Portuguese.
 */
async function loadEdition(language, root) {
  const load = (path) => import(pathToFileURL(join(root, language.folder, path)).href);
  const { formatNumber, strings } = await load(`strings.${language.code}.js`);
  const { fraction } = await load("lib/charts.js");
  return { ...language, root, load, formatNumber, strings, fraction };
}

/** Everything in a puzzle's folder, checked, in one language. */
async function loadPuzzle(slug, edition) {
  const folder = join(SITE, "puzzles", slug);
  const puzzle = validatePuzzle(readJson(folder, "puzzle.json"), slug);
  const parts = splitParts(read(folder, "page.html"));
  const refs = validateRefs(readJson(folder, "refs.json"), slug);
  const { staticParts } = await edition.load(`puzzles/${slug}/static.mjs`);
  const common = { static: staticParts() };
  if (edition.code === "en") {
    return { ...puzzle, ...common, parts, math: renderMath(read(folder, "math.html")), refs };
  }
  return {
    ...translatePuzzle(puzzle, readJson(folder, "puzzle.pt.json")),
    ...common,
    parts: translateParts(parts, splitParts(read(folder, "page.pt.html")), slug),
    math: renderMath(read(folder, "math.pt.html"), edition.number),
    refs: translateRefs(refs, readJson(folder, "refs.pt.json"), slug),
  };
}

/**
 * @param {object} edition the language of the page
 * @param {object} other the other language
 * @param {boolean} hasTwin whether the puzzle has a page in the other language
 */
function renderPuzzle(puzzle, { previous, next, edition, other, hasTwin }) {
  const { strings, formatNumber, fraction } = edition;
  const { parts, slug } = puzzle;
  const up = `../${edition.folder && "../"}`;
  // Until a puzzle is translated, its button goes to the other landing page.
  const otherPage = `${up}${other.folder}${hasTwin ? `${slug}/` : ""}`;
  const slots = { ...puzzle.static, player: renderPlayer(strings) };
  const part = (name) => fill(parts[name] ?? "", slots);
  const options = puzzle.guess.options.map(
    (option) =>
      `<label class="choice"><input type="radio" name="guess" value="${optionValue(option)}"><span class="option">${optionLabel(option, edition)}</span></label>`,
  );
  const neighbours = [
    [strings.previous, previous],
    [strings.next, next],
  ]
    .filter(([, puzzle]) => puzzle)
    .map(([label, { slug, title }]) => `<a href="../${slug}/">${label}: ${escapeHtml(title)}</a>`);

  return fill(read(SITE, "template.html"), {
    t: strings,
    lang: edition.tag,
    entry: `../${edition.folder}puzzles/${slug}/main.js`,
    params: escapeHtml(JSON.stringify(puzzle.params)),
    head: renderHead({
      title: `${puzzle.title} | ${strings.siteName}`,
      description: puzzle.question,
      up,
      modules: moduleGraph(edition.root, `${edition.folder}puzzles/${slug}/main.js`),
      other: hasTwin && { tag: other.tag, href: otherPage },
    }),
    languages: renderLanguages(edition, otherPage, hasTwin),
    mark: MARK,
    stars: STARS,
    awning: AWNING,
    title: escapeHtml(puzzle.title),
    question: escapeHtml(puzzle.question),
    guess: { prompt: escapeHtml(puzzle.guess.prompt), options: options.join("") },
    art: part("art"),
    stage: part("stage"),
    static: part("static"),
    answer: part("answer"),
    "changed-answer": part("changed-answer"),
    answers: {
      main: `<p>${fraction(puzzle.static.answers.main, formatNumber)}</p>`,
      changed: `<p>${fraction(puzzle.static.answers.changed, formatNumber)}</p>`,
    },
    rules: part("rules"),
    math: puzzle.math.trim(),
    references: puzzle.refs.map((ref) => renderReference(ref, strings)).join("\n"),
    neighbours: neighbours.length ? `<nav class="neighbours">${neighbours.join("")}</nav>` : "",
  });
}

function renderHome(puzzles, edition, other) {
  const { strings } = edition;
  const up = edition.folder ? "../" : "./";
  const otherPage = `${up}${other.folder}`;
  const today = puzzles.map(({ slug, question, guess }, i) => {
    const options = guess.options.map(
      (option) =>
        `<a class="option" href="./${slug}/?guess=${optionValue(option)}">${optionLabel(option, edition)}</a>`,
    );
    return `  <div data-today${i === 0 ? "" : " hidden"}>
    <p class="question">${escapeHtml(question)}</p>
    <p class="prompt">${escapeHtml(guess.prompt)}</p>
    <div class="options">${options.join("")}</div>
  </div>`;
  });
  const list = puzzles.map(
    ({ slug, title, summary, parts }) =>
      `    <li>${parts.emblem}<div><a href="./${slug}/">${escapeHtml(title)}</a><p>${escapeHtml(summary)}</p></div></li>`,
  );
  return fill(read(SITE, "index.html"), {
    t: strings,
    lang: edition.tag,
    languages: renderLanguages(edition, otherPage),
    mark: MARK,
    stars: STARS,
    wheel: WHEEL,
    awning: AWNING,
    head: renderHead({
      title: strings.siteName,
      description: strings.siteDescription,
      up,
      modules: moduleGraph(SITE, "home.js"),
      other: { tag: other.tag, href: otherPage },
    }),
    today: today.join("\n"),
    puzzles: list.join("\n"),
  });
}

/**
 * GitHub Pages serves 404.html at the address that was missing, which may be
 * /typo, /typo/ or /pt/typo/, so the page asks for each file at three depths.
 * It is one file for both languages: it is written in English, has the
 * Portuguese next to it, and not-found.js picks by the address.
 */
function renderNotFound(edition, portuguese) {
  const { strings } = edition;
  const head = renderHead({
    title: strings.notFoundTitle,
    description: strings.notFound,
    up: "./",
    modules: moduleGraph(SITE, "not-found.js"),
  });
  const deeper = ["../", "../../"].map((up) => `<link rel="stylesheet" href="${up}styles.css">
<script type="module" src="${up}lib/boot.js"></script>`);
  // Whoever opens a door with nothing behind it gets the goat of Monty Hall.
  const { art } = splitParts(read(SITE, "puzzles/monty-hall/page.html"));
  return fill(read(SITE, "404.html"), {
    t: strings,
    pt: portuguese.strings,
    languages: renderLanguages(edition, `./${portuguese.folder}`),
    art,
    head: [head, ...deeper].join("\n"),
  });
}

/** What the service worker keeps: pages by their address, not index.html. */
export function precacheList(files) {
  return files
    .filter((file) => !NOT_PRECACHED.test(file))
    .map((file) => `./${file.replace(/(^|\/)index\.html$/, "$1")}`);
}

function renderServiceWorker(dist, files) {
  const hash = createHash("sha256");
  for (const file of files) hash.update(file).update(readFileSync(join(dist, file)));
  const fillLine = (source, line, value) => {
    if (!source.includes(line)) throw new Error(`sw.js has no line "${line}"`);
    return source.replace(line, value);
  };
  let worker = read(SITE, "sw.js");
  worker = fillLine(worker, 'const VERSION = "dev";', `const VERSION = "${hash.digest("hex").slice(0, 12)}";`);
  return fillLine(
    worker,
    "const PRECACHE = [];",
    `const PRECACHE = ${JSON.stringify(precacheList(files), null, 2)};`,
  );
}

/** Build the site into `dist` and return that folder. */
export async function build(dist = join(ROOT, "dist")) {
  const order = validateOrder(readJson(ROOT, "puzzles.json"));
  const started = order.filter((slug) => existsSync(join(SITE, "puzzles", slug)));
  const translated = started.filter((slug) => !missingFrom(join(SITE, "puzzles", slug)).length);
  const stage = mkdtempSync(join(tmpdir(), "probability-puzzles-stage-"));
  try {
    const copies = stagePortuguese(SITE, stage, translated);
    const en = await loadEdition(ENGLISH, SITE);
    const pt = await loadEdition(PORTUGUESE, stage);
    const loadAll = async (slugs, edition) =>
      (await Promise.all(slugs.map((slug) => loadPuzzle(slug, edition)))).filter(({ published }) => published);
    const puzzles = { en: await loadAll(started, en), pt: await loadAll(translated, pt) };
    const isListed = ({ code }, slug) => puzzles[code].some((puzzle) => puzzle.slug === slug);

    rmSync(dist, { recursive: true, force: true });
    const copy = (from, file) => {
      if (NOT_COPIED.test(file) && !COPIED_ANYWAY.has(file) && from === SITE) return;
      const [, slug] = file.match(/(?:^|\/)puzzles\/([^/]+)\//) ?? [];
      if (file !== "sw.js" && (!slug || isListed(en, slug))) cpSync(join(from, file), join(dist, file));
    };
    for (const file of listFiles(SITE)) copy(SITE, file);
    for (const file of copies.filter((name) => name.endsWith(".js"))) copy(stage, file);

    const write = (file, contents) => {
      mkdirSync(dirname(join(dist, file)), { recursive: true });
      writeFileSync(join(dist, file), contents);
    };
    for (const [edition, other] of [
      [en, pt],
      [pt, en],
    ]) {
      const listed = puzzles[edition.code];
      listed.forEach((puzzle, i) => {
        const around = { previous: listed[i - 1], next: listed[i + 1], edition, other };
        const page = renderPuzzle(puzzle, { ...around, hasTwin: isListed(other, puzzle.slug) });
        write(`${edition.folder}${puzzle.slug}/index.html`, page);
      });
      write(`${edition.folder}index.html`, renderHome(listed, edition, other));
    }
    write("404.html", renderNotFound(en, pt));
    write("sw.js", renderServiceWorker(dist, listFiles(dist)));
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  return dist;
}

if (process.argv[1] === import.meta.filename) await build();
