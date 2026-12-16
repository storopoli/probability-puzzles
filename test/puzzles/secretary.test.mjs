import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createPlayer } from "../../site/lib/player.js";
import { createRng } from "../../site/lib/rng.js";
import { createGame, RUN } from "../../site/puzzles/secretary/game.js";
import { answer, BEST_PASS, exact, follow, N, rankSoFar } from "../../site/puzzles/secretary/sim.js";
import { staticParts } from "../../site/puzzles/secretary/static.mjs";
import { words } from "../../site/puzzles/secretary/strings.en.js";
import { cards, panel, total } from "../../site/puzzles/secretary/view.js";
import { assertWellFormed, attributes, countDots, countElements } from "../markup.mjs";
import { agrees, tellsApart } from "../tolerance.mjs";

const close = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const read = (path) => readFileSync(new URL(`../../site/puzzles/secretary/${path}`, import.meta.url), "utf8");
const puzzle = JSON.parse(read("puzzle.json"));
const PASSES = puzzle.params.pass.values.map(Number);
// What seed 1 has always dealt: the first cards by hand, and the 1,000 games of each plan.
const ORDER = [2, 9, 17, 16, 19, 4, 10, 18, 8, 7, 14, 12, 13, 3, 11, 6, 20, 1, 15, 5];
const PLANS = [[44, 956, 0], [241, 667, 92], [386, 275, 339], [281, 38, 681]];
const upTo = (n) => Array.from({ length: n }, (_, i) => i);

/** Every order of the ranks 1 to n. */
function* orders(n, start = []) {
  if (start.length === n) yield start;
  for (let rank = 1; rank <= n; rank += 1) if (!start.includes(rank)) yield* orders(n, [...start, rank]);
}

/** A game after so many runs of 1,000 by the plan. */
function play(seed, pass = BEST_PASS, runs = 1) {
  const game = createGame(seed, pass);
  for (let i = 0; i < runs; i += 1) {
    game.queue();
    while (!game.isDone()) game.step();
  }
  return game;
}

/** Turn cards by hand until `seen` are face up. */
function turn(game, seen) {
  for (let i = 0; i < seen; i += 1) game.act();
  return game;
}

/** The chance of winning when every move is the best one, worked out from the last candidate back. */
function bestOfAllPlans(n) {
  let later = 0; // the chance to win after candidate j has been passed
  for (let j = n; j >= 1; j -= 1) later = ((j - 1) * later + Math.max(j / n, later)) / j;
  return later;
}

