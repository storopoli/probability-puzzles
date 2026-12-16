// Penney's game on the page: passes taps to the game and draws it.

import { openPage, setEnabled, setText, wirePlayer } from "../../lib/page.js";
import { createGame } from "./game.js";
import { answer, progress, winner } from "./sim.js";
import { words } from "./strings.en.js";
import { coins, panel, strip } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const yours = [...$("you").children];
  const flips = $("stage").querySelectorAll('#flip, #player button:not([data-action="reset"])');
  const game = createGame(page.seed, page.values.you, page.values.first);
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
    // Confetti is for a game won by hand, and for a run that beats Bob.
    onEnd: () => state.won.you > state.won.bob && page.celebrate($("panel")),
  });

  function render() {
    const isPlaying = player.isPlaying();
    const { seed, you, bob, first, won, games } = state;
    const shown = isPlaying ? { ...state, flips: "" } : state; // too fast to read
    $("status").setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("status"), isPlaying ? words.playing(state) : words.status(state));
    coins(shown.flips, you).forEach((coin, i) => setText(yours[i], coin, "innerHTML"));
    setText($("bob"), coins(shown.flips, bob).join(""), "innerHTML");
    for (const who of ["you", "bob"]) setText($(`${who}-left`), words.toGo(progress(shown.flips, state[who])));
    setText($("strip"), strip(shown), "innerHTML");
    setText($("panel"), panel(state), "innerHTML");
    $("player").hidden = !state.unlocked;
    setEnabled(flips, game.canPlay());

    page.show({
      seed,
      values: { you, first },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged: first === "bob",
      run: games ? { num: won.you, den: games, about: words.percent(won.you / games) } : null,
      exact: { ...answer(first), unit: words.best },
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

  yours.forEach((coin, i) => coin.addEventListener("click", move(() => game.turn(i))));
  $("flip").addEventListener("click", () => {
    move(game.act)();
    if (winner(state) === "you") page.celebrate($("strip"));
  });
  page.onChoice("first", move((first) => game.restart({ first })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(page.guess);
  player.draw();
}
