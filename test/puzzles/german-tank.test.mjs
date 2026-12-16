import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createPlayer } from "../../site/lib/player.js";
import { createRng } from "../../site/lib/rng.js";
import { createGame, RUN } from "../../site/puzzles/german-tank/game.js";
import { answer, ARMY, BEST, exact, raid, RULES } from "../../site/puzzles/german-tank/sim.js";
import { staticParts } from "../../site/puzzles/german-tank/static.mjs";
import { words } from "../../site/puzzles/german-tank/strings.en.js";
import { chart, tanks } from "../../site/puzzles/german-tank/view.js";
import { assertWellFormed, attributes, countElements } from "../markup.mjs";

const close = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const read = (path) => readFileSync(new URL(`../../site/puzzles/german-tank/${path}`, import.meta.url), "utf8");
const puzzle = JSON.parse(read("puzzle.json"));
const CAUGHT = puzzle.params.caught.values.map(Number);
// What seed 1 has always dealt: the first raid, and the sum of 1,000 largest numbers.
const FIRST = [9, 71, 68, 50];
const SUM = 60313;

/** n choose k. Every product on the way is a whole number, small enough to be exact. */
function choose(n, k) {
  let c = 1;
  for (let i = 1; i <= k; i += 1) c = (c * (n - k + i)) / i;
  return c;
}

/** The chance of each largest number among k tanks out of N, as in the derivation. */
const chances = (N, k) =>
  Array.from({ length: N - k + 1 }, (_, i) => [k + i, choose(k + i - 1, k - 1) / choose(N, k)]);
const average = (dist, f) => dist.reduce((sum, [m, p]) => sum + p * f(m), 0);
const chance = (dist, isSo) => average(dist, (m) => Number(isSo(m)));

/** The average and the variance of a rule, over every largest number. */
function moments(N, k, rule) {
  const dist = chances(N, k);
  const mean = average(dist, (m) => rule(m, k));
  return { mean, variance: average(dist, (m) => (rule(m, k) - mean) ** 2) };
}

/** Every set of k numbers from 1 to N. */
function* sets(N, k, from = 1) {
  if (!k) return yield [];
  for (let n = from; n <= N - k + 1; n += 1) for (const rest of sets(N, k - 1, n + 1)) yield [n, ...rest];
}

/** A game after so many runs of 1,000. */
function play(seed, caught, runs = 1) {
  const game = createGame(seed, caught);
  for (let i = 0; i < runs; i += 1) {
    game.queue();
    while (!game.isDone()) game.step();
  }
  return game;
}

describe("German tank problem: exact answers", () => {
  it("agree with a count over every set of tanks in a small army", () => {
    for (const N of [5, 8, 11]) {
      for (const k of [1, 2, 3, 4, 5]) {
        const counts = {};
        let [total, best] = [0, 0];
        for (const set of sets(N, k)) {
          const m = Math.max(...set);
          counts[m] = (counts[m] ?? 0) + 1;
          total += 1;
          best += exact(m, k);
        }
        assert.equal(total, choose(N, k));
        for (const [m, p] of chances(N, k)) close(p, counts[m] / total);
        close(best / total, N);
      }
    }
  });

  it("give every ticket back on average from four tanks, and the truth only for 74", () => {
    for (const [ticket, rule] of Object.entries(RULES)) close(moments(ARMY, 4, rule).mean, Number(ticket));
    assert.deepEqual(Object.keys(RULES), puzzle.guess.options.map(({ num }) => String(num)));
    assert.equal(BEST, String(ARMY));
    assert.equal(exact(60, 4), 74, "and for the raid in the question");
  });

  it("have the averages and the variance in the derivation, for any army", () => {
    for (const N of [10, ARMY, 300]) {
      for (const k of CAUGHT) {
        close(average(chances(N, k), () => 1), 1);
        close(moments(N, k, RULES[60]).mean, (k * (N + 1)) / (k + 1));
        close(moments(N, k, RULES[120]).mean, (2 * k * (N + 1)) / (k + 1));
        const best = moments(N, k, exact);
        close(best.mean, N);
        close(best.variance, ((N - k) * (N + 1)) / (k * (k + 2)), 1e-6);
      }
    }
    close(moments(ARMY, 4, exact).variance, 218.75);
  });

  it("have five groups of others with the same average size", () => {
    const sums = [0, 0, 0, 0, 0];
    let total = 0;
    for (const set of sets(14, 4)) {
      [...set, 15].forEach((n, i) => { sums[i] += n - (set[i - 1] ?? 0) - 1; });
      total += 1;
    }
    for (const sum of sums) close(sum / total, 10 / 5);
  });

  it("beat twice the average of the numbers, minus 1", () => {
    const [N, k] = [12, 4];
    let [total, mean, square] = [0, 0, 0];
    for (const set of sets(N, k)) {
      const guess = (2 * set.reduce((sum, n) => sum + n)) / k - 1;
      total += 1;
      mean += guess;
      square += (guess - N) ** 2;
    }
    close(mean / total, N);
    close(square / total, ((N - k) * (N + 1)) / (3 * k));
    assert.ok(square / total > moments(N, k, exact).variance);
    assert.equal((2 * (19 + 40 + 42 + 60)) / 4 - 1, 79.5);
    close(Math.sqrt((70 * 75) / 12), 20.9, 0.05);
  });

  it("have the Bayesian answer in the derivation", () => {
    for (const [m, k] of [[60, 4], [20, 3], [33, 6]]) {
      const posterior = (n) => (((k - 1) / k) * choose(m - 1, k - 1)) / choose(n, k);
      const atLeast = (n) => choose(m - 1, k - 1) / choose(n - 1, k - 1);
      let [sum, mean] = [0, 0];
      const END = 20000;
      for (let n = m; n < END; n += 1) {
        close(atLeast(n), 1 - sum, 1e-9);
        sum += posterior(n);
        mean += n * posterior(n);
      }
      close(sum + atLeast(END), 1);
      // What is left of the average past the end, by the same sum of differences.
      mean += END * atLeast(END) + (((k - 1) / (k - 2)) * choose(m - 1, k - 1)) / choose(END - 1, k - 2);
      close(mean, ((m - 1) * (k - 1)) / (k - 2), 0.02);
    }
    const atLeast = (n) => choose(59, 3) / choose(n - 1, 3);
    close(atLeast(75), 0.5, 0.005);
    close(atLeast(160), 0.05, 0.001);
    close(0.75 * (choose(59, 3) / choose(60, 4)), 0.05);
  });
});

