// The words of strings.en.js in Brazilian Portuguese. GLOSSARY.pt.md has the
// terms to use on every page.

const numbers = new Intl.NumberFormat("pt-BR");

/** 1000 becomes "1.000". */
export const formatNumber = (n) => numbers.format(n);

const ratio = (num, den) => `${num} em ${den}`;

export const strings = {
  ratio,
  language: "Idioma",
  siteName: "Enigmas de probabilidade",
  siteDescription:
    "Perguntas de probabilidade que enganam quase todo mundo. Experimente cada uma no navegador antes de ler a explicação.",
  hook: "Perguntas que enganam quase todo mundo.",
  intro: "Experimente cada uma antes de ler a explicação.",
  today: "A pergunta de hoje",
  allPuzzles: "Todos os enigmas",
  answer: "A resposta",
  showAnswer: "Mostrar a resposta",
  guessFirst: "Antes, um palpite",
  guessMade: "Palpite anotado!",
  guessPassed: "Ficou sem palpite",
  yourGuess: "Seu palpite",
  yourRun: "Simulação",
  exact: "Exato",
  noGuess: "sem palpite",
  noRun: "não simulou",
  about: ({ num, den }) => `≈ ${ratio(num, den)}`,
  changeRules: "Mude as regras",
  changedAnswer: "A resposta com as novas regras",
  math: "A matemática",
  reading: "Para saber mais",
  wikipedia: "Wikipédia",
  previous: "Anterior",
  next: "Próximo",
  seed: "Seed aleatória",
  newSeed: "Nova Seed aleatória",
  copyLink: "Copiar link",
  linkCopied: "Link copiado",
  copyFailed: "Copie o link da barra de endereços",
  pause: "Pausar",
  resume: "Continuar",
  skipToResult: "Pular para o fim",
  reset: "Recomeçar",
  notFoundTitle: "Página não encontrada",
  notFound: "Não há nenhum enigma neste endereço.",
  notFoundLink: "Ver todos os enigmas",
  source: "Código-fonte no GitHub",
};
