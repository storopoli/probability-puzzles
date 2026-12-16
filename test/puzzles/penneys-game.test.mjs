import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createPlayer } from "../../site/lib/player.js";
import { createGame, RUN } from "../../site/puzzles/penneys-game/game.js";
import { answer, bestReply, exact, leading, progress, winner } from "../../site/puzzles/penneys-game/sim.js";
import { staticParts } from "../../site/puzzles/penneys-game/static.mjs";
import { words } from "../../site/puzzles/penneys-game/strings.en.js";
import { coins, panel, strip } from "../../site/puzzles/penneys-game/view.js";
import { assertWellFormed, attributes, countDots, countElements } from "../markup.mjs";
import { agrees, tellsApart } from "../tolerance.mjs";

const close = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const read = (path) => readFileSync(new URL(`../../site/puzzles/penneys-game/${path}`, import.meta.url), "utf8");
const puzzle = JSON.parse(read("puzzle.json"));
const PATTERNS = puzzle.params.you.values;
const PAIRS = PATTERNS.flatMap((a) => PATTERNS.filter((b) => b !== a).map((b) => [a, b]));
const share = ({ num, den }) => num / den;
// The best replies and their chances, worked out apart from this code.
const BEST = {
  HHH: ["THH", 7, 8], HHT: ["THH", 3, 4], HTH: ["HHT", 2, 3], HTT: ["HHT", 2, 3],
  THH: ["TTH", 2, 3], THT: ["TTH", 2, 3], TTH: ["HTT", 3, 4], TTT: ["HTT", 7, 8],
};
// What seed 1 has always dealt: the first flips, and who won the 1,000 games.
const FLIPS = "THHTHTHTHH";
const WON = { you: 339, bob: 661 };

/**
 * Follow the chance of every last two or three flips until `steps` flips: the
 * chance that a has come up, that b has, and the flips made while playing on.
 */
function chain(a, b, steps = 4000) {
  let at = new Map([["", 1]]);
  const ends = { [a]: 0, [b]: 0 };
  let flips = 0;
  for (let i = 0; i < steps; i += 1) {
    const next = new Map();
    for (const [last, p] of at) {
      flips += p;
      for (const side of "HT") {
        const now = (last + side).slice(-3);
        if (now in ends) ends[now] += p / 2;
        else next.set(now, (next.get(now) ?? 0) + p / 2);
      }
    }
    at = next;
  }
  return { a: ends[a], b: ends[b], flips };
}

/** A game after so many runs of 1,000. */
function play(seed, you, first, runs = 1) {
  const game = createGame(seed, you, first);
  for (let i = 0; i < runs; i += 1) {
    game.queue();
    while (!game.isDone()) game.step();
  }
  return game;
}

/** Flip by hand until somebody wins. */
function toTheEnd(game) {
  do game.act();
  while (!winner(game.state));
  return game;
}

