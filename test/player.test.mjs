import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createPlayer } from "../site/lib/player.js";

/** A player for a run of `length` steps, on a clock the test turns by hand. */
function setUp({ length = 1000, ...options } = {}) {
  let time = 0;
  let nextFrame = null;
  const log = { steps: 0, draws: 0, replays: 0, changes: 0, ends: [] };
  const player = createPlayer({
    rate: 100,
    step: () => {
      log.steps += 1;
    },
    isDone: () => log.steps >= length,
    render: () => {
      log.draws += 1;
    },
    reset: () => {
      log.steps = 0;
    },
    onChange: () => {
      log.changes += 1;
    },
    onEnd: () => {
      log.ends.push(log.draws);
    },
    now: () => time,
    requestFrame: (tick) => {
      nextFrame = tick;
      return 1;
    },
    cancelFrame: () => {
      nextFrame = null;
    },
    ...options,
  });
  const wait = (ms, frameLength = 10) => {
    for (let passed = 0; passed < ms; passed += frameLength) {
      time += frameLength;
      const tick = nextFrame;
      nextFrame = null;
      tick?.();
    }
  };
  return { player, log, wait, isScheduled: () => nextFrame !== null };
}

describe("createPlayer", () => {
  it("never starts by itself", () => {
    const { log, wait, isScheduled } = setUp();
    wait(1000);
    assert.equal(log.steps, 0);
    assert.equal(isScheduled(), false);
  });

  it("takes steps at its rate, whatever the length of a frame", () => {
    for (const frameLength of [4, 10, 20, 50]) {
      const { player, log, wait } = setUp();
      player.play();
      wait(2000, frameLength);
      assert.ok(Math.abs(log.steps - 200) <= 1, `${log.steps} steps`);
    }
  });

  it("follows the speed, also when it changes midway", () => {
    const { player, log, wait } = setUp({ speed: 0.5 });
    player.play();
    wait(1000);
    assert.ok(Math.abs(log.steps - 50) <= 1);
    player.setSpeed(2);
    wait(1000);
    assert.ok(Math.abs(log.steps - 250) <= 1);
  });

  it("draws at most 20 times a second", () => {
    const { player, log, wait } = setUp();
    player.play();
    wait(1000);
    assert.ok(log.draws >= 15 && log.draws <= 21, `${log.draws} drawings`);
  });

  it("pauses and goes on from the same step", () => {
    const { player, log, wait, isScheduled } = setUp();
    player.play();
    wait(500);
    player.play();
    const { steps } = log;
    assert.equal(player.isPlaying(), false);
    assert.equal(isScheduled(), false);
    wait(500);
    assert.equal(log.steps, steps);
    player.play();
    wait(500);
    assert.ok(log.steps > steps);
  });

  it("stops at the end and draws the last step", () => {
    let drawn = null;
    const state = setUp({ length: 33, render: () => (drawn = state?.log.steps) });
    state.player.play();
    state.wait(1000);
    assert.equal(state.log.steps, 33);
    assert.equal(drawn, 33);
    assert.equal(state.player.isPlaying(), false);
  });

  it("does not jump ahead after the tab was asleep", () => {
    const { player, log, wait } = setUp();
    player.play();
    wait(60000, 60000);
    assert.equal(log.steps, 10);
  });

  it("steps once, pausing first", () => {
    const { player, log } = setUp({ length: 2 });
    player.play();
    player.step();
    assert.equal(player.isPlaying(), false);
    player.step();
    player.step();
    assert.equal(log.steps, 2);
  });

  it("skips to the result from rest and while playing", () => {
    for (const isPlaying of [false, true]) {
      const { player, log, isScheduled } = setUp();
      if (isPlaying) player.play();
      player.skip();
      assert.equal(log.steps, 1000);
      assert.equal(player.isPlaying(), false);
      assert.equal(isScheduled(), false);
    }
  });

  it("plays a finished run again from the start, or asks for another", () => {
    const first = setUp({ length: 5 });
    first.player.skip();
    first.player.play();
    assert.equal(first.log.steps, 0);
    assert.equal(first.player.isPlaying(), true);

    const none = setUp({ length: 0, replay: () => {} });
    none.player.play();
    none.player.skip();
    assert.equal(none.player.isPlaying(), false);
  });

  it("says once that a run has ended, after its last drawing, and not for a pause", () => {
    const played = setUp({ length: 33 });
    played.player.play();
    played.wait(100);
    played.player.pause();
    assert.deepEqual(played.log.ends, []);
    played.player.play();
    played.wait(1000);
    assert.deepEqual(played.log.ends, [played.log.draws]);

    for (const isPlaying of [false, true]) {
      const { player, log } = setUp();
      if (isPlaying) player.play();
      player.skip();
      assert.deepEqual(log.ends, [log.draws]);
      player.reset();
      assert.equal(log.ends.length, 1);
    }
    const none = setUp({ length: 0, replay: () => {} });
    none.player.skip();
    assert.deepEqual(none.log.ends, [], "nothing was played");
  });

  it("resets to a paused start", () => {
    const { player, log, wait } = setUp();
    player.play();
    wait(300);
    player.reset();
    assert.equal(log.steps, 0);
    assert.equal(player.isPlaying(), false);
  });

  it("reports every change after drawing it, the first drawing included", () => {
    const { player, log } = setUp();
    player.draw();
    assert.equal(log.changes, 1);
    player.play();
    player.pause();
    player.reset();
    assert.equal(log.changes, log.draws);
    assert.equal(log.changes, 4);
  });
});
