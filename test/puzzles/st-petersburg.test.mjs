import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createPlayer } from "../../site/lib/player.js";
import { createRng } from "../../site/lib/rng.js";
import { createGame, CROWD } from "../../site/puzzles/st-petersburg/game.js";
import { answer, createCoin, exact, gamesAt, MILLION, newPlayer, play, prize } from "../../site/puzzles/st-petersburg/sim.js";
import { staticParts } from "../../site/puzzles/st-petersburg/static.mjs";
import { words } from "../../site/puzzles/st-petersburg/strings.en.js";
import { chart, strip } from "../../site/puzzles/st-petersburg/view.js";
import { assertWellFormed, attributes, countElements } from "../markup.mjs";
import { agrees, tellsApart } from "../tolerance.mjs";

const BANKS = [Infinity, 2 ** 10, 2 ** 20];
const read = (path) => readFileSync(new URL(`../../site/puzzles/st-petersburg/${path}`, import.meta.url), "utf8");
const readJson = (path) => JSON.parse(read(path));
const sum = (list) => list.reduce((a, b) => a + b, 0);
/** What seed 1 gives; a shared link must keep showing it. */
const GOLDEN = {
  flips: [4, 2, 1, 2, 1, 3, 1, 2, 1, 1, 1, 3],
  thousand: [11330, 11.33],
  million: [19222108, 19], // coins won, and flips in the longest game
  crowd: 468210300,
};

/** The mean of f(prize) over games of up to 1,000 flips; what is left out is below 1e-200. */
const meanOf = (bank, f) => sum(Array.from({ length: 1000 }, (_, i) => f(prize(i + 1, bank)) / 2 ** (i + 1)));

/** A player with so many games at a fixed seed, all in one go. */
function sit(games, bank, seed = 20261215) {
  const player = newPlayer();
  play(player, bank, createCoin(createRng(seed, "test")), games);
  return player;
}

/** Play the next `runs` runs to their ends: 1,000 games, a million, 20 others. */
function run(game, runs = 1) {
  for (let i = 0; i < runs; i += 1) {
    game.queue();
    while (!game.isDone()) game.step();
  }
  return game;
}
const finishGame = (game) => {
  do game.flip();
  while (!game.isOver());
  return game;
};

describe("St. Petersburg: exact answers", () => {
  it("are L + 1 for a bank of 2^L coins, as a direct sum gives", () => {
    for (let L = 1; L <= 40; L += 1) {
      const bank = 2 ** L;
      assert.equal(exact(bank), L + 1);
      assert.ok(Math.abs(meanOf(bank, (x) => x) - (L + 1)) < 1e-12, `L = ${L}`);
    }
    assert.deepEqual([10, 20, 30, 99].map((L) => exact(2 ** L)), [11, 21, 31, 100]);
  });

  it("have no limit without a limit to the bank: every prize adds 1", () => {
    assert.equal(exact(Infinity), Infinity);
    for (let k = 1; k <= 50; k += 1) assert.equal(prize(k, Infinity) / 2 ** k, 1);
  });

  it("have the variance that the tests below rely on", () => {
    for (const L of [1, 5, 10, 20]) {
      const square = 2 ** (L + 1) - 2 + 2 ** L;
      assert.ok(Math.abs(meanOf(2 ** L, (x) => x * x) / square - 1) < 1e-12);
    }
    assert.equal(2 ** 11 - 2 + 2 ** 10 - 11 ** 2, 2949);
  });

  it("are written in coins, or in words when there is no number", () => {
    assert.deepEqual(BANKS.map(answer), [
      { words: "No limit", unit: "to the average" },
      { num: 11, unit: "coins on average" },
      { num: 21, unit: "coins on average" },
    ]);
  });
});

