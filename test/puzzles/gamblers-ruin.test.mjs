import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createGame, CROWD, STEPS } from "../../site/puzzles/gamblers-ruin/game.js";
import { answer, exact } from "../../site/puzzles/gamblers-ruin/sim.js";
import { staticParts } from "../../site/puzzles/gamblers-ruin/static.mjs";
import { words } from "../../site/puzzles/gamblers-ruin/strings.en.js";
import { chart, table } from "../../site/puzzles/gamblers-ruin/view.js";
import { assertWellFormed, attributes, countElements } from "../markup.mjs";
import { agrees, tellsApart } from "../tolerance.mjs";

const RULES = [[10, 50], [50, 50], [50, 49], [10, 49]];
const close = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const read = (path) => readFileSync(new URL(`../../site/puzzles/gamblers-ruin/${path}`, import.meta.url), "utf8");
const readJson = (path) => JSON.parse(read(path));

/** The chance of each number of coins after `flips` flips, followed flip by flip. */
function* spread(a, b, p) {
  let odds = Array(a + b + 1).fill(0);
  odds[a] = 1;
  for (;;) {
    yield odds;
    const next = odds.map((chance, coins) => (coins % (a + b) ? 0 : chance));
    for (let coins = 1; coins < a + b; coins += 1) {
      next[coins + 1] += p * odds[coins];
      next[coins - 1] += (1 - p) * odds[coins];
    }
    odds = next;
  }
}

/** The answers by brute force: play until a game still open is as good as impossible. */
function enumerate(a, b, p) {
  let flips = 0;
  for (const odds of spread(a, b, p)) {
    const open = 1 - odds[0] - odds.at(-1);
    if (open < 1e-13) return { ruin: odds[0], flips };
    flips += open; // the chance that one more flip is needed
  }
}

const playOut = (game) => {
  while (!game.isDone()) game.step();
  return game;
};
/** One game, and then so many crowds. */
function play(seed, coins, percent, crowds = 1) {
  const game = playOut(createGame(seed, coins, percent));
  for (let i = 0; i < crowds; i += 1) {
    game.queueCrowd();
    playOut(game);
  }
  return game;
}

/** A state on a given path, for the figure and the words. */
const stateOf = (path, changes) => ({
  coins: path[0], path, flips: path.length - 1, isByHand: true, crowd: [], queued: 0, games: 0, broke: 0, ...changes,
});

describe("Gambler's ruin: exact answers", () => {
  it("agree with every way a small game can go", () => {
    for (const p of [0.5, 0.49, 0.3, 0.6]) {
      for (let a = 1; a <= 5; a += 1) {
        for (let b = 1; b <= 5; b += 1) {
          const [formula, sum] = [exact(a, b, p), enumerate(a, b, p)];
          close(formula.ruin, sum.ruin);
          close(formula.flips, sum.flips);
        }
      }
    }
  });

  it("satisfy the equations of the derivation for the games on the page", () => {
    for (const [, percent] of RULES) {
      const p = percent / 100;
      const at = (k) => exact(k, 100 - k, p);
      for (let k = 1; k < 100; k += 1) {
        close(at(k).ruin, p * at(k + 1).ruin + (1 - p) * at(k - 1).ruin);
        close(at(k).flips, 1 + p * at(k + 1).flips + (1 - p) * at(k - 1).flips, 1e-6);
      }
      for (const [k, ruin] of [[0, 1], [100, 0]]) {
        close(at(k).ruin, ruin);
        close(at(k).flips, 0);
      }
    }
  });

  it("are the values worked out apart from this code", () => {
    const values = [
      [10, 90, 0.5, 0.9, 900],
      [50, 50, 0.5, 0.5, 2500],
      [50, 50, 0.49, 0.880825, 1904.125],
      [10, 90, 0.49, 0.990827, 454.137],
      [10, 90, 0.51, 0.664136, 1179.32],
      [50, 50, 0.45, 0.999956, 499.956],
      [10, 10, 0.45, 0.881499, 76.3],
    ];
    for (const [a, b, p, ruin, flips] of values) {
      close(exact(a, b, p).ruin, ruin, 5e-7);
      close(exact(a, b, p).flips, flips, 1e-3);
    }
  });

  it("give the odds that Huygens printed in 1657", () => {
    // 12 coins each, 3 dice: 14 points win a coin, 11 points lose one.
    const { ruin } = exact(12, 12, 15 / (15 + 27));
    close((1 - ruin) / ruin / (244140625 / 282429536481), 1, 1e-9);
  });

  it("are written in full for a fair coin, and in hundredths for the other", () => {
    assert.deepEqual(RULES.map((rule) => answer(...rule)), [
      { num: 9, den: 10 }, { num: 1, den: 2 }, { num: 88, den: 100 }, { num: 99, den: 100 },
    ]);
  });
});

