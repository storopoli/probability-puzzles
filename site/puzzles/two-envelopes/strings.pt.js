// The words of this page that change in play, in Portuguese.

import { formatNumber } from "../../strings.pt.js";
import { lead, MOST } from "./sim.js";

const count = (n, noun) => `${formatNumber(n)} ${noun}${n > 1 ? "s" : ""}`;
const rounds = (n) => count(n, "rodada");

/** A share in whole percent, and which way it goes. */
function percent(share) {
  const n = Math.round(100 * share);
  return [`${Math.abs(n)}%`, n < 0 ? "a menos" : "a mais"];
}

export const words = {
  offer: (state) => (state.rounds < 1000 ? "Jogar 1.000 rodadas" : "Jogar mais 1.000"),
  playing: ({ goal }) => `Jogando até completar ${rounds(goal)}.`,

  tile(share, over = "") {
    const [amount, way] = percent(share);
    return { words: amount, unit: way + over };
  },
  // The space holds the number to its "em", so that the label breaks in the same places for any number.
  over: (n) => ` em\u00a0${rounds(n)}`,
  average: " em média",
  whose: ["o seu", "o outro"],

  status(state) {
    if (state.hand) {
      const [mine, other] = state.hand;
      if (!state.move) return `Você tem ${count(mine, "moeda")}. Ficar ou trocar?`;
      return state.move === "swap"
        ? `Você trocou ${count(mine, "moeda")} por ${other} do outro envelope.`
        : `Você ficou com ${count(mine, "moeda")} e deixou ${other} no outro envelope.`;
    }
    if (!state.rounds) return "Os dois envelopes estão fechados. Abra um.";
    const rule = state.limit < MOST ? `trocar com ${state.limit} ou menos` : "sempre trocar";
    return `Depois de ${rounds(state.rounds)}, ${rule} rende ${percent(lead(state)).join(" ")} que ficar.`;
  },
  gain: (n) => (n < 0 ? "−" : "+") + formatNumber(Math.abs(n)),
};