describe("German tank problem: simulator against exact answers", () => {
  const RUNS = 20;

  for (const caught of CAUGHT) {
    it(`agrees for ${caught} tanks, and tells the rules apart`, () => {
      const { state } = play(20261216, caught, RUNS);
      const n = RUNS * RUN;
      assert.equal(state.raids, n);
      const means = Object.values(RULES).map((rule) => moments(ARMY, caught, rule).mean);
      for (const rule of Object.values(RULES)) {
        const { mean, variance } = moments(ARMY, caught, rule);
        const error = 4 * Math.sqrt(variance / n);
        close(rule(state.sum / n, caught), mean, error);
        for (const wrong of means) if (wrong !== mean) assert.ok(error < Math.abs(wrong - mean) / 2);
      }
      for (const [m, p] of chances(ARMY, caught)) {
        close((state.counts[m] ?? 0) / n, p, 4 * Math.sqrt((p * (1 - p)) / n) + 1 / n);
      }
    });
  }

  it("captures different tanks, each as often as any other", () => {
    const rng = createRng(5, "german-tank");
    const seen = Array(ARMY + 1).fill(0);
    for (let i = 0; i < 20000; i += 1) {
      const numbers = raid(rng, 4);
      assert.equal(new Set(numbers).size, 4);
      for (const n of numbers) seen[n] += 1;
    }
    assert.equal(seen[0], 0);
    const p = 4 / ARMY;
    for (const count of seen.slice(1)) close(count / 20000, p, 4 * Math.sqrt((p * (1 - p)) / 20000));
  });

  it("golden run: seed 1 always captures these tanks", () => {
    const game = createGame(1);
    game.act();
    assert.deepEqual(game.state.tanks, FIRST);
    assert.equal(play(1).state.sum, SUM);
  });
});

