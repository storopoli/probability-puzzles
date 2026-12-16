// The St. Petersburg paradox on the page: passes taps to the game and draws it.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { formatNumber } from "../../strings.en.js";
import { createGame } from "./game.js";
import { answer } from "./sim.js";
import { words } from "./strings.en.js";
import { chart, strip } from "./view.js";

const coinsIn = (bank) => Number(bank) || Infinity; // or "unlimited"

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, coinsIn(page.values.bank));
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
    // Confetti is for an average above your guess, or for 16 coins by hand.
    onEnd: () => state.me.average > (game.currentGuess() ?? 0) && page.celebrate($("chart")),
  });

  function render() {
    const isPlaying = player.isPlaying();
    const { seed, bank, me } = state;
    const guess = game.currentGuess();
    const average = me.games && words.tenth(me.average);
    $("status").setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("status"), isPlaying ? words.playing(state) : words.status(state, guess));
    setText($("strip"), strip(state), "innerHTML");
    setText($("games"), formatNumber(me.games));
    setText($("average"), average || "?");
    setText($("chart"), chart(state, guess), "innerHTML");
    $("player").hidden = !state.unlocked;

    for (const text of document.querySelectorAll("[data-rule]")) text.hidden = text.dataset.rule !== String(bank);
    page.show({
      seed,
      values: { bank: bank < Infinity ? bank : "unlimited" },
      guess,
      unit: "coins",
      isRevealed: state.revealed,
      isChanged: bank < Infinity,
      run: average && { words: average, unit: "coins on average" },
      exact: answer(bank),
    });
    // Once open, the rules stay, or they would go when you return to the first.
    hasRules ||= !$("more").hidden;
    $("more").hidden = !hasRules;
  }

  /** A move stops the run, changes the game and draws it. */
  const move = (change) => (value) => {
    player.pause();
    change(value);
    player.draw();
  };

  $("flip").addEventListener("click", () => {
    move(game.flip)();
    if (game.isOver() && state.flips > 3) page.celebrate($("strip"));
  });
  page.onChoice("bank", move((bank) => game.restart({ bank: coinsIn(bank) })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  player.draw();
}
