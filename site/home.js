// The landing page: shows one puzzle's question, drawn for the day.

import { createRng } from "./lib/rng.js";

/** The index of the puzzle for a date. Everyone on the same date gets the same one. */
export function drawForDay(date, count) {
  const day = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  return createRng(day, "today").int(count);
}

export function start(document) {
  const questions = [...document.querySelectorAll("[data-today]")];
  const drawn = drawForDay(new Date(), questions.length);
  questions.forEach((question, i) => {
    question.hidden = i !== drawn;
  });
}
