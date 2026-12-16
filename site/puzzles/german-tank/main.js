// The page: passes taps to the game and draws it.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { createGame } from "./game.js";
import { answer, BEST, RULES } from "./sim.js";
import { words } from "./strings.en.js";
import { chart, tanks } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, Number(page.values.caught));
  const { state } = game;
  let { guess } = page; // stands for a rule, so it outlives a change of tanks
  const mine = () => guess ?? BEST;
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
    // Confetti is for the rule that is right on average.
    onEnd: () => mine() === BEST && page.celebrate($("chart")),
  });

  function render() {
    const isPlaying = player.isPlaying();
    const { seed, caught, raids, sum, revealed } = state;
    $("status").setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("status"), isPlaying ? words.playing(state) : words.status(state));
    setText($("tanks"), tanks(state), "innerHTML");
    setText($("act"), words.act(state));
    setText($("chart"), chart(state, mine()), "innerHTML");
    $("player").hidden = !state.unlocked;

    for (const text of document.querySelectorAll("[data-rule]")) text.hidden = text.dataset.rule !== String(caught);
    page.show({
      seed,
      values: { caught },
      guess,
      unit: answer.unit,
      isRevealed: revealed,
      isChanged: caught !== 4,
      run: raids ? { words: words.tenth(RULES[mine()](sum / raids, caught)), unit: words.unit(raids) } : null,
      exact: answer,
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

  $("act").addEventListener("click", () => {
    move(game.act)();
    // And for a raid by hand that comes close, once the answer is out.
    if (state.revealed && game.isClose()) page.celebrate($("tanks"));
  });
  page.onChoice("caught", move((value) => game.restart({ caught: Number(value) })));
  page.onChoice("guess", move((value) => { guess = value; }));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  player.draw();
}
