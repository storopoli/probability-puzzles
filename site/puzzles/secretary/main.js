// The secretary problem on the page: passes taps to the game and draws it.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { createGame } from "./game.js";
import { answer, BEST_PASS } from "./sim.js";
import { words } from "./strings.en.js";
import { cards, panel, total } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const boards = [...document.querySelectorAll(".plan [data-board]")];
  const game = createGame(page.seed, Number(page.values.pass));
  const { state } = game;
  let hasRules = false;

  /** Confetti is for the best of all, hired by you or last in a run. */
  const party = () => {
    if (game.isOver() && state.order[state.hired] === 1) page.celebrate($("cards"));
  };
  const player = wirePlayer(window, {
    root: $("stage"),
    label: () => words.offer(state),
    rate: 250,
    step: game.step,
    isDone: game.isDone,
    isWaiting: () => state.queued > 0,
    replay: game.queue,
    reset: game.restart,
    render,
    onEnd: party,
  });

  function render() {
    const isPlaying = player.isPlaying();
    const { seed, pass, plans, isPlan } = state;
    const games = total(plans);
    const shown = isPlan ? String(pass) : "hand";
    for (const board of boards) {
      board.classList.toggle("away", board.dataset.board !== shown);
      if (board.dataset.board === String(pass)) setText($("plan"), board.innerHTML, "innerHTML");
    }
    $("status").setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("status"), isPlaying ? words.playing : words.status(state));
    setText($("act"), words.act(state));
    $("hire").hidden = !state.seen || game.isOver();
    // The cards lie face down while the games fly by.
    setText($("cards"), cards(state, isPlaying), "innerHTML");
    setText($("panel"), panel(state), "innerHTML");
    $("player").hidden = !state.unlocked;

    for (const text of document.querySelectorAll("[data-rule]")) text.hidden = text.dataset.rule !== String(pass);
    page.show({
      seed,
      values: { pass },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged: pass !== BEST_PASS,
      run: games ? { num: plans[0], den: games, about: words.percent(plans[0] / games) } : null,
      exact: answer(pass),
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

  $("act").addEventListener("click", move(game.act));
  $("hire").addEventListener("click", () => {
    move(game.hire)();
    $("act").focus(); // the button is gone
    party();
  });
  page.onChoice("pass", move((pass) => game.restart({ pass: Number(pass) })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  player.draw();
}