describe("Penney's game: exact answers", () => {
  it("agree with the chain of the last flips for all 56 pairs", () => {
    assert.equal(PAIRS.length, 56);
    for (const [a, b] of PAIRS) {
      const followed = chain(a, b);
      close(followed.a + followed.b, 1);
      close(share(exact(a, b)), followed.a);
      close(share(exact(a, b)) + share(exact(b, a)), 1);
    }
  });

  it("agree with a count over every sequence of 16 flips, as far as it goes", () => {
    for (const [a, b] of [["HTT", "HHT"], ["HHT", "THH"], ["HHH", "THH"], ["THT", "HTH"], ["HTH", "HHH"]]) {
      let [forA, open] = [0, 0];
      for (let bits = 0; bits < 2 ** 16; bits += 1) {
        const flips = bits.toString(2).padStart(16, "0").replaceAll("0", "H").replaceAll("1", "T");
        const [i, j] = [flips.indexOf(a), flips.indexOf(b)];
        if (i < 0 && j < 0) open += 1;
        else if (j < 0 || (i >= 0 && i < j)) forA += 1;
      }
      const p = share(exact(a, b));
      assert.ok(forA / 2 ** 16 <= p && p <= (forA + open) / 2 ** 16, `${a} and ${b}`);
      assert.ok(open / 2 ** 16 < 0.2);
    }
  });

  it("are in lowest terms", () => {
    assert.deepEqual(exact("HTT", "HHT"), { num: 1, den: 3 });
    assert.deepEqual(exact("HTH", "HHH"), { num: 3, den: 5 });
    assert.deepEqual(exact("THT", "HTH"), { num: 1, den: 2 });
    for (const [a, b] of PAIRS) {
      const { num, den } = exact(a, b);
      for (let k = 2; k <= den; k += 1) assert.ok(num % k || den % k, `${num} in ${den}`);
    }
  });

  it("give each pattern one best reply, by the recipe on the page", () => {
    for (const you of PATTERNS) {
      const [reply, num, den] = BEST[you];
      assert.equal(bestReply(you), reply);
      assert.deepEqual(exact(reply, you), { num, den });
      for (const other of PATTERNS) {
        if (other !== you && other !== reply) assert.ok(share(exact(other, you)) < num / den, `${other} against ${you}`);
      }
    }
  });

  it("leave 1 in 3 to whoever names first, with four patterns", () => {
    const chances = PATTERNS.map((you) => share(exact(you, bestReply(you))));
    close(Math.max(...chances), share(answer("you")));
    assert.deepEqual(PATTERNS.filter((_, i) => chances[i] > 0.33), ["HTH", "HTT", "THH", "THT"]);
    close(share(answer("you")) + share(answer("bob")), 1);
  });

  it("go round in a loop of four", () => {
    const loop = ["THH", "HHT", "HTT", "TTH"];
    loop.forEach((pattern, i) => assert.ok(share(exact(pattern, loop[(i + 1) % 4])) >= 2 / 3));
  });

  it("have the waiting times and the lengths in the derivation", () => {
    const waits = { HHH: 14, TTT: 14, HTH: 10, THT: 10, HHT: 8, HTT: 8, THH: 8, TTH: 8 };
    for (const [pattern, flips] of Object.entries(waits)) {
      assert.equal(2 * leading(pattern, pattern), flips);
      close(chain(pattern, pattern).flips, flips, 1e-6);
    }
    for (const [a, b, flips] of [["HHH", "THH", 7], ["HTH", "HHT", 6], ["HHT", "THH", 6.5], ["HTT", "HHT", 16 / 3]]) {
      close(chain(a, b).flips, flips, 1e-6);
      const p = share(exact(a, b));
      close(2 * p * leading(a, a) + 2 * (1 - p) * leading(b, a), flips);
    }
  });
});

describe("Penney's game: simulator against exact answers", () => {
  const RUNS = 20;
  const games = RUNS * RUN;

  for (const [you, first] of [...PATTERNS.map((you) => [you, "you"]), ["TTH", "bob"], ["HTT", "bob"], ["TTT", "bob"]]) {
    it(`agrees for ${you} when ${first === "you" ? "you name" : "Bob names"} first`, () => {
      const { state } = play(20261216, you, first, RUNS);
      const p = share(exact(you, state.bob));
      assert.equal(state.won.you + state.won.bob, games);
      assert.ok(agrees(state.won.you / games, p, games), `${state.won.you} in ${games} is not ${p}`);
      for (const wrong of [1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4]) {
        if (Math.abs(wrong - p) > 1e-9) assert.ok(tellsApart(p, wrong, games), `${p} and ${wrong}`);
      }
    });
  }

  it("golden run: seed 1 always flips these coins", () => {
    const game = createGame(1);
    let flips = "";
    for (let i = 0; i < FLIPS.length; i += 1) {
      game.act();
      flips += game.state.flips.at(-1);
    }
    assert.equal(flips, FLIPS);
    assert.deepEqual(play(1).state.won, WON);
  });
});

