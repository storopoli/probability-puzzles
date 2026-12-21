// The words of this page that change as it is played, in Portuguese.

import { formatNumber } from "../../strings.pt.js";

const times = (n) => (n === 1 ? "uma vez" : `${formatNumber(n)} vezes`);

export const words = {
  playing: "Jogando 1.000 rodadas.",
  offer: "Jogar mais 1.000",
  switched: "Trocou",
  stayed: "Ficou",

  prompt(round) {
    if (!round) return "Escolha uma porta.";
    if (round.isAutomatic) {
      return "Esta foi a última rodada. Escolha uma porta para jogar de novo.";
    }
    const { pick, closed, opened, strategy, final, outcome } = round;
    const shown = `O apresentador abre a porta ${opened[0] + 1}`;
    if (!outcome) {
      return `${shown}: uma cabra. Ficar com a ${pick + 1} ou trocar pela ${closed + 1}?`;
    }
    if (outcome === "void") {
      return `${shown}: o carro. Esta rodada não vale. Escolha uma porta de novo.`;
    }
    const move = strategy === "switch" ? "trocou pela" : "ficou com a";
    const prize = outcome === "won" ? "ganhou o carro" : "levou uma cabra";
    return `Você ${move} porta ${final + 1} e ${prize}. Escolha uma porta de novo.`;
  },

  tally: (name, { won, played }) => `${name} ${times(played)}, ganhou ${formatNumber(won)}.`,
  voided: (n) => `O carro apareceu ${times(n)}.`,

  door: (door, content, isYours) =>
    `Porta ${door + 1}, ${content ? `aberta: ${content === "car" ? "carro" : "cabra"}` : "fechada"}${isYours ? ", sua" : ""}`,
};