describe("Gambler's ruin: simulator against exact answers", () => {
  for (const [coins, percent] of RULES) {
    it(`agrees for ${coins} coins and a coin that lands your way ${percent}% of the time`, () => {
      const game = createGame(20261215, coins, percent);
      const lengths = [];
      let broke = 0;
      for (let i = 0; i < 20; i += 1) {
        playOut(game);
        game.queueCrowd();
        playOut(game);
        broke += game.state.broke;
        lengths.push(...game.state.crowd.map((path) => path.length - 1));
      }
      const { ruin, flips } = exact(coins, 100 - coins, percent / 100);
      const n = lengths.length;
      assert.equal(n, 4000);
      assert.ok(agrees(broke / n, ruin, n), `${broke} in ${n} is not ${ruin}`);
      for (const { num, den } of readJson("puzzle.json").guess.options) {
        // The tickets that are wrong by more than the rounding of 9 in 10.
        if (Math.abs(num / den - ruin) > 0.1) assert.ok(tellsApart(ruin, num / den, n), `${num} in ${den}`);
      }
      const mean = lengths.reduce((a, b) => a + b) / n;
      const variance = lengths.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (n - 1);
      assert.ok(Math.abs(mean - flips) <= 4 * Math.sqrt(variance / n), `${mean} is not ${flips}`);
    });
  }

  it("golden run: seed 1 always plays these games", () => {
    const { state } = createGame(1);
    assert.deepEqual(state.path.slice(0, 12), [10, 9, 10, 9, 8, 9, 8, 7, 8, 7, 6, 5]);
    assert.deepEqual([state.path.length, state.path.at(-1)], [487, 0]);
    const crowd = play(1, 10, 50).state;
    assert.deepEqual([crowd.games, crowd.broke], [200, 178]);
    assert.equal(crowd.crowd.reduce((sum, path) => sum + path.length - 1, 0), 195844);
    assert.deepEqual(createGame(4).state.path.at(-1), 100, "and seed 4 breaks the house");
  });
});

describe("Gambler's ruin: the game", () => {
  it("moves one coin a flip, and stops when one side has nothing", () => {
    for (const [coins, percent] of RULES) {
      const { path } = createGame(9, coins, percent).state;
      assert.equal(path[0], coins);
      path.slice(1).forEach((now, i) => assert.equal(Math.abs(now - path[i]), 1));
      assert.ok(path.slice(0, -1).every((now) => now > 0 && now < 100));
      assert.ok([0, 100].includes(path.at(-1)));
    }
  });

  it("offers the run after one flip, and the answer after the crowd", () => {
    const game = createGame(1);
    const { state } = game;
    assert.deepEqual([state.unlocked, state.revealed, state.flips], [false, false, 0]);
    game.flip();
    assert.deepEqual([state.unlocked, state.revealed, state.flips], [true, false, 1]);
    playOut(game);
    assert.deepEqual([state.revealed, state.games, state.broke], [false, 1, 1]);
    game.queueCrowd();
    assert.deepEqual([state.queued, state.games], [CROWD, 0], "the crowd is counted by itself");
    while (state.queued) {
      assert.equal(state.revealed, false);
      assert.equal(state.games, CROWD - state.queued);
      game.step();
    }
    assert.deepEqual([state.revealed, state.games], [true, CROWD]);
    assert.equal(state.broke, state.crowd.filter((path) => path.at(-1) === 0).length);
  });

  it("shows any game, and the crowd, in the same number of steps", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const game = createGame(seed);
      for (const what of ["game", "crowd"]) {
        let steps = 0;
        for (; !game.isDone(); steps += 1) game.step();
        assert.ok(Math.abs(steps - STEPS) <= 0.1 * STEPS, `the ${what} of seed ${seed} takes ${steps}`);
        if (what === "game") game.queueCrowd();
      }
    }
  });

  it("plays the same games by hand and by itself", () => {
    const byHand = createGame(5);
    do byHand.flip();
    while (!byHand.isOver());
    const game = createGame(5);
    game.flip();
    playOut(game);
    assert.deepEqual(game.state.path, byHand.state.path);
    for (const one of [game, byHand]) {
      one.queueCrowd();
      playOut(one);
    }
    assert.deepEqual(game.state.crowd, byHand.state.crowd);
  });

  it("deals a new game with the flip after the last, and the crowd goes home", () => {
    const game = play(1, 10, 50);
    const { state } = game;
    game.flip();
    assert.deepEqual([state.flips, state.path[0], state.crowd.length], [1, 10, 0]);
    game.queueCrowd();
    game.step();
    game.restart();
    assert.deepEqual([state.flips, state.queued, state.crowd.length, state.games], [0, 0, 0, 0]);
  });

  it("keeps a guess and an answer for the rules they belong to", () => {
    const game = createGame(1);
    const { state } = game;
    game.guess("1-2");
    game.reveal();
    assert.equal(state.unlocked, false, "the run waits for a flip, or the answer would open lower down");
    game.restart({ coins: 50 });
    assert.deepEqual([state.rule, state.revealed, game.currentGuess()], ["50/50", false, undefined]);
    game.restart({ percent: 49 });
    assert.deepEqual([state.rule, state.revealed], ["50/49", false]);
    game.restart({ seed: 2, coins: 10, percent: 50 });
    assert.deepEqual([state.rule, state.seed, state.revealed, game.currentGuess()], ["10/50", 2, true, "1-2"]);
  });

  it("has one ticket nearest the answer under every rule, and two that are far off", () => {
    const { guess, params } = readJson("puzzle.json");
    for (const rule of RULES) {
      const { num, den } = answer(...rule);
      const misses = guess.options.map((option) => Math.abs(option.num / option.den - num / den)).sort((a, b) => a - b);
      assert.ok(misses[0] < 0.1 && misses[1] > 0.1, `${rule}`);
    }
    assert.deepEqual([params.coins.values, params.percent.values], [["10", "50"], ["50", "49"]]);
  });
});

