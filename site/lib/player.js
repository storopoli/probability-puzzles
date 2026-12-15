// The player: drives a simulator's step() and a render() from animation
// frames. It knows nothing about the page. The clock and the frame callback
// are passed in, so the tests can play a run without a browser.
//
// The player never starts by itself, and only step() moves the run on, so a
// run is the same at any speed.

const RENDER_EVERY = 50; // milliseconds: at most 20 drawings a second
const LONGEST_FRAME = 100; // a tab that was asleep does not jump ahead

/**
 * @param {object} options
 * @param {() => void} options.step advances the run by one step
 * @param {() => boolean} options.isDone whether the run has ended
 * @param {() => void} options.render draws the current state
 * @param {() => void} options.reset starts the run over
 * @param {() => void} [options.replay] what Play does to a run that has ended
 * @param {() => void} [options.onChange] called after every drawing and change
 * @param {() => void} [options.onEnd] called when a run has been played or
 *   skipped to its end, after the last drawing
 * @param {number} options.rate steps per second at normal speed
 * @param {number} [options.speed] multiplies the rate
 * @param {() => number} options.now the clock, in milliseconds
 * @param {(tick: () => void) => number} options.requestFrame
 * @param {(frame: number) => void} options.cancelFrame
 */
export function createPlayer({
  step,
  isDone,
  render,
  reset,
  replay = reset,
  onChange = () => {},
  onEnd = () => {},
  rate,
  speed = 1,
  now,
  requestFrame,
  cancelFrame,
}) {
  let frame = null; // the next frame while playing, null while paused
  let owed = 0; // steps due but not yet taken, with the fraction left over
  let lastTick;
  let lastDraw;

  function draw() {
    lastDraw = now();
    render();
    onChange();
  }

  function tick() {
    const time = now();
    owed += (Math.min(time - lastTick, LONGEST_FRAME) / 1000) * rate * speed;
    lastTick = time;
    for (; owed >= 1 && !isDone(); owed -= 1) step();
    if (isDone()) {
      pause();
      onEnd();
      return;
    }
    if (time - lastDraw >= RENDER_EVERY) draw();
    frame = requestFrame(tick);
  }

  function start() {
    if (isDone()) replay();
    if (isDone()) return;
    owed = 0;
    lastTick = now();
    frame = requestFrame(tick);
    draw();
  }

  function pause() {
    if (frame === null) return;
    cancelFrame(frame);
    frame = null;
    draw();
  }

  return {
    isPlaying: () => frame !== null,
    draw,
    play: () => (frame === null ? start() : pause()),
    pause,
    step() {
      pause();
      if (!isDone()) step();
      draw();
    },
    /** Skip to the result. */
    skip() {
      if (isDone()) replay();
      const isRun = !isDone();
      while (!isDone()) step();
      frame === null ? draw() : pause();
      if (isRun) onEnd();
    },
    reset() {
      pause();
      reset();
      draw();
    },
    setSpeed(value) {
      speed = value;
    },
  };
}