describe("Penney's game: the game", () => {
  it("offers the run after one flip, and the answer after 1,000 games", () => {
    const game = createGame(1);
    const { state } = game;
    assert.deepEqual([state.you, state.bob, state.unlocked, state.revealed], ["HTT", "HHT", false, false]);
    game.act();
    assert.deepEqual([state.unlocked, state.flips, state.games], [true, "T", 0]);
    game.queue();
    for (let i = 1; i <= RUN; i += 1) {
      assert.deepEqual([state.revealed, game.isDone()], [false, false]);
      game.step();
      assert.equal(state.games, i);
    }
    assert.deepEqual([state.revealed, game.isDone()], [true, true]);
  });

  it("ends a game at the first pattern, and starts the next with the next flip", () => {
    const game = toTheEnd(createGame(1));
    const { state } = game;
    assert.deepEqual([state.flips, winner(state), state.won], ["THHT", "bob", { you: 0, bob: 1 }]);
    game.act();
    assert.deepEqual([state.flips, winner(state)], ["H", undefined]);
  });

  it("has Bob answer as well as he can", () => {
    const game = createGame(1, "HHH");
    const { state } = game;
    assert.equal(state.bob, "THH");
    game.turn(2);
    assert.deepEqual([state.you, state.bob], ["HHT", "THH"]);
    game.turn(0);
    assert.deepEqual([state.you, state.bob], ["THT", "TTH"]);
    game.turn(0);
    assert.equal(state.you, "HHT", "and back");
  });

  it("starts the score over for another pattern, and keeps the answer open", () => {
    const game = play(1);
    game.turn(0);
    const { state } = game;
    assert.deepEqual([state.won, state.games, state.flips], [{ you: 0, bob: 0 }, 0, ""]);
    assert.deepEqual([state.revealed, game.isDone()], [true, true]);
  });

  it("has Bob name first when asked, and closes the answer", () => {
    const game = play(1);
    const { state } = game;
    game.restart({ first: "bob" });
    assert.deepEqual([state.you, state.bob, state.revealed, state.games], ["HTT", "THH", false, 0]);
    game.turn(0);
    assert.deepEqual([state.you, state.bob], ["TTT", "THH"], "Bob keeps to his");
    game.reveal();
    game.restart({ seed: 2 });
    assert.deepEqual([state.seed, state.revealed, state.first], [2, true, "bob"]);
  });

  it("has no game between two that are the same", () => {
    const game = createGame(1, "THH", "bob");
    const { state } = game;
    assert.equal(game.canPlay(), false);
    game.act();
    game.queue();
    assert.deepEqual([state.flips, state.unlocked, game.isDone()], ["", false, true]);
    game.turn(1);
    game.act();
    assert.deepEqual([state.you, state.flips.length], ["TTH", 1]);
  });

  it("plays the same 1,000 games however the reader has played", () => {
    const byHand = createGame(5);
    for (let i = 0; i < 47; i += 1) byHand.act();
    byHand.queue();
    while (!byHand.isDone()) byHand.step();
    assert.deepEqual([byHand.state.won, byHand.state.flips], [play(5).state.won, play(5).state.flips]);
    toTheEnd(byHand);
    byHand.queue();
    assert.equal(byHand.state.goal, 2 * RUN);
  });

  it("is the same run at any speed, and from a shared link", () => {
    const ends = [0.5, 1, 16].map((speed) => {
      const game = createGame(77, "TTH", "bob");
      let [time, next] = [0, null];
      const player = createPlayer({
        step: game.step, isDone: game.isDone, replay: game.queue, reset: game.restart, render() {}, rate: 250, speed,
        now: () => time,
        requestFrame: (tick) => { next = tick; return 1; },
        cancelFrame: () => { next = null; },
      });
      player.play();
      while (next) { time += 16; const tick = next; next = null; tick(); }
      return [game.state.won, game.state.flips];
    });
    const { state } = play(77, "TTH", "bob");
    for (const end of ends) assert.deepEqual(end, [state.won, state.flips]);
  });

  it("keeps a guess for whoever named first, and for every pattern", () => {
    const game = createGame(1);
    game.guess("1-2");
    game.turn(0);
    assert.equal(game.currentGuess(), "1-2");
    game.restart({ first: "bob" });
    assert.equal(game.currentGuess(), undefined);
    game.restart({ first: "you" });
    assert.equal(game.currentGuess(), "1-2");
  });
});

