import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createRng } from "../../site/lib/rng.js";
import { createGame, RUN } from "../../site/puzzles/100-prisoners/game.js";
import { answer, exact, loopsOf, search } from "../../site/puzzles/100-prisoners/sim.js";
import { staticParts } from "../../site/puzzles/100-prisoners/static.mjs";
import { words } from "../../site/puzzles/100-prisoners/strings.en.js";
import { closeUp, grid, panel } from "../../site/puzzles/100-prisoners/view.js";
import { assertWellFormed, attributes, countDots, countElements } from "../markup.mjs";
import { agrees, tellsApart } from "../tolerance.mjs";

const RULES = [["follow", 100], ["follow", 10], ["random", 100], ["random", 10]];
const close = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const read = (path) => readFileSync(new URL(`../../site/puzzles/100-prisoners/${path}`, import.meta.url), "utf8");
const readJson = (path) => JSON.parse(read(path));
const upTo = (n) => [...Array(n).keys()];
const longest = (boxes) => Math.max(...loopsOf(boxes).map((loop) => loop.length));

/** Every way to put n numbers in n boxes. */
function* permutations(n, start = []) {
  if (start.length === n) yield start;
  for (let i = 0; i < n; i += 1) if (!start.includes(i)) yield* permutations(n, [...start, i]);
}

const everyoneFinds = (boxes) => boxes.every((_, who) => boxes[search(boxes, who).at(-1)] === who);

const playOut = (game) => {
  let steps = 0;
  for (; !game.isDone(); steps += 1) game.step();
  return steps;
};
/** A game after its first search, its first prison, or the 1,000 more. */
function play(seed, plan, n, runs = 3) {
  const game = createGame(seed, n, plan);
  game.act();
  for (let i = 0; i < runs; i += 1) {
    if (i) game.queue();
    playOut(game);
  }
  return game;
}

describe("100 prisoners: exact answers", () => {
  it("agree with every way to fill 4, 6 and 8 boxes", () => {
    for (const n of [4, 6, 8]) {
      let [all, free] = [0, 0];
      for (const boxes of permutations(n)) {
        all += 1;
        if (everyoneFinds(boxes)) free += 1;
      }
      close(exact(n, "follow"), free / all);
    }
  });

  it("agree with every choice of boxes by every prisoner, opened at random", () => {
    // The shuffle does not matter then, so the numbers may lie in order.
    for (const n of [4, 6, 8]) {
      const boxes = upTo(n);
      const choices = upTo(2 ** n).filter((set) => boxes.filter((box) => set & (1 << box)).length === n / 2);
      const finds = boxes.map((who) => choices.filter((set) => set & (1 << who)).length / choices.length);
      close(exact(n, "random"), finds.reduce((product, p) => product * p, 1));
    }
  });

  it("are the values worked out apart from this code", () => {
    const values = { 4: 0.416667, 6: 0.383333, 8: 0.365476, 10: 0.354365, 20: 0.331229, 50: 0.316753, 100: 0.311828 };
    for (const [n, p] of Object.entries(values)) close(exact(Number(n), "follow"), p, 5e-7);
    close(exact(10, "follow"), 893 / 2520); // as in Curtin and Warshauer
    close(exact(10, "random"), 1 / 1024);
    assert.equal(exact(100, "random"), 2 ** -100);
  });

  it("fall towards 1 - ln 2, and never below it", () => {
    let before = 1;
    for (const n of [2, 4, 10, 100, 1000, 10 ** 6]) {
      const p = exact(n, "follow");
      assert.ok(p < before && p > 1 - Math.LN2);
      before = p;
    }
    close(before, 1 - Math.LN2, 1e-6);
  });

  it("are written as fractions, and as nearly 0 when a fraction would not fit", () => {
    assert.deepEqual(RULES.map(([plan, n]) => answer(n, plan)), [
      { num: 31, den: 100 }, { num: 35, den: 100 }, { num: 0, unit: "or nearly" }, { num: 1, den: 1024 },
    ]);
  });
});

