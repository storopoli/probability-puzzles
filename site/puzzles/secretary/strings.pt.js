// The words of this page that change as it is played, in Portuguese.

import { formatNumber } from "../../strings.pt.js";
import { N, rankSoFar } from "./sim.js";

const best = (rank) => (rank > 1 ? `${rank}º melhor` : "melhor");

export const words = {
  act({ seen, hired, isPlan }) {
    if (hired !== null) return isPlan ? "Jogar à mão" : "Jogar de novo";
    if (!seen) return "Virar a primeira";
    return seen < N ? "Próximo" : "Dispensar";
  },
  offer: ({ plans }) => (plans.some(Boolean) ? "Jogar mais 1.000" : "Jogar 1.000 vezes"),
  playing: "O plano joga 1.000 vezes.",

  status({ order, seen, hired, isPlan, pass }) {
    if (hired !== null) {
      const top = order.indexOf(1);
      const who = isPlan ? "Último jogo: o plano" : "Você";
      if (hired === top) return `${who} contratou o melhor dos ${N}!`;
      if (isPlan && hired < 0) return `Último jogo: ninguém contratado. O melhor era um dos ${pass} primeiros.`;
      const whom = hired < 0 ? "não contratou ninguém" : `contratou o ${best(order[hired])}`;
      return `${who} ${whom}. O melhor ${isPlan ? "veio depois" : `era o candidato ${top + 1}`}.`;
    }
    if (!seen) return `${N} candidatos, na ordem em que chegam.`;
    if (seen === 1) return "O candidato 1 é o melhor até agora, como o primeiro sempre é.";
    const rank = rankSoFar(order, seen - 1);
    const left = N - seen;
    const next = left ? `${left > 1 ? "Faltam" : "Falta"} ${left}.` : "Se dispensar, você não contrata ninguém.";
    return `O candidato ${seen} é o ${best(rank)} até agora${rank > 1 ? "." : "!"} ${next}`;
  },

  rank: (rank) => `${rank}º`,
  so: ["agora", "geral"],
  kinds: ["O melhor", "Outro", "Ninguém"],
  yours: "Contratados nos seus jogos",
  plans(...counts) {
    const [games, top, other, nobody] = counts.map(formatNumber);
    return `Em ${games} jogos, o plano contratou o melhor em ${top}, outro em ${other} e ninguém em ${nobody}.`;
  },
  percent: (share) => `≈ ${Math.round(100 * share)}%`,
};
