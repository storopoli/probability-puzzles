// The birthday problem on the page: passes taps to the game and draws its state.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { createGame } from "./game.js";
import { exact, rounded } from "./sim.js";
import { words } from "./strings.en.js";
import { calendar, circleOfPeople, tally } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, page.values.n, Number(page.values.days));
  const { state } = game;
  let party = null; // last one celebrated

  // Two players share the figure: the buttons of one first pause the other.
  $("actions").addEventListener("click", () => many.pause(), true);
  $("player").addEventListener("click", () => one.pause(), true);

  // One room, a person at a time. Its reset is the one in #player.
  const one = wirePlayer(window, {
    root: $("stage"),
    label: () => words.offer,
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
    label: () => words.offerMany,
    rate: 250,
    step: game.fillNext,
    isDone: () => state.queued === 0,
    isWaiting: () => state.queued > 0,
    replay: game.queueRooms,
    reset: game.restart,
    render,
    onEnd: () => page.celebrate($("tally")),
  });

  function render() {
    const isFilling = one.isPlaying();
    const isFillingMany = many.isPlaying();
    const live = isFilling || isFillingMany ? "off" : "polite";
    for (const id of ["status", "tally"]) $(id).setAttribute("aria-live", live);
    setText($("status"), isFillingMany ? words.playing : words.status(state));
    if (!isFillingMany) {
      setText($("calendar"), calendar(state), "innerHTML");
      setText($("people"), circleOfPeople(state), "innerHTML");
    }
    // Skip takes the place of Add a person, and hands the keyboard back.
    if (!isFilling && document.activeElement === $("skip")) $("fill").focus();
    $("skip").hidden = !isFilling;
    $("add").hidden = isFilling;
    $("resize").hidden = !state.canResize;
    setText($("size"), String(state.n));
    setText($("tally"), tally(state), "innerHTML");
    $("player").hidden = !state.unlocked;

    const { seed, n, days, rooms, matched } = state;
    for (const rule of document.querySelectorAll("[data-days]")) {
      rule.hidden = Number(rule.dataset.days) !== days;
      setText(rule.lastElementChild, words.result(state));
    }
    page.show({
      seed,
      values: { n, days },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged: days !== 365,
      run: rooms ? { num: matched, den: rooms } : null,
      exact: rounded(exact(n, days)),
    });

    const match = $("calendar").querySelector(".pop");
    if (match !== party && (party = match)) page.celebrate(match);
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