describe("German tank problem: the game", () => {
  it("offers the run after one tank, and the answer after 1,000 raids", () => {
    const game = createGame(1);
    const { state } = game;
    assert.deepEqual([state.caught, state.unlocked, state.revealed, state.raids], [4, false, false, 0]);
    game.act();
    assert.deepEqual([state.unlocked, state.shown, state.raids], [true, 1, 0]);
    game.queue();
    for (let i = 1; i <= RUN; i += 1) {
      assert.deepEqual([state.revealed, game.isDone()], [false, false]);
      game.step();
      assert.deepEqual([state.raids, state.shown], [i, 0]);
    }
    assert.deepEqual([state.revealed, game.isDone()], [true, true]);
  });

  it("captures one tank at a time, and starts a new raid after the last", () => {
    const game = createGame(1);
    const { state } = game;
    for (let i = 1; i <= 4; i += 1) {
      assert.equal(game.isOver(), false);
      game.act();
      assert.equal(state.shown, i);
    }
    assert.deepEqual([game.isOver(), state.raids, state.sum, state.counts[71]], [true, 1, 71, 1]);
    game.act();
    assert.deepEqual([state.shown, state.raids], [1, 1]);
    assert.notDeepEqual(state.tanks, FIRST);
  });

  it("makes the same 1,000 raids however many were by hand", () => {
    for (const taps of [1, 3, 4, 47]) {
      const byHand = createGame(5);
      for (let i = 0; i < taps; i += 1) byHand.act();
      byHand.queue();
      while (!byHand.isDone()) byHand.step();
      assert.deepEqual(byHand.state.counts, play(5, 4).state.counts);
      assert.equal(byHand.state.raids, RUN);
      byHand.act();
      byHand.queue();
      assert.equal(byHand.state.goal, 2 * RUN);
    }
  });

  it("is the same run at any speed, and from a shared link", () => {
    const { state } = play(77, 10);
    for (const speed of [0.5, 1, 16]) {
      const game = createGame(77, 10);
      let [time, next] = [0, null];
      const player = createPlayer({
        step: game.step, isDone: game.isDone, replay: game.queue, reset: game.restart, render() {}, rate: 250, speed,
        now: () => time,
        requestFrame: (tick) => { next = tick; return 1; },
        cancelFrame: () => { next = null; },
      });
      player.play();
      while (next) { time += 16; const tick = next; next = null; tick(); }
      assert.deepEqual(game.state.counts, state.counts);
    }
  });

  it("starts the count over for another number of tanks, and closes the answer", () => {
    const game = play(1);
    const { state } = game;
    game.restart({ caught: 2 });
    assert.deepEqual([state.caught, state.raids, state.sum, state.revealed, game.isDone()], [2, 0, 0, false, true]);
    game.act();
    game.act();
    assert.deepEqual([state.tanks, game.isOver()], [FIRST.slice(0, 2), true]);
    game.reveal();
    game.restart({ seed: 2 });
    assert.deepEqual([state.seed, state.caught, state.shown, state.revealed], [2, 2, 0, true]);
  });

  it("knows a raid that comes within 5 tanks of the truth", () => {
    const at = (tanks, shown = 4) => {
      const game = createGame(1);
      Object.assign(game.state, { tanks, shown });
      return game.isClose();
    };
    assert.deepEqual([55, 56, 60, 64, 65].map((m) => at([1, 2, 3, m])), [false, true, true, true, false]);
    assert.equal(at([60, 2, 3, 4], 1), false);
  });
});

