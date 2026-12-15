// The birthday problem on the page: passes taps to the game and draws its state.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { createGame, HAND_ROOMS } from "./game.js";
import { exact, rounded } from "./sim.js";
import { words } from "./strings.en.js";
import { roomFigure, tally } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, page.values.n, Number(page.values.days));
  const { state } = game;

  // Two players share the figure, so a button of one pauses the other.
  const pauseFrom = (id, pause) => {
    for (const button of $(id).querySelectorAll("button")) button.addEventListener("click", pause);
  };
  pauseFrom("actions", () => many.pause());
  pauseFrom("player", () => one.pause());

  // One room, a person at a time. Its speed and reset are those of #player.
  const one = wirePlayer(window, {
    root: $("stage"),
    label: words.offer,
    rate: 5,
    step: game.addPerson,
    isDone: game.isFull,
    isWaiting: () => false,
    replay: game.emptyRoom,
    reset: game.restart,
    render,
  });
  const many = wirePlayer(window, {
    root: $("player"),
    label: words.offerMany,
    rate: 250,
    step: game.fillNext,
    isDone: () => state.queued === 0,
    isWaiting: () => state.queued > 0,
    replay: game.queueRooms,
    reset: game.restart,
    render,
  });

  function render() {
    const isFillingMany = many.isPlaying();
    const live = one.isPlaying() || isFillingMany ? "off" : "polite";
    for (const id of ["status", "tally"]) $(id).setAttribute("aria-live", live);
    setText($("status"), isFillingMany ? words.playing : words.status(state));
    if (!isFillingMany) setText($("room"), roomFigure(state), "innerHTML");
    setText($("size"), String(state.n));
    setText($("tally"), tally(state), "innerHTML");
    setText($("to-go"), words.roomsToGo(HAND_ROOMS - state.rooms));
    $("to-go").hidden = state.unlocked;
    $("player").hidden = !state.unlocked;

    const { seed, n, days, rooms, matched } = state;
    const isChanged = days !== 365;
    for (const rule of document.querySelectorAll("[data-days]")) {
      rule.hidden = Number(rule.dataset.days) !== days;
      setText(rule.lastElementChild, words.result(state));
    }
    page.show({
      seed,
      values: { n, days },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged,
      run: rooms ? { num: matched, den: rooms } : null,
      exact: rounded(exact(n, days)),
    });
  }

  function draw() {
    one.draw();
    many.draw();
  }

  /** A move stops what is playing, changes the game and draws it. */
  const move = (change) => (value) => {
    one.pause();
    many.pause();
    change(value);
    draw();
  };

  $("add").addEventListener("click", move(game.addPerson));
  page.onChoice("n", move((n) => game.restart({ n: Number(n) })));
  page.onChoice("days", move((days) => game.restart({ days: Number(days) })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  draw();
}
