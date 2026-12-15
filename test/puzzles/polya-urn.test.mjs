import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createRng } from "../../site/lib/rng.js";
import { createGame, CROWD } from "../../site/puzzles/polya-urn/game.js";
import { answer, exact, fillUrn, GOAL } from "../../site/puzzles/polya-urn/sim.js";
import { chancesOf, ORDERS, staticParts } from "../../site/puzzles/polya-urn/static.mjs";
import { words } from "../../site/puzzles/polya-urn/strings.en.js";
import { chart, hitsIn, urn } from "../../site/puzzles/polya-urn/view.js";
import { assertWellFormed, attributes, countElements } from "../markup.mjs";
import { agrees, tellsApart } from "../tolerance.mjs";

const RULES = [[1, "all"], [10, "all"], [1, "first"], [10, "first"]];
const close = (a, b, by = 1e-12) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const read = (path) => readFileSync(new URL(`../../site/puzzles/polya-urn/${path}`, import.meta.url), "utf8");
const readJson = (path) => JSON.parse(read(path));
const sum = (list) => list.reduce((a, b) => a + b, 0);
const tail = (chances, from) => sum(chances.slice(from));
/** The chances for an urn of the page, by the number of pink draws. */
const chancesFor = (start, pool) => exact(100 - 2 * start, start, start, pool === "all" ? 1 : 0);

/** Every order of n draws: 1 is pink, 0 is yellow. */
const orders = (n) => Array.from({ length: 2 ** n }, (_, bits) => Array.from({ length: n }, (_, i) => (bits >> i) & 1));

/** The chance of one order, followed ball by ball. */
function chanceOf(draws, a, b, added = 1) {
  const balls = [b, a];
  let p = 1;
  for (const colour of draws) {
    p *= balls[colour] / (balls[0] + balls[1]);
    balls[colour] += added;
  }
  return p;
}

const playOut = (game) => {
  while (!game.isDone()) game.step();
  return game;
};
/** One urn, and then 200 others. */
function play(seed, start, pool) {
  const game = playOut(createGame(seed, start, pool));
  game.queueCrowd();
  return playOut(game);
}

describe("Pólya's urn: exact answers", () => {
  it("agree with every order in which the balls can be drawn", () => {
    for (const [a, b] of [[1, 1], [2, 1], [1, 3], [2, 2], [5, 5], [10, 10]]) {
      for (const added of [0, 1]) {
        for (let n = 0; n <= 10; n += 1) {
          const counted = Array(n + 1).fill(0);
          for (const draws of orders(n)) counted[sum(draws)] += chanceOf(draws, a, b, added);
          const chances = exact(n, a, b, added);
          assert.equal(chances.length, n + 1);
          chances.forEach((chance, k) => close(chance, counted[k]));
        }
      }
    }
  });

  it("make every number of pink balls equally likely from one of each", () => {
    for (const n of [1, 2, 6, 98, 99]) for (const chance of exact(n, 1, 1)) close(chance, 1 / (n + 1));
  });

  it("do not depend on the order of the draws", () => {
    for (const [a, b] of [[1, 1], [3, 2], [10, 10]]) {
      const byCount = {};
      for (const draws of orders(8)) {
        const p = chanceOf(draws, a, b);
        close(p, (byCount[sum(draws)] ??= p), 1e-15);
      }
      assert.equal(Object.keys(byCount).length, 9);
    }
    for (const draws of ORDERS) close(chanceOf(draws, 1, 1), 1 / 140, 1e-15);
  });

  it("are the values worked out apart from this code", () => {
    close(tail(exact(98, 1, 1), 74), 25 / 99);
    close(tail(exact(99, 1, 1), 75), 1 / 4); // at least 76 of 101 balls
    close(tail(exact(90, 5, 5), 70), 0.042745, 5e-7);
    close(tail(exact(80, 10, 10), 65), 0.004094, 5e-7);
    close(tail(exact(6, 2, 1), 5), 0.464286, 5e-7); // at least 7 of 9 balls
    close(tail(exact(98, 1, 1, 0), 74), 2.11e-7, 5e-10);
  });

  it("add up to one, and to half pink on average", () => {
    for (const rule of RULES) {
      const chances = chancesFor(...rule);
      close(sum(chances), 1);
      close(sum(chances.map((chance, k) => k * chance)), (chances.length - 1) / 2, 1e-10);
    }
  });

  it("are written as a fraction, or as 1 in so many million", () => {
    assert.deepEqual(RULES.map((rule) => answer(...rule)), [
      { num: 25, den: 99 }, { num: 1, den: 244 }, { num: 1, unit: "in 5 million" }, { num: 1, unit: "in 142 million" },
    ]);
  });
});