describe("German tank problem: the figure", () => {
  const at = (changes) => ({ ...createGame(1).state, tanks: [19, 60, 40, 42], ...changes });
  const x = (n) => Number((10 + (340 * n) / 150).toFixed(1));

  it("shows the numbers captured so far, with a flag on the largest", () => {
    const signs = (state) => [...tanks(state).matchAll(/<text y="8">([^<]+)<\/text>(<use href="#flag")?/g)].map(([, n, flag]) => n + (flag ? "!" : ""));
    assert.deepEqual(signs(at({ shown: 0 })), ["?", "?", "?", "?"]);
    assert.deepEqual(signs(at({ shown: 1 })), ["19!", "?", "?", "?"]);
    assert.deepEqual(signs(at({ shown: 4 })), ["19", "60!", "40", "42"]);
    for (const caught of CAUGHT) assert.equal(signs(createGame(1, caught).state).length, caught);
  });

  it("hops from number to number, and once more by the average gap", () => {
    const hops = (shown) => [...chart(at({ shown })).matchAll(/class="hop( more)?" d="M([\d.]+) 42Q\S+ \S+ ([\d.]+) 42"/g)].map(([, more, from, to]) => [Number(from), Number(to), Boolean(more)]);
    assert.deepEqual(hops(0), []);
    assert.deepEqual(hops(4), [
      [x(0), x(19), false], [x(19), x(40), false], [x(40), x(42), false], [x(42), x(60), false], [x(60), x(74), true],
    ]);
    assert.deepEqual(hops(2).at(-1), [x(60), x(89), true]);
  });

  it("puts a ball on each rule's guess: for this raid, and then on average", () => {
    const balls = (state) => [...chart(state, "74").matchAll(/href="#tip" x="([\d.]+)"/g)].map((match) => Number(match[1]));
    const guesses = (state) => [...chart(state, "74").matchAll(/class="guess"[^>]*>([^<]+)</g)].map((match) => match[1]);
    assert.deepEqual(balls(at({ shown: 0 })), []);
    assert.deepEqual(balls(at({ shown: 4 })), [60, 74, 120].map(x));
    assert.deepEqual(guesses(at({ shown: 4 })), ["60", "74", "120"]);
    const { state } = play(1);
    assert.deepEqual(guesses(state), ["60.3 on average", "74.4 on average", "120.6 on average"]);
  });

  it("piles up every raid once for each rule, and the largest never past the army", () => {
    for (const caught of CAUGHT) {
      const { state } = play(3, caught);
      const piles = [...chart(state, "60").matchAll(/<path class="(goal|rest)" d="([^"]+)"/g)];
      assert.deepEqual(piles.map((pile) => pile[1]), ["goal", "rest", "rest"]);
      const columns = piles.map(([, , d]) => [...d.matchAll(/M([\d.-]+) \d+v-([\d.]+)h([\d.]+)/g)].map((match) => match.slice(1).map(Number)));
      const areas = columns.map((list) => list.reduce((sum, [, high]) => sum + high, 0));
      for (const area of areas) close(area, areas[0], 1.5);
      for (const [left, , wide] of columns[0]) assert.ok(left + wide <= x(ARMY), "a largest number above 74");
      for (const [left, high, wide] of columns.flat()) assert.ok(left >= -4 && left + wide <= 360 && high <= 34);
    }
  });

  it("draws the army only once the answer is out, at its size, and keeps one size", () => {
    const before = play(1).state;
    const box = (markup) => markup.match(/viewBox="([^"]+)"/)[1];
    const sizes = new Set();
    for (const caught of CAUGHT) {
      for (const shown of [0, 1, 2]) {
        for (const revealed of [true, false]) {
          const state = { ...before, caught, tanks: FIRST, shown, revealed };
          assert.equal(chart(state, "74").includes("#truth"), revealed);
          sizes.add(`${box(chart(state, "74"))}, ${box(tanks(state))}`);
        }
      }
    }
    assert.equal(sizes.size, 1);
    const [, place, size] = read("page.html").match(/<g id="truth">\s*<path d="M([\d.]+) 18V276"\/>\s*<text[^>]*>the army: (\d+) tanks</);
    close(Number(place), x(ARMY), 0.05);
    assert.equal(Number(size), ARMY);
  });

  it("is well-formed, small, and draws only what the page has", () => {
    const ids = attributes(read("page.html"), "id");
    const byHand = createGame(2, 10);
    for (let i = 0; i < 10; i += 1) byHand.act();
    for (const { state } of [createGame(2), byHand, play(2, 2), play(2, 10)]) {
      const markup = `<div>${tanks(state)}${chart(state, "120")}</div>`;
      assertWellFormed(markup);
      assert.ok(countElements(markup) < 90, `${countElements(markup)}`);
      assert.doesNotMatch(markup, /NaN|undefined|Infinity|>(false|true)</);
      for (const href of attributes(markup, "href")) assert.ok(ids.includes(href.slice(1)), href);
    }
  });
});

describe("German tank problem: the words", () => {
  const at = (changes) => words.status({ ...createGame(1).state, tanks: [19, 60, 40, 42], ...changes });

  it("read out the last number, and what the best rule says from two on", () => {
    assert.equal(at({ shown: 0 }), "No numbers yet. Capture a tank.");
    assert.equal(at({ shown: 1 }), "Number 19. The army has at least that many tanks.");
    assert.equal(at({ shown: 2 }), "Number 60 is the largest, so the best guess is 89 tanks.");
    assert.equal(at({ shown: 3 }), "Number 40. The largest is 60, so the best guess is 79 tanks.");
    assert.equal(at({ shown: 4 }), "Number 42. The largest is 60, so the best guess is 74 tanks.");
  });

  it("say what is an average, over how many raids", () => {
    assert.equal(words.status(play(1).state), "Raids so far: 1,000. On average, the best rule guesses 74.4 tanks.");
    assert.deepEqual([words.unit(1), words.unit(2)], ["tanks, in one raid", "tanks on average"]);
    assert.equal(words.playing({ goal: 2000 }), "Raiding on to 2,000 raids.");
    assert.deepEqual([words.offer({ raids: 4 }), words.offer({ raids: 1000 })], ["Raid 1,000 times", "Raid 1,000 more times"]);
    assert.deepEqual([words.act({ shown: 3, caught: 4 }), words.act({ shown: 4, caught: 4 })], ["Capture a tank", "Raid again"]);
  });
});

