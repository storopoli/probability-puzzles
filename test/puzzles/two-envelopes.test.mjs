import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createPlayer } from "../../site/lib/player.js";
import { createRng } from "../../site/lib/rng.js";
import { createGame, RUN } from "../../site/puzzles/two-envelopes/game.js";
import { AMOUNTS, deal, exact, lead, MOST, swapped } from "../../site/puzzles/two-envelopes/sim.js";
import { staticParts } from "../../site/puzzles/two-envelopes/static.mjs";
import { words } from "../../site/puzzles/two-envelopes/strings.en.js";
import { chart, envelopes } from "../../site/puzzles/two-envelopes/view.js";
import { assertWellFormed, attributes, countElements } from "../markup.mjs";

const close = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const read = (path) => readFileSync(new URL(`../../site/puzzles/two-envelopes/${path}`, import.meta.url), "utf8");
const puzzle = JSON.parse(read("puzzle.json"));
const LIMITS = puzzle.params.swap.values.map(Number);
// What seed 1 has always dealt: the first rounds, and the totals of 1,000.
const FIRST = [[4, 8], [4, 8], [16, 32], [4, 8]];
const KEPT = 15547;
const GAINS = [83, 84, 202, 468, 720, 1392, -2336];

/** The twelve equally likely cases: six fillings, and either envelope. */
const CASES = [1, 2, 4, 8, 16, 32].flatMap((small) => [[small, 2 * small], [2 * small, small]]);
const average = (list, f) => list.reduce((sum, item) => sum + f(item), 0) / list.length;
/** The average that a rule wins in a round. */
const wins = (limit) => average(CASES, ([mine, other]) => (mine <= limit ? other : mine));
/** What swapping adds to a round, on average, at one amount. */
const adds = (amount) => average(CASES, ([mine, other]) => (mine === amount ? other - mine : 0));

/** A game after so many runs of 1,000. */
function play(seed, limit = MOST, runs = 1) {
  const game = createGame(seed, limit);
  for (let i = 0; i < runs; i += 1) {
    game.queue();
    while (!game.isDone()) game.step();
  }
  return game;
}

describe("Two envelopes: exact answers", () => {
  it("agree with a list of the twelve cases, for every limit", () => {
    assert.equal(wins(0), 63 / 4);
    assert.equal(wins(MOST), 63 / 4);
    for (const limit of AMOUNTS) close(exact(limit), wins(limit) / wins(0) - 1);
    assert.equal(exact(MOST), 0);
    const listed = { 1: 95 / 6, 2: 191 / 12, 4: 193 / 12, 8: 197 / 12, 16: 205 / 12, 32: 221 / 12 };
    for (const [limit, coins] of Object.entries(listed)) {
      close(wins(Number(limit)), coins);
      close(wins(Number(limit)) - wins(0), Number(limit) / 12);
    }
  });

  it("have the chance of double and the average of the other envelope at each amount", () => {
    for (const amount of AMOUNTS) {
      const held = CASES.filter(([mine]) => mine === amount);
      const isEnd = amount === 1 || amount === MOST;
      assert.equal(held.length, isEnd ? 1 : 2);
      assert.equal(average(held, ([mine, other]) => Number(other > mine)), { 1: 1, 64: 0 }[amount] ?? 1 / 2);
      assert.equal(average(held, ([, other]) => other), { 1: 2, 64: 32 }[amount] ?? 1.25 * amount);
    }
  });

  it("have gains that the one loss cancels", () => {
    const [loss, ...gains] = AMOUNTS.map(adds).reverse();
    close(loss, -32 / 12);
    gains.reverse().forEach((gain, i) => close(gain, i ? AMOUNTS[i] / 24 : 1 / 12));
    close(gains.reduce((sum, gain) => sum + gain) + loss, 0);
    assert.deepEqual(gains.concat(loss).map((gain) => Math.round(1000 * gain)), [83, 83, 167, 333, 667, 1333, -2667]);
  });

  it("have the spread in the derivation, so that 3% either way is common", () => {
    assert.equal(average(CASES, ([mine, other]) => other - mine), 0);
    assert.equal(average(CASES, ([mine, other]) => (other - mine) ** 2), 455 / 2);
    close(Math.sqrt(1000 * 455 / 2), 477, 0.1);
    close(Math.sqrt(1000 * 455 / 2) / 15750, 0.03, 0.0005);
    const runs = Array.from({ length: 600 }, (_, seed) => lead(play(seed).state));
    close(average(runs, (x) => Number(Math.abs(x) <= 0.03)), 2 / 3, 0.05);
    assert.ok(runs.every((x) => Math.abs(x) < 0.15));
  });

  it("have the averages of the general filling, against direct sums", () => {
    for (const q of [1 / 5, 1 / 3, 0.45]) {
      const chance = (k) => (1 - q) * q ** k;
      let [total, mean] = [0, 0];
      for (let k = 0; k < 2000; k += 1) {
        total += chance(k);
        mean += chance(k) * 1.5 * 2 ** k || 0;
      }
      close(total, 1);
      close(mean, (1.5 * (1 - q)) / (1 - 2 * q), 1e-6);
      for (let k = 1; k < 12; k += 1) {
        const [double, half] = [chance(k) / 2, chance(k - 1) / 2];
        close(double / (double + half), q / (1 + q));
        const other = (double * 2 ** (k + 1) + half * 2 ** (k - 1)) / (double + half);
        close(other / 2 ** k, (1 + 4 * q) / (2 * (1 + q)));
      }
    }
    const times = (q) => (1 + 4 * q) / (2 * (1 + q));
    [[1 / 5, 0.75], [1 / 3, 0.875], [1 / 2, 1], [2 / 3, 1.1], [1, 1.25]].forEach(([q, x]) => close(times(q), x));
    close((1.5 * (1 - 1 / 3)) / (1 - 2 / 3), 3);
  });
});

