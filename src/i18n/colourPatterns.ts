import type { Language } from './types'

/** The setting that adds a pattern to the colours of the streets. */
export const colourPatternTexts: Record<Language, { setting: string; hint: string }> = {
  en: { setting: 'Patterns on colours', hint: 'Streets of one colour also share a pattern. Helps when colours are hard to tell apart.' },
  pl: { setting: 'Wzory na kolorach', hint: 'Ulice jednego koloru mają też ten sam wzór. Pomaga, gdy trudno odróżnić kolory.' },
  es: { setting: 'Dibujos en los colores', hint: 'Las calles de un color comparten también un dibujo. Ayuda cuando cuesta distinguir los colores.' },
}
