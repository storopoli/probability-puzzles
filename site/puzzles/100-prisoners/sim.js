// A search, the loops, and the exact answers. Prisoners and boxes count from 0
// here and from 1 on the page. `boxes` lists the number in each box.

import { words } from "./strings.en.js";

/**
 * The boxes a prisoner opens, up to their own number or the last try: those of
 * a list, or their own box and then the box that each number leads to.
 */
export function search(boxes, prisoner, list) {
  const path = [];
  let box = list ? list[0] : prisoner;
  do {
    path.push(box);
    box = list ? list[path.length] : boxes[box];
  } while (boxes[path.at(-1)] !== prisoner && path.length < boxes.length / 2);
  return path;
}

/** The loops that the numbers make, each from its lowest box. */
export function loopsOf(boxes) {
  const seen = new Set();
  return boxes.flatMap((_, box) => {
    const loop = [];
    for (; !seen.has(box); box = boxes[box]) {
      seen.add(box);
      loop.push(box);
    }
    return loop.length ? [loop] : [];
  });
}

/** The formula the derivation ends with: the chance that all `n` go free. */
export function exact(n, plan) {
  if (plan === "random") return 0.5 ** n;
  let free = 1;
  for (let k = n / 2 + 1; k <= n; k += 1) free -= 1 / k;
  return free;
}

/** That chance in hundredths, or as it is when that would be 0. */
export function answer(n, plan) {
  if (plan === "follow") return { num: Math.round(100 * exact(n)), den: 100 };
  return n === 10 ? { num: 1, den: 1024 } : { num: 0, unit: words.zero };
}
