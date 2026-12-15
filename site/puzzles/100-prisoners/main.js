// The 100 prisoners on the page: passes taps to the game and draws its state.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { createGame } from "./game.js";
import { answer } from "./sim.js";
import { words } from "./strings.en.js";
import { closeUp, grid, panel } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, Number(page.values.n), page.values.plan);
  const { state } = game;

  /** Confetti is for all who go free, here or in any of the 1,000 prisons. */
  const party = () => {
    if (state.isMany) state.freed && page.celebrate($("panel"));
    else if (state.isCount && !state.fates.includes(false)) page.celebrate($("grid"));
  };
  const player = wirePlayer(window, {
    root: $("stage"),
    label: () => words.offer(state),
    rate: 250,
    step: game.step,
    isDone: game.isDone,
    isWaiting: () => state.isCount && !game.isDone(),
    replay: game.queue,
    reset: game.restart,
    render,
    onEnd: party,
  });

  function render() {
    const isPlaying = player.isPlaying();
    $("status").setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("status"), isPlaying ? words.playing(state) : words.status(state));
    setText($("act"), words.act(state));
    // The boxes keep still while the prisons fly by.
    if (!isPlaying || !state.isMany) {
      setText($("close-up"), closeUp(state), "innerHTML");
      setText($("grid"), grid(state), "innerHTML");
    }
    setText($("panel"), panel(state), "innerHTML");
    $("player").hidden = !state.unlocked;

    const { seed, n, plan, rule, prisons, freed } = state;
    for (const text of document.querySelectorAll("[data-rule]")) text.hidden = text.dataset.rule !== rule;
    page.show({
      seed,
      values: { plan, n },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged: rule !== "follow/100",
      run: prisons ? { num: freed, den: prisons, about: prisons > 10 && words.percent(freed / prisons) } : null,
      exact: answer(n, plan),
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
    party();
  });
  page.onChoice("plan", move((plan) => game.restart({ plan })));
  page.onChoice("n", move((n) => game.restart({ n: Number(n) })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  player.draw();
}
