const SOFT_HYPHEN = '\u00ad'

/** Where the few long words on the boards may break; side spaces on a phone are about nine letters wide. */
const LONG_WORDS: Readonly<Record<string, string>> = {
  Mediterranean: 'Mediter|ranean',
  Connecticut: 'Connec|ticut',
  Pennsylvania: 'Pennsyl|vania',
  Elektrownia: 'Elek|trownia',
  Częstochowa: 'Często|chowa',
  Wielkopolski: 'Wielko|polski',
  Południowy: 'Połud|niowy',
  Tennessee: 'Tennes|see',
  Boardwalk: 'Board|walk',
  Kentucky: 'Ken|tucky',
  Amsterdam: 'Amster|dam',
  Rotterdam: 'Rotter|dam',
  Edinburgh: 'Edin|burgh',
  Barcelona: 'Barce|lona',
  Marseille: 'Mar|seille',
  Budapest: 'Buda|pest',
  Warszawa: 'War|szawa',
  Wodociągi: 'Wodo|ciągi',
  Bydgoszcz: 'Byd|goszcz',
  Białystok: 'Biały|stok',
  Zakopane: 'Zako|pane',
  Katowice: 'Kato|wice',
  Szczecin: 'Szcze|cin',
  Brussels: 'Brus|sels',
}

/** The name with soft hyphens in its long words, so that every browser breaks them in the same places. */
export function hyphenateSpaceName(name: string): string {
  return name.split(' ').map((word) => (LONG_WORDS[word] ?? word).replace('|', SOFT_HYPHEN)).join(' ')
}

/** Letter widths in em of a bold sans-serif font, with a little room for wider system fonts. */
function letterWidth(letter: string): number {
  if (/[ijlI.'\-]/.test(letter)) return 0.36
  if (/[frtł]/.test(letter)) return 0.46
  if (/[MWmw]/.test(letter)) return letter === letter.toUpperCase() ? 1 : 0.92
  return letter === letter.toLowerCase() ? 0.62 : 0.74
}

/** The parts of these words that a line cannot break; all but the last one of a word end with a visible hyphen. */
function wordParts(words: readonly string[]): string[] {
  return words.flatMap((word) => word.split(SOFT_HYPHEN).map((part, index, all) => part + (index < all.length - 1 ? '-' : '')))
}

/** The width in em of the longest part. */
function longestPart(parts: readonly string[]): number {
  return Math.round(Math.max(...parts.map((part) => Array.from(part).reduce((total, letter) => total + letterWidth(letter), 0))) * 100) / 100
}

/** The whole name with soft hyphens and the width in em it needs, for lists with narrow cells. */
export function getNarrowSpaceName(name: string): { text: string; width: number } {
  const text = hyphenateSpaceName(name)
  return { text, width: longestPart(wordParts(text.split(' '))) }
}

/**
 * The space name on a phone board, the width of its longest part that cannot break (in em) and
 * the number of lines it may take.
 * "Avenue" and the second half of "Jail / Just Visiting" are left out: the full name is in the
 * space's accessible label, its details and the board centre.
 */
export function getPhoneSpaceLabel(name: string): { text: string; width: number; lines: number } {
  const words = name.replace(/ Avenue$/, '').split(' / ')[0].split(' ')
    .map((word) => (LONG_WORDS[word] ?? word).replace('|', SOFT_HYPHEN))
  const parts = wordParts(words)
  return { text: words.join(' '), width: longestPart(parts), lines: parts.length }
}
