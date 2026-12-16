// The words of this page that change as it is played, in Portuguese.

import { formatNumber } from "../../strings.pt.js";

const count = (n, noun) => `${formatNumber(n)} ${noun}${n === 1 ? "" : "s"}`;
const flips = (n) => count(n, "jogada");

export const words = {
  offer: "Jogar até o fim",
  offerCrowd: "Chamar 200 jogadores",

  playing: ({ queued, coins }) =>
    queued ? `200 jogadores, com ${coins} moedas cada um.` : "Jogando até um dos lados ficar sem nada.",

  status({ path, flips: n, isByHand, crowd, games, broke }) {
    if (crowd.length) return `Cada linha fina é um jogador. Dos ${games}, ${broke} ${broke === 1 ? "quebrou" : "quebraram"}.`;
    const coins = path[n];
    if (!n) return `Você tem ${coins} moedas. Jogue a moeda.`;
    if (!coins) return `Você quebrou depois de ${flips(n)}. Jogue outra vez.`;
    if (n === path.length - 1) return `A banca quebrou depois de ${flips(n)}! Jogue outra vez.`;
    if (!isByHand) return `Você tem ${count(coins, "moeda")} depois de ${flips(n)}.`;
    return coins > path[n - 1] ? "Cara. Você ganha uma moeda." : "Coroa. A banca ganha uma moeda.";
  },

  yours: "com você",
  theirs: "com a banca",
  wentBroke: "sem nada",
  wonAll: "com tudo",
  flips,
  percent: (share) => `≈ ${Math.round(100 * share)}%`,
};
