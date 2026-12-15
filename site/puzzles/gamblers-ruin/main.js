// Gambler's ruin on the page: passes taps to the game and draws its state.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { createGame } from "./game.js";
import { answer } from "./sim.js";
import { words } from "./strings.en.js";
import { chart, table } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, Number(page.values.coins), Number(page.values.percent));
  const { state } = game;

  /** Confetti is for whoever broke the house: you, or some of the crowd. */
  const party = () => {
    if (state.crowd.length ? state.broke < state.games : state.path.at(-1)) page.celebrate($("chart"));
  };
  const player = wirePlayer(window, {
    root: $("stage"),
    label: () => (game.isOver() ? words.offerCrowd : words.offer),
    rate: 250,
    step: game.step,
    isDone: game.isDone,
    isWaiting: () => state.queued > 0,
    replay: game.queueCrowd,
    reset: game.restart,
    render,
    onEnd: party,
  });

  function render() {
    const isPlaying = player.isPlaying();
    $("status").setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("status"), isPlaying ? words.playing(state) : words.status(state));
    setText($("table"), table(state), "innerHTML");
    setText($("chart"), chart(state), "innerHTML");
    $("player").hidden = !state.unlocked;

    const { seed, coins, percent, rule, games, broke } = state;
    for (const text of document.querySelectorAll("[data-rule]")) text.hidden = text.dataset.rule !== rule;
    page.show({
      seed,
      values: { coins, percent },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged: rule !== "10/50",
      run: games ? { num: broke, den: games, about: games > 10 && words.percent(broke / games) } : null,
      exact: answer(coins, percent),
    });
  }

  /** A move stops the run, changes the game and draws it. */
  const move = (change) => (value) => {
    player.pause();
    change(value);
    player.draw();
  };

  $("flip").addEventListener("click", () => {
    move(game.flip)();
    if (game.isOver()) party();
  });
  for (const name of ["coins", "percent"]) {
    page.onChoice(name, move((value) => game.restart({ [name]: Number(value) })));
  }
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  player.draw();
}
