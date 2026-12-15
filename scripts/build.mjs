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
import { strings } from "../site/strings.en.js";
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
    .replace(/\$([^$]+)\$/g, (_, latex) => toMathml(latex, false));
}

export function renderReference(ref) {
  const url = escapeHtml(ref.doi ? `https://doi.org/${ref.doi}` : ref.url);
  const link = `<a href="${url}">${escapeHtml(ref.title)}</a>`;
  if (ref.kind === "wikipedia") return `<li>${strings.wikipedia}: ${link}.</li>`;
  const comment = ref.comment ? ` (${escapeHtml(ref.comment)})` : "";
  const locator = ref.locator ? ` ${escapeHtml(ref.locator)}` : "";
  return `<li>${escapeHtml(ref.authors)} (${ref.year}). ${link}${comment}. <i>${escapeHtml(ref.source)}</i>${locator}.</li>`;
}

const optionValue = ({ num, den }) => `${num}-${den}`;
const optionLabel = ({ num, den }) => `${num} in ${den}`;

/** The site's mark: two discs and the part they share. */
const MARK =
  '<svg class="mark" viewBox="0 0 48 32" aria-hidden="true"><circle class="blue" cx="16" cy="16" r="14"/><circle class="yellow" cx="32" cy="16" r="14"/><path class="both" d="M24 4.5A14 14 0 0 1 24 27.5A14 14 0 0 1 24 4.5Z"/></svg>';

function renderPlayer() {
  const speeds = Object.entries(strings.speeds)
    .sort(([a], [b]) => a - b)
    .map(([value, name]) => `<option value="${value}"${value === "1" ? " selected" : ""}>${name}</option>`);
  return `<div class="controls">
    <button type="button" data-action="play"></button>
    <button type="button" class="quiet" data-action="skip">${strings.skipToResult}</button>
    <select data-action="speed" aria-label="${strings.speed}">${speeds.join("")}</select>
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
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0e1a3a">
<link rel="preload" href="${up}fonts/rubik.woff2" as="font" type="font/woff2" crossorigin>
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
    title: escapeHtml(puzzle.title),
    question: escapeHtml(puzzle.question),
    guess: { prompt: escapeHtml(puzzle.guess.prompt), options: options.join("") },
    art: part("art"),
    stage: part("stage"),
    static: part("static"),
    answer: part("answer"),
    "changed-answer": part("changed-answer"),
    answers: {
      main: `<p>${fraction(puzzle.static.answers.main)}</p>`,
      changed: `<p>${fraction(puzzle.static.answers.changed)}</p>`,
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
  return fill(read(SITE, "404.html"), { t: strings, head: `${head}\n${oneDeeper}` });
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
