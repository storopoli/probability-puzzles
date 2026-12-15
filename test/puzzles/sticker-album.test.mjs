import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createGame, STEPS, TICKETS } from "../../site/puzzles/sticker-album/game.js";
import { exact, waits } from "../../site/puzzles/sticker-album/sim.js";
import { staticParts } from "../../site/puzzles/sticker-album/static.mjs";
import { words } from "../../site/puzzles/sticker-album/strings.en.js";
import { album, packet, progress } from "../../site/puzzles/sticker-album/view.js";
import { assertWellFormed, attributes, countElements } from "../markup.mjs";

const RULES = [[980, 7], [980, 1], [50, 7], [50, 1]];
const close = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const harmonic = (n) => Array.from({ length: n }, (_, i) => 1 / (i + 1)).reduce((a, b) => a + b, 0);
const read = (path) => readFileSync(new URL(`../../site/puzzles/sticker-album/${path}`, import.meta.url), "utf8");

/**
 * The average by brute force. Every packet there could be is listed, and the
 * chance of each set of filled slots is followed packet by packet, until an
 * album that is not full is as good as impossible.
 */
function enumerate(n, size) {
  const sets = Array.from({ length: 2 ** n }, (_, set) => set);
  const packets = sets.filter((set) => set.toString(2).replaceAll("0", "").length === size);
  let odds = sets.map((set) => (set === 0 ? 1 : 0));
  let average = 0;
  for (let open = 1; open > 1e-13; ) {
    open = 1 - odds.at(-1);
    average += open; // the chance that one more packet is needed
    const next = sets.map(() => 0);
    for (const set of sets) for (const one of packets) next[set | one] += odds[set] / packets.length;
    odds = next;
  }
  return average;
}

/** Fill albums a thousand at a time, as the page does. */
function play(seed, n, size, batches = 1) {
  const game = createGame(seed, n, size);
  while (!game.isDone()) game.step();
  for (let i = 0; i < batches; i += 1) {
    game.queueAlbums();
    while (!game.isDone()) game.step();
  }
  return game;
}

const fill = (game) => {
  do game.openPacket();
  while (!game.isFull());
};

/** A state with chosen stickers, for the figure and the words. */
const stateOf = (stickers, changes) => ({
  n: 980, size: 7, packets: 1, packet: [], fresh: [], albums: [], average: 1042.4,
  album: new Set(stickers), reached: stickers.map(() => 1), ...changes,
});

describe("Sticker album: exact answers", () => {
  it("agree with every possible packet, for small albums", () => {
    for (let n = 1; n <= 6; n += 1) {
      for (let size = 1; size <= n; size += 1) close(exact(n, size), enumerate(n, size));
    }
  });

  it("are n times the harmonic number for single stickers", () => {
    for (const n of [1, 2, 50, 980]) close(exact(n, 1), n * harmonic(n), 1e-6);
    close(waits(980, 1)[970], 980 * harmonic(10), 1e-6);
  });

  it("are the known values for real albums", () => {
    const values = [[980, 7, "1042.4"], [980, 1, "7316.0"], [980, 5, "1460.6"], [670, 5, "947.0"], [50, 1, "225.0"], [50, 5, "43.6"]];
    for (const [n, size, value] of values) assert.equal(exact(n, size).toFixed(1), value);
    assert.equal(Math.round(exact(980, 7) * 7), 7297);
  });

  it("give the last 10 slots two packets in five, and the first half one in ten", () => {
    const wait = waits(980, 7);
    assert.equal((wait[0] - wait[490]).toFixed(1), "96.7");
    assert.equal(((100 * wait[970]) / wait[0]).toFixed(1), "39.3");
    close(wait[979], 140);
    assert.equal(wait[980], 0);
  });
});

describe("Sticker album: simulator against exact answers", () => {
  for (const [n, size] of RULES) {
    it(`agrees for ${n} slots and packets of ${size}`, () => {
      const { albums, average } = play(20261215, n, size, 3).state;
      const mean = albums.reduce((a, b) => a + b) / albums.length;
      const variance = albums.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (albums.length - 1);
      const error = Math.sqrt(variance / albums.length);
      assert.equal(albums.length, 3001);
      assert.ok(Math.abs(mean - average) <= 4 * error, `${mean} is not ${average}, give or take ${error}`);
      // Enough albums to tell the answer from the next ticket down.
      assert.ok(4 * error < (average - TICKETS[`${n}/${size}`][1]) / 2, "too few albums to tell");
    });
  }

  it("varies by about 180 packets from one album to the next, as the page says", () => {
    const { albums, average } = play(7, 980, 7, 3).state;
    const spread = Math.sqrt(albums.reduce((sum, x) => sum + (x - average) ** 2, 0) / albums.length);
    assert.ok(spread > 165 && spread < 195, `${spread}`);
    for (const isFar of [(x) => x > average + 200, (x) => x < average - 200]) {
      assert.ok(albums.filter(isFar).length > 0.08 * albums.length, "200 more or fewer is nothing special");
    }
  });

  it("golden run: seed 1 always opens these packets", () => {
    const game = createGame(1);
    game.openPacket();
    assert.deepEqual(game.state.packet, [83, 24, 620, 603, 59, 696, 715]);
    fill(game);
    const { albums, half, tail } = game.state;
    assert.deepEqual([albums, half, tail], [[1089], 96, 389]);
    const { state } = play(1, 980, 7);
    assert.equal(state.albums.reduce((a, b) => a + b), 1049810);
  });
});