describe("Gambler's ruin: the figure", () => {
  const points = (svg, name = "line") =>
    [...svg.matchAll(new RegExp(`<path class="${name}" d="M([^"]+)"`, "g"))].map(([, d]) =>
      d.split("L").map((point) => point.split(" ").map(Number)),
    );
  const coinsAt = (y) => (230 - y) / 2;

  it("starts with a face at 10 coins, between the two lines", () => {
    const svg = chart(createGame(1).state);
    assert.deepEqual(points(svg), [[[14, 210]]]);
    assert.match(svg, /<use href="#ends"\/>.*<use href="#you" transform="translate\(14.0 210\)"\/>/);
    const [, top, bottom] = read("page.html").match(/class="won line" d="M14 (\d+)H346"[\s\S]*class="lost line" d="M14 (\d+)H346"/);
    assert.deepEqual([coinsAt(top), coinsAt(bottom)], [100, 0]);
  });

  it("draws every flip of a short game", () => {
    const path = [10, ...Array.from({ length: 99 }, (_, i) => 10 + ((i + 1) % 2))];
    const [line] = points(chart(stateOf(path)));
    assert.deepEqual(line.map(([, y]) => coinsAt(y)), path);
  });

  it("thins a long game, but keeps its start and its end", () => {
    for (const seed of [1, 4, 18]) {
      const { state } = playOut(createGame(seed));
      const [line] = points(chart(state));
      assert.ok(line.length <= 241);
      assert.equal(coinsAt(line[0][1]), 10);
      assert.equal(coinsAt(line.at(-1)[1]), state.path.at(-1));
      line.slice(1).forEach(([x], i) => assert.ok(x >= line[i][0]));
      assert.ok(line.at(-1)[0] <= 346);
    }
  });

  it("makes room for a longer game in round numbers", () => {
    const labels = (flips) => [...chart(stateOf(Array(flips + 1).fill(10))).matchAll(/>([\d,]+)(?: flips)?<\/text>/g)].map(([, n]) => n);
    assert.deepEqual(labels(100), ["25", "100"]);
    assert.deepEqual(labels(101), ["100", "400"]);
    assert.deepEqual(labels(1601), ["900", "3,600"]);
    assert.deepEqual(labels(9000), ["2,500", "10,000"]);
  });

  it("has a thin path for each of the crowd so far, which ends on its line", () => {
    const game = play(1, 10, 50, 0);
    game.queueCrowd();
    const axis = () => chart(game.state).match(/>[\d,]+ flips</)[0];
    const atFirst = axis();
    for (let i = 0; i < STEPS / 2; i += 1) game.step();
    const half = chart(game.state);
    assert.equal(points(half, "lost").length + points(half, "won").length, game.state.games);
    playOut(game);
    const svg = chart(game.state);
    assert.deepEqual([points(svg, "lost").length, points(svg, "won").length], [178, 22]);
    for (const line of points(svg, "lost")) assert.equal(coinsAt(line.at(-1)[1]), 0);
    for (const line of points(svg, "won")) assert.equal(coinsAt(line.at(-1)[1]), 100);
    assert.equal(points(svg).length, 1, "your path stays");
    assert.equal(axis(), atFirst, "the crowd does not change the scale as it plays");
  });

  it("shows how the coin fell, and whose coins are whose", () => {
    const heads = table(stateOf([10, 11]));
    assert.match(heads, /<b>11<\/b> yours<.*class="coin tossed".*#heads".*<b>89<\/b> the house’s</);
    assert.match(table(stateOf([10, 9])), /<b>9<\/b> yours<.*#tails"/);
    assert.notEqual(table(stateOf([10, 11])), table(stateOf([10, 11, 10, 11])), "the same side twice is tossed again");
    const still = table(stateOf([10, 9], { isByHand: false }));
    assert.match(still, /class="coin" .*#heads"/);
    assert.match(table(stateOf([1, 0], { isByHand: false })), /#tails"/);
    assert.match(table(play(1, 10, 50).state), /<b>178<\/b> went broke<.*<b>22<\/b> won it all</);
  });

  it("uses only the pictures that the page has", () => {
    const ids = attributes(read("page.html"), "id");
    for (const id of ["heads", "tails", "you", "sad", "ends"]) assert.ok(ids.includes(id), id);
  });

  it("is well-formed and under the cap of 1,500 elements, however full", () => {
    for (const [coins, percent] of RULES) {
      const game = createGame(1, coins, percent);
      const look = () => {
        const markup = `<div>${table(game.state)}${chart(game.state)}</div>`;
        assertWellFormed(markup);
        assert.ok(countElements(markup) < 250, `${countElements(markup)}`);
        assert.doesNotMatch(markup, /NaN|undefined|Infinity/);
      };
      look();
      game.flip();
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

describe("Gambler's ruin: the words", () => {
  it("say how the coin fell, and how the game ended", () => {
    const status = (path, changes) => words.status(stateOf(path, changes));
    assert.equal(status([10]), "You have 10 coins. Flip the coin.");
    assert.equal(status([10, 11, 10], { flips: 1 }), "Heads. You win a coin.");
    assert.equal(status([10, 9, 10], { flips: 1 }), "Tails. The house wins a coin.");
    assert.equal(status([1, 0]), "You are broke after 1 flip. Flip to play again.");
    assert.equal(status([99, 100]), "The house is broke after 1 flip! Flip to play again.");
    assert.equal(status([2, 1, 2], { flips: 1, isByHand: false }), "You have 1 coin after 1 flip.");
    assert.equal(words.status(play(1, 10, 50).state), "Every thin line is a gambler. 178 of the 200 went broke.");
    assert.equal(
      words.status(stateOf([1, 0], { crowd: [[1, 0]], queued: 116, games: 84, broke: 77 })),
      "Every thin line is a gambler. 77 of the 84 went broke.",
      "also when the crowd is paused",
    );
    assert.equal(words.percent(0.89), "≈ 89%");
  });

  it("give the numbers of the exact answers", () => {
    const html = read("page.html").replace(/\s+/g, " ");
    const [main] = html.match(/<!-- answer -->.*?<!-- changed-answer -->/);
    assert.match(main, /A game takes 900 flips on average, but half of all games are over within 220\./);
    let flips = 0;
    for (const odds of spread(10, 90, 0.5)) {
      if (odds[0] + odds.at(-1) >= 0.5) break;
      flips += 1;
    }
    assert.equal(flips, 220, "the first number of flips that ends half of the games");
    const says = { "50/50": "2,500 flips", "50/49": "1,904 flips .* 38 of your 50", "10/49": "454 flips .* 9 of your 10" };
    for (const [rule, text] of Object.entries(says)) {
      assert.match(html, new RegExp(`data-rule="${rule}"> <p>[^<]*${text}`));
      const [coins, percent] = rule.split("/").map(Number);
      const { ruin, flips: mean } = exact(coins, 100 - coins, percent / 100);
      assert.match(text, new RegExp(`^${Math.round(mean).toLocaleString("en")} flips`));
      const cost = coins - 100 * (1 - ruin);
      close(cost, mean * (1 - percent / 50), 1e-6);
      if (cost > 1) assert.match(text, new RegExp(`${Math.round(cost)} of`));
    }
  });

  it("have an answer on the page for every changed rule", () => {
    assert.deepEqual(attributes(read("page.html"), "data-rule").sort(), ["10/49", "50/49", "50/50"]);
  });
});

describe("Gambler's ruin: without JavaScript", () => {
  it("has the crowd of seed 1, and the answers to both questions", () => {
    const { first, last, answers } = staticParts();
    assert.equal(first.status, "You have 10 coins. Flip the coin.");
    assert.equal(last.chart.match(/class="(lost|won)"/g).length, CROWD);
    assert.match(last.table, /<b>178<\/b> went broke/);
    assert.deepEqual(answers, { main: { num: 9, den: 10 }, changed: { num: 88, den: 100 } });
  });
});
