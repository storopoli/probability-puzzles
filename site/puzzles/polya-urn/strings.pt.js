// The words of this page that change in play, in Portuguese.

import { formatNumber } from "../../strings.pt.js";

const yellow = (n) => (n === 1 ? "amarela" : "amarelas");

export const words = {
  offer: "Sortear o resto",
  offerCrowd: "Encher 200 urnas",
  playing: ({ isCrowd }) => (isCrowd ? "Enchendo 200 urnas." : "Sorteando até chegar a 100 bolas."),

  status({ start, balls, path, draws, isByHand, isCrowd, ends }, hits) {
    if (isCrowd) return `Cada linha fina é uma urna. ${hits} de ${ends.length} ${hits === 1 ? "chegou" : "chegaram"} a 75 bolas rosa.`;
    if (!draws) return `${start} rosa e ${start} ${yellow(start)} na urna. Sorteie uma bola.`;
    const n = 2 * start + draws;
    const share = `${path[draws]} das ${n} bolas ${path[draws] === 1 ? "é" : "são"} rosa.`;
    if (n === balls.length) return `${share} Sorteie de novo para ter uma urna nova.`;
    if (!isByHand) return share;
    return balls[n - 1].isPink
      ? "Rosa! Ela volta, e entra mais uma bola rosa."
      : "Amarela! Ela volta, e entra mais uma bola amarela.";
  },

  pink: "rosa",
  yellow,
  millions: (n) => `em ${n} milhões`,
  percent: (share) => `${formatNumber(Number((100 * share).toFixed(1)))}%`,
};