describe("Penney's game: the figure", () => {
  const at = (flips, more) => ({ ...createGame(1).state, flips, ...more });

  it("lights the coins that the last flips fit", () => {
    const lit = (flips, pattern) => coins(flips, pattern).map((coin) => coin.includes("lit"));
    assert.deepEqual(lit("", "HHT"), [false, false, false]);
    assert.deepEqual(lit("TH", "HHT"), [true, false, false]);
    assert.deepEqual(lit("THHH", "HHT"), [true, true, false]);
    assert.deepEqual(lit("THHT", "HHT"), [true, true, true]);
    assert.deepEqual([progress("HT", "HTH"), progress("HTT", "HTH"), progress("HHT", "HTH")], [2, 0, 2]);
    assert.deepEqual(coins("", "HTT").map((coin) => coin.match(/aria-label="(\w+)"/)[1]), ["Heads", "Tails", "Tails"]);
  });

  it("shows the last eight flips with a frame around three", () => {
    const sides = (flips) => [...strip(at(flips)).matchAll(/<use href="#(\w+)"/g)].map((match) => match[1]);
    const frame = (flips) => strip(at(flips)).match(/class="three ([^"]*)" x="([\d.]+)" y="1.5" width="(\d+)"/)?.slice(1);
    assert.deepEqual(sides(""), Array(8).fill("slot"));
    assert.equal(frame(""), undefined);
    assert.deepEqual(sides("TH"), ["T", "H", ...Array(6).fill("slot")]);
    assert.deepEqual(frame("TH"), ["", "1.5", "87"]);
    assert.deepEqual(sides("TTTTTTTTTTHT"), [..."TTTTTTHT"]);
    assert.deepEqual(frame("TTTTTTTTTTHT"), ["", "226.5", "132"]);
    assert.deepEqual(frame("TTHTT"), ["you", "91.5", "132"]);
    assert.match(strip(at("TTHTT")), />you win</);
    assert.match(strip(at("HHT")), />Bob wins</);
    assert.match(strip(at("HT")), /x="67.5" y="23" class="new"/);
  });

  it("has a bulb for each game, yours first, in a field that keeps its size", () => {
    const game = createGame(1);
    const { state } = game;
    assert.equal(panel(state), "", "nothing before the first flip");
    game.act();
    assert.deepEqual(countDots(panel(state)), { slot: 10 });
    game.queue();
    game.step();
    const box = () => panel(state).match(/viewBox="([^"]+)"/)[1];
    const size = box();
    while (!game.isDone()) game.step();
    assert.equal(box(), size);
    assert.deepEqual(countDots(panel(state)), { pink: WON.you, fog: WON.bob });
    assert.match(panel(state), />1 in 3<.*>1 in 2<.*>2 in 3</);
  });

  it("is well-formed, small, and draws only what the page has", () => {
    const ids = attributes(read("page.html"), "id");
    for (const { state } of [createGame(2), toTheEnd(createGame(2)), play(2), play(3, "TTT", "bob")]) {
      const markup = `<div>${coins(state.flips, state.you).join("")}${strip(state)}${panel(state)}</div>`;
      assertWellFormed(markup);
      assert.ok(countElements(markup) < 60, `${countElements(markup)}`);
      assert.doesNotMatch(markup, /NaN|undefined|Infinity|>(false|true)</);
      for (const href of attributes(markup, "href")) assert.ok(ids.includes(href.slice(1)), href);
    }
  });
});

describe("Penney's game: the words", () => {
  const at = (flips, more) => words.status({ ...createGame(1).state, flips, ...more });

  it("say what was named, and by whom first", () => {
    assert.equal(at(""), "You name HTT. Bob answers HHT. Tap your coins to change them.");
    const first = { first: "bob", bob: "THH" };
    assert.equal(at("", first), "Bob names THH. You answer HTT. Tap your coins to change them.");
    assert.equal(at("", { ...first, you: "THH" }), "Bob has already named THH. Tap one of your coins.");
  });

  it("say who is one flip away", () => {
    assert.equal(at("T"), "Tails. Nobody is one flip away.");
    assert.equal(at("HH"), "Heads, and if tails is next, Bob wins.");
    assert.equal(at("HT"), "Tails, and if tails is next, you win.");
    assert.equal(at("HH", { you: "HHH" }), "Heads, and if heads is next, you win, and if tails is next, Bob wins.");
  });

  it("say who won, and after how many flips", () => {
    assert.equal(at("THTT"), "HTT came up after 4 flips, so you win!");
    assert.equal(at("HHT"), "HHT came up after 3 flips, so Bob wins.");
    assert.equal(at("HHT", { isRun: true }), "Last game: HHT came up after 3 flips, so Bob wins.");
  });

  it("give the exact chance of the two patterns once the answer is out", () => {
    const { state } = play(1);
    assert.equal(words.tally({ ...state, revealed: false }), "Games won: you 339, Bob 661.");
    assert.equal(words.tally(state), "Games won: you 339, Bob 661. Exact: with HTT against HHT, you win 1 in 3.");
    assert.equal(words.tally({ ...state, you: "THH", bob: "THH" }), "Games won: you 339, Bob 661.");
    assert.deepEqual([words.offer({ games: 4 }), words.offer(state)], ["Play 1,000 games", "Play 1,000 more"]);
    assert.equal(words.playing({ goal: 2000 }), "Playing on to 2,000 games.");
  });
});

