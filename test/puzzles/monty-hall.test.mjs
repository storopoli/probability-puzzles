import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createRng } from "../../site/lib/rng.js";
import { createGame, HAND_ROUNDS } from "../../site/puzzles/monty-hall/game.js";
import { dealRound, exact, finishRound } from "../../site/puzzles/monty-hall/sim.js";
import { words } from "../../site/puzzles/monty-hall/strings.en.js";
import { doorSvg, tallies } from "../../site/puzzles/monty-hall/view.js";
import { assertWellFormed, countDots, countElements } from "../markup.mjs";
import { agrees, tellsApart } from "../tolerance.mjs";

const FOLDER = new URL("../../site/puzzles/monty-hall/", import.meta.url);
const value = ({ num, den }) => num / den;

/**
 * The answers by brute force, written apart from the simulator: every car,
 * every pick, and every set of doors the host may open, with its weight.
 */
function enumerate(host, doors) {
  const total = { stay: 0, switch: 0, void: 0 };
  for (let car = 0; car < doors; car += 1) {
    for (let pick = 0; pick < doors; pick += 1) {
      let closable = [];
      for (let door = 0; door < doors; door += 1) if (door !== pick) closable.push(door);
      if (host === "knows" && car !== pick) closable = [car];
      for (const closed of closable) {
        const weight = 1 / doors / doors / closable.length;
        if (car === pick) total.stay += weight;
        else if (car === closed) total.switch += weight;
        else total.void += weight;
      }
    }
  }
  const valid = 1 - total.void;
  return { stay: total.stay / valid, switch: total.switch / valid, void: total.void };
}

const HOSTS = ["knows", "guesses"];