describe("Two envelopes: simulator against exact answers", () => {
  const RUNS = 60;
  const n = RUNS * RUN;

  for (const limit of LIMITS) {
    it(`agrees when you swap at ${limit} or less, and tells it from the other tickets`, () => {
      const { state } = play(20261216, limit, RUNS);
      assert.equal(state.rounds, n);
      // The spread of a share of two sums: that of the top minus the share of the bottom.
      const share = exact(limit);
      const variance = average(CASES, ([mine, other]) => ((mine <= limit ? other : mine) - (1 + share) * mine) ** 2);
      const error = (4 * Math.sqrt(variance / n)) / wins(0);
      close(lead(state), share, error);
      for (const wrong of [0, 0.1, 0.25]) if (wrong !== share) assert.ok(error < Math.abs(wrong - share) / 2);
    });
  }

  it("deals each of the twelve cases as often as the others", () => {
    const rng = createRng(5, "two-envelopes");
    const counts = {};
    for (let i = 0; i < 24000; i += 1) {
      const hand = deal(rng).join();
      counts[hand] = (counts[hand] ?? 0) + 1;
    }
    assert.deepEqual(Object.keys(counts).sort(), CASES.map(String).sort());
    for (const count of Object.values(counts)) close(count, 2000, 4 * Math.sqrt(24000 * (1 / 12) * (11 / 12)));
  });

  it("golden run: seed 1 always deals these envelopes", () => {
    const rng = createRng(1, "two-envelopes");
    assert.deepEqual(FIRST.map(() => deal(rng)), FIRST);
    const { state } = play(1);
    assert.deepEqual([state.kept, state.gains], [KEPT, GAINS]);
    assert.equal(swapped(state), KEPT + GAINS.reduce((sum, gain) => sum + gain));
  });
});

