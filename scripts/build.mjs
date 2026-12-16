// Builds dist/ from site/: fills in the templates, turns LaTeX into MathML,
// and lists every file for the service worker. Scripts, styles and fonts are
// copied as they were written.

import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import temml from "temml";

import { fraction } from "../site/lib/charts.js";
import { formatNumber, strings } from "../site/strings.en.js";
import { validateOrder, validatePuzzle, validateRefs } from "./validate.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const SITE = join(ROOT, "site");

const CSP =
  "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

// Sources that the browser never asks for.
const NOT_COPIED = /\.(html|json|mjs|md)$/;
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

/** LaTeX between $…$ and $$…$$ becomes MathML; a mistake throws. */
export function renderMath(source) {
  const toMathml = (latex, displayMode) =>
    temml
      .renderToString(latex.trim(), { displayMode, throwOnError: true })
      .replace(/ (?:style|class)="[^"]*"/g, "");
  return source
    .replace(/\$\$([^$]+)\$\$/g, (_, latex) => `<div class="math-block">${toMathml(latex, true)}</div>`)
    .replace(/(\(?)\$([^$]+)\$([,.;:)]*)/g, (_, open, latex, marks) => {
      const math = toMathml(latex, false);
      // A bracket or a comma next to a formula stays on its line.
      return open || marks ? `<span class="unbroken">${open}${math}${marks}</span>` : math;
    });
}

export function renderReference(ref) {
  const url = ref.doi ? `https://doi.org/${ref.doi}` : ref.url;
  const title = escapeHtml(ref.title);
  const link = url ? `<a href="${escapeHtml(url)}">${title}</a>` : title;
  if (ref.kind === "wikipedia") return `<li>${strings.wikipedia}: ${link}.</li>`;
  const comment = ref.comment ? ` (${escapeHtml(ref.comment)})` : "";
  const locator = ref.locator ? ` ${escapeHtml(ref.locator)}` : "";
  return `<li>${escapeHtml(ref.authors)} (${ref.year}). ${link}${comment}. <i>${escapeHtml(ref.source)}</i>${locator}.</li>`;
}

// A guess is a fraction, or a count when it has no denominator. A count can
// have a label for its ticket, such as "25%".
const optionValue = ({ num, den }) => (den ? `${num}-${den}` : `${num}`);
const optionLabel = ({ num, den, label }) => label ?? (den ? `${num} in ${den}` : formatNumber(num));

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

function renderPlayer() {
  return `<div class="controls">
    <button type="button" class="pink-key" data-action="play"></button>
    <button type="button" class="quiet" data-action="skip">${strings.skipToResult}</button>
    <button type="button" class="quiet" data-action="reset">${strings.reset}</button>
  </div>`;
}

/** Every module a script loads, found by following its imports. */
export function moduleGraph(entry, found = new Set()) {
  if (found.has(entry)) return found;
  found.add(entry);
  for (const [, path] of read(SITE, entry).matchAll(/^(?:import|\}).* from "(\.[^"]+)";$/gm)) {
    moduleGraph(posix.join(posix.dirname(entry), path), found);
  }
  return found;
}

