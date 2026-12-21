import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createGame, EVEN_ROOMS, HAND_ROOMS } from "../../site/puzzles/birthday/game.js";
import { exact, findMatches, pairCount, pairsOf, rounded } from "../../site/puzzles/birthday/sim.js";
import { words } from "../../site/puzzles/birthday/strings.en.js";
import { calendar, circleOfPeople, tally } from "../../site/puzzles/birthday/view.js";
import { assertWellFormed, attributes, countDots, countElements } from "../markup.mjs";
import { agrees, tellsApart } from "../tolerance.mjs";

const RULES = [365, 30, 7];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} is not ${b}`);

/** The chance by brute force: every one of the days^n rooms, looked at. */
function enumerate(n, days) {
  let matched = 0;
  for (let code = 0; code < days ** n; code += 1) {
    const room = Array.from({ length: n }, (_, i) => Math.floor(code / days ** i) % days);
    if (room.some((day, i) => room.indexOf(day) !== i)) matched += 1;
  }
  return matched / days ** n;
}

/** Fill rooms a thousand at a time, as the page does. */
function play(seed, n, days, batches = 1) {
  const game = createGame(seed, n, days);
  for (let i = 0; i < batches; i += 1) {
    game.queueRooms();
    while (game.state.queued) game.fillNext();
  }
  return game;
}

/** A state with a room of chosen days, for the figure and the words. */
const stateOf = (room, changes) => ({ room, n: 23, days: 365, rooms: 0, matched: 0, ...changes });

describe("Birthday: exact answers", () => {
  it("agree with every possible room, for 7 days and for a few others", () => {
    for (const days of [2, 5, 7]) {
      for (let n = 1; n <= 5; n += 1) close(exact(n, days), enumerate(n, days));
    }
    close(exact(3, 30), enumerate(3, 30));
    close(exact(2, 365), 1 / 365);
  });

  it("are the known values around 23 people", () => {
    assert.equal(exact(23, 365).toFixed(6), "0.507297");
    assert.equal(exact(22, 365).toFixed(4), "0.4757");
    assert.equal(pairCount(23), 253);
  });

  it("are certain only when there are more people than days", () => {
    assert.equal(exact(8, 7), 1);
    assert.ok(exact(7, 7) < 1 && exact(30, 30) < 1 && exact(80, 365) < 1);
    assert.deepEqual(rounded(exact(23, 365)), { num: 507, den: 1000 });
    assert.deepEqual(rounded(exact(8, 7)), { num: 1, den: 1 });
    assert.deepEqual(rounded(exact(80, 365)), { num: 999, den: 1000 });
  });

  it("make each rule start with the first room that is better than even", () => {
    for (const days of RULES) {
      assert.ok(exact(EVEN_ROOMS[days], days) > 0.5);
      assert.ok(exact(EVEN_ROOMS[days] - 1, days) < 0.5);
    }
  });
});

describe("Birthday: pairs", () => {
  it("are listed once each, those of the last person at the end", () => {
    assert.deepEqual(pairsOf(3), [[0, 1], [0, 2], [1, 2]]);
    for (const n of [0, 1, 2, 23, 80]) assert.equal(pairsOf(n).length, pairCount(n));
    assert.ok(Object.is(pairCount(0), 0), "and not -0, which is shown with its sign");
  });

  it("match when the days are the same", () => {
    assert.deepEqual(findMatches([5, 9, 5, 9, 5]), [[0, 2], [1, 3], [0, 4], [2, 4]]);
    assert.deepEqual(findMatches([1, 2, 3]), []);
  });
});

describe("Birthday: simulator against exact answers", () => {
  // The nearest wrong answer is that of a room with one person fewer.
  for (const days of RULES) {
    const n = EVEN_ROOMS[days];
    it(`agrees for ${n} people and ${days} days`, () => {
      const { rooms, matched } = play(20261215, n, days, 20).state;
      const p = exact(n, days);
      assert.equal(rooms, 20000);
      assert.ok(tellsApart(p, exact(n - 1, days), rooms), "too few rooms to tell");
      assert.ok(agrees(matched / rooms, p, rooms), `${matched} of ${rooms}`);
    });
  }

  it("golden run: seed 1 always fills these rooms", () => {
    const game = createGame(1);
    for (let i = 0; i < 23; i += 1) game.addPerson();
    assert.deepEqual(game.state.room.slice(0, 8), [91, 84, 207, 243, 233, 331, 171, 226]);
    const { rooms, matched, room } = play(1).state;
    assert.deepEqual([rooms, matched], [1000, 470]);
    assert.deepEqual(findMatches(room), [[7, 14]]);
  });
});

describe("Birthday: the game", () => {
  const fill = (game) => {
    do game.addPerson();
    while (!game.isFull());
  };

  it("fills a room one person at a time, and then begins the next", () => {
    const game = createGame(1, 3);
    game.addPerson();
    game.addPerson();
    assert.equal(game.isFull(), false);
    assert.equal(game.state.rooms, 0);
    game.addPerson();
    assert.equal(game.isFull(), true);
    assert.equal(game.state.rooms, 1);
    game.addPerson();
    assert.equal(game.state.room.length, 1);
  });

  it("offers 1,000 rooms after the first, and they bring the answer", () => {
    const game = createGame(1);
    const { state } = game;
    for (let i = 0; i < HAND_ROOMS; i += 1) {
      assert.equal(state.unlocked, false);
      fill(game);
    }
    assert.equal(state.unlocked, true);
    game.queueRooms();
    while (state.queued) {
      assert.equal(state.revealed, false);
      game.fillNext();
    }
    assert.equal(state.rooms, 1000 + HAND_ROOMS);
    assert.equal(state.revealed, true);
    assert.ok(game.isFull() && state.isAutomatic, "the last room stays on show");
  });

  it("lets the room change its size once one is full, and from then on", () => {
    const game = createGame(1, 23);
    game.addPerson();
    assert.equal(game.state.canResize, false);
    fill(game);
    assert.equal(game.state.canResize, true);
    game.restart({ n: 40 });
    assert.equal(game.state.canResize, true);
  });

  it("shows the size from the start when it is not the 23 of the question", () => {
    assert.equal(createGame(1).state.canResize, false);
    assert.equal(createGame(1, 40).state.canResize, true);
    assert.equal(createGame(1, 23, 30).state.canResize, true);
    const game = createGame(1);
    game.reveal();
    assert.equal(game.state.canResize, true);
  });

  it("fills the same rooms whoever fills them, and finishes one half full", () => {
    const byHand = createGame(5);
    for (let i = 0; i < 1000; i += 1) fill(byHand);
    const game = createGame(5);
    for (let i = 0; i < 10; i += 1) game.addPerson();
    game.queueRooms();
    while (game.state.queued) game.fillNext();
    assert.equal(game.state.matched, byHand.state.matched);
    assert.deepEqual(game.state.room, byHand.state.room);
  });

  it("closes the answer for a new rule, and keeps it open for a new room or seed", () => {
    const game = createGame(1);
    const { state } = game;
    game.reveal();
    assert.equal(state.unlocked, true);
    fill(game);
    game.restart({ n: 40 });
    assert.deepEqual([state.n, state.rooms, state.room.length, state.revealed], [40, 0, 0, true]);
    game.restart({ seed: 2 });
    assert.deepEqual([state.n, state.seed, state.revealed], [40, 2, true]);
    game.restart({ days: 30 });
    assert.deepEqual([state.n, state.days, state.revealed], [7, 30, false]);
    game.restart();
    assert.deepEqual([state.n, state.days, state.seed], [7, 30, 2]);
    game.restart({ days: 365 });
    assert.deepEqual([state.n, state.revealed], [23, true], "or the rules would close under the finger that changed them");
  });

  it("keeps a guess for the room it was made for", () => {
    const game = createGame(1);
    game.guess("1-16");
    game.restart({ days: 7 });
    assert.equal(game.currentGuess(), undefined);
    game.restart({ days: 365 });
    assert.equal(game.currentGuess(), "1-16");
    game.restart({ n: 30 });
    assert.equal(game.currentGuess(), undefined);
  });
});

describe("Birthday: the figure", () => {
  /** How many cells, dots or lines the paths of a class have, one by one. */
  const parts = (svg, name) =>
    [...svg.matchAll(new RegExp(`<path class="${name}"[^>]* d="([^"]*)"`, "g"))].map(
      ([, d]) => d.match(/M/g).length,
    );
  const upTo = (n) => Array.from({ length: n }, (_, i) => i);

  it("has a cell for every day, and a month for every row", () => {
    for (const days of RULES) {
      const svg = calendar(stateOf([], { n: EVEN_ROOMS[days], days }));
      assert.deepEqual(parts(svg, "gap"), [days]);
      const labels = [...svg.matchAll(/<text[^>]*>([^<]+)</g)].map(([, text]) => text);
      assert.equal(labels.length, { 365: 12 + 7, 30: 30, 7: 7 }[days]);
      assert.equal(new Set(labels).size, labels.length);
      assert.equal(labels.at(-1), { 365: "30", 30: "30", 7: "Sun" }[days]);
    }
  });

  it("writes the days of the month over the columns of a year, each over its own", () => {
    const svg = calendar(stateOf([]));
    const heads = [...svg.matchAll(/<g class="day"><text x="([\d.]+)" y="([\d.]+)"[^>]*>(\d+)</g)].map(
      ([, x, y, text]) => [Number(x), Number(y), Number(text)],
    );
    assert.deepEqual(heads.map(([, , day]) => day), [1, 5, 10, 15, 20, 25, 30]);
    const cells = svg.match(/class="gap" d="([^"]+)"/)[1].split("M").slice(1);
    const firstRow = cells.slice(0, 31).map((cell) => cell.match(/^([\d.]+) ([\d.]+)h([\d.]+)/).slice(1).map(Number));
    for (const [x, y, day] of heads) {
      const [left, top, across] = firstRow[day - 1];
      assert.ok(Math.abs(x - (left + across / 2)) < 0.11, `day ${day} is over its column`);
      assert.ok(y < top, `day ${day} is above the first row`);
    }
    for (const days of [30, 7]) assert.doesNotMatch(calendar(stateOf([], { days })), /class="day"/);
  });

  it("puts a day in the row of its month", () => {
    const top = (day) => Number(calendar(stateOf([day])).match(/"pink new" d="M[\d.]+ ([\d.]+)/)[1]);
    // 31 January, 1 February, 28 February, 1 March, 31 December
    const rows = [30, 31, 58, 59, 364].map((day) => Math.round((top(day) - top(0)) / 16));
    assert.deepEqual(rows, [0, 1, 1, 2, 11]);
  });

  it("is an empty calendar until somebody comes in", () => {
    const svg = calendar(stateOf([]));
    for (const name of ["pink", "pink new", "frame lemon", "frame lemon pop"]) {
      assert.deepEqual(parts(svg, name), [], name);
    }
  });

  it("colours a day one person holds pink, and a shared day lemon in a frame", () => {
    const svg = calendar(stateOf([4, 8, 4, 100]));
    assert.deepEqual(parts(svg, "pink"), [3]);
    assert.deepEqual(parts(svg, "pink new"), [1], "the last person");
    assert.deepEqual(parts(svg, "frame lemon"), [1]);
    const week = calendar(stateOf([0, 2, 0], { n: 4, days: 7 }));
    assert.match(week, /<g class="lemon"><text[^>]*>Mon</);
    assert.match(week, /<g class="pink"><text[^>]*>Wed</);
    assert.match(week, /<g class="gap"><text[^>]*>Tue</);
  });

  it("lets a match jump out when it happens and when the room is full, not in between", () => {
    const jumps = (room, n = 23) => parts(calendar(stateOf(room, { n })), "frame lemon pop").length;
    assert.equal(jumps([4, 8, 4]), 1);
    assert.equal(jumps([4, 8, 4, 100]), 0);
    assert.equal(jumps([4, 8, 4, 100], 4), 1);
    assert.equal(jumps([4, 8, 5, 100], 4), 0);
  });

  it("has no circle of people before the first pair", () => {
    assert.equal(circleOfPeople(stateOf([])), "");
    assert.equal(circleOfPeople(stateOf([5])), "");
    const first = circleOfPeople(stateOf([5, 9]));
    assert.deepEqual(parts(first, "pink"), [2]);
    assert.deepEqual(parts(first, "slot"), [1, 21], "a line, and the places left");
    assert.match(first, /<b>2<\/b> people<.*<b>1<\/b> pair</);
  });

  it("keeps the circle between rooms once the room can change its size", () => {
    const empty = circleOfPeople(stateOf([], { n: 40, canResize: true }));
    assert.deepEqual(parts(empty, "slot"), [40]);
    assert.match(empty, /<b>0<\/b> people<.*<b>0<\/b> pairs</);
    assert.match(circleOfPeople(stateOf([5], { canResize: true })), /<b>1<\/b> person</);
  });

  it("joins every pair, and marks those of the last person until the room is full", () => {
    const circle = circleOfPeople(stateOf(upTo(22)));
    assert.deepEqual(parts(circle, "pair"), [231]);
    assert.deepEqual(parts(circle, "slot"), [21, 1]);
    const full = circleOfPeople(stateOf(upTo(23)));
    assert.deepEqual(parts(full, "pair"), [253]);
    assert.deepEqual(parts(full, "slot"), []);
  });

  it("joins two who match in lemon, with a rim", () => {
    const circle = circleOfPeople(stateOf([4, 8, 4, 100]));
    assert.deepEqual(parts(circle, "lemon rim"), [1, 2], "the line, then the two");
    assert.deepEqual(parts(circle, "pink rim"), [4], "everybody");
    assert.deepEqual(parts(circle, "lemon"), [1, 2], "the line, then the two");
  });

  it("gives everybody a face and a hat, where their dot is", () => {
    const page = readFileSync(new URL("../../site/puzzles/birthday/page.html", import.meta.url), "utf8");
    assert.match(page, /<g id="guest">/);
    for (const n of [2, 23, 80]) {
      const circle = circleOfPeople(stateOf(upTo(n), { n }));
      const guests = [...circle.matchAll(/<use href="#guest" transform="translate\(([\d.]+ [\d.]+)\)scale\([\d.]+\)"/g)];
      const dots = circle.match(/class="pink" [^>]*d="([^"]+)"/)[1].match(/[\d.]+ [\d.]+(?=h)/g);
      assert.equal(guests.length, n);
      assert.deepEqual(guests.map(([, at]) => at), dots);
    }
  });

  it("has no row of dots before the first room is full", () => {
    assert.equal(tally(stateOf([])), "");
    assert.equal(tally(stateOf([1, 2, 3])), "");
    assert.deepEqual(countDots(tally(stateOf([], { rooms: 1, matched: 1 }))), { slot: 9, lemon: 1 });
  });

  it("is well-formed and under the cap of 1,500 elements, however full", () => {
    for (const days of RULES) {
      for (const n of [2, 23, 80]) {
        const game = play(1, n, days);
        for (const state of [{ ...game.state, room: [] }, game.state]) {
          const markup = `<div>${calendar(state)}${circleOfPeople(state)}${tally(state)}</div>`;
          assertWellFormed(markup);
          assert.ok(countElements(markup) < 1500);
          assert.doesNotMatch(markup, /NaN|undefined|>-0</);
        }
      }
    }
  });

  it("stays inside its box, with room for the outline of a match", () => {
    for (const days of RULES) {
      const svg = calendar(stateOf([], { days }));
      const [width, height] = attributes(svg, "viewBox")[0].split(" ").slice(2).map(Number);
      const [, cells] = svg.match(/class="gap" d="([^"]+)"/);
      const each = /M([\d.]+) ([\d.]+)h([\d.]+)q([\d.]+)[^v]+v([\d.]+)/g;
      const found = [...cells.matchAll(each)].map((match) => match.slice(1).map(Number));
      assert.equal(found.length, days);
      for (const [x, y, across, r, down] of found) {
        assert.ok(x - r >= 1.25 && y >= 1.25, `${days} days: ${x - r}, ${y}`);
        assert.ok(x + across + r <= width - 1.25, `${days} days: ${x + across + r}`);
        assert.ok(y + down + 2 * r <= height - 1.25, `${days} days: ${y + down + 2 * r}`);
      }
    }
  });

  it("has a dot for every room, filled when there was a match", () => {
    const { state } = play(1);
    assert.deepEqual(countDots(tally(state)), { lemon: 470, ring: 530, gap: 530 });
    assert.match(tally(state), /1 in 4[\s\S]*1 in 2[\s\S]*3 in 4/);
  });
});