describe("St. Petersburg: simulator against exact answers", () => {
  it("takes k flips once in 2^k games, and more than k as often", () => {
    const n = 200000;
    const { counts } = sit(n, Infinity);
    assert.equal(sum(counts), n);
    for (let k = 1; k <= 12; k += 1) {
      assert.ok(agrees(counts[k] / n, 2 ** -k, n), `${counts[k]} games of ${k} flips`);
      assert.ok(agrees(sum(counts.slice(k + 1)) / n, 2 ** -k, n), `games of more than ${k} flips`);
    }
    // 1,024 coins or more: once in 512 games.
    assert.ok(agrees(sum(counts.slice(10)) / n, 1 / 512, n));
    assert.ok(tellsApart(1 / 512, 1 / 1024, n));
    // Two flips a game on average, with a variance of 2.
    const flips = sum(counts.map((games, k) => games * k)) / n;
    assert.ok(Math.abs(flips - 2) <= 4 * Math.sqrt(2 / n), `${flips} flips`);
  });

  it("flips 29 times a draw, from the fourth bit up, and goes on to the next draw", () => {
    const draws = [0b10110_000, 0, 2 ** 31, 0xffffffff];
    const drawn = [...draws];
    const coin = createCoin({ next: () => draws.shift() });
    // Bit by bit, as slowly as can be: 1 is heads.
    const flips = drawn.flatMap((word) => Array.from({ length: 29 }, (_, i) => Math.floor(word / 2 ** (i + 3)) % 2));
    const games = flips.join("").split("1").slice(0, -1).map((tails) => tails.length + 1);
    assert.deepEqual(games.slice(0, 4), [2, 1, 2, 24 + 29 + 29]);
    assert.deepEqual(games.map(() => coin()), games);
    assert.equal(draws.length, 0);
  });

  for (const [L, n] of [[10, 400000], [20, 4000000]]) {
    it(`averages L + 1 with 2^${L} coins in the bank`, () => {
      const { average } = sit(n, 2 ** L);
      const error = Math.sqrt((2 ** (L + 1) - 2 + 2 ** L - (L + 1) ** 2) / n);
      assert.ok(Math.abs(average - (L + 1)) <= 4 * error, `${average} is not ${L + 1} within 4 times ${error}`);
    });
  }

  it("golden run: seed 1 always plays these games", () => {
    const coin = createCoin(createRng(1, "st-petersburg"));
    assert.deepEqual(Array.from({ length: 12 }, coin), GOLDEN.flips);
    const game = run(createGame(1));
    assert.deepEqual([game.state.me.total, game.state.me.average], GOLDEN.thousand);
    run(game);
    assert.deepEqual([game.state.me.total, game.state.me.counts.findLastIndex(Boolean)], GOLDEN.million);
    run(game);
    assert.equal(sum(game.state.crowd.map(({ total }) => total)), GOLDEN.crowd);
  });
});

