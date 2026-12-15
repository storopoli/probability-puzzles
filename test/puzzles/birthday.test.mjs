import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createGame, EVEN_ROOMS, HAND_ROOMS } from "../../site/puzzles/birthday/game.js";
import { exact, findMatches, pairCount, pairsOf, rounded } from "../../site/puzzles/birthday/sim.js";
import { words } from "../../site/puzzles/birthday/strings.en.js";
import { roomFigure, tally } from "../../site/puzzles/birthday/view.js";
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

  it("offers 1,000 rooms after three, and they bring the answer", () => {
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
    assert.equal(state.rooms, 1003);
    assert.equal(state.revealed, true);
    assert.ok(game.isFull() && state.isAutomatic, "the last room stays on show");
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
  /** How many cells, dots or lines the path of a class has. */
  const parts = (svg, name, width = "[^\"]*") => {
    const d = svg.match(new RegExp(`class="${name}"(?: stroke-width="${width}")? d="([^"]*)"`))?.[1] ?? "";
    return d.match(/M/g)?.length ?? 0;
  };
  const split = (state) => roomFigure(state).split("</svg>");

  it("has a cell for every day, and a month for every row", () => {
    for (const days of RULES) {
      const [calendar] = split(stateOf([], { n: EVEN_ROOMS[days], days }));
      assert.equal(parts(calendar, "cell"), days);
      const labels = [...calendar.matchAll(/<text[^>]*>([^<]+)</g)].map(([, text]) => text);
      assert.equal(labels.length, { 365: 12, 30: 30, 7: 7 }[days]);
      assert.equal(new Set(labels).size, labels.length);
      assert.equal(labels.at(-1), { 365: "Dec", 30: "30", 7: "Sun" }[days]);
    }
  });

  it("colours a day one person holds blue, and a shared day yellow in a frame", () => {
    const [calendar, circle] = split(stateOf([4, 8, 4, 100]));
    assert.equal(parts(calendar, "frame yellow"), 1);
    assert.equal(parts(calendar, "frame blue"), 1, "the last person, while there is room");
    assert.equal(parts(circle, "ring", "6.00"), 1, "an outline under the yellow line");
    assert.equal(parts(circle, "yellow", "3.00"), 1);
    const [week] = split(stateOf([0, 2, 0], { n: 4, days: 7 }));
    assert.match(week, /<g class="yellow"><text[^>]*>Mon</);
    assert.match(week, /<g class="blue"><text[^>]*>Wed</);
    assert.match(week, /<g class="gap"><text[^>]*>Tue</);
  });

  it("joins every pair, and marks those of the last person until the room is full", () => {
    const room = Array.from({ length: 22 }, (_, i) => i);
    const [, circle] = split(stateOf(room));
    assert.equal(parts(circle, "slot"), 231);
    assert.equal(parts(circle, "ring"), 21);
    const [calendar, full] = split(stateOf([...room, 22]));
    assert.equal(parts(full, "slot"), 253);
    assert.equal(parts(full, "ring"), 0);
    assert.equal(parts(calendar, "frame blue"), 0);
  });

  it("is well-formed and under the cap of 1,500 elements, however full", () => {
    for (const days of RULES) {
      for (const n of [2, 23, 80]) {
        const game = play(1, n, days);
        for (const state of [{ ...game.state, room: [] }, game.state]) {
          const markup = `<div>${roomFigure(state)}${tally(state)}</div>`;
          assertWellFormed(markup);
          assert.ok(countElements(markup) < 1500);
          assert.doesNotMatch(markup, /NaN|undefined|>-0</);
        }
      }
    }
  });

  it("stays inside its box", () => {
    for (const days of RULES) {
      const [calendar] = split(stateOf([], { days }));
      const [width, height] = attributes(calendar, "viewBox")[0].split(" ").slice(2).map(Number);
      const [, cells] = calendar.match(/class="cell" d="([^"]+)"/);
      for (const [, x, y, w, h] of cells.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)v([\d.]+)/g)) {
        assert.ok(Number(x) + Number(w) < width && Number(y) + Number(h) < height);
      }
    }
  });

  it("has a dot for every room, filled when there was a match", () => {
    const { state } = play(1);
    assert.deepEqual(countDots(tally(state)), { ring: 1000, yellow: 470, gap: 530 });
    assert.match(tally(state), /1 in 4[\s\S]*1 in 2[\s\S]*3 in 4/);
  });
});

describe("Birthday: the words", () => {
  const status = (room, changes) => words.status(stateOf(room, changes));

  it("say who came in and whether anybody matches", () => {
    assert.equal(status([]), "The room is empty. Add a person, or fill it.");
    assert.equal(status([72]), "Person 1 was born on 14 March. One person makes no pair.");
    assert.equal(status([0, 72]), "Person 2 was born on 14 March. No match in 1 pair.");
    assert.equal(status([0, 1, 72]), "Person 3 was born on 14 March. No match in 3 pairs.");
    assert.equal(status([9, 72, 72]), "People 2 and 3 were both born on 14 March: a match in 3 pairs.");
    assert.equal(status([72, 72, 364]), "Person 3 was born on 31 December. Matches so far: 1.");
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
    assert.deepEqual([0, 1, 2, 3, 10, 20, 21, 29].map((day) => born(day, 30)), [
      "the 1st", "the 2nd", "the 3rd", "the 4th", "the 11th", "the 21st", "the 22nd", "the 30th",
    ]);
    assert.deepEqual([0, 6].map((day) => born(day, 7)), ["a Monday", "a Sunday"]);
  });

  it("count the rooms", () => {
    const readout = (changes) => words.tally(stateOf([], changes));
    assert.equal(readout({}), "No full rooms yet.");
    assert.equal(readout({ rooms: 1003, matched: 512 }), "Of 1,003 rooms of 23 people, 512 had a shared birthday.");
    assert.equal(readout({ rooms: 1, matched: 0, n: 4, days: 7 }), "Of 1 room of 4 people, 0 had a shared weekday.");
    assert.equal(words.roomsToGo(1), "Fill one more room, then let the page fill 1,000.");
  });

  it("give the result for the room on show, and say that it is rounded", () => {
    const result = (n, days = 365) => words.result({ n, days });
    assert.equal(result(23), "23 people make 253 pairs, and the chance of a match is 50.7% when rounded, a little better than even.");
    assert.match(result(22), /47\.6% when rounded, a little worse than even\.$/);
    assert.match(result(2), /^2 people make 1 pair, and .* 0\.3% when rounded, worse than even\.$/);
    assert.match(result(80), /more than 99\.9%, all but certain\.$/);
    assert.match(result(8, 7), /28 pairs, and a match is certain\.$/);
  });
});