describe("100 prisoners: loops and searches", () => {
  it("go free exactly when the longest loop is at most half the boxes", () => {
    const check = (boxes) => assert.equal(everyoneFinds(boxes), longest(boxes) <= boxes.length / 2, `${boxes}`);
    for (const boxes of permutations(6)) check(boxes);
    const rng = createRng(1, "test");
    for (let i = 0; i < 500; i += 1) check(rng.shuffle(upTo(100)));
  });

  it("put every box on one loop, each leading to the next", () => {
    const rng = createRng(2, "test");
    for (let i = 0; i < 50; i += 1) {
      const boxes = rng.shuffle(upTo(100));
      const loops = loopsOf(boxes);
      assert.deepEqual(loops.flat().sort((a, b) => a - b), upTo(100));
      for (const loop of loops) {
        assert.equal(loop[0], Math.min(...loop));
        loop.forEach((box, at) => assert.equal(boxes[box], loop[(at + 1) % loop.length]));
      }
    }
  });

  it("follow the numbers from the prisoner's own box, round their loop", () => {
    const boxes = [5, 7, 8, 6, 1, 3, 0, 4, 9, 2]; // 6 8 9 7 2 4 1 5 10 3, from Curtin and Warshauer
    assert.deepEqual(loopsOf(boxes).map((loop) => loop.length), [4, 3, 3]);
    assert.deepEqual(search(boxes, 0), [0, 5, 3, 6]);
    assert.deepEqual(search(boxes, 3), [3, 6, 0, 5], "the same loop from another start");
    assert.deepEqual(search([1, 2, 3, 0], 0), [0, 1], "and stop at half the boxes");
    assert.deepEqual(search([0, 1], 1), [1], "or at once");
  });

  it("open the boxes of a list in its order", () => {
    assert.deepEqual(search([1, 0, 3, 2], 0, [3, 2, 1, 0]), [3, 2]);
    assert.deepEqual(search([1, 0, 3, 2], 2, [3, 2, 1, 0]), [3]);
  });
});

describe("100 prisoners: simulator against exact answers", () => {
  for (const [plan, n] of RULES) {
    it(`agrees for ${n} prisoners who ${plan === "follow" ? "follow the numbers" : "open boxes at random"}`, () => {
      const game = play(20261215, plan, n);
      // At random, 1 in 1,024 takes many prisons to see, and 1 in 2^100 is never seen.
      const runs = { "follow/100": 10, "follow/10": 10, "random/100": 1, "random/10": 40 }[`${plan}/${n}`];
      for (let i = 1; i < runs; i += 1) {
        game.queue();
        playOut(game);
      }
      const { freed, prisons } = game.state;
      const p = exact(n, plan);
      assert.equal(prisons, runs * RUN + 1);
      assert.ok(agrees(freed / prisons, p, prisons), `${freed} in ${prisons} is not ${p}`);
      if (plan === "follow") for (const wrong of [0.01, 0.5]) assert.ok(tellsApart(p, wrong, prisons));
      if (runs === 1) assert.equal(freed, 0);
    });
  }

  it("lets each prisoner find their number half the time, with either plan", () => {
    for (const plan of ["follow", "random"]) {
      const game = createGame(3, 100, plan);
      let found = 0;
      // Prisoner 1 of each prison, so that the trials are independent.
      for (let i = 0; i < 400; i += 1) {
        playOut(game);
        game.queue();
        playOut(game);
        found += game.state.fates[0];
        game.act(); // new boxes
      }
      assert.ok(agrees(found / 400, 0.5, 400), `${plan}: ${found} of 400`);
    }
  });

  it("golden run: seed 1 always shuffles these boxes", () => {
    const { state } = play(1, "follow", 100, 1);
    assert.deepEqual(state.boxes.slice(0, 10), [47, 96, 2, 75, 53, 58, 91, 8, 22, 16]);
    assert.deepEqual(state.loops.map((loop) => loop.length), [77, 1, 11, 2, 9]);
    assert.deepEqual([state.path.length, state.fates], [50, [false]]);
    const counts = RULES.map(([plan, n]) => play(1, plan, n).state).map(({ prisons, freed }) => [prisons, freed]);
    assert.deepEqual(counts, [[1001, 281], [1001, 343], [1001, 0], [1001, 1]]);
    assert.deepEqual(play(1, "random", 100, 1).state.path.slice(0, 6), [90, 67, 74, 94, 63, 8]);
  });
});