describe("secretary problem: exact answers", () => {
  it("agree with every order of 1 to 8 candidates, for every number to pass over", () => {
    for (let n = 1; n <= 8; n += 1) {
      const best = Array(n).fill(0);
      const nobody = Array(n).fill(0);
      let all = 0;
      for (const order of orders(n)) {
        all += 1;
        for (let pass = 0; pass < n; pass += 1) {
          const hired = follow(order, pass);
          if (order[hired] === 1) best[pass] += 1;
          if (hired < 0) nobody[pass] += 1;
        }
      }
      best.forEach((wins, pass) => close(wins / all, exact(n, pass)));
      nobody.forEach((none, pass) => close(none / all, pass / n));
      if (n === 8) assert.equal(all, 40320);
    }
  });

  it("are the values worked out apart from this code", () => {
    const values = [
      [20, 0, 0.05], [20, 7, 0.384209], [20, 10, 0.359386], [100, 37, 0.371043], [5, 2, 0.433333],
      [8, 0, 0.125], [8, 2, 0.398214], [8, 3, 0.409821], [8, 4, 0.379762], [10, 3, 0.39869], [50, 18, 0.374275],
    ];
    for (const [n, pass, p] of values) close(exact(n, pass), p, 6e-7);
  });

  it("have one peak, at 7 for the 20 on the page", () => {
    const peak = (n) => upTo(n).reduce((top, pass) => (exact(n, pass) > exact(n, top) ? pass : top));
    for (const [n, pass] of [[5, 2], [8, 3], [10, 3], [20, 7], [50, 18], [100, 37]]) assert.equal(peak(n), pass);
    assert.deepEqual([N, BEST_PASS], [20, peak(N)]);
    for (const pass of upTo(N).slice(1)) {
      assert.equal(exact(N, pass) > exact(N, pass - 1), pass <= BEST_PASS);
    }
  });

  it("are as good as any plan at all can do", () => {
    for (const [n, pass] of [[5, 2], [20, 7], [100, 37]]) close(exact(n, pass), bestOfAllPlans(n));
  });

  it("come close to 1/e for many candidates, as does the share to pass over", () => {
    close(exact(10 ** 6, 367879), 1 / Math.E, 1e-6);
    assert.ok(exact(10 ** 6, 367879) > 1 / Math.E);
  });

  it("are written in hundredths, or as 1 in 20", () => {
    assert.deepEqual(PASSES.map(answer), [
      { num: 1, den: 20 }, { num: 25, den: 100 }, { num: 38, den: 100 }, { num: 26, den: 100 },
    ]);
  });

  it("are behind every percentage in the text", () => {
    const page = read("page.html");
    const percent = (p) => `${Math.round(100 * p)}%`;
    const says = (text) => assert.ok(page.includes(text), text);
    const [two, seven, fourteen] = [2, 7, 14].map((pass) => exact(N, pass));
    says(`hires the best in ${percent(seven)} of games`);
    says(`hires somebody in ${percent(1 - 0.35)} of games, and in ${percent(seven / 0.65)} of those`);
    says(`In the other ${percent(1 - 0.35 - seven)} of games you hire too early`);
    says(`nobody in only ${percent(2 / N)} of games. But in ${percent(1 - 0.1 - two)} it hires too early`);
    says(`It hires the best in ${percent(two)}.`);
    says(`in ${percent(fourteen / 0.3)} of cases. But in ${percent(14 / N)} of games`);
    says(`the best in only ${percent(fourteen)} of games`);
    says(`With 100, pass over the first 37, and you hire the best in ${percent(exact(100, 37))} of games`);
  });
});

describe("secretary problem: the plan and the ranks", () => {
  it("rank a candidate among those seen so far", () => {
    const order = [3, 5, 1, 4, 2];
    assert.deepEqual(order.map((_, i) => rankSoFar(order, i)), [1, 2, 1, 3, 2]);
  });

  it("hire the first who beats all before them, after those passed over", () => {
    const order = [3, 5, 2, 4, 1];
    assert.deepEqual([0, 1, 2, 3, 4].map((pass) => follow(order, pass)), [0, 2, 2, 4, 4]);
    assert.equal(follow([1, 2, 3], 1), -1, "nobody, once the best has gone by");
  });

  it("use only what a reader can see on the cards", () => {
    const rng = createRng(4, "test");
    for (let i = 0; i < 300; i += 1) {
      const order = rng.shuffle(upTo(N).map((rank) => rank + 1));
      for (const pass of PASSES) {
        assert.equal(follow(order, pass), order.findIndex((_, at) => at >= pass && rankSoFar(order, at) === 1));
      }
    }
  });
});

