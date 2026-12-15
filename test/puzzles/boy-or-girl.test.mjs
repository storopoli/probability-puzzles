import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createGame, RUN } from "../../site/puzzles/boy-or-girl/game.js";
import { answer, daysFor, exact, fits, sexOf } from "../../site/puzzles/boy-or-girl/sim.js";
import { kindsFor, staticParts } from "../../site/puzzles/boy-or-girl/static.mjs";
import { words } from "../../site/puzzles/boy-or-girl/strings.en.js";
import { closeUp, layout, square } from "../../site/puzzles/boy-or-girl/view.js";
import { assertWellFormed, attributes, countElements } from "../markup.mjs";
import { agrees, tellsApart } from "../tolerance.mjs";

const CLUES = ["any", "older", "tuesday"];
const read = (path) => readFileSync(new URL(`../../site/puzzles/boy-or-girl/${path}`, import.meta.url), "utf8");
const readJson = (path) => JSON.parse(read(path));
const upTo = (n) => [...Array(n).keys()];
const value = ({ num, den }) => num / den;
const close = (a, b, by = 1e-12) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);

/**
 * Every family written out, without the code of the page: the sex of each
 * child, and which of `rarity` equally likely kinds of child it is.
 */
function* allFamilies(rarity) {
  for (const a of ["boy", "girl"]) for (const b of ["boy", "girl"]) {
    for (let i = 0; i < rarity; i += 1) for (let j = 0; j < rarity; j += 1) yield { older: [a, i], younger: [b, j] };
  }
}

/** Families kept by "at least one is a boy of kind 1", and those with two boys. */
function count(rarity, isKept = ({ older, younger }) => [older, younger].some(([sex, kind]) => sex === "boy" && kind === rarity - 1)) {
  const counts = { all: 0, kept: 0, both: 0 };
  for (const family of allFamilies(rarity)) {
    counts.all += 1;
    if (!isKept(family)) continue;
    counts.kept += 1;
    if (family.older[0] === "boy" && family.younger[0] === "boy") counts.both += 1;
  }
  return counts;
}

const playOut = (game) => {
  let steps = 0;
  for (; !game.isDone(); steps += 1) game.step();
  return steps;
};
// What seed 1 gave when the page was made. A shared link depends on it.
const GOLDEN = {
  any: [[0, 1], [1, 1], [0, 1], [0, 0], [0, 1]],
  tuesday: [[4, 9], [11, 11], [10, 1], [6, 4], [6, 3]],
  counts: [[762, 237], [480, 237], [146, 64]],
};

/** A game after one family by hand and a long run. */
function play(seed, clue) {
  const game = createGame(seed, clue);
  game.act();
  game.queue();
  playOut(game);
  return game;
}