describe("German tank problem: the page", () => {
  const page = read("page.html");
  const part = (name) => page.split(`<!-- ${name} -->`)[1].split("<!--")[0];
  const percent = (p) => `${Math.round(100 * p)}%`;
  const near = (caught) => percent(chance(chances(ARMY, caught), (m) => Math.abs(exact(m, caught) - ARMY) <= 10));
  const spread = (caught) => Math.round(Math.sqrt(moments(ARMY, caught, exact).variance));

  it("asks in the question what the tickets answer, in tanks", () => {
    assert.match(puzzle.question, /the largest number you find is 60\. What is the best guess for how many tanks the army has\?$/);
    assert.equal(puzzle.guess.prompt, "How many tanks does the army have?");
    assert.deepEqual(answer, { num: 74, unit: "tanks" });
  });

  it("does not give the size of the army away before the answer", () => {
    const { first } = staticParts();
    assert.doesNotMatch(part("stage") + JSON.stringify(first), /74/);
    assert.doesNotMatch(part("rules"), /74/);
  });

  it("states the rule on the board, for every number of tanks", () => {
    const boards = [...part("stage").matchAll(/<span data-caught="(\d+)"><b>The rule:<\/b> ([^<]+)</g)];
    assert.deepEqual(boards.map((board) => Number(board[1])), CAUGHT);
    boards.forEach(([, , rule], i) => {
      assert.equal(rule, `the army numbers its tanks 1, 2, 3 and so on. You capture ${["two", "four", "ten"][i]} at random and read their numbers.`);
    });
  });

  it("has the averages and the misses of the three rules in a table", () => {
    const rows = [...part("answer").matchAll(/<th scope="row">[^<]+<\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><td>([^<]+)</g)].map((match) => match.slice(1));
    const dist = chances(ARMY, 4);
    assert.deepEqual(rows, Object.entries(RULES).map(([ticket, rule]) => {
      const high = chance(dist, (m) => rule(m, 4) > ARMY + 1e-9);
      return [ticket, percent(chance(dist, (m) => rule(m, 4) < ARMY - 1e-9)), high ? percent(high) : "never"];
    }));
    assert.match(part("answer"), /in about 1 raid out of 19/);
    assert.equal(Math.round(1 / dist.at(-1)[1]), 19);
  });

  it("says true things about the spread with 2, 4 and 10 tanks", () => {
    assert.match(part("answer"), new RegExp(`within 10 tanks of the truth in ${near(4)} of raids`));
    assert.match(part("answer"), new RegExp(`standard deviation of about ${spread(4)} tanks`));
    for (const caught of [2, 10]) {
      const text = part("changed-answer").split(`data-rule="${caught}"`)[1].split("</div>")[0];
      assert.match(text, new RegExp(`in only ${near(caught)} of raids|in ${near(caught)} of raids`));
      assert.match(text, new RegExp(`from ${spread(4)} tanks to ${spread(caught)}\\.`));
      const [low, high] = [60, 120].map((ticket) => Math.round(moments(ARMY, caught, RULES[ticket]).mean));
      assert.match(text, new RegExp(`behind the 60 ticket now guesses ${low} on average`));
      assert.match(text, new RegExp(`behind the 120 ticket guesses ${high}\\D`));
    }
    assert.match(part("changed-answer"), /too low in 86% of raids/);
    assert.equal(percent(1 - chances(ARMY, 10).at(-1)[1]), "86%");
    assert.equal(exact(50, 2) - 50, 24);
  });

  it("shows one raid, and 1,000 in piles, to readers without JavaScript", () => {
    const { first, last, gaps, answers } = staticParts();
    assert.match(first.tanks, />\?</);
    assert.doesNotMatch(first.chart, /#lanes|#truth/);
    for (const n of FIRST) assert.match(last.tanks, new RegExp(`>${n}<`));
    assert.match(last.chart, /#truth.*#lanes.*74\.4 on average/);
    assertWellFormed(gaps);
    assert.deepEqual([...gaps.matchAll(/>([^<]+)<\/text>/g)].map((match) => match[1]), ["14", "14", "14", "14", "+ 14", "15", "30", "45", "60", "74"]);
    assert.deepEqual(answers, { main: answer, changed: answer });
  });

  it("ends the derivation with the formula tested here", () => {
    const math = read("math.html").trim();
    assert.equal(math.slice(math.lastIndexOf("$$", math.length - 3)).trim(), "$$m + \\frac{m}{k} - 1$$");
  });
});