describe("St. Petersburg: the game", () => {
  it("steps evenly on a scale that goes up by multiplying", () => {
    assert.deepEqual([0, 500, 1000].map(gamesAt), [1, 1000, MILLION]);
    const { path } = run(createGame(3), 2).state.me;
    assert.equal(path.length, 1001);
  });

  it("shows a game flip by flip, and counts it when it lands heads", () => {
    const game = createGame(1);
    const { state } = game;
    for (let games = 0; games < 40; games += 1) {
      assert.equal(state.me.games, games);
      finishGame(game);
      assert.equal(state.flips, state.length);
      assert.ok(state.me.counts[state.length] > 0);
    }
    assert.equal(state.me.total, sum(state.me.counts.map((n, k) => (k ? n * 2 ** k : 0))));
  });

  it("offers the run after one flip, and the answer after a million games", () => {
    const game = createGame(1);
    const { state } = game;
    assert.deepEqual([state.unlocked, state.revealed], [false, false]);
    game.flip();
    assert.deepEqual([state.unlocked, state.revealed], [true, false]);
    assert.equal(words.offer(state), "Play 1,000 games");
    run(game);
    assert.deepEqual([state.me.games, state.revealed, words.offer(state)], [1000, false, "Play a million games"]);
    run(game);
    assert.deepEqual([state.me.games, state.revealed, words.offer(state)], [MILLION, true, "Send in 20 more players"]);
    run(game);
    assert.equal(state.crowd.length, CROWD);
    for (const { games, path } of state.crowd) assert.deepEqual([games, path.length], [MILLION, 1001]);
    assert.equal(state.me.games, MILLION, "your own games stay");
  });

  it("takes 1 second of 250 steps for 1,000 games, 2 for a million, and 3 for the others", () => {
    const game = createGame(2);
    const lengths = [0, 0, 0].map(() => {
      game.queue();
      let steps = 0;
      for (; !game.isDone(); steps += 1) game.step();
      return steps;
    });
    assert.deepEqual(lengths, [262, 500, 762]);
  });

  it("plays the same games by hand and by itself, also from the middle of one", () => {
    const own = run(createGame(5), 2).state.me;
    for (const flips of [1, 2, 3, 10, 60]) {
      const game = createGame(5);
      for (let i = 0; i < flips; i += 1) game.flip();
      const { me } = run(game, 2).state;
      assert.deepEqual([me.games, me.total, me.counts], [own.games, own.total, own.counts], `after ${flips} flips by hand`);
    }
  });

  it("ends the same at any speed, paused, skipped, or from a shared link", () => {
    const watch = (frame, speed, pauses) => {
      const game = createGame(77, 2 ** 20);
      let time = 0;
      let tick = null;
      const player = createPlayer({
        step: game.step, isDone: game.isDone, reset: game.restart, replay: game.queue, render() {},
        rate: 250, speed, now: () => time, requestFrame: (next) => { tick = next; return 1; }, cancelFrame: () => { tick = null; },
      });
      game.flip();
      for (let i = 0; i < 3; i += 1) {
        player.play();
        for (let frames = 0; player.isPlaying(); frames += 1) {
          time += frame;
          tick();
          if (pauses && frames === 20 && player.isPlaying()) {
            player.pause();
            player.play();
          }
        }
      }
      return game.state;
    };
    const skipped = run((() => { const game = createGame(77, 2 ** 20); game.flip(); return game; })(), 3).state;
    for (const state of [watch(16, 1), watch(7, 0.5), watch(90, 1, true)]) {
      assert.deepEqual([state.me, state.crowd], [skipped.me, skipped.crowd]);
    }
  });

  it("starts again with the flip after the millionth game, and the crowd goes home", () => {
    const game = run(createGame(1), 3);
    const { state } = game;
    game.flip();
    assert.deepEqual([state.crowd.length, state.flips], [0, 1]);
    assert.ok(state.me.games <= 1);
    assert.equal(words.offer(state), "Play 1,000 games");
    game.restart();
    assert.deepEqual([state.me.games, state.flips, state.crowd.length], [0, 0, 0]);
  });

  it("keeps a guess for its bank, and the answer until the bank changes", () => {
    const game = createGame(1);
    const { state } = game;
    game.guess("20");
    game.reveal();
    assert.equal(state.unlocked, false, "the run waits for a flip");
    game.restart({ seed: 2 });
    assert.deepEqual([state.seed, state.revealed], [2, true]);
    game.restart({ bank: 1024 });
    assert.deepEqual([state.revealed, game.currentGuess()], [false, undefined]);
    game.restart({ bank: Infinity });
    assert.deepEqual([state.revealed, game.currentGuess()], [false, "20"]);
  });

  it("has three prices to guess, all too low, and the three banks as a parameter", () => {
    const { guess, params, published, question } = readJson("puzzle.json");
    assert.equal(published, true);
    assert.deepEqual(guess.options, [{ num: 4 }, { num: 20 }, { num: 1000 }]);
    for (const { num } of guess.options) assert.ok(num < exact(Infinity));
    assert.deepEqual(params, { bank: { values: ["unlimited", "1024", "1048576"], initial: "unlimited" } });
    assert.deepEqual(params.bank.values.map((bank) => Number(bank) || Infinity), BANKS);
    assert.doesNotMatch(question, /[=∞^$\\]/);
  });
});

