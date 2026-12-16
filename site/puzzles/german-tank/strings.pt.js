// The words of this page that change in play, in Portuguese.

import { formatNumber } from "../../strings.pt.js";
import { exact } from "./sim.js";

const tenth = (x) => formatNumber(Number(x.toFixed(1)));

export const words = {
  tenth,
  act: ({ shown, caught }) => (shown === caught ? "Nova incursão" : "Capturar um tanque"),
  offer: ({ raids }) => (raids < 1000 ? "Fazer 1.000 incursões" : "Fazer mais 1.000"),
  playing: ({ goal }) => `Fazendo incursões até chegar a ${formatNumber(goal)}.`,

  status({ tanks, shown, caught, raids, sum }) {
    if (!shown) {
      if (!raids) return "Nenhum número ainda. Capture um tanque.";
      return `Incursões até agora: ${formatNumber(raids)}. Em média, o palpite da melhor regra é ${tenth(exact(sum / raids, caught))} tanques.`;
    }
    const last = tanks[shown - 1];
    if (shown === 1) return `Número ${last}. O exército tem pelo menos esse tanto de tanques.`;
    const largest = Math.max(...tanks.slice(0, shown));
    return `${largest > last ? `Número ${last}. O maior é ${largest}` : `O número ${last} é o maior`}, então o melhor palpite é ${Math.round(exact(largest, shown))} tanques.`;
  },

  guess: (guess, isAverage) => (isAverage ? `${tenth(guess)} em média` : Math.round(guess)),
  unit: (raids) => (raids > 1 ? "tanques em média" : "tanques, numa incursão"),
  tanks: "tanques",
};
