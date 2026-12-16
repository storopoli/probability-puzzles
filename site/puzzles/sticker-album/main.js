// The sticker album on the page: passes taps to the game and draws its state.

import { openPage, setText, wirePlayer } from "../../lib/page.js";
import { readGuess } from "../../lib/url.js";
import { formatNumber } from "../../strings.en.js";
import { createGame, TICKETS } from "./game.js";
import { words } from "./strings.en.js";
import { album, packet, progress } from "./view.js";

export function start(document, window) {
  const page = openPage(document, window);
  const $ = (id) => document.getElementById(id);
  const game = createGame(page.seed, Number(page.values.n), Number(page.values.size));
  const { state } = game;

  const player = wirePlayer(window, {
    root: $("stage"),
    label: () => (game.isFull() ? words.offerMany : words.offer),
    rate: 250,
    step: game.step,
    isDone: game.isDone,
    isWaiting: () => state.queued > 0,
    replay: game.queueAlbums,
    reset: game.restart,
    render,
    onEnd: () => page.celebrate($("album")),
  });

  function render() {
    const isPlaying = player.isPlaying();
    // Nothing flickers while the packets fly: the one on show stays closed.
    const shown = isPlaying ? { ...state, packet: [], fresh: [] } : state;
    for (const id of ["status", "tally"]) $(id).setAttribute("aria-live", isPlaying ? "off" : "polite");
    setText($("status"), isPlaying ? words.playing(state) : words.status(state));
    setText($("packet"), packet(shown), "innerHTML");
    if (!isPlaying || !state.queued) {
      setText($("album"), album(shown), "innerHTML");
      setText($("progress"), progress(state), "innerHTML");
    }
    const { seed, n, size, rule, albums, average } = state;
    setText($("tally"), albums.length ? words.tally(state) : "");
    $("player").hidden = !state.unlocked;

    for (const text of document.querySelectorAll("[data-rule]")) text.hidden = text.dataset.rule !== rule;
    for (const [i, ticket] of $("guess").querySelectorAll("input").entries()) {
      ticket.value = TICKETS[rule][i];
      setText(ticket.nextElementSibling, formatNumber(ticket.value));
    }
    const mean = albums.reduce((sum, packets) => sum + packets, 0) / albums.length;
    page.show({
      seed,
      values: { n, size },
      guess: game.currentGuess(),
      isRevealed: state.revealed,
      isChanged: rule !== "980/7",
      run: albums.length ? { num: Math.round(mean), unit: albums.length > 1 ? words.average : words.one } : null,
      exact: { num: Math.round(average), unit: words.average },
    });
  }

  /** A move stops the run, changes the game and draws it. */
  const move = (change) => (value) => {
    player.pause();
    change(value);
    player.draw();
  };

  $("open").addEventListener("click", () => {
    move(game.openPacket)();
    if (game.isFull()) page.celebrate($("album"));
  });
  page.onChoice("n", move((n) => game.restart({ n: Number(n) })));
  page.onChoice("size", move((size) => game.restart({ size: Number(size) })));
  page.onChoice("guess", move(game.guess));
  page.onReveal(move(game.reveal));
  page.onNewSeed(move((seed) => game.restart({ seed })));
  game.guess(readGuess(window.location.search, TICKETS[state.rule].map(String)));
  player.draw();
}
