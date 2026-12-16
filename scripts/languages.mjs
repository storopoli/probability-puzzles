// The languages of the site: English at the root, Portuguese under pt/.
//
// The modules are written for English. For another language the build copies
// each one that uses words, and points the copies at the words of that
// language. A module without words, such as a simulator, is one file for all
// languages, so a seed gives the same run in each of them.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";

/**
 * `tag` is what a page declares, and `folder` is where its pages are.
 * `number` gives a number written in English the marks of the language.
 */
export const ENGLISH = { code: "en", tag: "en", name: "English", folder: "", number: (text) => text };
export const PORTUGUESE = {
  code: "pt",
  tag: "pt-BR",
  name: "Português",
  folder: "pt/",
  number: (text) => text.replace(/[.,]/g, (mark) => (mark === "." ? "," : ".")),
};

/** What a puzzle must have in Portuguese before the build lists it there. */
export const TRANSLATION = ["puzzle.pt.json", "page.pt.html", "math.pt.html", "refs.pt.json", "strings.pt.js"];

/** Words that only the build draws, if a puzzle has any. The browser never gets them. */
export const DRAWN = { en: "static.en.mjs", pt: "static.pt.mjs" };

/** The files of its translation that a puzzle's folder still lacks. */
export function missingFrom(folder) {
  const has = (name) => existsSync(join(folder, name));
  return [...TRANSLATION, ...(has(DRAWN.en) ? [DRAWN.pt] : [])].filter((name) => !has(name));
}

/** The files in a folder and below it, by their path from there. */
export const listFiles = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => posix.relative(folder, posix.join(entry.parentPath, entry.name)))
    .sort();

const IMPORT = /^((?:import|\}).* from ")(\.[^"]+)(";)$/gm;

/** Every module a script loads, found by following its imports. */
export function moduleGraph(root, entry, found = new Set()) {
  if (found.has(entry)) return found;
  found.add(entry);
  for (const [, , path] of readFileSync(join(root, entry), "utf8").matchAll(IMPORT)) {
    moduleGraph(root, posix.join(posix.dirname(entry), path), found);
  }
  return found;
}

/**
 * Copy the modules of `site` into `stage`, and write the Portuguese copies
 * next to them, under pt/. The build runs these for the figures it draws, and
 * the reader's browser gets the same files.
 *
 * @param {string[]} slugs the puzzles that have a translation
 * @returns {string[]} the copies, by their path in `stage`
 */
export function stagePortuguese(site, stage, slugs) {
  const { folder } = PORTUGUESE;
  const modules = listFiles(site).filter((file) => /\.m?js$/.test(file) && file !== "sw.js");
  for (const file of modules) cpSync(join(site, file), join(stage, file));
  writeFileSync(join(stage, "package.json"), '{ "type": "module" }\n');

  const toPortuguese = (file) => file.replace(/\b(strings|static)\.en\.(m?js)$/, "$1.pt.$2");
  const toEnglish = (file) => file.replace(/\b(strings|static)\.pt\.(m?js)$/, "$1.en.$2");
  const usesWords = (file) => [...moduleGraph(site, file)].some((name) => name !== toPortuguese(name));
  const isReady = (file) => !file.startsWith("puzzles/") || slugs.includes(file.split("/")[1]);
  const copied = new Set(modules.filter((file) => file === toEnglish(file) && isReady(file) && usesWords(file)));

  return [...copied].map((file) => {
    const copy = folder + toPortuguese(file);
    const source = readFileSync(join(site, toPortuguese(file)), "utf8");
    const pointed = source.replace(IMPORT, (_, before, path, after) => {
      const target = toEnglish(posix.join(posix.dirname(file), path));
      const address = posix.relative(posix.dirname(copy), copied.has(target) ? folder + toPortuguese(target) : target);
      return `${before}${address.startsWith(".") ? address : `./${address}`}${after}`;
    });
    mkdirSync(dirname(join(stage, copy)), { recursive: true });
    writeFileSync(join(stage, copy), pointed);
    return copy;
  });
}
