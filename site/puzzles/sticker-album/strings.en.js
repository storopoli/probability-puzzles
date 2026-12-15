// The words of this page that change as it is played.

import { formatNumber } from "../../strings.en.js";

const count = (n, noun) => `${formatNumber(n)} ${noun}${n === 1 ? "" : "s"}`;
const packets = (n) => count(n, "packet");

export const words = {
  offer: "Fill the album for me",
  offerMany: "Fill 1,000 more albums",
  playing: ({ queued }) => (queued ? "Filling 1,000 albums." : "Opening packet after packet."),

  /** What was in the packet, or how the album ended. */
  status(state) {
    if (!state.packets) return `An empty album with ${state.n} slots. Open a packet.`;
    const left = state.n - state.album.size;
    if (!left) return `The album is full after ${packets(state.packets)}.`;
    const isNew = state.fresh.length;
    const found = [
      isNew && count(isNew, "new sticker"),
      isNew < state.size && count(state.size - isNew, "duplicate"),
    ];
    const end = left > 10 ? "" : ` ${count(left, "slot")} to go.`;
    return `Packet ${formatNumber(state.packets)}: ${found.filter(Boolean).join(" and ")}.${end}`;
  },

  counts: ({ size, packets, album }) => [
    [packets, packets === 1 ? "packet" : "packets"],
    [album.size, "filled"],
    [packets * size - album.size, "duplicates"],
  ],
  full: "Full",
  half: "Half",
  packets,

  /** What the curve shows, once an album has been filled. */
  tally({ albums, half, tail }) {
    if (albums.length === 1) {
      return `Half the album took ${packets(half)}. The last 10 slots took ${formatNumber(tail)}, the yellow stretch.`;
    }
    const [least, most] = [Math.min(...albums), Math.max(...albums)].map(formatNumber);
    return `${count(albums.length, "album")} filled, piled up by the packets they took. The luckiest took ${least}, the unluckiest ${most}.`;
  },
  one: "packets", // under the count of a single album
  average: "on average",
};
