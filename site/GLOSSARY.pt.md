# Glossary for the Portuguese pages

The words the Portuguese edition uses for the things that come back from page
to page. It is for whoever translates the next puzzle, and the build does not
copy it to the site.

## How it sounds

Brazilian Portuguese, to one reader called "você". Plain and warm, the way one
would explain the puzzle to a friend. Translate what a sentence says, not its
words: every claim, number and name stays, and none is added.

- Sentence case in titles and buttons.
- "Se" or an active verb where English has a passive: "a rodada não vale", not
  "a rodada é invalidada".
- No dash inside a sentence. Use a comma, a colon or a full stop.
- Not "assumir" for assume (supor), "eventualmente" for eventually (uma hora,
  no fim), "realizar" for do or realise (fazer, perceber), or "ao invés de"
  for instead of (em vez de).
- No strings of gerunds, and no "é sobre".

## Numbers and formulas

- Prose: 1.000, 0,493, 99,9%. A ratio is "2 em 3" (`ratio` in
  `strings.pt.js`), a frequency is "2 vezes em 3" or "1 de cada 3 rodadas".
- Formulas in `math.pt.html` keep the marks of English, `0.493` and
  `1{,}024`, so that they can be compared with `math.html`. The build writes
  them with a comma. Only `\text{…}` changes.
- Keep the words in a formula short. At 390 px it must fit its box.
- Dates: "1º de janeiro", then "2 de janeiro".

## Words on every page

| English | Portuguese | Note |
|---|---|---|
| puzzle | enigma | The site is "Enigmas de probabilidade" |
| guess (the reader's) | palpite | "Antes, um palpite" |
| to guess at random | chutar | The host who guesses "chuta"; keep it apart from "palpite" |
| run (of 1,000) | jogo, or what is played: "1.000 rodadas" | |
| your run (in the answer) | simulação | "Simulação" on the ticket, "não simulou" when nothing was played |
| round | rodada | |
| a round is void | a rodada não vale | |
| seed | Seed aleatória | "Seed" stays in English, with its capital: "Nova Seed aleatória" |
| rules | regras | "Mude as regras" |
| answer | resposta | |
| exact | exato | |
| game (of chance) | jogo | "Jogar 1.000 vezes", "Jogar mais 1.000" |
| game, run by a plan | o plano joga | |
| skip to the result | pular para o fim | |
| start over | recomeçar | |
| "in the stall" | nesta página, desta página | The stall itself is never named |

## Probability

| English | Portuguese | Note |
|---|---|---|
| chance | chance | In the stall and in the answer |
| probability | probabilidade | In the derivation, also for "chance" |
| likely, as likely as | provável, tão provável quanto | |
| equally likely | igualmente prováveis | |
| at random | ao acaso | |
| on average | em média | |
| standard deviation | desvio padrão | |
| expected value | valor esperado | Only where English says expected value; else "em média" |
| to favour | favorecer, pesar a favor de | |
| evidence | evidência | |
| independent | independentes | |
| toss of a coin | jogar uma moeda | One flip is "uma jogada" |
| fair coin | moeda honesta | |
| biased coin | moeda viciada | |
| heads, tails | cara, coroa | On the page and in formulas, C stands for cara (heads) and K for coroa (tails); H and T stay in the code and in the address |
| match (birthdays) | coincidência | "coincidir" for the verb |
| pair | par | |
| pattern (of flips) | sequência | Penney's game |
| to draw (a ball) | sortear | One draw is "um sorteio" |
| cycle, loop | ciclo | The prisoners' boxes, and the patterns that beat each other |
| clue | pista | Boy or girl: "a pista vale" |
| gap (between numbers) | intervalo | |
| rule of thumb | regra prática | |
| unbiased | não viesada | Of a rule |
| exchangeable | permutáveis | |
| room | sala | |
| if, otherwise (in a formula) | se, caso contrário | |
| back of an envelope | conta de padaria | |
| tempting answer | resposta tentadora | |

## Money, games and things

| English | Portuguese | Note |
|---|---|---|
| coins (money) | moedas | |
| the house, the bank | a banca | Gambler's ruin and St. Petersburg |
| to go broke | quebrar | |
| ahead, behind | a mais, a menos | Or "ganhado", "perdido" |
| to keep, to swap | ficar, trocar | Monty Hall and the two envelopes |
| sticker, duplicate | figurinha, repetida | |
| pack, space in the album | pacotinho, espaço | |
| to hire, to pass over | contratar, dispensar | |
| candidate | candidato | |
| to go free | sair livre | |
| try | tentativa | |
| serial number | número de série | |
| raid | incursão | |
| largest (number) | o maior | |

In formulas, M stands for menino (boy) and F for menina (girl).

## People and papers

Alice, Bob, Carol and Dave keep their names. A paper keeps its title and its
journal in its own language; its note is translated. The Wikipedia article is
the Portuguese one if there is one, or else the English one, with
`"comment": "em inglês"`.

## Names of the puzzles

All of them are in use. "Problema da secretária" is the name that Portuguese
readers know and search for; the page itself speaks of "candidatos".

| English | Portuguese |
|---|---|
| Monty Hall | Monty Hall |
| The birthday problem | Problema do aniversário |
| Boy or girl | Menino ou menina |
| The sticker album | Álbum de figurinhas |
| Gambler’s ruin | Ruína do jogador |
| Penney’s game | Jogo de Penney |
| 100 prisoners | 100 prisioneiros |
| Secretary problem | Problema da secretária |
| German tank problem | Problema dos tanques alemães |
| Two envelopes | Dois envelopes |
| Pólya’s urn | Urna de Pólya |
| St. Petersburg paradox | Paradoxo de São Petersburgo |

## What has to fit

A phone 320 px wide is the narrowest. Buttons, tickets and headings take one
line there, and the status line at most three. The page must not move while a
run plays, so a line that grows with the numbers needs room for its longest.
Shorten the Portuguese before making the type smaller.