describe("secretary problem: simulator against exact answers", () => {
  const RUNS = 20;
  const tickets = puzzle.guess.options.map(({ num, den }) => num / den);

  for (const pass of PASSES) {
    it(`agrees when the plan passes over ${pass}`, () => {
      const { plans } = play(20261216, pass, RUNS).state;
      const games = RUNS * RUN;
      const p = exact(N, pass);
      assert.equal(total(plans), games);
      [p, 1 - p - pass / N, pass / N].forEach((chance, i) => {
        assert.ok(agrees(plans[i] / games, chance, games), `${plans[i]} in ${games} is not ${chance}`);
      });
      // 2 in 5 is the ticket for 38%, so it is the one that need not be told apart.
      const right = tickets.toSorted((a, b) => Math.abs(a - p) - Math.abs(b - p))[0];
      for (const wrong of tickets) if (wrong !== right) assert.ok(tellsApart(p, wrong, games), `${p} and ${wrong}`);
    });
  }

  it("shows in 1,000 games that fewer and more both do worse", () => {
    const spread = 4 * Math.sqrt((2 * 0.25) / RUN);
    for (const pass of [0, 2, 14]) assert.ok(exact(N, 7) - exact(N, pass) > spread);
  });

  it("golden run: seed 1 always deals these cards", () => {
    const { state } = turn(createGame(1), 1);
    assert.deepEqual(state.order, ORDER);
    assert.deepEqual(PASSES.map((pass) => play(1, pass).state.plans), PLANS);
  });
});

describe("secretary problem: the game", () => {
  it("offers the run after one card, and the answer after 1,000 games", () => {
    const game = createGame(1);
    const { state } = game;
    assert.deepEqual([state.unlocked, state.revealed, state.seen, state.isPlan], [false, false, 0, false]);
    game.hire();
    assert.equal(state.hired, null, "nobody to hire yet");
    game.act();
    assert.deepEqual([state.unlocked, state.seen, state.hired], [true, 1, null]);
    game.queue();
    for (let i = 1; i <= RUN; i += 1) {
      assert.deepEqual([state.revealed, game.isDone()], [false, false]);
      game.step();
      assert.equal(total(state.plans), i);
    }
    assert.deepEqual([state.revealed, game.isDone(), state.isPlan], [true, true, true]);
    assert.deepEqual(state.yours, [0, 0, 0], "a game left halfway is not counted");
  });

  it("counts the best, another and nobody in your games", () => {
    const game = createGame(1);
    const { state } = game;
    turn(game, ORDER.indexOf(1) + 1).hire();
    assert.deepEqual([state.yours, state.order[state.hired], game.isOver()], [[1, 0, 0], 1, true]);
    game.hire();
    assert.deepEqual(state.yours, [1, 0, 0], "once");
    game.act();
    assert.deepEqual([state.seen, game.isOver()], [1, false], "the first card of new ones");
    assert.notDeepEqual(state.order, ORDER);
    const last = state.order.indexOf(1) ? 0 : 1;
    turn(game, last).hire();
    assert.deepEqual(state.yours, [1, 1, 0]);
    turn(game, N);
    assert.deepEqual([state.seen, game.isOver()], [N, false], "the last can still be hired");
    game.act();
    assert.deepEqual([state.yours, state.hired], [[1, 1, 1], -1]);
  });

  it("plays the same 1,000 games however the reader has played", () => {
    const byHand = turn(createGame(5), 47);
    byHand.hire();
    byHand.queue();
    while (!byHand.isDone()) byHand.step();
    const { state } = play(5);
    assert.deepEqual([byHand.state.plans, byHand.state.order], [state.plans, state.order]);
    assert.deepEqual(turn(play(5), 1).state.order, turn(createGame(5), 1).state.order, "and the other way round");
  });

  it("deals every plan the same candidates", () => {
    assert.deepEqual(play(5, 2).state.order, play(5, 14).state.order);
  });

  it("is the same run at any speed, and from a shared link", () => {
    const ends = [0.5, 1, 16].map((speed) => {
      const game = createGame(77, 2);
      let [time, next] = [0, null];
      const player = createPlayer({
        step: game.step, isDone: game.isDone, replay: game.queue, reset: game.restart, render() {}, rate: 250, speed,
        now: () => time,
        requestFrame: (tick) => { next = tick; return 1; },
        cancelFrame: () => { next = null; },
      });
      player.play();
      while (next) { time += 16; const tick = next; next = null; tick(); }
      return [game.state.plans, game.state.order, game.state.hired];
    });
    const { state } = play(77, 2);
    for (const end of ends) assert.deepEqual(end, [state.plans, state.order, state.hired]);
  });

  it("goes on by hand from a run that was paused, and leaves the rest of it", () => {
    const game = createGame(1);
    game.queue();
    for (let i = 0; i < 10; i += 1) game.step();
    game.act();
    assert.deepEqual([game.isDone(), game.state.isPlan, game.state.seen, game.isOver()], [true, false, 1, false]);
    assert.equal(total(game.state.plans), 10);
  });

  it("closes the answer for another plan, and keeps it open for a new seed", () => {
    const game = createGame(1);
    const { state } = game;
    game.reveal();
    assert.equal(state.unlocked, false, "the run waits for a card");
    game.restart({ seed: 2 });
    assert.deepEqual([state.seed, state.revealed, state.isPlan], [2, true, false]);
    game.restart({ pass: 0 });
    assert.deepEqual([state.pass, state.revealed, state.isPlan], [0, false, true], "its rule is on the board at once");
    assert.deepEqual([state.plans, state.yours], [[0, 0, 0], [0, 0, 0]]);
  });

  it("keeps a guess for the plan it was made for", () => {
    const game = createGame(1);
    game.guess("2-5");
    game.restart({ pass: 14 });
    assert.equal(game.currentGuess(), undefined);
    game.restart({ pass: 7 });
    assert.equal(game.currentGuess(), "2-5");
  });
});

