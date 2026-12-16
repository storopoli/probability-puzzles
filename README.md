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
| `site/strings.en.js` | The words that all pages share |
| `site/lib/` | Shared code: seeded generator, player, charts, confetti, page wiring |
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

A puzzle is a folder in `site/puzzles/`, named by its slug, and a test file.
Nothing else needs to change.

| File | What it holds |
|---|---|
| `puzzle.json` | Title, question (at most 40 words), guess (fractions, or counts without a `den`, which may have a `label`), parameters, `published` |
| `page.html` | The parts of the page, each after a `<!-- name -->` comment: `art`, `emblem`, `stage`, `static`, `answer`, `changed-answer`, `rules` |
| `math.html` | The derivation, with LaTeX between `$…$` and `$$…$$` |
| `refs.json` | A Wikipedia article and at least one primary source with a DOI or a URL. A source that is only in print takes `"online": false` and a `locator` |
| `sim.js` | The simulator and `exact()`, both without the page |
| `view.js` | Functions from the state to SVG |
| `strings.en.js` | The words that change during play |
| `main.js` | `start(document, window)`, which connects all of it |
| `static.mjs` | `staticParts()`: what the build draws for readers without JavaScript |

A page is listed when `published` is true. Its tests check the exact answer
against brute force, the simulator against the exact answer, and one recorded
run, so that a shared link keeps showing the same run.

`node scripts/check-refs.mjs` compares every DOI with its Crossref record.
`node scripts/render-icons.mjs` draws the PNG icons again after a change to
`site/icon.svg`.

## License

The source code is licensed under the [MIT License](LICENSE).

The text and figures are licensed under
[Creative Commons Attribution-ShareAlike 4.0](LICENSE-CC-BY-SA-4.0).

The fonts are licensed under the
[SIL Open Font License 1.1](site/fonts/OFL.txt).