// Rounds won, played and void in the first 1,000 rounds of seed 1. A change
// here means that every shared link now shows another run.
const GOLDEN = {
  knowsSwitch: [665, 1000, 0],
  knowsStay: [335, 1000, 0],
  guessesSwitch: [327, 662, 338],
  guessesStay: [335, 662, 338],
};

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} is not ${b}`);

describe("Monty Hall: exact answers", () => {
  it("agree with brute force, for 3 to 10 doors and both hosts", () => {
    for (const host of HOSTS) {
      for (let doors = 3; doors <= 10; doors += 1) {
        const expected = enumerate(host, doors);
        close(value(exact(host, doors).switch), expected.switch);
        close(value(exact(host, doors).void), expected.void);
        close(1 - value(exact(host, doors).switch), expected.stay);
      }
    }
  });

  it("are 2 in 3 with a host who knows, and 1 in 2 with one who guesses", () => {
    assert.deepEqual(exact("knows").switch, { num: 2, den: 3 });
    assert.deepEqual(exact("guesses").switch, { num: 1, den: 2 });
    assert.deepEqual(exact("guesses").void, { num: 1, den: 3 });
  });
});

describe("Monty Hall: one round", () => {
  // Every triple of draws, fed to the simulator in place of a generator.
  const allRounds = (host, doors) => {
    const rounds = [];
    for (let car = 0; car < doors; car += 1) {
      for (let pick = 0; pick < doors; pick += 1) {
        for (let spare = 0; spare < doors - 1; spare += 1) {
          const draws = [car, pick, spare];
          rounds.push(dealRound({ int: () => draws.shift() }, { host, doors }));
        }
      }
    }
    return rounds;
  };

  it("gives exactly the exact answers over every possible deal", () => {
    for (const host of HOSTS) {
      for (const doors of [3, 4, 7]) {
        const rounds = allRounds(host, doors);
        const valid = rounds.filter(({ outcome }) => outcome !== "void");
        const won = valid.filter((round) => finishRound(round, "switch").outcome === "won");
        close(won.length / valid.length, value(exact(host, doors).switch));
        close(1 - valid.length / rounds.length, value(exact(host, doors).void));
      }
    }
  });

  it("opens all doors but the pick and one other, and a knowing host no car", () => {
    for (const host of HOSTS) {
      for (const { car, pick, closed, opened, outcome } of allRounds(host, 5)) {
        assert.equal(new Set([pick, closed, ...opened]).size, 5);
        assert.equal(outcome, opened.includes(car) ? "void" : null);
        if (host === "knows") assert.equal(outcome, null);
      }
    }
  });

  it("hides the same cars whatever the reader picks and the host knows", () => {
    const cars = (options) => {
      const rng = createRng(7, "monty-hall");
      return Array.from({ length: 50 }, (_, i) => dealRound(rng, options(i)).car).join("");
    };
    const expected = cars(() => ({ host: "knows" }));
    assert.equal(cars((i) => ({ host: "knows", pick: i % 3 })), expected);
    assert.equal(cars(() => ({ host: "guesses", pick: 2 })), expected);
  });
});

/** Play 1,000 rounds at a time with one rule, as the page does. */
function play(seed, host, strategy, batches) {
  const game = createGame(seed, host);
  game.state.auto = strategy;
  for (let i = 0; i < batches; i += 1) {
    game.queueRounds();
    while (game.canPlayNext()) game.playNext();
  }
  return game.state;
}

describe("Monty Hall: simulator against exact answers", () => {
  const WRONG = { knows: 1 / 2, guesses: 2 / 3 }; // the tempting mistake

  for (const host of HOSTS) {
    it(`agrees for a host who ${host}`, () => {
      const p = value(exact(host).switch);
      for (const [strategy, share] of [["switch", p], ["stay", 1 - p]]) {
        const { [strategy]: tally, rounds, voided } = play(20261215, host, strategy, 20);
        const wrong = strategy === "switch" ? WRONG[host] : 1 - WRONG[host];
        assert.equal(rounds, 20000);
        assert.ok(tellsApart(share, wrong, tally.played), "too few rounds to tell");
        assert.ok(agrees(tally.won / tally.played, share, tally.played), `${strategy}: ${tally.won} of ${tally.played}`);
        assert.ok(agrees(voided / rounds, value(exact(host).void), rounds));
      }
    });
  }

  it("golden run: seed 1 always gives these results", () => {
    const summary = (host, strategy) => {
      const { [strategy]: tally, voided } = play(1, host, strategy, 1);
      return [tally.won, tally.played, voided];
    };
    assert.deepEqual(
      {
        knowsSwitch: summary("knows", "switch"),
        knowsStay: summary("knows", "stay"),
        guessesSwitch: summary("guesses", "switch"),
        guessesStay: summary("guesses", "stay"),
      },
      GOLDEN,
    );
  });
});

describe("Monty Hall: the game", () => {
  /** Play rounds by hand until one is not void, and stop before deciding. */
  const openRound = (game, door = 0) => {
    do game.tapDoor(door);
    while (!game.isUndecided());
  };

  it("goes from a pick to a decision to the next pick", () => {
    const game = createGame(1, "knows");
    const { state } = game;
    assert.equal(state.round, null);
    game.decide("stay");
    assert.equal(state.rounds, 0, "nothing to decide yet");

    game.tapDoor(0);
    assert.equal(game.isUndecided(), true);
    assert.equal(state.rounds, 0);
    const [goat] = state.round.opened;
    game.tapDoor(goat);
    assert.equal(game.isUndecided(), true, "the open door does nothing");

    game.decide("switch");
    assert.equal(state.round.final, state.round.closed);
    assert.equal(state.rounds, 1);
    game.decide("switch");
    assert.equal(state.rounds, 1, "a round is decided once");
    game.tapDoor(2);
    assert.equal(state.round.pick, 2);
  });

  it("lets the reader stay or switch by tapping a door", () => {
    const game = createGame(1, "knows");
    openRound(game, 1);
    game.tapDoor(1);
    assert.equal(game.state.stay.played, 1);
    openRound(game, 1);
    game.tapDoor(game.state.round.closed);
    assert.equal(game.state.switch.played, 1);
  });

  it("counts wins and void rounds", () => {
    const game = createGame(3, "guesses");
    for (let i = 0; i < 300; i += 1) {
      game.tapDoor(i % 3);
      game.decide(i % 2 ? "stay" : "switch");
    }
    const { rounds, voided, stay, switch: switched } = game.state;
    assert.equal(rounds, 300);
    assert.equal(voided + stay.played + switched.played, 300);
    assert.ok(voided > 60 && stay.won < stay.played && switched.won < switched.played);
  });

  it("offers 1,000 more after the first round, and they bring the answer", () => {
    const game = createGame(1, "knows");
    const { state } = game;
    for (let i = 0; i < HAND_ROUNDS; i += 1) {
      assert.equal(state.unlocked, false);
      openRound(game);
      game.decide("switch");
    }
    assert.equal(state.unlocked, true);
    assert.equal(state.revealed, false);

    state.auto = "stay";
    game.queueRounds();
    while (game.canPlayNext()) {
      assert.equal(state.revealed, false);
      game.playNext();
    }
    assert.equal(state.stay.played, 1000);
    assert.equal(state.revealed, true);
    assert.ok(state.round.outcome, "the last round stays on show");
  });

  it("does not queue or play automatic rounds in the middle of one", () => {
    const game = createGame(1, "knows");
    openRound(game);
    game.queueRounds();
    assert.equal(game.state.queued, 0);
    game.decide("stay");
    game.queueRounds();
    game.playNext();
    openRound(game);
    assert.equal(game.canPlayNext(), false);
    game.decide("stay");
    assert.equal(game.canPlayNext(), true);
  });

  it("starts over with the same cars, or with another seed or host", () => {
    const game = createGame(5, "knows");
    const cars = () =>
      Array.from({ length: 20 }, () => {
        openRound(game);
        const { car } = game.state.round;
        game.decide("stay");
        return car;
      }).join("");
    const first = cars();
    game.restart();
    assert.equal(game.state.rounds, 0);
    assert.equal(game.state.round, null);
    assert.equal(cars(), first);
    game.restart({ seed: 6 });
    assert.notEqual(cars(), first);
    game.restart({ host: "guesses" });
    assert.equal(game.state.host, "guesses");
    assert.equal(game.state.seed, 6);
    assert.equal(game.state.unlocked, true, "the offer is not taken back");
  });

  it("keeps a guess for the host it was made for", () => {
    const game = createGame(1, "knows");
    game.guess("1-2");
    game.restart({ host: "guesses" });
    assert.equal(game.currentGuess(), undefined);
    game.restart({ host: "knows" });
    assert.equal(game.currentGuess(), "1-2");
  });

  it("shows the answer on request", () => {
    const game = createGame(1, "knows");
    game.reveal();
    assert.equal(game.state.revealed, true);
    assert.equal(game.state.unlocked, true);
  });

  it("closes the answer for a new host, and keeps it open for a new seed", () => {
    const game = createGame(1, "knows");
    game.reveal();
    game.restart({ seed: 2 });
    assert.equal(game.state.revealed, true);
    game.restart({ host: "guesses" });
    assert.equal(game.state.revealed, false);
    game.restart({ host: "knows" });
    assert.equal(game.state.revealed, true, "or the rules would close under the finger that changed them");
  });
});

describe("Monty Hall: the figure", () => {
  const symbols = [...readFileSync(new URL("page.html", FOLDER), "utf8").matchAll(/<symbol id="(\w+)"/g)].map(([, id]) => id);
  const round = { car: 1, pick: 0, closed: 1, opened: [2], outcome: null };
  const show = (state) => [0, 1, 2].map((door) => doorSvg(state, door));
  const names = (state) => show(state).map((svg) => svg.match(/aria-label="([^"]+)"/)[1]);

  it("names every door for a screen reader", () => {
    assert.deepEqual(names(null), ["Door 1, closed", "Door 2, closed", "Door 3, closed"]);
    assert.deepEqual(names(round), ["Door 1, closed, yours", "Door 2, closed", "Door 3, open: goat"]);
    assert.deepEqual(names(finishRound(round, "switch")), [
      "Door 1, open: goat",
      "Door 2, open: car, yours",
      "Door 3, open: goat",
    ]);
  });

  it("says what state each door is in, for the stylesheet to colour", () => {
    const states = (state) => show(state).map((svg) => svg.match(/<g class="([^"]+)"/)[1]);
    assert.deepEqual(states(null), ["closed", "closed", "closed"]);
    assert.deepEqual(states(round), ["picked yours", "closed", "goat"]);
    assert.deepEqual(states(finishRound(round, "stay")), ["goat yours", "car", "goat"]);
  });

  it("puts a burst behind only a car that was won, or one shown by accident", () => {
    const states = (state) => show(state).map((svg) => svg.match(/<g class="([^"]+)"/)[1]);
    assert.deepEqual(states(finishRound(round, "switch")), ["goat", "car pink yours", "goat"]);
    assert.deepEqual(states(finishRound({ ...round, pick: 1, closed: 0 }, "stay")), ["goat", "car lemon yours", "goat"]);
    assert.deepEqual(states({ ...round, closed: 2, opened: [1], outcome: "void" }), ["goat yours", "car fog", "goat"]);
  });

  it("uses only symbols that page.html defines", () => {
    const used = [null, round, finishRound(round, "switch")].flatMap(show).join("");
    const inside = readFileSync(new URL("page.html", FOLDER), "utf8").split("<!-- emblem -->")[0];
    for (const [, id] of (used + inside).matchAll(/href="#([^"]+)"/g)) assert.ok(symbols.includes(id), id);
  });

  it("shows a row of dots only for what has been played", () => {
    const empty = { won: 0, played: 0 };
    const rows = (state) => tallies(state).match(/<p>[^<]+/g)?.map((row) => row.slice(3)) ?? [];
    assert.deepEqual(rows({ rounds: 0, voided: 0, stay: empty, switch: empty }), []);
    assert.deepEqual(rows({ rounds: 1, voided: 0, stay: empty, switch: { won: 1, played: 1 } }), ["Switched once, won 1."]);
    assert.deepEqual(rows({ rounds: 2, voided: 1, stay: { won: 0, played: 1 }, switch: empty }), [
      "Stayed once, won 0.",
      "The host showed the car once.",
    ]);
  });

  it("keeps the row that 1,000 rounds are filling at one height, and no other row", () => {
    const boxes = (state) => [...tallies(state).matchAll(/viewBox="([^"]+)"/g)].map(([, box]) => box);
    for (const host of HOSTS) {
      const game = createGame(3, host);
      for (const strategy of ["stay", "switch"]) {
        do game.tapDoor(0);
        while (!game.isUndecided());
        game.decide(strategy);
      }
      const before = boxes(game.state);
      game.state.auto = "switch";
      game.queueRounds();
      game.playNext();
      const [switched, stayed, ...voided] = boxes(game.state);
      assert.equal(stayed, before[1], "the row of rounds stayed is as it was");
      while (game.canPlayNext()) {
        game.playNext();
        assert.deepEqual(boxes(game.state).slice(0, 2), [switched, stayed]);
        assert.deepEqual(boxes(game.state).slice(2), game.state.voided ? [switched] : voided);
      }
      assert.notEqual(switched, before[0]);
    }
  });

  it("draws one dot per round under the cap of 1,500 elements", () => {
    for (const host of HOSTS) {
      const state = play(1, host, "switch", 1);
      const markup = tallies(state) + show(state.round).join("");
      assertWellFormed(markup);
      assert.ok(countElements(markup) < 1500);
      const { pink } = countDots(markup);
      assert.equal(pink, state.switch.won);
      assert.equal(countDots(markup).fog ?? 0, state.voided);
    }
  });
});

describe("Monty Hall: the words", () => {
  it("say what happened in full sentences", () => {
    const round = { car: 1, pick: 0, closed: 1, opened: [2], outcome: null };
    assert.equal(words.prompt(null), "Pick a door.");
    assert.equal(words.prompt(round), "The host opens door 3: a goat. Stay with door 1 or switch to door 2?");
    assert.equal(words.prompt(finishRound(round, "switch")), "You switched to door 2 and won the car. Pick a door to play again.");
    assert.equal(words.prompt(finishRound(round, "stay")), "You stayed with door 1 and got a goat. Pick a door to play again.");
    assert.equal(
      words.prompt({ ...round, opened: [1], outcome: "void" }),
      "The host opens door 2: the car. This round is void. Pick a door to play again.",
    );
    assert.match(words.prompt({ ...round, isAutomatic: true }), /^Here is the last round played/);
    assert.equal(words.voided(1), "The host showed the car once.");
    assert.equal(words.tally("Switched", { won: 667, played: 1000 }), "Switched 1,000 times, won 667.");
    assert.equal(words.tally("Stayed", { won: 0, played: 1 }), "Stayed once, won 0.");
  });
});
