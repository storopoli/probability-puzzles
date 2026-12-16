// The words of this page that change as it is played, in Portuguese.

import { formatNumber } from "../../strings.pt.js";

const noun = (n, one) => (n === 1 ? one : `${one}s`);
const count = (n, one) => `${formatNumber(n)} ${noun(n, one)}`;
const packets = (n) => count(n, "pacotinho");

export const words = {
  offer: "Completar para mim",
  offerMany: "Completar mais 1.000",
  playing: ({ queued }) => (queued ? "Completando 1.000 álbuns." : "Abrindo um pacotinho atrás do outro."),

  status(state) {
    if (!state.packets) return `Um álbum vazio com ${state.n} espaços. Abra um pacotinho.`;
    const left = state.n - state.album.size;
    if (!left) return `O álbum ficou completo com ${packets(state.packets)}.`;
    const isNew = state.fresh.length;
    const again = state.size - isNew;
    const found = [
      isNew && `${count(isNew, "figurinha")} ${noun(isNew, "nova")}`,
      again && count(again, isNew ? "repetida" : "figurinha") + (isNew ? "" : ` ${noun(again, "repetida")}`),
    ];
    const end = left > 10 ? "" : ` Falta${left > 1 ? "m" : ""} ${count(left, "espaço")}.`;
    return `Pacotinho ${formatNumber(state.packets)}: ${found.filter(Boolean).join(" e ")}.${end}`;
  },

  counts: ({ size, packets, album }) => [
    [packets, noun(packets, "pacotinho")],
    [album.size, noun(album.size, "colada")],
    [packets * size - album.size, noun(packets * size - album.size, "repetida")],
  ],
  full: "Cheio",
  half: "Metade",
  packets,

  tally({ albums, half, tail }) {
    if (albums.length === 1) {
      return `Metade do álbum levou ${packets(half)}. Os últimos 10 espaços levaram ${formatNumber(tail)}, o trecho amarelo.`;
    }
    const [least, most] = [Math.min(...albums), Math.max(...albums)].map(formatNumber);
    return `${formatNumber(albums.length)} álbuns cheios, em pilhas pelo total de pacotinhos. O mais sortudo levou ${least}, e o mais azarado, ${most}.`;
  },
  one: "pacotinhos",
  average: "em média",
};
