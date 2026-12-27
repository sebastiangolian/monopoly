import { EDITIONS } from '../editions'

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
  Aparcamiento: 'Aparca|miento',
  Valladolid: 'Valla|dolid',
  Salamanca: 'Sala|manca',
  Santander: 'Santan|der',
  Eléctrica: 'Eléc|trica',
  Impuesto: 'Impues|to',
  Estación: 'Esta|ción',
  Zaragoza: 'Zara|goza',
  Pamplona: 'Pam|plona',
}

const PRINTED_NAMES = new Set(Object.values(EDITIONS).flatMap(({ spaces }) => spaces.map(({ space }) => space.name)))
/** The words of the printed boards, which are listed above when they need a hyphen. */
const PRINTED_WORDS = new Set([...PRINTED_NAMES].flatMap((name) => name.split(' ')))
const VOWEL = /[aeiouyąęóáéíúüöäàèìòùâêîôû]/i
/** Two letters for one sound stay together. */
const ONE_SOUND = /^(ch|cz|dz|rz|sz|dż|dź|ll|rr|qu|sh|th|ph|ck)$/i
/** Consonants that begin a syllable together. */
const SYLLABLE_START = /^[bdfgkpt][rl]$/i

/** A long word that a player made up, with a soft hyphen near its middle where a syllable ends. */
function breakLongWord(word: string): string {
  const letters = Array.from(word)
  if (letters.length <= 9 && widthOf(word) <= 7) return word
  const afterMark = (at: number) => /[.,/_)]/.test(letters[at - 1]) || letters[at] === '('
  const afterSyllable = (at: number) => {
    const [before, after] = [letters[at - 1], letters[at]]
    if (!/\p{L}/u.test(before) || !/\p{L}/u.test(after)) return false
    if (ONE_SOUND.test(before + after) || VOWEL.test(after)) return false
    if (VOWEL.test(before)) return VOWEL.test(letters[at + 1]) || ONE_SOUND.test(after + letters[at + 1]) || SYLLABLE_START.test(after + letters[at + 1])
    return VOWEL.test(letters[at - 2]) && VOWEL.test(letters.slice(at, at + 4).join(''))
  }
  const middle = letters.length / 2
  const places = Array.from({ length: letters.length - 5 }, (_, index) => index + 3)
  const best = [places.filter(afterMark), places.filter(afterSyllable), places].find((found) => found.length > 0)!
  const at = best.reduce((near, place) => Math.abs(place - middle) < Math.abs(near - middle) ? place : near)
  return breakLongWord(letters.slice(0, at).join('')) + SOFT_HYPHEN + breakLongWord(letters.slice(at).join(''))
}

/** The text cut after its hyphens, where a line may end. */
function afterHyphens(text: string): string[] {
  return text.match(/[^-]*-+|[^-]+/g) ?? [text]
}

/** The word with soft hyphens. A hyphen that the player typed is a place to break as well. */
function hyphenateWord(word: string): string {
  if (Object.hasOwn(LONG_WORDS, word)) return LONG_WORDS[word].replace('|', SOFT_HYPHEN)
  return PRINTED_WORDS.has(word) ? word : afterHyphens(word).map(breakLongWord).join('')
}

/** The name with soft hyphens in its long words, so that every browser breaks them in the same places. */
export function hyphenateSpaceName(name: string): string {
  return name.split(' ').map(hyphenateWord).join(' ')
}

/** Letter widths in em of a bold sans-serif font, with a little room for wider system fonts. */
function letterWidth(letter: string): number {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}]/u.test(letter)) return 1.05
  if (/[ijlI.'\-]/.test(letter)) return 0.36
  if (/[frtł]/.test(letter)) return 0.46
  if (/[MWmw]/.test(letter)) return letter === letter.toUpperCase() ? 1 : 0.92
  return letter === letter.toLowerCase() ? 0.62 : 0.74
}

/** The parts of these words that a line cannot break; those before a soft hyphen end with a visible one. */
function wordParts(words: readonly string[]): string[] {
  return words.flatMap((word) => word.split(SOFT_HYPHEN).flatMap((part, index, all) => afterHyphens(part + (index < all.length - 1 ? '-' : ''))))
}

/** The width in em of a text in bold letters. */
export function widthOf(text: string): number {
  return Array.from(text).reduce((total, letter) => total + letterWidth(letter), 0)
}

/** The width in em of the longest part. */
function longestPart(parts: readonly string[]): number {
  return Math.round(Math.max(...parts.map(widthOf)) * 100) / 100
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
 * space's accessible label, its details and the board centre. A name of the player's own stays whole.
 */
export function getPhoneSpaceLabel(name: string): { text: string; width: number; lines: number } {
  const printed = PRINTED_NAMES.has(name) ? name.replace(/ Avenue$/, '').split(' / ')[0] : name
  const words = printed.split(' ').map(hyphenateWord)
  const parts = wordParts(words)
  return { text: words.join(' '), width: longestPart(parts), lines: parts.length }
}