describe("St. Petersburg: the figure", () => {
  const averageAt = (y) => 2 ** ((226 - y) / 20);
  const points = (svg, name) =>
    [...svg.matchAll(new RegExp(`<path class="${name}" d="M([^"H]+)"`, "g"))].map(([, d]) =>
      d.split("L").map((point) => point.split(" ").map(Number)),
    );
  /** The coins in the strip: what side each shows, and what is written under it. */
  const slots = (svg) =>
    [...svg.matchAll(/<g( class="now")?[^>]*><use href="#pays"\/><use href="#(\w+)"( class="new")?\/><text y="41">([\d,]+)</g)]
      .map(([, now, side, isNew, pays]) => [side, pays, !!now, !!isNew]);

  it("starts with eight empty slots over what heads pays in each", () => {
    const { state } = createGame(1);
    assert.deepEqual(
      slots(strip(state)),
      ["2", "4", "8", "16", "32", "64", "128", "256"].map((pays, i) => ["slot", pays, i === 0, false]),
    );
    assert.doesNotMatch(chart(state), /#tip|class="line"|guessed|exactly/);
  });

  it("fills a slot with every flip, and marks what heads pays now or has paid", () => {
    const at = (length, flips, bank = Infinity) => slots(strip({ length, flips, isByHand: true, me: newPlayer(), bank }));
    assert.deepEqual(at(3, 2).slice(0, 4), [["tails", "2", false, false], ["tails", "4", false, true], ["slot", "8", true, false], ["slot", "16", false, false]]);
    assert.deepEqual(at(3, 3).slice(0, 4), [["tails", "2", false, false], ["tails", "4", false, false], ["heads", "8", true, true], ["slot", "16", false, false]]);
    const long = at(11, 11);
    assert.deepEqual([long.length, long[0], long[7]], [8, ["tails", "16", false, false], ["heads", "2,048", true, true]]);
    assert.deepEqual(at(12, 11, 1024).slice(-2).map(([, pays]) => pays), ["1,024", "1,024"]);
  });

  it("shows the biggest prize of a run", () => {
    const { state } = run(createGame(1), 2);
    const most = state.me.counts.findLastIndex(Boolean);
    assert.match(strip(state), new RegExp(`>${(2 ** most).toLocaleString("en")}<.*>the biggest prize, after ${most - 1} tails in a row<`));
  });

  it("does not call a prize the bank cut short the biggest prize of its run of tails", () => {
    const { state } = run(createGame(1, 1024), 2);
    const most = state.me.counts.findLastIndex(Boolean);
    assert.ok(2 ** most > 1024);
    assert.match(strip(state), new RegExp(`>1,024<.*>all the bank has, after ${most - 1} tails in a row<`));
    assert.match(strip({ ...state, me: { ...state.me, counts: state.me.counts.fill(0, 11) } }), />1,024<.*>the biggest prize, after 9 tails in a row</);
  });

  it("draws the average at its level, games from left to right by powers of ten", () => {
    const game = run(createGame(1), 2);
    const { me } = game.state;
    const [line] = points(chart(game.state), "line");
    assert.equal(line.length, 1001);
    assert.deepEqual([line[0][0], line[500][0], line[1000][0]], [52, 202, 352]);
    line.forEach(([, y], step) => assert.ok(Math.abs(Math.log2(averageAt(y) / Math.min(me.path[step], 1500))) < 0.003));
    // The lines on the page are at 1,024, 256, 64, 16 and 4 coins, and at 2.
    const ys = read("page.html").match(/class="guide" d="([^"]+)"/)[1].matchAll(/M52 (\d+)H352/g);
    assert.deepEqual([...ys].map(([, y]) => averageAt(y)), [1024, 256, 64, 16, 4, 2]);
  });

  it("keeps an average over 1,024 just above the top line", () => {
    const state = { me: { path: [2 ** 30] }, crowd: [], bank: Infinity };
    const [[, y]] = points(chart(state), "line")[0].slice(-1).map((point) => [0, point[1]]);
    assert.ok(y < 26 && y > 10, `${y}`);
  });

  it("marks your guess, and the exact average once it is out and there is one", () => {
    const { state } = createGame(1, 1024);
    const svg = chart({ ...state, revealed: true }, "20");
    const level = (name) => averageAt(Number(svg.match(new RegExp(`class="${name}" d="M52 ([\\d.]+)H352"`))[1]));
    assert.ok(Math.abs(level("guessed") - 20) < 0.1 && Math.abs(level("exactly") - 11) < 0.1);
    assert.match(svg, />your guess: 20<.*>exact: 11</);
    assert.doesNotMatch(chart(state, "20"), /exact/);
    assert.doesNotMatch(chart({ ...createGame(1).state, revealed: true }, "1000"), /exact|Infinity/);
  });

  it("has a thin path for each of the others, with a point at every fourth step", () => {
    const { state } = run(createGame(1), 3);
    const others = points(chart(state), "thin rest");
    assert.equal(others.length, 20);
    others.forEach((line, i) => {
      assert.equal(line.length, 251);
      assert.equal(line.at(-1)[0], 352);
      assert.ok(Math.abs(Math.log2(averageAt(line.at(-1)[1]) / state.crowd[i].average)) < 0.003);
    });
  });

  it("is well-formed and far under the cap of 1,500 elements, however full", () => {
    const ids = attributes(read("page.html"), "id");
    for (const bank of BANKS) {
      const game = createGame(1, bank);
      const look = () => {
        const markup = `<div>${strip(game.state)}${chart(game.state, "20")}</div>`;
        assertWellFormed(markup);
        assert.ok(countElements(markup) < 80, `${countElements(markup)}`);
        assert.doesNotMatch(markup, /NaN|undefined|Infinity/);
        for (const href of attributes(markup, "href")) assert.ok(ids.includes(href.slice(1)), href);
      };
      look();
      game.flip();
      look();
      for (let i = 0; i < 3; i += 1) {
        run(game);
        look();
      }
    }
  });
});

