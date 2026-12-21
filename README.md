# Probability puzzles

Twelve probability puzzles, each a small thing you play with in the browser
before you read why the answer is what it is.

Every page opens with a question and a figure to play with. The full
derivation is on the same page, closed until you ask for it, with links to
Wikipedia and to the original papers.

Plain HTML, at most 40 KB of hand-written JavaScript a page, a service worker so it
works offline, and `node --test`. No framework, nothing at runtime, no
third-party requests. Without JavaScript, every page is a complete illustrated
article.

All twelve are ready: boy or girl, Monty Hall, the birthday problem, the sticker
album, gambler's ruin, Penney's game, the 100 prisoners, the secretary problem,
the German tank problem, the two envelopes, Pólya's urn and the St. Petersburg
paradox. [`puzzles.json`](puzzles.json) has the order of the site.

The site is in English, and in Brazilian Portuguese under `/pt/`. All twelve
puzzles are in both languages.

## Development

Requires Node.js 22 or newer (see `.nvmrc`).

```sh
npm ci          # install the one development dependency, Temml
npm run dev     # build dist/ and serve it at http://127.0.0.1:8080/
npm run build   # validate the puzzles and write dist/
npm test        # run every test with node --test
```

`HOST=0.0.0.0 npm run dev` makes the site reachable from a phone on the same
network, and `BASE=/probability-puzzles npm run dev` serves it under a subpath.
Every address in the built site is relative, so it works in either place.

## How it is put together

| Path | What it holds |
|---|---|
| `puzzles.json` | The slugs, in the order of the site |
| `site/template.html` | The page that every puzzle fills in |
| `site/styles.css` | The one stylesheet |
| `site/strings.en.js`, `site/strings.pt.js` | The words that all pages share, in each language |
| `site/lib/` | Shared code: seeded generator, statistics, addresses, player, charts, confetti, page wiring |
| `site/puzzles/<slug>/` | Everything that belongs to one puzzle |
| `scripts/` | The build, the development server, the checks and the icons |
| `test/` | The tests; those of a puzzle are in `test/puzzles/<slug>.test.mjs` |

Scripts are native ES modules, served as they are written. The logic is in
modules that know nothing about the page, so the tests run them in Node.
`site/lib/page.js` and each puzzle's `main.js` connect them to the document.

Formulas are LaTeX in the source and MathML in the built page, so no math
library is sent to the reader. The fonts are self-hosted; see
[`site/fonts/README.md`](site/fonts/README.md).

## Adding a puzzle

A puzzle is a folder in `site/puzzles/`, named by its slug, a test file, and
its slug in `puzzles.json`, where it takes its place in the order of the site.
If its scripts come to more than 8 KB, it also needs a limit of its own in
`test/build.test.mjs`.

| File | What it holds |
|---|---|
| `puzzle.json` | Title, question (at most 40 words), guess (fractions, or counts without a `den`, which may have a `label`), parameters, `published` |
| `page.html` | The parts of the page, each after a `<!-- name -->` comment: `art`, `emblem`, `stage`, `static`, `answer`, `changed-answer`, `rules` |
| `math.html` | The derivation, with LaTeX between `$…$` and `$$…$$` |
| `refs.json` | A Wikipedia article and at least one primary source with a DOI or a URL. A source that is only in print takes `"online": false` and a `locator` |
| `sim.js` | The simulator and `exact()`, both without the page |
| `game.js` | The run a reader plays: a state, and the moves that change it |
| `view.js` | Functions from the state to SVG |
| `strings.en.js` | The words that change during play |
| `main.js` | `start(document, window)`, which connects all of it |
| `static.mjs` | `staticParts()`: what the build draws for readers without JavaScript |
| `static.en.mjs` | If that has words of its own: those words, which the browser never needs |

A page is listed when `published` is true. Its tests check the exact answer
against brute force, the simulator against the exact answer, and one recorded
run, so that a shared link keeps showing the same run.

## Translating a puzzle

The Portuguese of a puzzle is five files beside the English ones, and a sixth
if it has a `static.en.mjs`. The build lists the puzzle under `/pt/` when all of
them are there.

| File | What it holds |
|---|---|
| `puzzle.pt.json` | Title, question, summary and `guess.prompt`. A ticket with words on it is translated in `guess.labels`, by its English label |
| `page.pt.html` | The parts of `page.html` that have words, with the same elements. A part without words, such as `art`, is left out |
| `math.pt.html` | The derivation, paragraph by paragraph. Formulas keep the marks of English, `0.493`, and the build writes them with a comma |
| `refs.pt.json` | The Wikipedia article, and the note of each source by its DOI, its URL or its title |
| `strings.pt.js` | The same words and functions as `strings.en.js` |
| `static.pt.mjs` | Only for a puzzle with a `static.en.mjs`: the same words |

[`site/GLOSSARY.pt.md`](site/GLOSSARY.pt.md) has the terms to use.

Everything else is written once. The build copies each module that uses words
into `dist/pt/` and points its imports at the Portuguese ones; a module without
words, such as most simulators, is the same file for both languages, so a seed
gives the same run in both. A word that a reader sees therefore belongs in
`strings.en.js`, and not in `view.js` or `sim.js`. Words that are only in what
the build draws belong in `static.en.mjs`, so that they take no room in a
reader's download.

The build stops at a part with words that is not translated, and at a missing
note. `test/languages.test.mjs` compares the two languages: the elements, the
numbers of every part, every formula and the shape of the words. It also looks
for English left on a Portuguese page, for the links between the two, and for a
glyph for every character. The size limits hold for each language.

`node scripts/check-refs.mjs` compares every DOI with its Crossref record.
`node scripts/render-icons.mjs` draws the PNG icons again after a change to
`site/icon.svg`.

## License

The source code is licensed under the [MIT License](LICENSE).

The text and figures are licensed under
[Creative Commons Attribution-ShareAlike 4.0](LICENSE-CC-BY-SA-4.0).

The fonts are licensed under the
[SIL Open Font License 1.1](site/fonts/OFL.txt).
