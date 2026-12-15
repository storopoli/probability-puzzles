// Boy or girl on the page: passes taps to the game and draws its state.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { createGame } from "./game.js";
import { answer } from "./sim.js";
import { words } from "./strings.en.js";
import { closeUp, square } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, page.values.clue);
  const { state } = game;

  const player = wirePlayer(window, {
    root: $("stage"),
    label: () => words.offer,
    rate: 250,
    step: game.step,
    isDone: game.isDone,
    isWaiting: () => state.queued > 0,
    replay: game.queue,
    reset: game.restart,
    render,
    onEnd: () => page.celebrate($("square")),
  });

  function render() {
    $("status").setAttribute("aria-live", player.isPlaying() ? "off" : "polite");
    setText($("status"), words.status(state));
    setText($("close-up"), closeUp(state), "innerHTML");
    setText($("square"), square(state), "innerHTML");
    $("player").hidden = !state.unlocked;

    const { seed, clue, kept, both } = state;
    for (const text of document.querySelectorAll("[data-rule]")) text.hidden = text.dataset.rule !== clue;
    page.show({
      seed,
      values: { clue },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged: clue !== "any",
      run: kept ? { num: both, den: kept, about: kept > 10 && words.percent(both / kept) } : null,
      exact: answer(clue),
    });
  }

  /** A move stops the run, changes the game and draws it. */
  const move = (change) => (value) => {
    player.pause();
    change(value);
    player.draw();
  };

  $("act").addEventListener("click", move(game.act));
  page.onChoice("clue", move((clue) => game.restart({ clue })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  player.draw();
}
