// The thin layer between the pure modules and the document. The markup it
// expects is in site/template.html. Nothing runs until a page calls it.

import { formatNumber, strings } from "../strings.en.js";
import { fraction } from "./charts.js";
import { celebrate } from "./confetti.js";
import { createPlayer } from "./player.js";
import { freshSeed } from "./rng.js";
import { nearestFraction } from "./stats.js";
import { readAddress, readGuess, writeAddress } from "./url.js";

/** Write text or markup only when it changed, so it is announced once. */
export function setText(element, text, property = "textContent") {
  if (element.shown === text) return;
  element.shown = text;
  element[property] = text;
}

/** Unlike `disabled`, this keeps the keyboard's place on the button. */
export function setEnabled(buttons, isEnabled) {
  for (const button of buttons) button.setAttribute("aria-disabled", !isEnabled);
}

/**
 * Everything around the figure: the address, the guess, the answer and the
 * page foot. A puzzle listens with the on… functions and calls show() with
 * the state to draw.
 */
export function openPage(document, window) {
  const $ = (id) => document.getElementById(id);
  const onClick = (id, listen) => $(id).addEventListener("click", listen);
  const inputs = (name) => [...document.querySelectorAll(`input[name="${name}"]`)];
  const { search } = window.location;
  const params = JSON.parse(document.documentElement.dataset.params);
  const { seed, values } = readAddress(search, params);
  const party = (element) => celebrate(document, window, element);

  onClick("copy-link", async () => {
    try {
      await window.navigator.clipboard.writeText(window.location.href);
      setText($("copy-status"), strings.linkCopied);
    } catch {
      setText($("copy-status"), strings.copyFailed);
    }
  });

  return {
    seed: seed ?? freshSeed(window.crypto),
    values,
    guess: readGuess(search, inputs("guess").map((input) => input.value)),
    /** Throw confetti from an element, when the reader has something to celebrate. */
    celebrate: party,

    /** Call listen(value) when the reader picks a choice or moves a slider. */
    onChoice(name, listen) {
      for (const input of inputs(name)) {
        input.addEventListener("input", () => listen(input.value));
      }
    },
    onNewSeed: (listen) => onClick("new-seed", () => listen(freshSeed(window.crypto))),
    onReveal: (listen) =>
      onClick("show-answer", () => {
        listen();
        $("answer-heading").focus();
        party($("exact-fraction"));
      }),

    /**
     * @param {object} state
     * @param {number} state.seed
     * @param {Record<string, string | number>} state.values the parameters
     * @param {string} [state.guess] the option picked: "2-3", or "140" for a count
     * @param {string} [state.unit] of a guess that is a count
     * @param {{ words: string, unit?: string }} [state.guessed] a guess that is neither
     * @param {boolean} state.isRevealed whether the answer is open
     * @param {boolean} state.isChanged whether the rules are the changed ones
     * @param {{ num: number, den?: number, unit?: string, about?: string } | null} state.run
     *   what happened: a fraction, or a count with its unit
     * @param {{ num: number, den?: number, unit?: string } | { words: string, unit?: string }} state.exact
     *   the exact answer, in words if it is no number
     */
    show({ seed, values, guess, unit, guessed, isRevealed, isChanged, run, exact }) {
      const address = writeAddress(seed, values);
      if (address !== window.location.search) {
        window.history.replaceState(null, "", address);
        setText($("copy-status"), "");
      }
      setText($("seed"), String(seed));
      // The same puzzle in the other language starts with all of it.
      const twin = $("twin");
      if (twin) twin.search = writeAddress(seed, guess ? { ...values, guess } : values);

      for (const input of inputs("guess")) {
        input.checked = input.value === guess;
        input.disabled = isRevealed;
      }
      for (const [name, value] of Object.entries(values)) {
        for (const input of inputs(name)) {
          if (input.type === "range") input.value = value;
          else input.checked = input.value === String(value);
        }
      }

      // The fractions open out once, when the answer first appears.
      $("fractions").classList.toggle("opening", isRevealed && $("answer").hidden);
      $("answer").hidden = !isRevealed;
      $("show-answer").hidden = isRevealed;
      // Another set of rules, the proof and the reading come after the answer.
      $("more").hidden = !isRevealed && !isChanged;
      $("answer-main").hidden = isChanged;
      $("answer-changed").hidden = !isChanged;
      const [num, den] = (guess ?? "").split("-");
      const show = (id, value, missing) =>
        setText($(id), value ? fraction(value, formatNumber) : missing, "innerHTML");
      show("guess-fraction", guess && (guessed ?? { num, den, unit }), strings.noGuess);
      show("run-fraction", run, strings.noRun);
      // A long run is hard to read as it stands, so it is also given roughly:
      // in the words of the puzzle, or as the nearest simple fraction.
      const near = run?.den > 10 && nearestFraction(run.num / run.den);
      setText($("run-about"), run?.about || (near ? strings.about(near) : ""));
      show("exact-fraction", exact);
    },
  };
}

/**
 * A player tied to the buttons inside `root`, found by data-action: play,
 * step, skip and reset. A page leaves out the ones it does not need. The run
 * pauses when `root` leaves the screen, and goes at half speed when the
 * reader prefers reduced motion.
 *
 * @param {object} options those of createPlayer(), and:
 * @param {() => string} options.label the Play button before a run starts
 * @param {() => boolean} options.isWaiting whether a run was paused midway
 */
export function wirePlayer(window, { root, label, isWaiting, ...run }) {
  const control = (action) => root.querySelector(`[data-action="${action}"]`);
  const player = createPlayer({
    ...run,
    speed: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.5 : 1,
    now: () => window.performance.now(),
    requestFrame: (tick) => window.requestAnimationFrame(tick),
    cancelFrame: (frame) => window.cancelAnimationFrame(frame),
    onChange() {
      const idle = isWaiting() ? strings.resume : label();
      setText(control("play"), player.isPlaying() ? strings.pause : idle);
    },
  });
  for (const action of ["play", "step", "skip", "reset"]) {
    control(action)?.addEventListener("click", player[action]);
  }
  new window.IntersectionObserver((entries) => {
    if (!entries.at(-1).isIntersecting) player.pause();
  }).observe(root);
  return player;
}