describe("Birthday: the words", () => {
  const status = (room, changes) => words.status(stateOf(room, changes));

  it("say who came in, and whether they bring a match", () => {
    assert.equal(status([]), "An empty room. Let people in.");
    assert.equal(status([72]), "Person 1 was born on 14 March.");
    assert.equal(status([0, 72]), "Person 2 was born on 14 March.");
    assert.equal(status([9, 72, 72]), "A match! People 2 and 3 were both born on 14 March.");
    assert.equal(status([72, 72, 364]), "Person 3 was born on 31 December.");
  });

  it("say how a full room ended", () => {
    assert.equal(status([0, 1, 2], { n: 3 }), "The room is full. No match in 3 pairs.");
    assert.equal(
      status([0, 1, 0], { n: 3, isAutomatic: true }),
      "Here is the last room. People 1 and 3 were both born on 1 January.",
    );
  });

  it("name the days of the other rules", () => {
    const born = (day, days) => status([day], { days }).match(/born on ([^.]+)/)[1];
    assert.deepEqual([0, 29].map((day) => born(day, 30)), ["day 1", "day 30"]);
    assert.deepEqual([0, 6].map((day) => born(day, 7)), ["a Monday", "a Sunday"]);
  });

  it("count the rooms", () => {
    const readout = (changes) => words.tally(stateOf([], changes));
    assert.equal(readout({ rooms: 1003, matched: 512 }), "1,003 rooms filled, 512 with a match.");
    assert.equal(readout({ rooms: 1, matched: 0 }), "1 room filled, 0 with a match.");
  });

  it("give the result for the room on show, and say that it is rounded", () => {
    const result = (n, days = 365) => words.result({ n, days });
    assert.equal(result(23), "23 people make 253 pairs. The chance of a match is about 50.7%.");
    assert.match(result(22), /about 47\.6%\.$/);
    assert.match(result(2), /^2 people make 1 pair\. .* about 0\.3%\.$/);
    assert.match(result(80), /more than 99\.9%\.$/);
    assert.match(result(8, 7), /28 pairs\. A match is certain\.$/);
  });
});
