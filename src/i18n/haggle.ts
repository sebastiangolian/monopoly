import type { Language } from './types'

export const haggleTexts: Record<Language, { ask: string; lastWord: string }> = {
  en: { ask: 'Ask for more (only once)', lastWord: '{player}: “That is too much. This is my last word.”' },
  pl: { ask: 'Poproś o więcej (tylko raz)', lastWord: '{player}: „Za dużo. To moje ostatnie słowo”.' },
  es: { ask: 'Pide más (solo una vez)', lastWord: '{player}: «Es demasiado. Es mi última palabra».' },
}
