// The words of this page that change as it is played, in Portuguese.

import { formatNumber } from "../../strings.pt.js";
import { MILLION, prize } from "./sim.js";

const tenth = (x) => formatNumber(Number(x.toFixed(1)));

export const words = {
  tenth,
  guessed: (guess) => `seu palpite: ${formatNumber(guess)}`,
  exactly: (mean) => `exato: ${mean}`,
  biggest: (tails, isAll) =>
    `${isAll ? "toda a banca" : "o maior prêmio"}, depois de ${tails} coroa${tails === 1 ? "" : "s seguidas"}`,

  coins: "moedas",
  average: "moedas em média",
  noLimit: { words: "Sem limite", unit: "para a média" },
  offer: ({ me: { games } }) =>
    games < 1000 ? "Jogar 1.000 vezes" : games < MILLION ? "Jogar 1 milhão" : "Mais 20 jogadores",
  playing: ({ crowd, goal }) =>
    crowd[0] ? "Mais 20 jogadores, com um milhão de jogos cada um." : `Jogando até completar ${formatNumber(goal)} jogos.`,

  status({ length, flips, isByHand, me, crowd, bank }, guess) {
    if (crowd[0]) {
      const [low, high] = [Math.min, Math.max].map((pick) => tenth(pick(...crowd.map(({ average }) => average))));
      return `Cada linha fina é um jogador. As médias vão de ${low} a ${high} moedas.`;
    }
    const pays = (flip) => `${formatNumber(prize(flip, bank))} moedas`;
    if (isByHand) {
      if (!flips) return "Cara paga 2 moedas. Jogue a moeda.";
      return flips < length
        ? `Coroa! Agora cara paga ${pays(flips + 1)}.`
        : `Cara! Você ganha ${pays(flips)}. Jogue de novo.`;
    }
    if (!guess) return `Você ganhou ${formatNumber(me.total)} moedas em ${formatNumber(me.games)} jogos.`;
    const gain = me.total - guess * me.games;
    return `Pagando ${formatNumber(guess)} moedas por jogo, você teria ${gain < 0 ? "perdido" : "ganhado"} ${formatNumber(Math.abs(gain))} moedas.`;
  },
};