describe("boy or girl: exact answers", () => {
  it("agree with all 4 families", () => {
    assert.deepEqual(count(1), { all: 4, kept: 3, both: 1 });
    assert.deepEqual(answer("any"), { num: 1, den: 3 });
    const older = count(1, (family) => family.older[0] === "boy");
    assert.deepEqual(older, { all: 4, kept: 2, both: 1 });
    assert.deepEqual(answer("older"), { num: 1, den: 2 });
  });

  it("agree with all 196 families with weekdays", () => {
    assert.deepEqual(count(7), { all: 196, kept: 27, both: 13 });
    assert.deepEqual(answer("tuesday"), { num: 13, den: 27 });
    close(value(answer("tuesday")), 0.481481, 5e-7);
  });

  it("agree with every family for a fact of any rarity, and with (2 - p) / (4 - p)", () => {
    const kept = { 1: [4, 3], 2: [16, 7], 3: [36, 11], 7: [196, 27], 30: [3600, 119], 365: [532900, 1459] };
    for (const [text, [all, fit]] of Object.entries(kept)) {
      const rarity = Number(text);
      const counts = count(rarity);
      assert.deepEqual([counts.all, counts.kept], [all, fit]);
      assert.deepEqual(exact(rarity), { num: counts.both, den: counts.kept });
      const p = 1 / rarity;
      close(value(exact(rarity)), (2 - p) / (4 - p));
    }
    assert.deepEqual([1, 2, 7, 30, 365].map((rarity) => Object.values(exact(rarity)).join("/")), ["1/3", "3/7", "13/27", "59/119", "729/1459"]);
  });

  it("rise towards 1 in 2 as the fact gets rarer, and stay below it", () => {
    let before = 0;
    for (const rarity of [1, 2, 7, 30, 365, 10 ** 6]) {
      const p = value(exact(rarity));
      assert.ok(p > before && p < 0.5);
      before = p;
    }
    close(before, 0.5, 1e-6);
  });

  it("are 1 in 2 when a parent tells about one child picked at random", () => {
    for (const rarity of [1, 7]) {
      let [told, both] = [0, 0];
      for (const { older, younger } of allFamilies(rarity)) {
        for (const [sex, kind] of [older, younger]) {
          if (sex !== "boy" || kind !== rarity - 1) continue;
          told += 1;
          if (older[0] === "boy" && younger[0] === "boy") both += 1;
        }
      }
      assert.equal(both / told, 0.5);
    }
  });
});

describe("boy or girl: the clues", () => {
  const tally = (clue) => {
    const kept = kindsFor(clue).filter((kind) => fits(clue, kind));
    return [kindsFor(clue).length, kept.length, kept.filter((kind) => kind.every((child) => sexOf(child, clue) === "boy")).length];
  };

  it("fit 3 of 4 kinds, 2 of 4, and 27 of 196", () => {
    assert.deepEqual(CLUES.map(tally), [[4, 3, 1], [4, 2, 1], [196, 27, 13]]);
    for (const clue of CLUES) assert.equal(tally(clue)[2] / tally(clue)[1], value(answer(clue)));
  });

  it("fit a column and a row that share one tile for the Tuesday boy", () => {
    const kept = kindsFor("tuesday").filter((kind) => fits("tuesday", kind));
    assert.equal(kept.filter(([older]) => older === 1).length, 14);
    assert.equal(kept.filter(([, younger]) => younger === 1).length, 14);
    assert.deepEqual(kept.filter(([older, younger]) => older === 1 && younger === 1), [[1, 1]]);
  });
});

describe("boy or girl: simulator against exact answers", () => {
  for (const clue of CLUES) {
    it(`agrees for the clue "${clue}"`, () => {
      const game = createGame(20261215, clue);
      // Tuesday keeps 1 family in 7, and has to be told from 1 in 2.
      const runs = clue === "tuesday" ? 350 : 20;
      let [kept, both] = [0, 0];
      for (let i = 0; i < runs; i += 1) {
        game.queue();
        playOut(game);
        kept += game.state.kept;
        both += game.state.both;
      }
      const p = value(answer(clue));
      assert.ok(agrees(both / kept, p, kept), `${both} in ${kept} is not ${p}`);
      const days = daysFor(clue);
      const share = clue === "older" ? 1 / 2 : (4 * days - 1) / (4 * days ** 2);
      assert.ok(agrees(kept / (runs * RUN), share, runs * RUN));
      for (const wrong of [1 / 4, 1 / 3, 1 / 2].filter((other) => other !== p)) assert.ok(tellsApart(p, wrong, kept));
    });
  }

  it("golden run: seed 1 always meets these families", () => {
    const first = (clue) => {
      const game = createGame(1, clue);
      for (let i = 0; i < 5; i += 1) game.act();
      return game.state.families;
    };
    assert.deepEqual(first("any"), GOLDEN.any);
    assert.deepEqual(first("tuesday"), GOLDEN.tuesday);
    assert.deepEqual(CLUES.map((clue) => play(1, clue).state).map(({ kept, both }) => [kept, both]), GOLDEN.counts);
  });

  it("meets every kind of family about as often", () => {
    const { families } = play(1, "any").state;
    for (const kind of kindsFor("any")) {
      const share = families.filter((family) => `${family}` === `${kind}`).length / RUN;
      assert.ok(agrees(share, 1 / 4, RUN), `${kind}: ${share}`);
    }
  });
});

