// Words shared by every page, for the build and for the browser. A puzzle
// keeps its own words in its own folder.

const numbers = new Intl.NumberFormat("en");

/** 1000 becomes "1,000". */
export const formatNumber = (n) => numbers.format(n);

export const strings = {
  siteName: "Probability puzzles",
  siteDescription:
    "Probability questions that fool almost everyone. Play each one in the browser before you read why.",
  hook: "Questions that fool almost everyone.",
  intro: "Play each one before you read why.",
  today: "Today’s question",
  allPuzzles: "All the puzzles",
  skipGuess: "Skip the guess",
  answer: "The answer",
  showAnswer: "Show the answer",
  yourGuess: "Your guess",
  yourRun: "Your run",
  exact: "Exact",
  noGuess: "no guess",
  noRun: "not played",
  changeRules: "Change the rules",
  changedAnswer: "The answer under the new rules",
  math: "The math",
  reading: "Further reading",
  wikipedia: "Wikipedia",
  previous: "Previous",
  next: "Next",
  seed: "Seed",
  newSeed: "New seed",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  copyFailed: "Copy the link from the address bar",
  pause: "Pause",
  resume: "Continue",
  skipToResult: "Skip to the result",
  reset: "Reset",
  speed: "Speed",
  speeds: { 0.5: "Half speed", 1: "Normal speed", 2: "Double speed" },
  notFoundTitle: "Page not found",
  notFound: "There is no puzzle at this address.",
  notFoundLink: "See all the puzzles",
  source: "Source code on GitHub",
};
