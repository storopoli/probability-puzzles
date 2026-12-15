// Monty Hall on the page: passes taps to the game and draws its state.

import { openPage, setEnabled, setText, wirePlayer } from "../../lib/page.js";
import { createGame, HAND_ROUNDS } from "./game.js";
import { exact } from "./sim.js";
import { words } from "./strings.en.js";
import { doorSvg, tallies } from "./view.js";

const CHOICES = ["stay", "switch"];

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const doors = [...$("doors").children];
  const runButtons = $("player").querySelectorAll('[data-action="play"], [data-action="skip"]');
  const game = createGame(page.seed, page.values.host);
  const { state } = game;
  let strategy = "switch";

  const player = wirePlayer(window, {
    root: $("stage"),
    label: words.offer,
    rate: 250,
    step: () => game.playNext(strategy),
    isDone: () => !game.canPlayNext(),
    isWaiting: () => state.queued > 0,
    replay: game.queueRounds,
    reset: game.restart,
    render,
  });

  function render() {
    const isPlaying = player.isPlaying();
    const round = isPlaying ? null : state.round;
    setText($("status"), isPlaying ? words.playing : words.prompt(round));
    doors.forEach((door, i) => {
      door.innerHTML = doorSvg(round, i);
    });
    for (const choice of CHOICES) $(choice).hidden = !game.isUndecided();
    setEnabled(runButtons, !game.isUndecided());

    $("tallies").setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("tallies"), tallies(state), "innerHTML");
    setText($("to-go"), words.roundsToGo(HAND_ROUNDS - state.rounds));
    $("to-go").hidden = state.unlocked || !state.rounds;
    $("player").hidden = !state.unlocked;

    const { won, played } = state.switch;
    page.show({
      seed: state.seed,
      values: { host: state.host },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged: state.host !== "knows",
      run: played ? { num: won, den: played } : null,
      exact: exact(state.host).switch,
    });
  }

  /** A move stops the automatic rounds, changes the game and draws it. */
  const move = (change) => (value) => {
    player.pause();
    change(value);
    player.draw();
  };

  doors.forEach((door, i) => door.addEventListener("click", move(() => game.tapDoor(i))));
  for (const choice of CHOICES) {
    $(choice).addEventListener("click", () => {
      move(game.decide)(choice);
      doors[state.round.final]?.focus(); // the button is gone
    });
  }
  page.onChoice("strategy", (value) => {
    strategy = value;
  });
  page.onChoice("host", move((host) => game.restart({ host })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  player.draw();
}
