// The words of this page that change in play.

export const words = {
  offer: "Draw the rest for me",
  offerCrowd: "Fill 200 urns",
  playing: ({ isCrowd }) => (isCrowd ? "Filling 200 urns." : "Drawing until there are 100 balls."),

  /** The last draw, or how the urn or the crowd ended. */
  status({ start, balls, path, draws, isByHand, isCrowd, ends }, hits) {
    if (isCrowd) return `Every thin line is an urn. ${hits} of ${ends.length} reached 75 pink balls.`;
    if (!draws) return `${start} pink and ${start} yellow in the urn. Draw a ball.`;
    const n = 2 * start + draws;
    const share = `${path[draws]} of the ${n} balls are pink.`;
    if (n === balls.length) return `${share} Draw again for a new urn.`;
    if (!isByHand) return share;
    return balls[n - 1].isPink
      ? "Pink! It goes back, and one more pink ball goes in."
      : "Yellow! It goes back, and one more yellow ball goes in.";
  },

  pink: "pink",
  yellow: (n) => "yellow",
  millions: (n) => `in ${n} million`,
  percent: (share) => `${Number((100 * share).toFixed(1))}%`,
};
