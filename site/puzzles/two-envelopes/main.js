// The page: passes taps to the game and draws it.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { formatNumber } from "../../strings.en.js";
import { createGame } from "./game.js";
import { exact, lead, MOST, swapped } from "./sim.js";
import { words } from "./strings.en.js";
import { chart, envelopes } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, Number(page.values.swap));
  const { state } = game;
  let hasRules = false;

  const player = wirePlayer(window, {
    root: $("stage"),
    label: () => words.offer(state),
    rate: 250,
    step: game.step,
    isDone: game.isDone,
    isWaiting: () => !game.isDone(),
    replay: game.queue,
    reset: game.restart,
    render,
    // Confetti is for the right guess, or for a rule that did win more.
    onEnd: () => (state.limit < MOST ? lead(state) > 0 : game.currentGuess() === "0") && page.celebrate($("chart")),
  });

  function render() {
    const isPlaying = player.isPlaying();
    const { seed, limit, rounds } = state;
    const guess = game.currentGuess();
    $("status").setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("status"), isPlaying ? words.playing(state) : words.status(state));
    setText($("letters"), envelopes(state), "innerHTML");
    $("act").hidden = game.isOpen();
    for (const move of ["keep", "swap"]) $(move).hidden = !game.isOpen();
    $("tally").classList.toggle("away", !rounds);
    setText($("kept"), formatNumber(state.kept));
    setText($("swapped"), formatNumber(swapped(state)));
    setText($("chart"), chart(state), "innerHTML");
    $("player").hidden = !state.unlocked;

    for (const text of document.querySelectorAll("[data-rule]")) text.hidden = text.dataset.rule !== String(limit);
    page.show({
      seed,
      values: { swap: limit },
      guess,
      guessed: words.tile(guess / 100),
      isRevealed: state.revealed,
      isChanged: limit < MOST,
      run: rounds ? words.tile(lead(state), words.over(rounds)) : null,
      exact: words.tile(exact(limit), words.average),
    });
    // Once open, the rules stay, also when you return to the first.
    hasRules ||= !$("more").hidden;
    $("more").hidden = !hasRules;
  }

  /** A move stops the run, changes the game and draws it. */
  const move = (change) => (value) => {
    player.pause();
    change(value);
    player.draw();
  };

  $("act").addEventListener("click", () => {
    move(game.open)();
    $("keep").focus(); // the button is gone
  });
  for (const choice of ["keep", "swap"]) {
    $(choice).addEventListener("click", () => {
      move(game.choose)(choice);
      $("act").focus();
      if (choice === "swap" && state.hand[1] > state.hand[0]) page.celebrate($("letters"));
    });
  }
  page.onChoice("swap", move((value) => game.restart({ limit: Number(value) })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  player.draw();
}
