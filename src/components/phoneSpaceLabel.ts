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

/** Printed names that a phone cannot show whole in letters that can be read, also beside houses. */
const SHORT_NAMES: Readonly<Record<string, string>> = {
  'St. Charles Place': 'St. Charles',
  'St. James Place': 'St. James',
  'Dworzec Południowy': 'Dworzec Płd.',
  'Gorzów Wielkopolski': 'Gorzów Wlkp.',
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

/** The letters of the board stand a little closer than the font has them: `letter-spacing` in phone.css. */
const LETTER_SPACING = -0.02
/** Letters are not exactly as wide in one size as in another. */
const SPARE = 1.005
const measured = new Map<string, number>()
let ruler: { context: CanvasRenderingContext2D; font: string } | null | undefined

/** The width in em of a name on the board in the font of this device; an estimate where nothing can be drawn. */
function boardWidthOf(text: string): number {
  if (ruler === undefined) {
    const context = typeof CanvasRenderingContext2D === 'undefined' ? null : document.createElement('canvas').getContext('2d')
    ruler = context && { context, font: getComputedStyle(document.body).fontFamily }
  }
  if (!ruler) return widthOf(text)
  const known = measured.get(text)
  if (known !== undefined) return known
  const { context, font } = ruler
  const widest = Math.max(...[9, 11, 16].map((size) => {
    context.font = `650 ${size}px ${font}`
    return context.measureText(text).width / size
  }))
  const width = widest * SPARE + LETTER_SPACING * Array.from(text).length
  measured.set(text, width)
  return width
}

/** The most lines that a name is measured for. */
const MOST_LINES = 4

/**
 * How wide the longest line has to be, in em, when the name takes at most one, two, three or four lines.
 * A word that is broken begins on a line of its own, so that no line ends in a piece of the next word.
 */
function lineWidths(words: readonly string[], width: (text: string) => number): number[] {
  const texts = words.map((word) => word.replaceAll(SOFT_HYPHEN, ''))
  const cuts = words.map((word) => word.split(SOFT_HYPHEN).flatMap(afterHyphens))
  const runs = (parts: readonly string[], join: string) => parts.flatMap((_, from) => parts.slice(from).map((_, count) => parts.slice(from, from + count + 1).join(join)))
  /** The pieces of a word that stand on one line; a hyphen appears where a soft one breaks it. */
  const piece = (word: number, from: number, to: number) => {
    const text = cuts[word].slice(from, to).join('')
    return to < cuts[word].length && !text.endsWith('-') ? `${text}-` : text
  }
  const pieces = cuts.flatMap((parts, word) => parts.flatMap((_, from) => parts.slice(from).map((_, count) => piece(word, from, from + count + 1))))
  const candidates = [...new Set([...runs(texts, ' '), ...pieces].map(width))].sort((a, b) => a - b)
  const linesIn = (room: number) => {
    let lines = 0
    let line = ''
    for (const [word, text] of texts.entries()) {
      if (width(text) <= room) {
        const longer = `${line} ${text}`
        if (line && width(longer) <= room) line = longer
        else { lines++; line = text }
        continue
      }
      for (let from = 0; from < cuts[word].length;) {
        let to = cuts[word].length
        while (to > from && width(piece(word, from, to)) > room) to--
        if (to === from) return Infinity
        lines++
        from = to
      }
      // The next word begins on a new line as well.
      line = ''
    }
    return lines
  }
  return Array.from({ length: MOST_LINES }, (_, index) => {
    const room = candidates.find((candidate) => linesIn(candidate) <= index + 1)!
    return Math.ceil(room * 100) / 100
  })
}

export type PhoneSpaceLabel = {
  /** The name with soft hyphens. */
  text: string
  /** The lines of a corner, which has one for every word. */
  lines: number
  /** The width in em of its longest line in one, two, three and four lines, with whole words. */
  whole: number[]
  /** The same when the soft hyphens may break it. */
  broken: number[]
}

/**
 * The space name on a phone board and the room it needs.
 * "Avenue" and the second half of "Jail / Just Visiting" are left out: the full name is in the
 * space's accessible label, its details and the board centre. A name of the player's own stays whole.
 */
export function getPhoneSpaceLabel(name: string): PhoneSpaceLabel {
  const printed = PRINTED_NAMES.has(name) ? SHORT_NAMES[name] ?? name.replace(/ Avenue$/, '').split(' / ')[0] : name
  const words = printed.split(' ').map(hyphenateWord)
  return {
    text: words.join(' '),
    lines: wordParts(words).length,
    whole: getLineWidths(printed),
    broken: lineWidths(words, boardWidthOf),
  }
}

/** Whether phones show less of this name than large boards. */
export function isShortened(name: string): boolean {
  return Object.hasOwn(SHORT_NAMES, name)
}

/** The width in em of the longest line of a text of whole words, in one, two, three and four lines. */
export function getLineWidths(text: string): number[] {
  return lineWidths(text.split(' '), boardWidthOf)
}
