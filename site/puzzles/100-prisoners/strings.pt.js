// The words of this page that change as it is played, in Portuguese.

import { formatNumber } from "../../strings.pt.js";

const failed = (fates) => fates.filter((isFound) => !isFound).length;
const missedOf = (missed, n) => `${missed} dos ${n} ${missed === 1 ? "falhou" : "falharam"}`;

export const words = {
  act({ n, plan, fates, path, tries, prisoner }) {
    if (fates.length === n) return "Embaralhar as caixas";
    return plan === "random" ? "Abrir uma ao acaso" : `Abrir a caixa ${(path[tries] ?? prisoner + 1) + 1}`;
  },
  offer({ n, plan, fates, prisoner }) {
    if (fates.length === n) return "Testar mais 1.000 prisões";
    if (fates.length > prisoner) return "Mandar todos os outros";
    return plan === "random" ? "Abrir por mim" : "Seguir por mim";
  },
  playing: ({ queued, isCount }) =>
    queued ? "Testando 1.000 prisões." : isCount ? "Os outros entram, um por um." : "Abrindo uma caixa depois da outra.",

  status({ n, plan, boxes, fates, path, tries, prisoner, isCount, isMany }) {
    const missed = failed(fates);
    const who = prisoner + 1;
    if (isCount) {
      if (fates.length < n) return `${fates.length} dos ${n} já ${fates.length === 1 ? "entrou" : "entraram"}.`;
      if (isMany) return `A última prisão: ${missed ? missedOf(missed, n) : `todos os ${n} saíram livres`}.`;
      if (!missed) return `Todos os ${n} acharam o seu número. Estão livres!`;
      if (plan === "random") return `${missedOf(missed, n)}. Ninguém sai livre.`;
      return `Um ciclo tem ${missed} caixas. Os ${missed} prisioneiros dele falharam.`;
    }
    if (!tries) return `O prisioneiro ${who} procura o número ${who}.`;
    const holds = boxes[path[tries - 1]] + 1;
    const found = `A caixa ${path[tries - 1] + 1} tem o ${holds}`;
    if (holds === who) return `${found}! O prisioneiro ${who} usou ${tries} de ${n / 2} tentativas.`;
    if (tries === n / 2) return `${found}. Era a última tentativa. O prisioneiro ${who} falhou.`;
    return plan === "random" ? `${found}, e não o ${who}.` : `${found}. Então a próxima é a caixa ${holds}.`;
  },

  sides: ({ n, fates, tries, prisoner, isCount }) =>
    isCount
      ? { Acharam: fates.length - failed(fates), Falharam: failed(fates) }
      : { Prisioneiro: prisoner + 1, "Ainda abre": n / 2 - tries },

  bars: ({ plan, isCount }) =>
    plan === "follow" ? "As mesmas caixas, ciclo por ciclo" : isCount ? "Cada quadrado é um prisioneiro" : "Sem ciclos agora, só sorte",
  mark: (n, isAll) => (isAll ? "todos" : `${n / 2} tentativas`),
  tally: ({ prisons, freed }) => `${formatNumber(prisons)} prisões, todos livres em ${formatNumber(freed)}.`,
  percent: (share) => (share ? `≈ ${Math.round(100 * share) || Math.max(100 * share, 0.1).toFixed(1).replace(".", ",")}%` : "nunca"),
  zero: "ou quase",
};