describe("Two envelopes: the game", () => {
  it("offers the run after one round, and the answer after 1,000", () => {
    const game = createGame(1);
    const { state } = game;
    assert.deepEqual([state.limit, state.unlocked, state.revealed, state.rounds], [MOST, false, false, 0]);
    game.open();
    assert.deepEqual([state.hand, game.isOpen(), state.unlocked, state.rounds], [FIRST[0], true, false, 0]);
    game.choose("swap");
    assert.deepEqual([game.isOpen(), state.unlocked, state.rounds, state.kept, state.gains[2]], [false, true, 1, 4, 4]);
    game.queue();
    for (let i = 2; i <= RUN; i += 1) {
      assert.deepEqual([state.revealed, game.isDone()], [false, false]);
      game.step();
      assert.deepEqual([state.rounds, state.hand], [i, null]);
    }
    assert.deepEqual([state.revealed, game.isDone()], [true, true]);
  });

  it("makes the same 1,000 rounds whatever was chosen by hand, and however often", () => {
    const { kept, gains } = play(5).state;
    for (const choices of [["keep"], ["swap"], ["swap", "keep", "keep"], Array(47).fill("swap")]) {
      for (const isLeftOpen of [false, true]) {
        const game = createGame(5);
        for (const choice of choices) {
          game.open();
          game.choose(choice);
        }
        if (isLeftOpen) game.open();
        game.queue();
        while (!game.isDone()) game.step();
        assert.deepEqual([game.state.rounds, game.state.kept, game.state.gains], [RUN, kept, gains]);
      }
    }
  });

  it("is the same run at any speed, and from a shared link", () => {
    const { state } = play(77, 32);
    for (const speed of [0.5, 1, 16]) {
      const game = createGame(77, 32);
      let [time, next] = [0, null];
      const player = createPlayer({
        step: game.step, isDone: game.isDone, replay: game.queue, reset: game.restart, render() {}, rate: 250, speed,
        now: () => time,
        requestFrame: (tick) => { next = tick; return 1; },
        cancelFrame: () => { next = null; },
      });
      player.play();
      while (next) { time += 16; const tick = next; next = null; tick(); }
      assert.deepEqual([game.state.kept, game.state.gains], [state.kept, state.gains]);
    }
  });

  it("compares every rule with keeping over the same rounds", () => {
    for (const limit of LIMITS) {
      const { state } = play(1, limit);
      assert.deepEqual([state.kept, state.gains], [KEPT, GAINS]);
      assert.equal(swapped(state), KEPT + GAINS.reduce((sum, gain, i) => sum + (AMOUNTS[i] <= limit ? gain : 0), 0));
    }
  });

  it("starts over for another rule, closes the answer, and keeps a guess with its rule", () => {
    const game = play(1);
    const { state } = game;
    game.guess("25");
    game.restart({ limit: 32 });
    assert.deepEqual([state.limit, state.rounds, state.kept, state.revealed, game.isDone()], [32, 0, 0, false, true]);
    assert.equal(game.currentGuess(), undefined);
    game.reveal();
    game.restart({ seed: 2 });
    assert.deepEqual([state.seed, state.limit, state.hand, state.revealed], [2, 32, null, true]);
    game.restart({ limit: MOST });
    assert.equal(game.currentGuess(), "25");
  });
});