describe("100 prisoners: the game", () => {
  it("offers the run after one box, and the answer after 1,000 prisons", () => {
    const game = createGame(6);
    const { state } = game;
    assert.deepEqual([state.unlocked, state.revealed ?? false, state.tries], [false, false, 0]);
    game.act();
    assert.deepEqual([state.unlocked, state.tries, state.isCount], [true, 1, false]);
    playOut(game);
    assert.deepEqual([state.fates, state.tries, state.prisons], [[true], 14, 0]);
    game.queue();
    playOut(game);
    assert.deepEqual([state.fates.length, state.prisons, state.freed, state.isCount], [100, 1, 0, true]);
    game.queue();
    while (state.queued) {
      assert.ok(!state.revealed);
      assert.equal(state.prisons, 1 + RUN - state.queued);
      game.step();
    }
    assert.deepEqual([state.revealed, state.prisons, game.isDone()], [true, 1 + RUN, true]);
  });

  it("shows each kind of run in about four seconds at the most", () => {
    for (const [plan, n] of RULES) {
      for (let seed = 1; seed <= 10; seed += 1) {
        const game = createGame(seed, n, plan);
        assert.ok(playOut(game) <= RUN);
        game.queue();
        const others = playOut(game);
        assert.ok(others > 0.85 * RUN && others <= RUN, `${others}`);
      }
    }
    const game = play(1, "follow", 10, 2);
    game.queue();
    assert.equal(playOut(game), RUN);
  });

  it("plays the same prisons by hand and by itself", () => {
    for (const [plan, n] of RULES) {
      const byHand = createGame(5, n, plan);
      do byHand.act();
      while (!byHand.state.isCount);
      const byItself = play(5, plan, n, 2);
      assert.deepEqual(byHand.state.fates, byItself.state.fates);
      for (const game of [byHand, byItself]) {
        game.queue();
        playOut(game);
      }
      assert.deepEqual(byHand.state.boxes, byItself.state.boxes);
      assert.equal(byHand.state.freed, byItself.state.freed);
    }
  });

  it("shuffles after the last prisoner, and then lets prisoner 1 in", () => {
    const game = play(1, "follow", 100);
    const { state } = game;
    const last = state.boxes;
    game.act();
    assert.deepEqual([state.fates, state.tries, state.prisoner, state.lit.size], [[], 0, 0, 0]);
    assert.deepEqual([state.isCount, state.isMany, state.prisons], [false, false, 1 + RUN]);
    assert.notDeepEqual(state.boxes, last);
    game.act();
    assert.deepEqual([state.tries, [...state.lit]], [1, [0]]);
  });

  it("goes on by hand from a run that was paused", () => {
    const game = play(6, "follow", 100, 1);
    const { state } = game;
    game.queue();
    while (state.fates.length < 40) game.step();
    assert.deepEqual([game.isDone(), state.isCount], [false, true]);
    game.act();
    assert.deepEqual([state.isCount, state.prisoner, state.tries], [false, 40, 1]);
    playOut(game);
    assert.equal(state.fates.length, 41, "only this search");
    game.queue();
    playOut(game);
    game.queue();
    for (let i = 0; i < 10; i += 1) game.step();
    game.act();
    assert.deepEqual([state.queued, state.isMany, state.fates], [0, false, []]);
  });

  it("closes the answer for a new rule, and keeps it open for a new seed", () => {
    const game = createGame(1);
    const { state } = game;
    game.reveal();
    assert.equal(state.unlocked, false, "the run waits for a box, or the answer would open lower down");
    game.restart({ seed: 2 });
    assert.deepEqual([state.seed, state.revealed], [2, true]);
    game.restart({ plan: "random" });
    assert.deepEqual([state.rule, state.revealed], ["random/100", false]);
    game.reveal();
    game.restart({ n: 10 });
    assert.deepEqual([state.rule, state.revealed, state.boxes.length], ["random/10", false, 10]);
  });

  it("keeps a guess for the rules it was made for", () => {
    const game = createGame(1);
    game.guess("3-10");
    game.restart({ plan: "random" });
    assert.equal(game.currentGuess(), undefined);
    game.restart({ plan: "follow" });
    assert.equal(game.currentGuess(), "3-10");
  });

  it("has one ticket near the answer under every rule", () => {
    const { guess, params } = readJson("puzzle.json");
    const nearest = (p) => guess.options.toSorted((a, b) => Math.abs(a.num / a.den - p) - Math.abs(b.num / b.den - p))[0];
    assert.deepEqual(RULES.map(([plan, n]) => nearest(exact(n, plan)).den), [10, 10, 100, 100]);
    assert.deepEqual([params.plan.values, params.n.values], [["follow", "random"], ["100", "10"]]);
  });
});