describe("secretary problem: the figure", () => {
  /** The cards as [look, rank or number, "so far" or "of all", has the star, has the tick]. */
  const read20 = (state, isPlaying) =>
    cards(state, isPlaying).split(/<g transform/).slice(1).map((card) => [
      card.match(/class="([^"]+)"/)[1],
      card.match(/<text y="\d+">([^<]+)</)[1],
      card.match(/class="so"[^>]*>([^<]+)</)?.[1],
      card.includes("#top"),
      card.includes("#tick"),
    ]);

  it("starts with 20 cards face down, numbered in the order they come", () => {
    const faces = read20(createGame(1).state);
    assert.deepEqual(faces, upTo(N).map((i) => ["back", `${i + 1}`, undefined, false, false]));
  });

  it("gives away only the rank so far while a game goes on", () => {
    const game = createGame(1);
    for (let seen = 1; seen <= N; seen += 1) {
      game.act();
      const { order } = game.state;
      read20(game.state).forEach(([look, text, below], i) => {
        if (i >= seen) return assert.deepEqual([look, text], ["back", `${i + 1}`]);
        assert.deepEqual([text, below], [words.rank(rankSoFar(order, i)), "so far"]);
        assert.equal(look.includes("framed"), i === seen - 1);
      });
    }
  });

  it("turns all the cards at the end, and marks the best and the one hired", () => {
    const top = ORDER.indexOf(1);
    for (const hired of [0, top, N - 1]) {
      const game = turn(createGame(1), hired + 1);
      game.hire();
      const faces = read20(game.state);
      faces.forEach(([look, text, below, hasStar, hasTick], i) => {
        assert.deepEqual([text, below], [words.rank(ORDER[i]), "of all"]);
        assert.deepEqual([hasStar, hasTick], [i === top, i === hired]);
        assert.equal(look.includes("framed"), i === hired);
        assert.equal(look.includes("late"), i > hired && i !== top, "those who never came in");
      });
    }
    const none = read20(turn(createGame(1), N + 1).state);
    assert.ok(none.every(([look, , , hasStar, hasTick], i) => !hasTick && hasStar === (i === top) && !/late|framed/.test(look)));
  });

  it("keeps the cards face down while a run plays", () => {
    const game = play(1);
    assert.ok(read20({ ...game.state, seen: 0 }, true).every(([look]) => look === "back"));
  });

  it("has a row of bulbs for each end of your games, also after more than ten", () => {
    const { state } = createGame(1);
    assert.equal(panel(state), "", "nothing before the first card");
    const rows = (yours) => panel({ ...state, unlocked: true, yours }).split("<p>").slice(2).map(countDots);
    assert.deepEqual(rows([0, 0, 0]), [{ slot: 10 }, { slot: 10 }, { slot: 10 }]);
    assert.deepEqual(rows([1, 12, 3]), [{ lemon: 1, slot: 9 }, { fog: 12 }, { ring: 3, gap: 3, slot: 7 }]);
    const boxes = (yours) => panel({ ...state, unlocked: true, yours }).match(/viewBox="[^"]+"/g);
    assert.deepEqual(boxes([40, 12, 3]), boxes([0, 0, 0]));
  });

  it("has a bulb for each of the plan's games, in a field that keeps its size", () => {
    const game = createGame(1);
    game.queue();
    game.step();
    const box = () => panel(game.state).match(/viewBox="([^"]+)"/)[1];
    const size = box();
    while (!game.isDone()) game.step();
    assert.equal(box(), size);
    const [lemon, fog, ring] = game.state.plans;
    assert.deepEqual(countDots(panel(game.state)), { lemon, fog, ring, gap: ring });
    assert.match(panel(game.state), />1 in 5<.*>2 in 5</);
  });

  it("is well-formed, small, and draws only what the page has", () => {
    const ids = attributes(read("page.html"), "id");
    for (const game of [createGame(2), turn(createGame(2), 9), turn(createGame(2), N + 1), play(2), play(3, 0)]) {
      const markup = `<div>${cards(game.state)}${panel(game.state)}</div>`;
      assertWellFormed(markup);
      assert.ok(countElements(markup) < 200, `${countElements(markup)}`);
      assert.doesNotMatch(markup, /NaN|undefined|Infinity|>(false|true)</);
      for (const href of attributes(markup, "href")) assert.ok(ids.includes(href.slice(1)), href);
    }
  });
});

