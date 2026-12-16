// The words of this page that change as it is played, in Portuguese.

import { fits, sexOf } from "./sim.js";

const DAYS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

/** "Mais velho: menino", or "menino de terça" when the days count. */
const describe = (age, child, clue) => {
  const end = sexOf(child, clue) === "boy" ? "o" : "a";
  return `Mais ${age}${end}: menin${end}${clue === "tuesday" ? ` de ${DAYS[child % 7]}` : ""}.`;
};

export const words = {
  offer: "Conhecer 1.000 famílias",

  status({ clue, families, kept, both, queued, isMany }) {
    if (queued) return "Conhecendo 1.000 famílias.";
    if (isMany) return `A pista vale para ${kept} das 1.000. Em ${both} dessas, os dois são meninos.`;
    const last = families.at(-1);
    if (!last) return `${clue === "tuesday" ? "196" : "Quatro"} tipos de família, todos igualmente prováveis.`;
    const [older, younger] = last;
    return `${describe("velh", older, clue)} ${describe("nov", younger, clue)} ${fits(clue, last) ? "A pista vale." : "Descartada."}`;
  },

  met: "Famílias",
  kept: "Pista vale",
  both: "Dois meninos",
  percent: (share) => `≈ ${Math.round(100 * share)}%`,
};