describe("boy or girl: the game", () => {
  it("offers the run after one family, and the answer after 1,000", () => {
    const game = createGame(1);
    const { state } = game;
    assert.deepEqual([state.unlocked, state.revealed ?? false, state.families.length], [false, false, 0]);
    game.act();
    assert.deepEqual([state.unlocked, state.revealed ?? false, state.families.length], [true, false, 1]);
    game.queue();
    while (state.queued) {
      assert.ok(!state.revealed);
      assert.equal(state.families.length, RUN - state.queued, "counted from zero");
      game.step();
    }
    assert.deepEqual([state.revealed, state.families.length, game.isDone()], [true, RUN, true]);
  });

  it("shows a run in four seconds, at 250 steps a second", () => {
    const game = createGame(1);
    game.queue();
    assert.equal(playOut(game), RUN);
    assert.match(read("main.js"), /rate: 250,/);
  });

  it("meets the same families by hand and by itself", () => {
    for (const clue of CLUES) {
      const byHand = createGame(5, clue);
      for (let i = 0; i < RUN; i += 1) byHand.act();
      const byItself = createGame(5, clue);
      byItself.queue();
      playOut(byItself);
      assert.deepEqual(byHand.state.families, byItself.state.families);
      assert.deepEqual([byHand.state.kept, byHand.state.both], [byItself.state.kept, byItself.state.both]);
    }
  });

  it("counts on by hand after a run, also after one that was paused", () => {
    const game = play(1, "any");
    const { state } = game;
    game.act();
    assert.deepEqual([state.families.length, state.isMany], [RUN + 1, false]);
    game.queue();
    for (let i = 0; i < 40; i += 1) game.step();
    game.act();
    assert.deepEqual([state.families.length, state.queued, game.isDone()], [41, 0, true]);
  });

  it("closes the answer for a new clue, and keeps it open for a new seed and for a clue that was answered", () => {
    const game = createGame(1);
    const { state } = game;
    game.reveal();
    assert.equal(state.unlocked, false, "the run waits for a family, or the answer would open lower down");
    game.restart({ seed: 2 });
    assert.deepEqual([state.seed, state.revealed], [2, true]);
    game.restart({ clue: "tuesday" });
    assert.deepEqual([state.clue, state.revealed, state.families, state.kept], ["tuesday", false, [], 0]);
    game.restart({ clue: "any" });
    assert.equal(state.revealed, true, "or the rules would close under the finger that changed them");
  });

  it("keeps a guess for the clue it was made for", () => {
    const game = createGame(1);
    game.guess("1-3");
    game.restart({ clue: "older" });
    assert.equal(game.currentGuess(), undefined);
    game.restart({ clue: "any" });
    assert.equal(game.currentGuess(), "1-3");
  });

  it("has the exact answer on a ticket, or one within 2% of it", () => {
    const { guess, params, question } = readJson("puzzle.json");
    assert.deepEqual(guess.options.map(({ num, den }) => [num, den]), [[1, 4], [1, 3], [1, 2]]);
    for (const clue of CLUES) assert.ok(guess.options.some((option) => Math.abs(value(option) - value(answer(clue))) < 0.02));
    assert.deepEqual(params.clue, { values: CLUES, initial: "any" });
    assert.doesNotMatch(question, /[^\w\s.?,]/, "no symbols");
  });
});