/** The <head> of a page that sits `up` from the root: "./" or "../". */
function renderHead({ title, description, up, entry }) {
  const modules = ["lib/boot.js", ...moduleGraph(entry)].slice(1);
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
<link rel="manifest" href="${up}manifest.json">
<script type="module" src="${up}lib/boot.js"></script>
${modules.map((path) => `<link rel="modulepreload" href="${up}${path}">`).join("\n")}`;
}

/** Everything in a puzzle's folder, checked. */
export async function loadPuzzle(slug) {
  const folder = join(SITE, "puzzles", slug);
  const puzzle = validatePuzzle(readJson(folder, "puzzle.json"), slug);
  const { staticParts } = await import(pathToFileURL(join(folder, "static.mjs")).href);
  return {
    ...puzzle,
    parts: splitParts(read(folder, "page.html")),
    static: staticParts(),
    math: renderMath(read(folder, "math.html")),
    refs: validateRefs(readJson(folder, "refs.json"), slug),
  };
}

function renderPuzzle(puzzle, previous, next) {
  const { parts } = puzzle;
  const slots = { ...puzzle.static, player: renderPlayer() };
  const part = (name) => fill(parts[name] ?? "", slots);
  const options = puzzle.guess.options.map(
    (option) =>
      `<label class="choice"><input type="radio" name="guess" value="${optionValue(option)}"><span class="option">${optionLabel(option)}</span></label>`,
  );
  const neighbours = [
    [strings.previous, previous],
    [strings.next, next],
  ]
    .filter(([, other]) => other)
    .map(([label, { slug, title }]) => `<a href="../${slug}/">${label}: ${escapeHtml(title)}</a>`);

  return fill(read(SITE, "template.html"), {
    t: strings,
    slug: puzzle.slug,
    params: escapeHtml(JSON.stringify(puzzle.params)),
    head: renderHead({
      title: `${puzzle.title} | ${strings.siteName}`,
      description: puzzle.question,
      up: "../",
      entry: `puzzles/${puzzle.slug}/main.js`,
    }),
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
    references: puzzle.refs.map(renderReference).join("\n"),
    neighbours: neighbours.length ? `<nav class="neighbours">${neighbours.join("")}</nav>` : "",
  });
}

function renderHome(puzzles) {
  const today = puzzles.map(({ slug, question, guess }, i) => {
    const options = guess.options.map(
      (option) =>
        `<a class="option" href="./${slug}/?guess=${optionValue(option)}">${optionLabel(option)}</a>`,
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
    mark: MARK,
    stars: STARS,
    wheel: WHEEL,
    awning: AWNING,
    head: renderHead({
      title: strings.siteName,
      description: strings.siteDescription,
      up: "./",
      entry: "home.js",
    }),
    today: today.join("\n"),
    puzzles: list.join("\n"),
  });
}

/**
 * GitHub Pages serves 404.html at the address that was missing, which may be
 * /typo or /typo/, so the page asks for each file at both depths.
 */
function renderNotFound() {
  const head = renderHead({
    title: strings.notFoundTitle,
    description: strings.notFound,
    up: "./",
    entry: "not-found.js",
  });
  const oneDeeper = `<link rel="stylesheet" href="../styles.css">
<script type="module" src="../lib/boot.js"></script>`;
  // Whoever opens a door with nothing behind it gets the goat of Monty Hall.
  const { art } = splitParts(read(SITE, "puzzles/monty-hall/page.html"));
  return fill(read(SITE, "404.html"), { t: strings, art, head: `${head}\n${oneDeeper}` });
}

const listFiles = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => posix.relative(folder, posix.join(entry.parentPath, entry.name)))
    .sort();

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
  const puzzles = (await Promise.all(started.map(loadPuzzle))).filter(
    ({ published }) => published,
  );
  const unpublished = started.filter((slug) => !puzzles.some((puzzle) => puzzle.slug === slug));

  rmSync(dist, { recursive: true, force: true });
  for (const file of listFiles(SITE)) {
    if (NOT_COPIED.test(file) && !COPIED_ANYWAY.has(file)) continue;
    if (file === "sw.js" || unpublished.some((slug) => file.startsWith(`puzzles/${slug}/`))) continue;
    cpSync(join(SITE, file), join(dist, file));
  }

  const write = (file, contents) => {
    mkdirSync(dirname(join(dist, file)), { recursive: true });
    writeFileSync(join(dist, file), contents);
  };
  puzzles.forEach((puzzle, i) => {
    write(`${puzzle.slug}/index.html`, renderPuzzle(puzzle, puzzles[i - 1], puzzles[i + 1]));
  });
  write("index.html", renderHome(puzzles));
  write("404.html", renderNotFound());
  write("sw.js", renderServiceWorker(dist, listFiles(dist)));
  return dist;
}

if (process.argv[1] === import.meta.filename) await build();