describe("Pólya's urn: simulator against exact answers", () => {
  for (const [start, pool] of RULES) {
    it(`agrees from ${start} of each, drawing from ${pool === "all" ? "all the balls" : "the starting balls"}`, () => {
      const rng = createRng(20261215, "test");
      const n = 4000;
      const ends = Array.from({ length: n }, () => fillUrn(rng, start, pool).path);
      const chances = chancesFor(start, pool);
      for (const pink of [25, 50, GOAL]) {
        const p = tail(chances, pink - start);
        const share = ends.filter((path) => path.at(-1) >= pink).length / n;
        assert.ok(agrees(share, p, n), `${share} with ${pink} or more is not ${p}`);
      }
      const mean = (f) => sum(chances.map((chance, k) => chance * f(k + start)));
      const sd = Math.sqrt(mean((pink) => (pink - 50) ** 2));
      const average = sum(ends.map((path) => path.at(-1))) / n;
      assert.ok(Math.abs(average - 50) <= (4 * sd) / Math.sqrt(n), `${average} pink on average`);
    });
  }

  it("can tell the right ticket from the others", () => {
    for (const { num, den } of readJson("puzzle.json").guess.options.slice(0, 2)) {
      assert.ok(tellsApart(25 / 99, num / den, 4000), `${num} in ${den}`);
    }
  });

  it("golden run: seed 1 always fills these urns", () => {
    const { state } = createGame(1);
    assert.deepEqual(state.path.slice(0, 12), [1, 2, 3, 3, 4, 5, 6, 6, 7, 8, 9, 10]);
    assert.deepEqual(state.balls.slice(2, 8).map(({ from }) => from), [0, 0, 1, 0, 3, 0]);
    assert.equal(state.path.at(-1), 78);
    const { ends } = play(1).state;
    assert.deepEqual([ends.length, hitsIn(ends), sum(ends.map((path) => path.at(-1)))], [200, 53, 9884]);
  });
});

describe("Pólya's urn: the game", () => {
  it("adds one ball a draw, of the colour of the ball drawn, up to 100", () => {
    for (const [start, pool] of RULES) {
      const { balls, path } = createGame(9, start, pool).state;
      assert.equal(balls.length, 100);
      assert.equal(path.length, 101 - 2 * start);
      balls.forEach(({ isPink, from }, i) => {
        if (i < 2 * start) return assert.equal(from, undefined);
        assert.ok(from < (pool === "all" ? i : 2 * start));
        assert.equal(isPink, balls[from].isPink);
      });
      path.forEach((pink, draws) => {
        assert.equal(pink, balls.slice(0, 2 * start + draws).filter(({ isPink }) => isPink).length);
      });
    }
  });

  it("offers the run after one draw, and the answer after the crowd", () => {
    const game = createGame(1);
    const { state } = game;
    assert.deepEqual([state.unlocked, !!state.revealed, state.draws], [false, false, 0]);
    game.act();
    assert.deepEqual([state.unlocked, !!state.revealed, state.draws], [true, false, 1]);
    playOut(game);
    assert.deepEqual([!!state.revealed, state.ends.length], [false, 1]);
    game.queueCrowd();
    assert.deepEqual([state.queued, state.ends.length], [CROWD, 0], "the crowd is counted by itself");
    while (state.queued) {
      assert.ok(!state.revealed);
      assert.equal(state.ends.length, CROWD - state.queued);
      game.step();
    }
    assert.deepEqual([state.revealed, state.ends.length], [true, CROWD]);
  });

  it("shows an urn or the crowd in 3 to 4 seconds of 250 steps", () => {
    for (const [start, pool] of RULES) {
      const game = createGame(3, start, pool);
      for (const what of ["urn", "crowd"]) {
        let steps = 0;
        for (; !game.isDone(); steps += 1) game.step();
        assert.ok(steps >= 750 && steps <= 1000, `the ${what} takes ${steps}`);
        if (what === "urn") game.queueCrowd();
      }
    }
  });

  it("fills the same urns by hand and by itself", () => {
    const byHand = createGame(5);
    do byHand.act();
    while (!byHand.isFull());
    const game = createGame(5);
    game.act();
    playOut(game);
    assert.deepEqual(game.state.path, byHand.state.path);
    for (const one of [game, byHand]) {
      one.queueCrowd();
      playOut(one);
    }
    assert.deepEqual(game.state.ends, byHand.state.ends);
  });

  it("starts a new urn with the draw after the last, and the crowd goes home", () => {
    const game = play(1);
    const { state } = game;
    game.act();
    assert.deepEqual([state.draws, state.path[0], state.isCrowd], [1, 1, false]);
    playOut(game);
    game.queueCrowd();
    for (let i = 0; i < 50; i += 1) game.step();
    assert.equal(state.ends.length, 10);
    game.restart();
    assert.deepEqual([state.draws, state.queued, state.isCrowd, state.ends.length], [0, 0, false, 0]);
  });

  it("keeps a guess and an answer for the rules they belong to", () => {
    const game = createGame(1);
    const { state } = game;
    game.guess("1-4");
    game.reveal();
    assert.equal(state.unlocked, false, "the run waits for a draw, or the answer would open lower down");
    game.restart({ start: 10 });
    assert.deepEqual([state.rule, !!state.revealed, game.currentGuess()], ["10/all", false, undefined]);
    game.restart({ pool: "first" });
    assert.deepEqual([state.rule, !!state.revealed], ["10/first", false]);
    game.restart({ seed: 2, start: 1, pool: "all" });
    assert.deepEqual([state.rule, state.seed, state.revealed, game.currentGuess()], ["1/all", 2, true, "1-4"]);
  });

  it("has a ticket for the answer, and parameters for the four rules", () => {
    const { guess, params } = readJson("puzzle.json");
    assert.deepEqual(guess.options.map(({ num, den }) => num / den), [0.01, 0.1, 0.25]);
    close(25 / 99, 1 / 4, 0.003);
    assert.deepEqual(params, {
      start: { values: ["1", "10"], initial: "1" },
      pool: { values: ["all", "first"], initial: "all" },
    });
  });
});