describe("secretary problem: the words", () => {
  const at = (order, hired, more) => words.status({ order, hired, seen: N, pass: 7, isPlan: false, ...more });
  const sorted = upTo(N).map((i) => i + 1);

  it("write ranks as a reader would", () => {
    assert.deepEqual(
      [1, 2, 3, 4, 11, 12, 13, 20].map(words.rank),
      ["best", "2nd", "3rd", "4th", "11th", "12th", "13th", "20th"],
    );
  });

  it("say how the last candidate ranks and how many are to come", () => {
    const worseAndWorse = (seen) => words.status({ order: sorted, seen, hired: null });
    assert.equal(worseAndWorse(0), "20 candidates, in the order they come.");
    assert.equal(worseAndWorse(1), "Candidate 1 is the best so far, as the first always is.");
    assert.equal(worseAndWorse(5), "Candidate 5 is the 5th best so far. 15 to come.");
    assert.equal(worseAndWorse(N), "Candidate 20 is the 20th best so far. Pass, and you hire nobody.");
    assert.equal(words.status({ order: sorted.toReversed(), seen: 2, hired: null }), "Candidate 2 is the best so far! 18 to come.");
  });

  it("say whom you hired and where the best was", () => {
    assert.equal(at(sorted, 0), "You hired the best of all 20!");
    assert.equal(at(sorted, 2), "You hired the 3rd best. The best was candidate 1.");
    assert.equal(at(sorted, -1), "You hired nobody. The best was candidate 1.");
  });

  it("say the same of the plan, and why it failed", () => {
    const isPlan = true;
    assert.equal(at(sorted, 0, { isPlan }), "Last game: the plan hired the best of all 20!");
    assert.equal(at(sorted, -1, { isPlan }), "Last game: nobody hired. The best was one of the first 7.");
    assert.equal(at(sorted.toReversed(), 7, { isPlan }), "Last game: the plan hired the 13th best. The best came later.");
    // Both sentences are true in every game that the plan can play.
    const rng = createRng(9, "test");
    for (let i = 0; i < 500; i += 1) {
      const order = rng.shuffle(sorted);
      for (const pass of PASSES) {
        const [hired, top] = [follow(order, pass), order.indexOf(1)];
        assert.ok(hired < 0 ? top < pass : top >= hired);
      }
    }
  });

  it("name every button by what it does", () => {
    const game = createGame(1);
    const label = () => words.act(game.state);
    assert.equal(label(), "Turn the first card");
    game.act();
    assert.equal(label(), "Next");
    turn(game, N - 1);
    assert.equal(label(), "Pass");
    game.act();
    assert.equal(label(), "Play again");
    assert.equal(words.act(play(1).state), "Play by hand");
    assert.deepEqual([words.offer(createGame(1).state), words.offer(play(1).state)], ["Play 1,000 games", "Play 1,000 more"]);
  });
});

