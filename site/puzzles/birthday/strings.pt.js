// The words of this page that change as it is played, in Portuguese.

import { formatNumber } from "../../strings.pt.js";
import { exact, findMatches, pairCount } from "./sim.js";

const noun = (n, one, many = `${one}s`) => (n === 1 ? one : many);
const pairs = (n) => noun(n, "par", "pares");
const pairsAmong = (n) => `${formatNumber(pairCount(n))} ${pairs(pairCount(n))}`;

/** A day in words, from 2018: 365 days, of which the first is a Monday. */
const inDate = (options) => {
  const format = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", ...options });
  return (day) => format.format(Date.UTC(2018, 0, day + 1));
};
const weekday = inDate({ weekday: "long" });
const date = inDate({ day: "numeric", month: "long" });

/** When somebody was born under each rule, by its number of days. */
const BORN = {
  365: (day) => `em ${date(day).replace(/^1 /, "1º ")}`,
  30: (day) => `no dia ${day + 1}`,
  7: (day) => `em um${day % 7 < 5 ? "a" : ""} ${weekday(day)}`,
};

export const words = {
  offer: "Encher a sala",
  offerMany: "Encher 1.000 salas",
  playing: "Enchendo 1.000 salas.",

  status({ room, n, days, isAutomatic }) {
    if (!room.length) return "A sala está vazia. Deixe o pessoal entrar.";
    const when = (person) => BORN[days](room[person]);
    const both = ([a, b]) => `As pessoas ${a + 1} e ${b + 1} nasceram ${when(a)}.`;
    const matches = findMatches(room);
    if (room.length === n) {
      const opening = isAutomatic ? "Esta foi a última sala." : "A sala encheu.";
      return `${opening} ${matches.length ? both(matches[0]) : `Nenhuma coincidência em ${pairsAmong(n)}.`}`;
    }
    const last = room.length - 1;
    const newest = matches.find(([, later]) => later === last);
    return newest ? `Coincidência! ${both(newest)}` : `A pessoa ${last + 1} nasceu ${when(last)}.`;
  },

  people: (n) => noun(n, "pessoa"),
  pairs,
  month: (day) => date(day).split(" ")[2].slice(0, 3),
  cell: (day, days) => (days === 7 ? weekday(day).slice(0, 3) : day + 1),

  tally: ({ rooms, matched }) =>
    `${formatNumber(rooms)} ${noun(rooms, "sala")}, coincidência em ${formatNumber(matched)}.`,

  result({ n, days }) {
    const p = exact(n, days);
    const percent = p < 0.9995 ? `cerca de ${(p * 100).toFixed(1).replace(".", ",")}%` : "mais de 99,9%";
    const chance = p === 1 ? "A coincidência é certa" : `A chance de coincidência é de ${percent}`;
    return `${n} pessoas formam ${pairsAmong(n)}. ${chance}.`;
  },
};
