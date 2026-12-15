// The celebration: a burst of confetti from a winning door, a match or an
// answer. It is only ever a response to the reader, and it stays out of the
// way: nothing to read, nothing to tap, nothing left behind.

import { createRng } from "./rng.js";

const PIECES = 80;
const LASTS = 2600; // milliseconds, a little over the longest fall in styles.css

/** How each piece flies: sideways, up, down again, its turns and its delay. */
export function flights(seed, count = PIECES) {
  const rng = createRng(seed, "confetti");
  const between = (from, to) => Math.round(from + rng.float() * (to - from));
  return Array.from({ length: count }, () => ({
    "--x": `${between(-190, 190)}px`,
    "--up": `${between(-230, -40)}px`,
    "--down": `${between(160, 460)}px`,
    "--turn": `${between(-900, 900)}deg`,
    "--wait": `${between(0, 160)}ms`,
  }));
}

/**
 * Throw confetti from the middle of `target`. While it is in the air, the
 * stylesheet also runs the lights of the stall and spins the wheel. Readers
 * who prefer less motion get none of it.
 */
export function celebrate(document, window, target) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { left, top, width, height } = target.getBoundingClientRect();
  const sky = document.createElement("div");
  sky.className = "confetti";
  sky.setAttribute("aria-hidden", "true");
  for (const flight of flights(Math.round(window.performance.now()))) {
    const piece = document.createElement("i");
    piece.style.left = `${left + width / 2}px`;
    piece.style.top = `${top + height / 2}px`;
    for (const [name, value] of Object.entries(flight)) piece.style.setProperty(name, value);
    sky.append(piece);
  }
  document.body.append(sky);
  window.setTimeout(() => sky.remove(), LASTS);
}
