// Pólya's urn on the page: passes taps to the game and draws its state.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { createGame } from "./game.js";
import { answer } from "./sim.js";
import { words } from "./strings.en.js";
import { chart, hitsIn, urn } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, Number(page.values.start), page.values.pool);
  const { state } = game;

  /** Confetti is for 75 pink balls, in your urn or in one of the crowd. */
  const party = () => {
    if (hitsIn(state.isCrowd ? state.ends : [state.path])) page.celebrate($("chart"));
  };
  const player = wirePlayer(window, {
    root: $("stage"),
    label: () => (game.isFull() ? words.offerCrowd : words.offer),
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
    const { seed, start, pool, rule, ends } = state;
    const hits = hitsIn(ends);
    $("status").setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("status"), isPlaying ? words.playing(state) : words.status(state, hits));
    setText($("urn"), urn(state), "innerHTML");
    setText($("chart"), chart(state), "innerHTML");
    $("player").hidden = !state.unlocked;

    for (const text of document.querySelectorAll("[data-rule]")) text.hidden = text.dataset.rule !== rule;
    page.show({
      seed,
      values: { start, pool },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged: rule !== "1/all",
      run: ends.length ? { num: hits, den: ends.length, about: ends.length > 10 && words.percent(hits / ends.length) } : null,
      exact: answer(start, pool),
    });
  }

  /** A move stops the run, changes the game and draws it. */
  const move = (change) => (value) => {
    player.pause();
    change(value);
    player.draw();
  };

  $("act").addEventListener("click", () => {
    move(game.act)();
    if (game.isFull()) party();
  });
  page.onChoice("start", move((value) => game.restart({ start: Number(value) })));
  page.onChoice("pool", move((pool) => game.restart({ pool })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  player.draw();
}