describe("Sticker album: the game", () => {
  it("opens packets of different stickers, and keeps track of the new ones", () => {
    const game = createGame(1, 50);
    const { state } = game;
    const seen = new Set();
    while (!game.isFull()) {
      game.openPacket();
      assert.equal(new Set(state.packet).size, 7);
      assert.ok(state.packet.every((i) => Number.isInteger(i) && i >= 0 && i < 50));
      assert.deepEqual(state.fresh, state.packet.filter((i) => !seen.has(i)));
      for (const i of state.packet) seen.add(i);
      assert.deepEqual([state.album.size, state.reached.length], [seen.size, seen.size]);
    }
    assert.deepEqual(state.albums, [state.packets]);
    assert.equal(state.reached.at(-1), state.packets);
    game.openPacket();
    assert.deepEqual([state.packets, state.album.size], [1, 7], "the first of the next album");
    assert.equal(state.albums.length, 1);
  });

  it("offers the run after one packet, and the answer with the first full album", () => {
    const game = createGame(1);
    const { state } = game;
    assert.deepEqual([state.unlocked, state.revealed], [false, false]);
    game.openPacket();
    assert.deepEqual([state.unlocked, state.revealed], [true, false]);
    while (!game.isDone()) {
      assert.equal(state.revealed, false);
      game.step();
    }
    assert.equal(state.revealed, true);
    assert.equal(state.albums.length, 1);
    game.queueAlbums();
    while (!game.isDone()) game.step();
    assert.equal(state.albums.length, 1001);
    assert.ok(game.isFull(), "the last album stays on show");
  });

  it("opens the same packets whoever opens them, and at any pace", () => {
    for (const [n, size] of RULES) {
      const byHand = createGame(5, n, size);
      fill(byHand);
      const game = createGame(5, n, size);
      game.openPacket();
      let steps = 0;
      for (; !game.isDone(); steps += 1) game.step();
      assert.deepEqual(game.state.albums, byHand.state.albums);
      assert.deepEqual(game.state.reached, byHand.state.reached);
      const share = byHand.state.packets / game.state.average;
      assert.ok(Math.abs(steps / STEPS - share) < 0.05, "an average album takes the same time under every rule");
    }
  });

  it("finishes an album begun by hand in the middle of the 1,000", () => {
    const game = createGame(3, 50);
    fill(game);
    game.queueAlbums();
    game.step();
    game.openPacket();
    while (!game.isDone()) game.step();
    assert.equal(game.state.albums.length, 1001);
  });

  it("closes the answer for a new rule, and keeps it open for a new seed", () => {
    const game = createGame(1);
    const { state } = game;
    game.reveal();
    assert.equal(state.unlocked, true);
    game.openPacket();
    game.restart({ seed: 2 });
    assert.deepEqual([state.seed, state.packets, state.album.size, state.revealed], [2, 0, 0, true]);
    game.restart({ n: 50 });
    assert.deepEqual([state.rule, state.revealed], ["50/7", false]);
    game.reveal();
    game.restart({ size: 1 });
    assert.deepEqual([state.rule, state.revealed], ["50/1", false]);
    close(state.average, 50 * harmonic(50));
    game.restart();
    assert.deepEqual([state.rule, state.seed], ["50/1", 2]);
  });

  it("keeps a guess for the rules it was made for", () => {
    const game = createGame(1);
    game.guess("140");
    game.restart({ n: 50 });
    assert.equal(game.currentGuess(), undefined);
    game.restart({ n: 980 });
    assert.equal(game.currentGuess(), "140");
  });

  it("has tickets for every rule: no duplicates at all, and one near the answer", () => {
    assert.deepEqual(Object.keys(TICKETS), RULES.map((rule) => rule.join("/")));
    for (const [n, size] of RULES) {
      const tickets = TICKETS[`${n}/${size}`];
      assert.equal(tickets[0], Math.ceil(n / size));
      const nearest = tickets.toSorted((a, b) => Math.abs(a - exact(n, size)) - Math.abs(b - exact(n, size)))[0];
      assert.equal(nearest, tickets[2]);
      assert.ok(Math.abs(nearest / exact(n, size) - 1) < 0.12);
    }
    const { guess, params } = JSON.parse(read("puzzle.json"));
    assert.deepEqual(guess.options.map(({ num }) => num), TICKETS["980/7"]);
    assert.deepEqual([params.n.values, params.size.values], [["980", "50"], ["7", "1"]]);
  });
});