describe("Penney's game: the page", () => {
  const page = read("page.html");
  const part = (name) => page.split(`<!-- ${name} -->`)[1].split("<!--")[0];

  it("asks in the question what the tickets answer", () => {
    assert.match(puzzle.question, /You both choose as well as you can\. How often do you win\?$/);
    assert.equal(puzzle.guess.prompt, "If you both choose as well as you can, how often do you win?");
    const tickets = puzzle.guess.options.map(share);
    for (const first of puzzle.params.first.values) assert.ok(tickets.includes(share(answer(first))));
  });

  it("states the rule on the board, for either who names first", () => {
    const boards = [...part("stage").matchAll(/<span data-first="(\w+)"><b>The rule:<\/b> ([^<]+)</g)];
    assert.deepEqual(boards.map((board) => board[1]), ["you", "bob"]);
    assert.match(boards[0][2], /^you name three flips in a row\. Bob sees them/);
    assert.match(boards[1][2], /^Bob names three flips in a row\. You see them/);
    for (const [, , rule] of boards) assert.match(rule, /The first pattern to come up wins\.$/);
  });

  it("says true things about the pairs it names", () => {
    assert.match(part("answer"), /The other 3 times in 4, Bob wins/);
    assert.deepEqual(exact("THH", "HHT"), { num: 3, den: 4 });
    assert.match(part("changed-answer"), /With HTH, HTT or THT against THH, the game is even, and with HHH you win only 1 time in 8/);
    for (const you of ["HTH", "HTT", "THT"]) assert.deepEqual(exact(you, "THH"), { num: 1, den: 2 });
    assert.deepEqual(exact("HHH", "THH"), { num: 1, den: 8 });
  });

  it("draws an arrow from every pattern to its best reply", () => {
    const { loop } = staticParts();
    assertWellFormed(loop);
    const arrows = [...loop.matchAll(/data-from="(\w+)" data-to="(\w+)">.*?>(\d) in (\d)</g)];
    assert.equal(arrows.length, 8);
    for (const [, from, to, num, den] of arrows) assert.deepEqual([to, Number(num), Number(den)], BEST[from]);
    const inLoop = [...loop.matchAll(/class="lemon">.*?>(\w{3})</g)].map((match) => match[1]);
    assert.deepEqual(inLoop.toSorted(), ["HHT", "HTT", "THH", "TTH"]);
  });

  it("shows a finished game and 1,000 bulbs to readers without JavaScript", () => {
    const { first, last, answers } = staticParts();
    assert.equal(first.panel, "");
    assert.equal(first.you.match(/<button type="button">/g).length, 3);
    assert.doesNotMatch(last.you, /button/);
    assert.match(last.strip, /wins?</);
    assert.deepEqual(countDots(last.panel), { pink: WON.you, fog: WON.bob });
    assert.deepEqual(answers, {
      main: { num: 1, den: 3, unit: "at best" },
      changed: { num: 2, den: 3, unit: "at best" },
    });
  });

  it("has the table of best replies in the derivation, and ends with the formula tested here", () => {
    const math = read("math.html").trim();
    const rows = [...math.matchAll(/<th scope="row">(\w+)<\/th><td>(\w+)<\/td><td>(\d) in (\d)</g)];
    assert.deepEqual(Object.fromEntries(rows.map(([, you, bob, num, den]) => [you, [bob, Number(num), Number(den)]])), BEST);
    const end = math.slice(math.lastIndexOf("$$", math.length - 3));
    assert.equal(end.trim(), "$$\\frac{BB - BA}{(AA - AB) + (BB - BA)}$$");
  });
});