describe("Two envelopes: the figure", () => {
  const at = (changes) => ({ ...createGame(1).state, ...changes });

  it("opens your envelope first, and the other after you choose", () => {
    const numbers = (state) => [...envelopes(state).matchAll(/<text y="22">(\d+)</g)].map((match) => Number(match[1]));
    const count = (state, id) => envelopes(state).split(`href="#${id}"`).length - 1;
    assert.deepEqual([numbers(at()), count(at(), "shut")], [[], 2]);
    const open = at({ hand: [8, 16] });
    assert.deepEqual([numbers(open), count(open, "shut"), count(open, "coin"), count(open, "won")], [[8], 1, 4, 0]);
    for (const [move, i] of [["keep", 0], ["swap", 1]]) {
      const over = at({ hand: [8, 16], move });
      assert.deepEqual([numbers(over), count(over, "shut"), count(over, "coin")], [[8, 16], 0, 9]);
      assert.deepEqual(envelopes(over).split("translate(").slice(1).map((half) => half.includes("#won")), [i === 0, i === 1]);
    }
    assert.equal(envelopes(play(1).state), envelopes(at()), "shut again after a run");
  });

  it("puts a gain over its amount and a loss under it, to one scale", () => {
    const bars = (state) => [...chart(state).matchAll(/<path class="(\w+)" d="M(\d+) (\d+)h34v(\d+)h-34Z"\/><text x="(\d+)" y="\d+">([^<]+)</g)];
    assert.deepEqual(bars(at()), []);
    const run = bars(play(1).state);
    assert.deepEqual(run.map(([, name]) => name), [...Array(6).fill("teal"), "pink"]);
    assert.deepEqual(run.map((bar) => bar[6]), ["+83", "+84", "+202", "+468", "+720", "+1,392", "−2,336"]);
    run.forEach(([, name, , top, high, x], i) => {
      assert.equal(Number(x), 26 + 51 * i);
      close(Number(high), Math.max(2, (96 * Math.abs(GAINS[i])) / 3200), 0.51);
      assert.equal(name === "teal" ? Number(top) + Number(high) : Number(top), name === "teal" ? 96 : 130);
    });
    assert.deepEqual([32, 8].map((limit) => bars(play(1, limit).state).length), [6, 4]);
  });

  it("stays inside one size, from the first round to the last", () => {
    const sizes = new Set();
    const check = (state) => {
      const markup = chart(state);
      sizes.add(markup.match(/viewBox="([^"]+)"/)[1]);
      for (const [, y] of markup.matchAll(/<text x="\d+" y="(-?\d+)">/g)) assert.ok(y >= 26 && y <= 244, `a label at ${y}`);
    };
    for (let seed = 0; seed < 40; seed += 1) {
      const game = createGame(seed);
      for (let i = 0; i < 60; i += 1) {
        game.open();
        game.choose("keep");
        check(game.state);
      }
      game.queue();
      while (!game.isDone()) {
        game.step();
        if (game.state.rounds % 20 === 0) check(game.state);
      }
    }
    assert.deepEqual([...sizes], ["0 0 360 244"]);
  });

  it("marks what you hold, and fades the amounts that the run keeps", () => {
    const looks = (state) => [...chart(state).matchAll(/class="amount([^"]*)"/g)].map((match) => match[1].trim());
    assert.deepEqual(looks(at({ hand: [4, 8] })), ["", "", "held", "", "", "", ""]);
    assert.deepEqual(looks(at({ limit: 8 })), ["", "", "", "", "unseen", "unseen", "unseen"]);
  });

  it("is well-formed, small, and draws only what the page has", () => {
    const ids = attributes(read("page.html"), "id");
    const last = createGame(2);
    Object.assign(last.state, { hand: [64, 32], move: "keep", rounds: 1 });
    for (const { state } of [createGame(2), last, play(2), play(2, 8, 3)]) {
      const markup = `<div>${envelopes(state)}${chart(state)}</div>`;
      assertWellFormed(markup);
      assert.ok(countElements(markup) < 80, `${countElements(markup)}`);
      assert.doesNotMatch(markup, /NaN|undefined|Infinity|null|>(false|true)</);
      for (const href of attributes(markup, "href")) assert.ok(ids.includes(href.slice(1)), href);
    }
  });
});

describe("Two envelopes: the words", () => {
  const at = (changes) => words.status({ ...createGame(1).state, ...changes });

  it("say what you hold, what the other envelope held, and what you end with", () => {
    assert.equal(at(), "Both envelopes are shut. Open one.");
    assert.equal(at({ hand: [1, 2] }), "You hold 1 coin. Keep or swap?");
    assert.equal(at({ hand: [8, 16] }), "You hold 8 coins. Keep or swap?");
    assert.equal(at({ hand: [8, 16], move: "swap" }), "You swapped 8 coins for the 16 in the other envelope.");
    assert.equal(at({ hand: [1, 2], move: "keep" }), "You kept 1 coin and left 2 in the other envelope.");
  });

  it("compare a run with always keeping, by name", () => {
    assert.equal(words.status(play(1).state), "After 1,000 rounds, always swapping is 4% ahead of keeping.");
    assert.equal(words.status(play(1, 32).state), "After 1,000 rounds, swapping at 32 or less is 19% ahead of keeping.");
    assert.match(at({ rounds: 1, kept: 64, gains: [0, 0, 0, 0, 0, 0, -32] }), /^After 1 round, always swapping is 50% behind keeping\.$/);
    assert.equal(words.playing({ goal: 2000 }), "Playing on to 2,000 rounds.");
    assert.deepEqual([words.offer({ rounds: 4 }), words.offer({ rounds: 1000 })], ["Play 1,000 rounds", "Play 1,000 more"]);
  });

  it("give the three tiles as amounts of the same thing", () => {
    assert.deepEqual(words.tile(0.25), { words: "25%", unit: "more" });
    assert.deepEqual(words.tile(-0.042, words.over(1000)), { words: "4%", unit: "less in 1,000 rounds" });
    assert.deepEqual(words.tile(1, words.over(1)), { words: "100%", unit: "more in 1 round" });
    assert.deepEqual(words.tile(-0.001), { words: "0%", unit: "more" });
    assert.deepEqual(LIMITS.map((limit) => words.tile(exact(limit)).words), ["0%", "17%", "4%"]);
  });
});