describe("secretary problem: the page", () => {
  const page = read("page.html");

  it("asks in the question what the tickets answer", () => {
    assert.match(puzzle.question, /How often does the best plan hire the best of the 20\?$/);
    assert.equal(puzzle.guess.prompt, "How often does the plan hire the best?");
    assert.deepEqual(PASSES, [0, 2, 7, 14]);
  });

  it("states the game's rule on the board, and has the rule of every plan there", () => {
    const boards = [...page.matchAll(/<span( class="away")? data-board="(\w+)"><b>([^<]+)<\/b> ([^<]+)</g)];
    assert.deepEqual(boards.map(([, away, name]) => [name, Boolean(away)]), [
      ["hand", false], ["0", true], ["2", true], ["7", true], ["14", true],
    ]);
    assert.equal(boards[3][4], "pass over the first 7. Then hire the first who beats them all.");
    for (const [, , name, , text] of boards.slice(2)) assert.ok(text.startsWith(`pass over the first ${name}.`));
  });

  it("has an answer and a ticket for every other plan", () => {
    const others = PASSES.filter((pass) => pass !== BEST_PASS).map(String);
    assert.deepEqual(attributes(page, "data-rule"), others);
    const rules = page.slice(page.indexOf("<!-- rules -->"));
    assert.deepEqual(attributes(rules, "value"), PASSES.map(String));
    assert.match(rules, /value="7" checked/);
  });

  it("has a bar for every number to pass over, as high as its chance", () => {
    const { peak, bars } = staticParts();
    for (const svg of [peak, bars]) {
      assertWellFormed(svg);
      assert.deepEqual(attributes(svg, "data-bar"), upTo(N).map(String));
      const heights = [...svg.matchAll(/V([\d.]+)H/g)].map(([, y]) => (150 - y) / 300);
      heights.forEach((height, pass) => close(height, exact(N, pass), 2e-4));
      assert.match(svg, /data-bar="7" class="peak"/);
    }
    assert.deepEqual(peak.match(/\d+%(?=<)/g), ["38%"]);
    assert.deepEqual(bars.match(/\d+%(?=<)/g), ["5%", "25%", "38%", "26%"]);
  });

  it("shows a finished game and 1,000 bulbs to readers without JavaScript", () => {
    const { first, last, answers } = staticParts();
    assert.equal(first.panel, "");
    assert.equal(first.cards.match(/class="back"/g).length, N);
    assert.equal(last.cards.match(/of all/g).length, N);
    const { lemon, fog, ring } = countDots(last.panel);
    assert.equal(lemon + fog + ring, RUN);
    assert.deepEqual(answers, { main: { num: 38, den: 100 }, changed: { num: 1, den: 20 } });
  });

  it("ends the derivation with the formula tested here", () => {
    const math = read("math.html").trim();
    const end = math.slice(math.lastIndexOf("$$", math.length - 3));
    assert.match(end, /\\dfrac\{r - 1\}\{n\} \\displaystyle\\sum_\{k=r\}\^\{n\} \\frac\{1\}\{k - 1\} & \\text\{if \} r \\ge 2/);
    assert.match(end, /\\dfrac\{1\}\{n\} & \\text\{if \} r = 1/);
  });
});