describe("100 prisoners: the figure", () => {
  const TONES = ["gap", "lemon", "teal", "violet", "tangerine", "pink"];
  /** How many boxes each colour has in the grid. */
  const colours = (svg) =>
    Object.fromEntries(
      TONES.map((tone) => [tone, svg.match(new RegExp(`<path class="${tone}" d="([^"]*)"`))?.[1].match(/M/g).length ?? 0]).filter(([, n]) => n),
    );
  /** The bars as [colour, length, boxes written beside it]. */
  const barsOf = (svg, n = 100) =>
    [...svg.matchAll(/<path class="(\w+)" d="M40 \d+H([\d.]+)v\d+H40Z"\/><text x="20" y="\d+">(\d+)</g)].map(([, tone, x, label]) => [
      tone, ((x - 40) * n) / 300, Number(label),
    ]);
  const markOf = (svg) => [Number(svg.match(/class="limit" d="M([\d.]+) /)[1]), svg.match(/>([^<]+)<\/text><\/svg>$/)[1]];

  it("starts with closed boxes, box 1 framed, and no bars", () => {
    const { state } = createGame(6);
    assert.deepEqual(colours(grid(state)), { gap: 100 });
    assert.match(grid(state), /class="frame" d="M5.5 1.5h/);
    assert.equal(panel(state), "");
    assert.match(closeUp(state), /Prisoner <b>1<\/b>.*#shut"\/><text y="25">1<.*Tries left <b>50</);
  });

  it("lights the chain, one box at a time, in the grid and in its bar", () => {
    const game = createGame(6);
    const { state } = game;
    for (let opened = 1; opened <= 14; opened += 1) {
      game.act();
      assert.deepEqual(colours(grid(state)), { gap: 100 - opened, lemon: opened });
      assert.deepEqual(barsOf(panel(state)), [["lemon", opened, opened]]);
    }
    assert.match(closeUp(state), /#open"\/><text class="popup" y="-13">1<\/text><text y="25">20</);
    assert.deepEqual(markOf(panel(state)), [190, "50 tries"]);
  });

  it("shows a loop that is too long in pink: up to the mark, and then past it", () => {
    const game = play(1, "follow", 100, 1);
    assert.deepEqual(barsOf(panel(game.state)), [["pink", 50, 50]]);
    assert.deepEqual(colours(grid(game.state)), { gap: 50, pink: 50 });
    game.queue();
    playOut(game);
    assert.deepEqual(barsOf(panel(game.state)).map(([tone, length]) => [tone, length]), [
      ["pink", 77], ["teal", 1], ["violet", 11], ["tangerine", 2], ["lemon", 9],
    ]);
    assert.equal(colours(grid(game.state)).pink, 77);
    assert.doesNotMatch(grid(game.state), /frame/);
    assert.match(closeUp(game.state), /Found it <b>23<.*#sad".*Failed <b>77</);
  });

  it("has a bar past the mark exactly when somebody fails", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const { state } = play(seed, "follow", 100, 2);
      const bars = barsOf(panel(state));
      assert.equal(bars.reduce((sum, [, length]) => sum + length, 0), 100);
      assert.equal(bars.some(([, length]) => length > 50), state.fates.includes(false));
      assert.equal(bars.some(([tone]) => tone === "pink"), state.fates.includes(false));
      assert.match(closeUp(state), state.fates.includes(false) ? /#sad"/ : /#glad"/);
    }
  });

  it("keeps every bar in its place and inside the figure, also with 100 loops", () => {
    const boxes = upTo(100);
    const state = { ...play(1, "follow", 100, 2).state, boxes, loops: loopsOf(boxes), lit: new Set(boxes), fates: boxes.map(() => true) };
    const ys = [...panel(state).matchAll(/d="M40 (\d+)H[\d.]+v(\d+)/g)].map(([, y, height]) => [Number(y), Number(height)]);
    assert.equal(ys.length, 100);
    ys.forEach(([y, height], i) => assert.ok(y + height <= (ys[i + 1]?.[0] ?? 148)));
  });

  it("shows prisoners in place of loops when boxes are opened at random", () => {
    const game = createGame(1, 100, "random");
    assert.match(closeUp(game.state), /#shut"\/><text y="25">\?</, "the box to come is not given away");
    game.act();
    game.act();
    assert.deepEqual(colours(grid(game.state)), { gap: 98, lemon: 2 });
    playOut(game);
    game.queue();
    playOut(game);
    const { state } = game;
    const found = state.fates.filter(Boolean).length;
    assert.deepEqual(colours(grid(state)), { teal: found, pink: 100 - found });
    assert.deepEqual(barsOf(panel(state)), [["teal", found, found], ["pink", 100 - found, 100 - found]]);
    assert.deepEqual(markOf(panel(state)), [340, "all 100"]);
  });

  it("writes what is in each open box when there are ten", () => {
    const game = createGame(3, 10);
    const { state } = game;
    const slips = () => [...grid(state).matchAll(/#paper"\/><text y="34">(\d+)</g)].map(([, n]) => Number(n));
    assert.deepEqual(slips(), []);
    game.act();
    assert.deepEqual(slips(), [state.boxes[0] + 1]);
    playOut(game);
    game.queue();
    playOut(game);
    assert.deepEqual(slips(), state.boxes.map((holds) => holds + 1));
  });

  it("has a bulb for every prison after a long run, in the space the bars had", () => {
    const game = play(6, "follow", 100, 2);
    const box = () => panel(game.state).match(/viewBox="([^"]+)"/)[1];
    const size = box();
    game.queue();
    assert.equal(box(), size, "from its start");
    playOut(game);
    assert.equal(box(), size, "to its end");
    const { lemon, ring } = countDots(panel(game.state));
    assert.equal(lemon + ring, 1000);
    assert.equal(lemon, Math.round((1000 * game.state.freed) / 1001));
  });

  it("uses only the pictures that the page has", () => {
    const ids = attributes(read("page.html"), "id");
    for (const id of ["shut", "open", "paper", "glad", "sad"]) assert.ok(ids.includes(id), id);
  });

  it("is well-formed and under the cap of 1,500 elements, however full", () => {
    for (const [plan, n] of RULES) {
      for (const runs of [0, 1, 2, 3]) {
        const { state } = play(2, plan, n, runs);
        const markup = `<div>${closeUp(state)}${grid(state)}${panel(state)}</div>`;
        assertWellFormed(markup);
        assert.ok(countElements(markup) < 300, `${countElements(markup)}`);
        assert.doesNotMatch(markup, /NaN|undefined|Infinity|>(false|true)</);
      }
    }
  });
});

describe("100 prisoners: the words", () => {
  it("say what is in the box and which is next", () => {
    const game = createGame(6);
    const { state } = game;
    assert.deepEqual([words.status(state), words.act(state)], ["Prisoner 1 looks for number 1.", "Open box 1"]);
    game.act();
    const next = state.boxes[0] + 1;
    assert.deepEqual([words.status(state), words.act(state)], [`Box 1 holds ${next}. So box ${next} is next.`, `Open box ${next}`]);
    assert.equal(words.offer(state), "Follow the numbers for me");
    playOut(game);
    assert.equal(words.status(state), "Box 20 holds 1! Prisoner 1 needed 14 of 50 tries.");
    assert.deepEqual([words.act(state), words.offer(state)], ["Open box 2", "Send in all the others"]);
    game.queue();
    playOut(game);
    assert.equal(words.status(state), "One loop has 75 boxes. All 75 prisoners on it failed.");
    assert.deepEqual([words.act(state), words.offer(state)], ["Shuffle the boxes", "Run 1,000 more prisons"]);
    game.queue();
    playOut(game);
    assert.equal(words.status(state), "The last prison: all 100 went free.");
    assert.equal(words.tally(state), "1,001 prisons, 304 went free.");
  });

  it("say how a search or a prison ended", () => {
    assert.match(words.status(play(1, "follow", 100, 1).state), /^Box \d+ holds \d+\. That was the last try\. Prisoner 1 failed\.$/);
    const free = upTo(60).map((seed) => play(seed, "follow", 100, 2).state).find(({ freed }) => freed);
    assert.equal(words.status(free), "All 100 found their number. They go free!");
    const { state } = play(1, "random", 100, 2);
    assert.equal(words.status(state), "56 of the 100 failed. Nobody goes free.");
    const game = createGame(1, 100, "random");
    game.act();
    assert.match(words.status(game.state), /^Box \d+ holds \d+, not 1\.$/);
    assert.deepEqual([words.act(game.state), words.offer(game.state)], ["Open a random box", "Open the boxes for me"]);
  });

  it("never give a run of none a number it does not have", () => {
    assert.deepEqual([0.31, 0.001, 1 / 2001, 0].map(words.percent), ["≈ 31%", "≈ 0.1%", "≈ 0.1%", "never"]);
  });

  it("give the numbers of the exact answers", () => {
    const html = read("page.html").replace(/\s+/g, " ");
    const [main] = html.match(/<!-- answer -->.*?<!-- changed-answer -->/);
    assert.match(main, /About 7 times in 10 there is a longer loop\. The other 3 times in 10, all 100 go free\./);
    assert.equal(Math.round(10 * exact(100, "follow")), 3);
    assert.match(html, /That happens 35% of the time\. .*With a million of them it would still be 31%\./);
    assert.deepEqual([10, 10 ** 6].map((n) => Math.round(100 * exact(n, "follow"))), [35, 31]);
    assert.match(html, /1 time in 1,024/);
    // 1,000 prisons a second, against 13.8 thousand million years.
    assert.ok(2 ** 100 / 1000 > 1e6 * 13.8e9 * 365.25 * 86400);
  });

  it("state each plan in the stall, before a box is opened", () => {
    const [stage] = read("page.html").match(/<!-- stage -->[^]*?<!-- static -->/);
    const plans = attributes(stage, "data-plan");
    assert.deepEqual(plans, attributes(read("page.html"), "value").filter((value) => plans.includes(value)));
    assert.deepEqual(plans, ["follow", "random"]);
    assert.ok(stage.indexOf("data-plan") < stage.indexOf('id="status"'));
  });

  it("have an answer on the page for every changed rule", () => {
    assert.deepEqual(attributes(read("page.html"), "data-rule").sort(), ["follow/10", "random/10", "random/100"]);
  });

  it("end the derivation with the formula that exact() has", () => {
    const end = read("math.html").split("<h3>The answer</h3>")[1];
    assert.match(end, /follow the numbers[^$]*\$n\$[^$]*\$\$1 - \\sum_\{k = n\/2 \+ 1\}\^\{n\} \\frac\{1\}\{k\}\$\$/);
    assert.match(end, /at random[^$]*\$\$\\left\(\\frac\{1\}\{2\}\\right\)\^n\$\$/);
  });
});

describe("100 prisoners: without JavaScript", () => {
  it("has the first prison of seed 1, 1,000 more, and the answers to both questions", () => {
    const { first, last, answers } = staticParts();
    assert.equal(first.status, "Prisoner 1 looks for number 1.");
    assert.equal(first.panel, "");
    assert.equal(last.panel.match(/<text x="20"/g).length, 5);
    assert.match(last.tally, /1,001 prisons, 281 went free\./);
    assert.deepEqual(answers, { main: { num: 31, den: 100 }, changed: { num: 1, den: 1024 } });
    const longestLoop = Math.max(...[...last.panel.matchAll(/<text x="20" y="\d+">(\d+)</g)].map(([, n]) => Number(n)));
    const [caption] = read("page.html").match(/<figcaption>.*<\/figcaption>/);
    assert.match(caption, new RegExp(`a loop of ${longestLoop} boxes was too long.*1,001 prisons`));
  });
});