describe("St. Petersburg: the words", () => {
  it("say how each flip fell, and what it pays", () => {
    const at = (length, flips, bank = Infinity) => words.status({ length, flips, isByHand: true, crowd: [], bank });
    assert.equal(at(0, 0), "Heads pays 2 coins. Flip the coin.");
    assert.equal(at(3, 1), "Tails! Heads now pays 4 coins.");
    assert.equal(at(3, 3), "Heads! You win 8 coins. Flip to play again.");
    assert.equal(at(20, 12, 1024), "Tails! Heads now pays 1,024 coins.");
  });

  it("say what a run came to when it starts without a flip", () => {
    const game = createGame(1);
    game.flip();
    game.restart();
    assert.equal(words.status(game.state), "Heads pays 2 coins. Flip the coin.");
    assert.match(words.status(run(game).state), /^You won [\d,]+ coins in 1,000 games\.$/);
  });

  it("say what the games came to, at the price you guessed", () => {
    const state = { length: 1, flips: 1, isByHand: false, me: { games: 1000, total: 12500 }, crowd: [], bank: Infinity };
    assert.equal(words.status(state), "You won 12,500 coins in 1,000 games.");
    assert.equal(words.status(state, "4"), "At 4 coins a game, you would be 8,500 coins ahead.");
    assert.equal(words.status(state, "1000"), "At 1,000 coins a game, you would be 987,500 coins behind.");
    const crowd = [{ average: 18.26 }, { average: 301 }, { average: 22.04 }];
    assert.equal(words.status({ ...state, crowd }), "Each thin line is a player. Their averages: 18.3 to 301 coins.");
  });

  it("state the rule in the stall before the first flip, one board for each bank", () => {
    const [stage] = read("page.html").match(/<!-- stage -->[^]*?<!-- static -->/);
    const boards = [...stage.matchAll(/<span data-bank="(\w+)"><b>The rule:<\/b> (.*)<\/span>/g)].map((match) => match.slice(1));
    const rule = "flip until the coin lands heads. The prize starts at 2 coins and doubles with every tails";
    assert.deepEqual(boards, [
      ["unlimited", `${rule}.`],
      ["1024", `${rule}, but stops at 1,024.`],
      ["1048576", `${rule}, but stops at 1,048,576.`],
    ]);
    assert.ok(stage.indexOf("data-bank") < stage.indexOf('id="status"'));
    const css = readFileSync(new URL("../../site/styles.css", import.meta.url), "utf8");
    for (const [bank] of boards) {
      assert.ok(css.includes(`body:not(:has([name="bank"][value="${bank}"]:checked)) [data-bank="${bank}"]`));
    }
  });

  it("give the numbers of the exact answers", () => {
    const html = read("page.html").replace(/\s+/g, " ");
    const atMost = (coins) => sum(Array.from({ length: 60 }, (_, i) => (2 ** (i + 1) <= coins ? 2 ** -(i + 1) : 0)));
    assert.deepEqual([atMost(2), atMost(4), atMost(30)], [1 / 2, 3 / 4, 15 / 16]);
    assert.match(html, /Half of all games pay 2 coins, and three in four pay 4 or less\. At 30 coins a game, you lose money in 15 games out of 16\./);
    assert.match(html, new RegExp(`That makes ${exact(2 ** 10)}\\.`));
    assert.equal(exact(2 ** 20) - exact(2 ** 10), 10);
    assert.match(html, new RegExp(`With ${(2 ** 30).toLocaleString("en")} coins in the bank, the fair price would be ${exact(2 ** 30)}\\.`));
    assert.equal(String(2n ** 99n).length, 30);
    for (const [k, coins] of [2, 4, 8, 16].entries()) {
      assert.equal(coins, prize(k + 1, Infinity));
      assert.match(html, new RegExp(`<td>1 in ${coins}</td>`));
    }
  });

  it("have an answer on the page for both limits, and a choice for every bank", () => {
    const html = read("page.html");
    assert.deepEqual(attributes(html, "data-rule"), ["1024", "1048576"]);
    assert.deepEqual([...html.matchAll(/name="bank" value="(\w+)"/g)].map(([, bank]) => bank), readJson("puzzle.json").params.bank.values);
  });

  it("ask for a price in the booth, as the question does, and say what the paradox is", () => {
    const { question, guess } = readJson("puzzle.json");
    assert.match(question, /What is a fair price for one game\?$/);
    assert.equal(guess.prompt, "What would you pay for one game?");
    assert.match(read("page.html"), /That is the paradox: /);
  });

  it("end the derivation with the formula that exact() has", () => {
    const end = read("math.html").split("<h3>The answer</h3>")[1];
    assert.match(end, /\$\$L \+ 1\$\$/);
    for (const [, mean, L] of end.matchAll(/\$(\d+)\$ for \$L = (\d+)\$/g)) assert.equal(exact(2 ** L), Number(mean));
    assert.match(read("math.html"), /This part is a rule of thumb, not a proof\./);
  });
});

describe("St. Petersburg: without JavaScript", () => {
  it("has the figure before a flip, and 21 players after a million games each", () => {
    const { first, last, answers } = staticParts();
    assert.equal(first.status, "Heads pays 2 coins. Flip the coin.");
    assert.equal(last.games, "1,000,000");
    assert.match(last.average, /^\d+(\.\d)?$/);
    assert.equal(last.chart.match(/class="thin rest"/g).length, 20);
    assert.equal(last.chart.match(/class="line"/g).length, 1);
    assert.doesNotMatch(last.chart, /guessed|exactly/);
    assert.deepEqual(answers, { main: answer(Infinity), changed: answer(1024) });
  });
});