describe("Pólya's urn: the figure", () => {
  const points = (svg, name) =>
    [...svg.matchAll(new RegExp(`<path class="${name}" d="M([^"]+)"`, "g"))].map(([, d]) =>
      d.split("L").map((point) => point.split(" ").map(Number)),
    );
  const shareAt = (y) => (220 - y) / 200;
  const balls = (svg, id) => [...svg.matchAll(new RegExp(`<use href="#${id}" x="(\\d+)" y="(-\\d+)"`, "g"))].map(([, x, y]) => [Number(x), Number(y)]);

  it("shows every ball in the urn, each in a place of its own, and the counts beside it", () => {
    for (const [start, pool] of RULES) {
      const game = createGame(4, start, pool);
      for (let n = 2 * start; n <= 100; n += 1) {
        const svg = urn(game.state);
        const [pink, yellow] = [balls(svg, "pink"), balls(svg, "yellow")];
        assert.equal(pink.length + yellow.length, n);
        assert.equal(new Set([...pink, ...yellow].map(String)).size, n);
        assert.match(svg, new RegExp(`<b>${pink.length}</b> pink<.*<b>${yellow.length}</b> yellow<`));
        const [, scale] = svg.match(/scale\(([\d.]+)\)/);
        for (const [x, y] of [...pink, ...yellow]) {
          assert.ok((x + 10) * scale <= 92.1 && (10 - y) * scale <= 92.1, `${n} balls stay in the urn`);
        }
        if (n < 100) game.act();
      }
    }
  });

  it("rings the ball that was drawn by hand, of the same colour as the new one", () => {
    const game = createGame(1);
    assert.doesNotMatch(urn(game.state), /#ring|class="new"/);
    for (let i = 0; i < 12; i += 1) {
      game.act();
      const svg = urn(game.state);
      const [ring] = balls(svg, "ring");
      const [, colour] = svg.match(/href="#(\w+)" x="\d+" y="-\d+" class="new"/);
      assert.ok(balls(svg, colour).some((place) => String(place) === String(ring)));
    }
    for (let i = 0; i < 10; i += 1) game.step();
    assert.doesNotMatch(urn(game.state), /#ring|class="new"/, "in a run the urn just fills");
  });

  it("draws the share of pink after every draw, on lines that fit the words beside them", () => {
    const game = createGame(1);
    const tip = () => chart(game.state).match(/#tip" transform="translate\(([\d.]+) ([\d.]+)\)/).slice(1).map(Number);
    assert.deepEqual(tip(), [14, 120]);
    for (let draws = 1; draws <= 98; draws += 1) {
      game.act();
      const [line] = points(chart(game.state), "line");
      assert.deepEqual(line.at(-1), tip());
      close(shareAt(tip()[1]), game.state.path[draws] / (draws + 2), 3e-4);
    }
    assert.equal(tip()[0], 236);
    // Each level starts on its line: 75 of 100 balls is on the edge of the zone.
    const art = read("page.html");
    assert.match(art, /class="zone" d="M14 20H346V70H14Z"/);
    assert.deepEqual([20, 70, 120, 170, 220].map(shareAt), [1, 0.75, 0.5, 0.25, 0]);
    assert.match(art, /y="38">75 or more<[^]*y="88">50 to 74<[^]*y="138">25 to 49<[^]*y="188">under 25</);
  });

  it("has a thin path for each urn so far, and a tally of where they ended", () => {
    const game = playOut(createGame(1));
    game.queueCrowd();
    for (let i = 0; i < 500; i += 1) game.step();
    assert.equal(chart(game.state).match(/class="thin /g).length, 100);
    const { state } = playOut(game);
    const svg = chart(state);
    const [goal, rest] = [points(svg, "thin goal"), points(svg, "thin rest")];
    assert.deepEqual([goal.length, rest.length], [53, 147]);
    for (const line of goal) assert.ok(shareAt(line.at(-1)[1]) >= 0.75);
    for (const line of rest) assert.ok(shareAt(line.at(-1)[1]) < 0.75);
    for (const line of [...goal, ...rest]) assert.ok(line.length <= 61 && line.at(-1)[0] === 236);
    assert.equal(points(svg, "line").length, 1, "your path stays");
    const tally = [...svg.matchAll(/<text x="[\d.]+" y="\d+">(\d+)<\/text>/g)].map(([, n]) => Number(n));
    assert.deepEqual(tally, [53, 45, 48, 54]);
  });

  it("puts every possible end in the level that the words give it", () => {
    const level = (pink) => {
      const path = [1, ...Array(97).fill(1), pink];
      const svg = chart({ path, draws: 98, isCrowd: true, ends: [path] });
      return [...svg.matchAll(/<text[^>]*>(\d)<\/text>/g)].findIndex(([, n]) => n === "1");
    };
    assert.deepEqual([99, 75, 74, 50, 49, 25, 24, 1].map(level), [0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it("uses only the pictures that the page has", () => {
    const ids = attributes(read("page.html"), "id");
    const { orders: rows } = staticParts();
    const game = createGame(1);
    game.act();
    for (const href of attributes(urn(game.state) + chart(play(1).state) + rows, "href")) {
      assert.ok(ids.includes(href.slice(1)), href);
    }
  });

  it("is well-formed and under the cap of 1,500 elements, however full", () => {
    for (const [start, pool] of RULES) {
      const game = createGame(1, start, pool);
      const look = () => {
        const markup = `<div>${urn(game.state)}${chart(game.state)}</div>`;
        assertWellFormed(markup);
        assert.ok(countElements(markup) < 350, `${countElements(markup)}`);
        assert.doesNotMatch(markup, /NaN|undefined|Infinity/);
      };
      look();
      game.act();
      look();
      playOut(game);
      look();
      game.queueCrowd();
      look();
      playOut(game);
      look();
    }
  });
});

describe("Pólya's urn: the words", () => {
  const status = ({ state }) => words.status(state, hitsIn(state.ends));

  it("say what was drawn, and how the urn and the crowd ended", () => {
    const game = createGame(1);
    assert.equal(status(game), "1 pink and 1 yellow in the urn. Draw a ball.");
    assert.equal(status(createGame(1, 10)), "10 pink and 10 yellow in the urn. Draw a ball.");
    game.act();
    assert.equal(status(game), "Pink! It goes back, and one more pink ball goes in.");
    game.act();
    game.act();
    assert.equal(status(game), "Yellow! It goes back, and one more yellow ball goes in.");
    for (let i = 0; i < 10; i += 1) game.step();
    assert.equal(status(game), "4 of the 6 balls are pink.");
    playOut(game);
    assert.equal(status(game), "78 of the 100 balls are pink. Draw again for a new urn.");
    game.queueCrowd();
    for (let i = 0; i < 100; i += 1) game.step();
    assert.match(status(game), /^Every thin line is an urn\. \d+ of 20 reached 75 pink balls\.$/);
    playOut(game);
    assert.equal(status(game), "Every thin line is an urn. 53 of 200 reached 75 pink balls.");
    assert.deepEqual([0, 1 / 200, 53 / 200, 1].map(words.percent), ["0%", "0.5%", "26.5%", "100%"]);
  });

  it("state each rule in the stall before the first draw", () => {
    const [stage] = read("page.html").match(/<!-- stage -->[^]*?<!-- static -->/);
    const boards = [...stage.matchAll(/<span data-pool="(\w+)"><b>The rule:<\/b> (.*)<\/span>/g)].map((match) => match.slice(1));
    assert.deepEqual(boards, [
      ["all", "draw a ball, put it back, and add one more of the same colour."],
      ["first", "draw a starting ball, put it back, and add one more of the same colour."],
    ]);
    assert.ok(stage.indexOf("data-pool") < stage.indexOf('id="status"'));
  });

  it("give the numbers of the exact answers", () => {
    const html = read("page.html").replace(/\s+/g, " ");
    const percent = (p) => `${Math.round(100 * p)}%`;
    assert.match(html, new RegExp(`goes up to ${percent(tail(exact(97, 2, 1), 73))}\\. If it is yellow, it drops to ${percent(tail(exact(97, 1, 2), 74))}\\.`));
    assert.match(html, /it would be about 1 in 5 million\./);
    for (const rule of ["1/first", "10/first"]) {
      const [start, pool] = rule.split("/");
      const { unit } = answer(Number(start), pool);
      assert.match(html, new RegExp(`data-rule="${rule}"> <p>[^<]*about 1 time ${unit}\\.`));
    }
    const near = sum(exact(80, 10, 10).slice(30, 51));
    assert.match(html, new RegExp(`${percent(near)} of them end with 40 to 60 pink balls`));
  });

  it("have an answer on the page for every changed rule", () => {
    assert.deepEqual(attributes(read("page.html"), "data-rule"), RULES.slice(1).map((rule) => rule.join("/")));
  });

  it("show that two orders have the same chance", () => {
    assert.deepEqual(chancesOf(ORDERS[0]), [[1, 2], [2, 3], [1, 4], [3, 5], [2, 6], [3, 7]]);
    assert.deepEqual(chancesOf(ORDERS[1]), [[1, 2], [1, 3], [2, 4], [2, 5], [3, 6], [3, 7]]);
    for (const draws of ORDERS) {
      const cells = chancesOf(draws);
      cells.forEach(([num, den], i) => close(num / den, chanceOf(draws.slice(0, i + 1), 1, 1) / chanceOf(draws.slice(0, i), 1, 1)));
      close(cells.reduce((p, [num, den]) => (p * num) / den, 1), 1 / 140);
    }
    assert.match(read("math.html"), /\\frac\{1\}\{2\} \\cdot \\frac\{2\}\{3\} \\cdot \\frac\{1\}\{4\} \\cdot \\frac\{3\}\{5\} \\cdot \\frac\{2\}\{6\} \\cdot \\frac\{3\}\{7\} = \\frac\{1\}\{140\}/);
  });

  it("end the derivation with the formula that exact() has", () => {
    const math = read("math.html");
    const end = math.split("<h3>The answer</h3>")[1];
    assert.match(end, /\\binom\{n\}\{k\} \\frac\{a\^\{\(k\)\}\\,b\^\{\(n-k\)\}\}\{\(a \+ b\)\^\{\(n\)\}\}/);
    const rising = (x, m) => Array.from({ length: m }, (_, i) => x + i).reduce((p, factor) => p * factor, 1);
    const factorial = (m) => rising(1, m);
    for (const [n, a, b] of [[6, 1, 1], [7, 2, 5], [10, 10, 10]]) {
      exact(n, a, b).forEach((chance, k) => {
        const ways = factorial(n) / factorial(k) / factorial(n - k);
        close(chance, (ways * rising(a, k) * rising(b, n - k)) / rising(a + b, n));
      });
    }
    // The numbers in its text.
    close((25 / 99) * (86 / 98) * 2, 0.443, 5e-4);
    close((25 / 99) * (12 / 98) * 2, 0.062, 5e-4);
    close(sum(Array.from({ length: 25 }, (_, i) => 74 + i)) / 25, 86);
  });
});

describe("Pólya's urn: without JavaScript", () => {
  it("has the rule, the urns of seed 1, the two orders and both answers", () => {
    const { first, last, orders: rows, answers } = staticParts();
    assert.equal(first.status, "1 pink and 1 yellow in the urn. Draw a ball.");
    assert.equal(last.chart.match(/class="thin /g).length, CROWD);
    assert.match(last.urn, /<b>78<\/b> pink/);
    assertWellFormed(rows);
    assert.equal(rows.match(/Together 1 in 140/g).length, 2);
    assert.deepEqual(answers, { main: { num: 25, den: 99 }, changed: { num: 1, den: 244 } });
    assert.match(read("page.html"), /<!-- static -->\s*<p class="plan"><span><b>The rule:<\/b> draw a ball/);
  });
});