describe("Two envelopes: the page", () => {
  const page = read("page.html");
  const part = (name) => page.split(`<!-- ${name} -->`)[1].split("<!--")[0];
  const changed = (limit) => part("changed-answer").split(`data-rule="${limit}"`)[1].split("</div>")[0];

  it("asks in the question what the tickets answer", () => {
    assert.ok(puzzle.question.endsWith(puzzle.guess.prompt));
    for (const { num, label } of puzzle.guess.options) assert.equal(label, words.tile(num / 100).words);
  });

  it("states the filling on the board, and each other rule for the run", () => {
    const boards = [...part("stage").matchAll(/<span data-swap="(\d+)"><b>The rule:<\/b> ([^<]+)</g)];
    assert.deepEqual(boards.map((board) => Number(board[1])), LIMITS);
    const filling = "Bob puts 1, 2, 4, 8, 16 or 32 coins in one envelope, each as likely as the others, and twice as much in the other. You pick one at random.";
    for (const [, limit, rule] of boards) {
      assert.equal(rule, limit === "64" ? filling : `${filling} Swapping now means swapping only at ${limit} or less.`);
    }
    assert.ok(part("static").includes(filling));
  });

  it("has the twelve cases in a table, with gains that add up to the loss", () => {
    const rows = [...part("answer").matchAll(/<th scope="row">(\d+)<\/th><td>([^<]+)<\/td><td>([^<]+)</g)].map((match) => match.slice(1));
    const sums = rows.map(([mine, others, sum]) => {
      const held = CASES.filter(([amount]) => amount === Number(mine)).map(([, other]) => other).sort((a, b) => a - b);
      assert.equal(others, held.join(" or "));
      const total = held.reduce((all, other) => all + other - mine, 0);
      const signed = words.gain(total);
      const [less, more] = held.map((other) => other - mine);
      assert.equal(sum, held.length > 1 ? `${words.gain(less)} + ${more} = ${signed}` : signed);
      return total;
    });
    assert.deepEqual(sums, [1, 1, 2, 4, 8, 16, -32]);
  });

  it("says true things about the other rules", () => {
    for (const limit of [32, 8]) {
      assert.ok(changed(limit).includes(`wins ${words.tile(exact(limit)).words} more than always keeping: ${wins(limit).toFixed(1)} coins a round`));
    }
    assert.equal((adds(16) + adds(32)) / [1, 2, 4, 8, 16, 32].reduce((sum, amount) => sum + adds(amount), 0), 3 / 4);
    close(exact(8) / exact(32), 1 / 4);
  });

  it("shows one round, and 1,000 in bars, to readers without JavaScript", () => {
    const { first, last, answers } = staticParts();
    assert.equal(first.letters.split("#shut").length, 3);
    assert.doesNotMatch(first.chart, /#sides|<path/);
    assert.match(last.letters, />4<.*>8<.*#won/);
    assert.match(last.chart, /#sides.*\+1,392.*−2,336/);
    assert.deepEqual([last.kept, last.swapped], ["15,547", "16,160"]);
    assert.deepEqual(answers, { main: { words: "0%", unit: "more on average" }, changed: { words: "17%", unit: "more on average" } });
  });

  it("ends the derivation with the formula tested here", () => {
    const math = read("math.html").trim();
    const last = math.slice(math.lastIndexOf("$$", math.length - 3)).trim();
    assert.equal(last, "$$\\begin{cases} \\dfrac{t}{189} & \\text{if } t \\le 32 \\\\ 0 & \\text{if } t = 64 \\end{cases}$$");
  });
});