describe("Sticker album: the figure", () => {
  /** How many cells the layer of a class has. */
  const cells = (svg, name) =>
    svg.match(new RegExp(`<path class="${name}" d="([^"]*)"`))?.[1].match(/M/g).length ?? 0;
  const upTo = (n) => Array.from({ length: n }, (_, i) => i);
  const COLOURS = ["teal", "lemon", "tangerine", "violet"];
  const coloured = (svg) => COLOURS.reduce((sum, name) => sum + cells(svg, name), 0);

  it("has a slot for every sticker, empty at first and full at the end", () => {
    const empty = album(stateOf([]));
    assert.deepEqual([cells(empty, "slot"), coloured(empty)], [980, 0]);
    const full = album(stateOf(upTo(980), { fresh: [4] }));
    assert.deepEqual([cells(full, "slot"), coloured(full), cells(full, "cloth new")], [0, 980, 0]);
    assert.equal(cells(full, "violet"), 12 * 20, "a colour for each page of 20");
  });

  it("shows the stickers of the last packet in white", () => {
    const svg = album(stateOf([0, 1, 2, 500], { fresh: [2, 500] }));
    assert.deepEqual([cells(svg, "slot"), coloured(svg), cells(svg, "cloth new")], [976, 2, 2]);
  });

  it("has pictures and numbers in the album of 50", () => {
    const svg = album(stateOf([0, 7, 49], { n: 50, fresh: [49] }));
    assert.equal(cells(svg, "slot"), 47);
    assert.equal(svg.match(/<use href="#sticker"/g).length, 3);
    assert.equal(svg.match(/ fresh"/g).length, 1);
    const numbers = [...svg.matchAll(/<text[^>]*>(\d+)</g)].map(([, text]) => Number(text));
    assert.deepEqual(numbers.sort((a, b) => a - b), upTo(50).map((i) => i + 1));
  });

  it("keeps every slot inside the album, and apart from the others", () => {
    for (const n of [980, 50]) {
      const [, d] = album(stateOf([], { n })).match(/class="slot" d="([^"]+)"/);
      const boxes = [...d.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)q([\d.]+)[^v]+v([\d.]+)/g)].map((match) => {
        const [x, y, across, r, down] = match.slice(1).map(Number);
        return [x - r, y, x + across + r, y + down + 2 * r];
      });
      assert.equal(boxes.length, n);
      for (const [left, top, right, bottom] of boxes) assert.ok(left >= 8 && top >= 8 && right <= 352 && bottom <= 292);
      boxes.forEach(([left, top], i) => {
        for (const [l, t, r, b] of boxes.slice(0, i)) {
          assert.ok(left >= r || top >= b || l > left || t > top, `slot ${i} covers another`);
        }
      });
    }
  });

  it("shows a closed packet, then its stickers, the new ones with a star", () => {
    assert.match(packet(stateOf([])), /<use href="#pack"\/>/);
    const svg = packet(stateOf([], { packet: [3, 979, 40, 5, 6, 7, 8], fresh: [979] }));
    assert.equal(svg.match(/#sticker"/g).length, 7);
    assert.equal(svg.match(/ again"/g).length, 6);
    assert.match(svg, / new"><use href="#sticker"\/><text y="20">980<\/text><use href="#star"\/>/);
    const xs = (state) => [...packet(state).matchAll(/translate\((\d+)/g)].map(([, x]) => Number(x));
    assert.deepEqual(xs(stateOf([], { packet: [1, 2, 3, 4, 5, 6, 7] })), [30, 80, 130, 180, 230, 280, 330]);
    assert.deepEqual(xs(stateOf([], { packet: [9] })), [180]);
  });

  it("uses only the pictures that the page has", () => {
    const ids = attributes(read("page.html"), "id");
    for (const id of ["sticker", "star", "pack"]) assert.ok(ids.includes(id), id);
  });

  it("has no curve before the first packet", () => {
    assert.equal(progress(stateOf([], { packets: 0 })), "");
    assert.match(progress(stateOf(upTo(7))), /<b>1<\/b> packet<.*<b>7<\/b> filled<.*<b>0<\/b> duplicates</);
  });

  it("draws a curve that only climbs, and ends where the album is", () => {
    const game = createGame(1);
    const points = () =>
      [...progress(game.state).match(/class="line" d="M([^"]+)"/)[1].matchAll(/([\d.]+) ([\d.]+)/g)].map((match) =>
        match.slice(1).map(Number),
      );
    while (!game.isDone()) {
      for (let i = 0; i < 100 && !game.isDone(); i += 1) game.step();
      const line = points();
      assert.deepEqual(line[0], [40, 150]);
      line.slice(1).forEach(([x, y], i) => assert.ok(x >= line[i][0] && y <= line[i][1]));
    }
    assert.equal(points().at(-1)[1], 30, "full");
  });

  it("marks the last 10 slots in yellow, from the packet that left 10", () => {
    const band = (state) => progress(state).match(/class="lemon" d="M([\d.]+) 30H([\d.]+)/)?.slice(1).map(Number);
    assert.equal(band(stateOf(upTo(969))), undefined);
    const { state } = play(1, 980, 7, 0);
    const [from, to] = band(state);
    close((to - from) / (to - 40), state.tail / state.packets, 0.002);
  });

  it("stands a bar for the albums once there are two, and fits the longest in", () => {
    const bars = (state) => progress(state).match(/class="bars" d="([^"]+)"/)?.[1];
    assert.equal(bars(play(1, 50, 7, 0).state), undefined);
    for (const [n, size] of RULES) {
      const d = bars(play(1, n, size).state);
      for (const [, x, height] of d.matchAll(/M([\d.]+) 26v-([\d.]+)/g)) {
        assert.ok(x >= 40 && x <= 362 && height <= 25, `${x} ${height}`);
      }
    }
  });

  it("is well-formed and under the cap of 1,500 elements, however full", () => {
    for (const [n, size] of RULES) {
      const game = createGame(1, n, size);
      const look = () => {
        const markup = `<div>${packet(game.state)}${album(game.state)}${progress(game.state)}</div>`;
        assertWellFormed(markup);
        assert.ok(countElements(markup) < 400, `${countElements(markup)}`);
        assert.doesNotMatch(markup, /NaN|undefined|Infinity/);
      };
      look();
      game.openPacket();
      look();
      for (let i = 0; i < STEPS / 2 && !game.isDone(); i += 1) game.step();
      look();
      while (!game.isDone()) game.step();
      look();
      game.queueAlbums();
      while (!game.isDone()) game.step();
      look();
    }
  });
});

describe("Sticker album: the words", () => {
  const status = (filled, fresh, changes) =>
    words.status(stateOf(Array.from({ length: filled }, (_, i) => i), { packets: 12, fresh: Array(fresh).fill(0), ...changes }));

  it("say what was in the packet", () => {
    assert.equal(status(0, 0, { packets: 0 }), "An empty album with 980 slots. Open a packet.");
    assert.equal(status(80, 7), "Packet 12: 7 new stickers.");
    assert.equal(status(80, 6), "Packet 12: 6 new stickers and 1 duplicate.");
    assert.equal(status(900, 0, { packets: 1234 }), "Packet 1,234: 7 duplicates.");
    assert.equal(status(80, 1, { size: 1 }), "Packet 12: 1 new sticker.");
  });

  it("count down the last 10 slots, and say when the album is full", () => {
    assert.equal(status(969, 0), "Packet 12: 7 duplicates.");
    assert.equal(status(970, 0), "Packet 12: 7 duplicates. 10 slots to go.");
    assert.equal(status(979, 1), "Packet 12: 1 new sticker and 6 duplicates. 1 slot to go.");
    assert.equal(status(980, 1, { packets: 1089 }), "The album is full after 1,089 packets.");
  });

  it("say where the packets of one album went, and how far many are apart", () => {
    assert.equal(
      words.tally({ albums: [1089], half: 96, tail: 389 }),
      "Half the album took 96 packets. The last 10 slots took 389, the yellow stretch.",
    );
    assert.match(words.tally({ albums: [900, 696, 2031] }), /^3 albums .* took 696 packets, the unluckiest 2,031 packets\.$/);
  });

  it("call the answer an average wherever it is given", () => {
    const { answers, results } = staticParts();
    assert.deepEqual(answers.main, { num: 1042, unit: "packets on average" });
    assert.deepEqual(answers.changed, { num: 31, unit: "packets on average" });
    for (const text of Object.values(results)) assert.match(text, /^On average/);
    assert.equal(
      results.main,
      "On average the first half of the album takes 97 packets. The last 10 slots take 409, or 39% of all you buy.",
    );
  });

  it("have an answer on the page for every changed rule", () => {
    assert.deepEqual(attributes(read("page.html"), "data-rule").sort(), ["50/1", "50/7", "980/1"]);
  });
});