describe("boy or girl: the figure", () => {
  const { boards } = staticParts();
  const boardOf = (clue) => boards.split(/(?=<g class="board")/).find((part) => part.includes(`id="kinds-${clue}"`));
  /** How many cells a layer of a board has. */
  const cells = (clue, layer) => boardOf(clue).match(new RegExp(`<path class="${layer}" d="([^"]*)"`))?.[1].match(/M/g).length ?? 0;
  const dots = (svg, name) => [...svg.match(new RegExp(`<path class="${name}" d="([^"]*)"`))[1].matchAll(/M([\d.]+) ([\d.]+)h0/g)].map(([, x, y]) => [Number(x), Number(y)]);
  const cellOf = (clue, [x, y]) => {
    const { left, top, width, height } = layout(clue);
    return [Math.floor((x - left) / width), Math.floor((y - top) / height)];
  };

  it("lights the kinds that the clue fits, and strikes out the others", () => {
    assert.deepEqual(CLUES.map((clue) => [cells(clue, "both"), cells(clue, "lemon"), cells(clue, "gone"), cells(clue, "speck")]), [
      [1, 2, 1, 0], [1, 1, 2, 0], [13, 14, 0, 169],
    ]);
    const marks = (clue) => [boardOf(clue).match(/>the clue fits</g).length, boardOf(clue).match(/>ruled out</g).length, boardOf(clue).match(/class="cross"/g).length];
    assert.deepEqual([marks("any"), marks("older")], [[3, 1, 1], [2, 2, 2]]);
  });

  it("names both children on both sides, with the days for a Tuesday boy", () => {
    for (const clue of CLUES) for (const label of ["Older boy", "Older girl", "Younger boy", "Younger girl"]) assert.ok(boardOf(clue).includes(`>${label}<`));
    assert.equal(boardOf("tuesday").match(/>(Mo|Tu|We|Th|Fr|Sa|Su)</g).length, 28);
    assert.equal(boardOf("tuesday").match(/class="day tuesday"/g).length, 2, "the boys' Tuesday, across and down");
  });

  it("numbers the 27 tiles once each, down the column and along the row", () => {
    const numbers = [...boardOf("tuesday").matchAll(/<g class="nth"><text x="([\d.]+)" y="([\d.]+)"[^>]*>(\d+)</g)].map(([, x, y, n]) => [cellOf("tuesday", [Number(x), Number(y)]), Number(n)]);
    assert.deepEqual(numbers.map(([, n]) => n), upTo(27).map((i) => i + 1));
    assert.deepEqual(numbers.slice(0, 14).map(([cell]) => cell), upTo(14).map((row) => [1, row]));
    assert.deepEqual(numbers.slice(14).map(([cell]) => cell), upTo(14).filter((column) => column !== 1).map((column) => [column, 1]));
    assert.equal(cells("tuesday", "shared"), 1);
  });

  it("has a dot for every family, inside the cell of its kind", () => {
    for (const clue of CLUES) {
      const { state } = play(3, clue);
      const svg = square(state);
      const [kept, out] = [dots(svg, "in"), dots(svg, "out")];
      assert.equal(kept.length, state.kept);
      assert.equal(kept.length + out.length, RUN);
      for (const dot of kept) assert.ok(fits(clue, cellOf(clue, dot)));
      for (const dot of out) assert.ok(!fits(clue, cellOf(clue, dot)));
      const seen = {};
      for (const dot of [...kept, ...out]) seen[cellOf(clue, dot)] = (seen[cellOf(clue, dot)] ?? 0) + 1;
      const met = {};
      for (const family of state.families) met[family] = (met[family] ?? 0) + 1;
      assert.deepEqual(seen, met);
      assert.doesNotMatch(svg, /class="last"/);
    }
  });

  it("keeps the dots off the edge of a cell and out of the faces, however many there are", () => {
    for (const clue of CLUES) {
      const { left, top, width, height, room } = layout(clue);
      const svg = square({ clue, families: Array(room).fill([0, 0]), isMany: true });
      for (const [x, y] of dots(svg, "in")) {
        assert.ok(x - left >= 2.25 && left + width - x >= 2.25);
        assert.ok(top + height - y >= 2.25 && y - top >= (clue === "tuesday" ? 2.25 : 75));
      }
    }
    // 4 standard errors over the 250 families of a quarter still fit.
    assert.ok(layout("any").room > 250 + 4 * Math.sqrt(RUN * 0.25 * 0.75));
  });

  it("drops the newest family in the middle of its cell, and the ones before it at the bottom", () => {
    for (const clue of CLUES) {
      const game = createGame(2, clue);
      for (let met = 1; met <= 5; met += 1) {
        game.act();
        const svg = square(game.state);
        const [, x, y] = svg.match(/translate\(([\d.]+) ([\d.]+)\)"><circle class="last"/);
        assert.deepEqual(cellOf(clue, [Number(x), Number(y)]), game.state.families.at(-1));
        assert.equal(dots(svg, "in").length + dots(svg, "out").length, met - 1);
      }
    }
  });

  it("marks two boys only once there are families to count", () => {
    const game = createGame(1);
    assert.doesNotMatch(square(game.state), /counting/);
    assert.doesNotMatch(closeUp(game.state), /Clue fits|Two boys/);
    game.act();
    assert.match(square(game.state), /class="kinds counting"/);
    assert.match(closeUp(game.state), /Clue fits <b>\d<.*Two boys <b>\d</);
  });

  it("shows who came, and then how many", () => {
    const game = createGame(1);
    assert.equal(closeUp(game.state).match(/#who"/g).length, 2);
    for (let i = 0; i < 12; i += 1) {
      game.act();
      const shown = [...closeUp(game.state).matchAll(/href="#(\w+)"/g)].map(([, id]) => id);
      assert.deepEqual(shown, game.state.families.at(-1).map((child) => sexOf(child, "any")));
    }
    const { state } = play(1, "any");
    assert.match(closeUp(state), new RegExp(`Clue fits <b>${state.kept}<.*Families <b>1,000<.*Two boys <b>${state.both}<`));
  });

  it("has the same size for every clue and at every moment", () => {
    const sizes = CLUES.flatMap((clue) => [createGame(1, clue), play(1, clue)].map((game) => square(game.state).match(/viewBox="([^"]+)"/)[1]));
    assert.deepEqual([...new Set(sizes)], ["0 0 360 348"]);
    for (const clue of CLUES) {
      const { left, top, width, height } = layout(clue);
      const side = 2 * daysFor(clue);
      assert.ok(left + side * width <= 360 && top + side * height <= 348);
    }
  });

  it("uses only the pictures that the page has", () => {
    const ids = [...attributes(read("page.html"), "id"), ...attributes(boards, "id")];
    const used = CLUES.flatMap((clue) => [createGame(1, clue), play(1, clue)].map(({ state }) => closeUp(state) + square(state))).join("") + boards;
    for (const href of attributes(used, "href")) assert.ok(ids.includes(href.slice(1)), href);
  });

  it("is well-formed and under the cap of 1,500 elements, however full", () => {
    assertWellFormed(`<svg>${boards}</svg>`);
    assert.ok(countElements(boards) < 300, `${countElements(boards)}`);
    for (const clue of CLUES) {
      for (const { state } of [createGame(2, clue), play(2, clue)]) {
        const markup = `<div>${closeUp(state)}${square(state)}</div>`;
        assertWellFormed(markup);
        assert.ok(countElements(markup) < 30);
        assert.doesNotMatch(markup + boards, /NaN|undefined|Infinity|>(false|true)</);
      }
    }
  });
});

describe("boy or girl: the words", () => {
  const status = (clue, families, more) => words.status({ clue, families, ...more });

  it("say how many kinds there are, who came, and what the clue says", () => {
    assert.equal(status("any", []), "Four kinds of family, all equally likely.");
    assert.equal(status("tuesday", []), "196 kinds of family, all equally likely.");
    assert.equal(status("any", [[1, 0]]), "Older: girl. Younger: boy. The clue fits.");
    assert.equal(status("older", [[1, 0]]), "Older: girl. Younger: boy. Ruled out.");
    assert.equal(status("any", [[1, 1]]), "Older: girl. Younger: girl. Ruled out.");
    assert.equal(status("tuesday", [[1, 9]]), "Older: Tuesday boy. Younger: Wednesday girl. The clue fits.");
    assert.equal(status("tuesday", [[0, 8]]), "Older: Monday boy. Younger: Tuesday girl. Ruled out.");
  });

  it("give the count of two boys as a part of those the clue fits", () => {
    assert.equal(status("any", [], { queued: 12, isMany: true }), "Meeting 1,000 families.");
    assert.equal(status("any", [], { queued: 0, isMany: true, kept: 762, both: 237 }), "The clue fits 762 of 1,000. In 237 of those, both are boys.");
    assert.equal(read("page.html").match(/<p>The answer is a share of the families that the clue fits, not of all families\./g).length, CLUES.length);
    assert.equal(words.percent(237 / 762), "≈ 31%");
  });

  it("give the numbers of the exact answers", () => {
    const html = read("page.html").replace(/\s+|&nbsp;/g, " ");
    assert.match(html, /27 tiles and not 28\. In the same way, 7 \+ 7 − 1 = 13 of them have two boys\. That is 48%\./);
    assert.equal(Math.round(100 * value(answer("tuesday"))), 48);
    assert.match(html, /one given day of the year, it is 729 in 1,459\./);
    assert.match(html, /this clue fits only about 138\./);
    assert.equal(Math.round((1000 * 27) / 196), 138);
  });

  it("state each clue in the stall, with what it fits or rules out, before a family comes", () => {
    const [stage] = read("page.html").match(/<!-- stage -->[^]*?<!-- static -->/);
    assert.deepEqual(attributes(stage, "data-clue"), CLUES);
    assert.ok(stage.indexOf("data-clue") < stage.indexOf('id="status"'));
    for (const [, text] of stage.matchAll(/<span data-clue="\w+">(.*)<\/span>/g)) assert.match(text, /rules out|are out/);
    const css = readFileSync(new URL("../../site/styles.css", import.meta.url), "utf8");
    for (const clue of CLUES) assert.ok(css.includes(`body:not(:has([name="clue"][value="${clue}"]:checked)) [data-clue="${clue}"]`));
  });

  it("have an answer on the page for every changed clue", () => {
    assert.deepEqual(attributes(read("page.html"), "data-rule"), CLUES.slice(1));
  });

  it("end the derivation with the formula that exact() has", () => {
    const end = read("math.html").split("<h3>The answer</h3>")[1];
    assert.match(end, /probability \$p\$[^$]*\$\$\\frac\{2 - p\}\{4 - p\}\$\$/);
    assert.match(end, /picked at random[^$]*\$\$\\frac\{1\}\{2\}\$\$/);
  });

  it("name nobody but Alice, Bob, Carol and Dave", () => {
    assert.match(read("math.html"), /Alice has two children/);
    assert.doesNotMatch(read("math.html") + read("page.html"), /\b(Smith|Jones|Mary|John)\b/);
  });
});

describe("boy or girl: without JavaScript", () => {
  it("has the 1,000 families of seed 1, the square with weekdays, and both answers", () => {
    const { first, last, weekdays, answers } = staticParts();
    assert.equal(first.status, "Four kinds of family, all equally likely.");
    const { kept, both } = play(1, "any").state;
    assert.equal(last.status, `The clue fits ${kept} of 1,000. In ${both} of those, both are boys.`);
    assert.match(last.square, /#kinds-any"/);
    assert.match(weekdays, /class="kinds counting".*#kinds-tuesday"/);
    assert.deepEqual(answers, { main: { num: 1, den: 3 }, changed: { num: 13, den: 27 } });
    assert.match(read("page.html"), /It fits 27 of the 196 kinds of family\. The 13 green ones have two boys\./);
  });
});
