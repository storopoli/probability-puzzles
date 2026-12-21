// Checks on what a puzzle's folder declares. Each throws an Error that names
// the first thing wrong, so a mistake stops the build.

function check(condition, message) {
  if (!condition) throw new Error(message);
}

const isText = (value) =>
  typeof value === "string" && value.length > 0 && value.trim() === value;

const countWords = (text) => text.split(/\s+/).length;

/** @param {unknown} order the twelve slugs of puzzles.json */
export function validateOrder(order) {
  check(Array.isArray(order) && order.length > 0, "puzzles.json must list slugs");
  for (const slug of order) {
    check(/^[a-z0-9-]+$/.test(slug), `puzzles.json: "${slug}" is not a slug`);
  }
  check(new Set(order).size === order.length, "puzzles.json repeats a slug");
  return order;
}

/** @param {object} puzzle the contents of puzzle.json */
export function validatePuzzle(puzzle, slug) {
  const where = `${slug}/puzzle.json`;
  check(puzzle.slug === slug, `${where}: slug must match the folder`);
  check(typeof puzzle.published === "boolean", `${where}: published must be true or false`);
  for (const field of ["title", "question", "summary"]) {
    check(isText(puzzle[field]), `${where}: ${field} must be trimmed text`);
  }
  check(countWords(puzzle.question) <= 40, `${where}: the question is over 40 words`);

  check(isText(puzzle.guess?.prompt), `${where}: guess.prompt must be trimmed text`);
  const { options } = puzzle.guess;
  check(Array.isArray(options) && options.length >= 2, `${where}: guess.options needs two or more`);
  const isFraction = ({ num, den }) =>
    Number.isInteger(num) && Number.isInteger(den) && num >= 0 && num <= den && den > 0;
  // A count starts at 1, unless the ticket has a label of its own, such as "0%".
  const isCount = (option) =>
    Number.isInteger(option.num) && option.num >= (isText(option.label) ? 0 : 1) && !("den" in option);
  check(
    options.every(isFraction) || options.every(isCount),
    `${where}: the guess options must all be fractions from 0 to 1, or all be counts`,
  );

  for (const [name, spec] of Object.entries(puzzle.params ?? {})) {
    const { values, min, max, initial } = spec;
    const isValid = values
      ? values.includes(initial)
      : [min, max, initial].every(Number.isInteger) && min <= initial && initial <= max;
    check(isValid, `${where}: params.${name} needs an initial value it accepts`);
    check(name !== "seed" && name !== "guess", `${where}: params.${name} is a reserved name`);
  }
  return puzzle;
}

/**
 * A puzzle with the words of its puzzle.pt.json. Numbers and parameters stay
 * those of puzzle.json.
 *
 * @param {object} puzzle the contents of puzzle.json
 * @param {{ title: string, question: string, summary: string,
 *   guess: { prompt: string, labels?: Record<string, string> } }} words
 *   `labels` has the tickets that have words on them, by their English label
 */
export function translatePuzzle(puzzle, { title, question, summary, guess, ...rest }) {
  const where = `${puzzle.slug}/puzzle.pt.json`;
  check(!Object.keys(rest).length, `${where}: ${Object.keys(rest)} is no text, and stays in puzzle.json`);
  const { prompt, labels = {}, ...others } = guess ?? {};
  check(!Object.keys(others).length, `${where}: guess.${Object.keys(others)} is no text, and stays in puzzle.json`);
  const options = puzzle.guess.options.map((option) => {
    if (option.label === undefined) return option;
    const label = labels[option.label] ?? option.label;
    check(label !== option.label || !hasWords(label), `${where}: guess.labels needs "${option.label}"`);
    return { ...option, label };
  });
  const translated = { ...puzzle, title, question, summary, guess: { ...puzzle.guess, prompt, options } };
  try {
    return validatePuzzle(translated, puzzle.slug);
  } catch (error) {
    throw new Error(error.message.replace("puzzle.json", "puzzle.pt.json"));
  }
}

/** Whether markup has anything to read: text, or a name for a screen reader. */
export const hasWords = (markup) =>
  /\p{L}/u.test(markup.replace(/\{\{[^}]*\}\}|<[^>]*>/g, "")) || /\s(aria-label|title|alt)="/.test(markup);

/** The parts of page.html, with those that have words from page.pt.html. */
export function translateParts(parts, words, slug) {
  const where = `${slug}/page.pt.html`;
  for (const name of Object.keys(words)) check(name in parts, `${where}: page.html has no part "${name}"`);
  for (const [name, markup] of Object.entries(parts)) {
    check(name in words || !hasWords(markup), `${where}: the part "${name}" has words to translate`);
    check(!(name in words) || hasWords(markup), `${where}: the part "${name}" has no words, and stays in page.html`);
  }
  return { ...parts, ...words };
}

/**
 * The references with the Wikipedia article and the notes of refs.pt.json.
 * Authors, titles and places stay as they are in print.
 *
 * @param {object[]} refs the contents of refs.json
 * @param {{ wikipedia: object, notes: Record<string, string> }} words the
 *   notes are named by the DOI of their source, its URL, or its title
 */
export function translateRefs(refs, { wikipedia, notes }, slug) {
  const where = `${slug}/refs.pt.json`;
  const nameOf = (ref) => ref.doi ?? ref.url ?? ref.title;
  const isPrimary = ({ kind }) => kind === "primary";
  check(isText(wikipedia?.title), `${where}: wikipedia.title must be trimmed text`);
  check(
    /^https:\/\/(pt|en)\.wikipedia\.org\/wiki\//.test(wikipedia.url),
    `${where}: wikipedia.url must be an article, in English if there is none in Portuguese`,
  );
  const known = refs.filter((ref) => isPrimary(ref) && ref.comment).map(nameOf);
  for (const name of known) check(isText(notes?.[name]), `${where}: notes needs "${name}"`);
  for (const name of Object.keys(notes ?? {})) check(known.includes(name), `${where}: refs.json has no note for "${name}"`);
  return refs.map((ref) =>
    isPrimary(ref) ? { ...ref, comment: notes[nameOf(ref)] } : { kind: ref.kind, ...wikipedia },
  );
}

/** @param {object[]} refs the contents of refs.json */
export function validateRefs(refs, slug) {
  const where = `${slug}/refs.json`;
  check(Array.isArray(refs), `${where} must be a list`);
  for (const [i, ref] of refs.entries()) {
    const at = `${where}[${i}]`;
    check(isText(ref.title), `${at}.title must be trimmed text`);
    if (ref.kind === "wikipedia") {
      check(/^https:\/\/en\.wikipedia\.org\/wiki\//.test(ref.url), `${at}.url must be an article`);
      continue;
    }
    check(ref.kind === "primary", `${at}.kind must be "wikipedia" or "primary"`);
    check(isText(ref.authors) && isText(ref.source), `${at} needs authors and source`);
    check(Number.isInteger(ref.year), `${at}.year must be a number`);
    // A source that is not online says so, and says where it is in print.
    const isPrintOnly = ref.online === false && !ref.doi && !ref.url && isText(ref.locator);
    check(
      isPrintOnly || /^10\.\d{4,9}\/\S+$/.test(ref.doi ?? "") || /^https:\/\//.test(ref.url ?? ""),
      `${at} needs a DOI or an https URL`,
    );
  }
  check(refs.some((ref) => ref.kind === "wikipedia"), `${where} has no wikipedia entry`);
  check(refs.some((ref) => ref.kind === "primary" && ref.online !== false), `${where} has no primary entry`);
  return refs;
}
