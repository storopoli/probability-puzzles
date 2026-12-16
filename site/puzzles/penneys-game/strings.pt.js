// The words of this page that change as it is played, in Portuguese.

import { formatNumber } from "../../strings.pt.js";
import { exact, progress, winner } from "./sim.js";

const sides = { H: "Cara", T: "Coroa" };
const wins = { you: "você ganha", bob: "Bob ganha" };

/** HHT is CCK here: C is cara, for heads, and K is coroa, for tails. */
const named = (pattern) => pattern.replaceAll("H", "C").replaceAll("T", "K");

export const words = {
  sides,
  wins,
  offer: ({ games }) => (games < 1000 ? "Jogar 1.000 vezes" : "Jogar mais 1.000"),
  playing: ({ goal }) => `Jogando até completar ${formatNumber(goal)} jogos.`,
  toGo: (fit) => (fit < 3 ? `mais ${3 - fit}` : "ganhou!"),

  status(state) {
    const { first, flips, isRun } = state;
    const [you, bob] = [state.you, state.bob].map(named);
    if (you === bob) return `Bob já escolheu ${bob}. Toque em uma das suas moedas.`;
    if (!flips) {
      const both = first === "you" ? `Você escolhe ${you}. Bob responde ${bob}.` : `Bob escolhe ${bob}. Você responde ${you}.`;
      return `${both} Toque nas suas moedas para mudar.`;
    }
    const who = winner(state);
    if (who) {
      return `${isRun ? "Último jogo: " : ""}${named(state[who])} saiu depois de ${flips.length} jogadas, e ${wins[who]}${who === "you" ? "!" : "."}`;
    }
    const next = Object.keys(wins)
      .filter((one) => progress(flips, state[one]) === 2)
      .map((one, i) => `${i ? "se for" : " Se a próxima for"} ${sides[state[one][2]].toLowerCase()}, ${wins[one]}`);
    return `${sides[flips.at(-1)]}.${next.join(", e ") || " Ninguém está a uma jogada de ganhar"}.`;
  },

  tally({ won, you, bob, revealed }) {
    const { num, den } = exact(you, bob);
    const score = `Vitórias: você ${formatNumber(won.you)}, Bob ${formatNumber(won.bob)}.`;
    return revealed && you !== bob ? `${score} Exato: com ${named(you)} contra ${named(bob)}, você ganha ${num} em ${den}.` : score;
  },
  best: "no máximo",
  percent: (share) => `≈ ${Math.round(100 * share)}%`,
};
